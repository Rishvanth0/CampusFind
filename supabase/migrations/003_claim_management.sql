-- Apply once after 001 and 002. Existing evidence and decision records are preserved.
begin;

-- Replace 001's faculty-only trigger and direct writes with a single transaction
-- per operation. Keep the restrictive campus_members_only read policy.
drop trigger claims_review on public.claims;
drop function campus_private.stamp_review();
drop policy claim_submit on public.claims;
drop policy claim_decide on public.claims;
drop policy claim_read on public.claims;
revoke insert (item_id, ownership_evidence), update (status, verification_notes)
  on public.claims from authenticated;
revoke update (status) on public.items from authenticated;

create policy claim_read on public.claims for select to authenticated using (
  claimant_id = (select auth.uid())
  or (select campus_private.current_role_name()) = 'faculty'
  or exists (select 1 from public.items i
             where i.id = claims.item_id and i.reporter_id = (select auth.uid()))
);

-- Locate the unnamed multi-column decision check by its verified_at column.
-- Leave the independent check forbidding self-verification intact.
do $$
declare decision_check text;
begin
  select c.conname into strict decision_check
  from pg_catalog.pg_constraint c
  join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
  where c.conrelid = 'public.claims'::regclass and c.contype = 'c' and a.attname = 'verified_at';
  execute format('alter table public.claims drop constraint %I', decision_check);
end;
$$;

alter table public.claims
  drop constraint claims_status_check,
  drop constraint claims_item_id_claimant_id_key,
  add column identifying_details text check (length(btrim(identifying_details)) between 1 and 2000),
  add column withdrawn_at timestamptz,
  add column returned_at timestamptz,
  add column returned_by uuid references public.profiles(id) on delete set null,
  add constraint claims_status_check check (status in ('pending','approved','rejected','withdrawn')),
  add constraint claims_decision_check check (
    (status in ('pending','withdrawn') and verified_at is null and verified_by is null and verification_notes is null)
    or (status in ('approved','rejected') and verified_at is not null)
  ),
  add constraint claims_withdrawal_check check ((status = 'withdrawn') = (withdrawn_at is not null)),
  add constraint claims_return_check check (
    (returned_at is null and returned_by is null)
    or (status = 'approved' and returned_at is not null and returned_by is distinct from claimant_id)
  );

-- Retain 001's claims_one_approval partial unique index as a final safeguard.
create unique index claims_one_active_per_user on public.claims (item_id, claimant_id)
  where status in ('pending','approved');
create index claims_item_history on public.claims (item_id, created_at desc);
create index claims_returner on public.claims (returned_by) where returned_by is not null;

-- An approved claim predating this workflow is not evidence of a physical return.
update public.items i set status = 'claimed'
where i.status = 'open' and i.report_type = 'found'
  and exists (select 1 from public.claims c where c.item_id = i.id and c.status = 'approved');

-- Prevent report edits/deletion from silently destroying an active handover.
create function campus_private.guard_claimed_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.report_type = old.report_type then return new; end if;
    if old.status <> 'open' then raise exception 'claim_in_progress'; end if;
  end if;
  if old.status = 'claimed' or exists (
    select 1 from public.claims where item_id = old.id and status = 'pending'
  ) then
    raise exception 'claim_in_progress';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke execute on function campus_private.guard_claimed_report() from public, anon, authenticated;
create trigger protect_claimed_report before delete or update of report_type on public.items
for each row execute function campus_private.guard_claimed_report();

-- Every operation locks the same parent first. Re-read state after acquiring
-- that lock, then perform the decision and all item changes in this transaction.
create function campus_private.manage_claim(
  p_action text, p_item_id uuid, p_claim_id uuid, p_description text, p_details text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  campus_role text := campus_private.current_role_name();
  target public.items%rowtype;
  request public.claims%rowtype;
begin
  if actor is null or campus_role is null then raise exception 'claim_forbidden'; end if;
  select * into target from public.items where id = p_item_id for update;
  if not found or target.report_type <> 'found' then raise exception 'claim_unavailable'; end if;

  if p_action = 'submit' then
    if target.reporter_id = actor then raise exception 'claim_forbidden'; end if;
    if target.status <> 'open' then raise exception 'claim_unavailable'; end if;
    if coalesce(length(btrim(p_description)), 0) not between 10 and 2000
       or coalesce(length(btrim(p_details)), 0) not between 5 and 2000
       or p_description !~ '[^[:space:]]' or p_details !~ '[^[:space:]]' then
      raise exception 'claim_evidence';
    end if;
    insert into public.claims (item_id, claimant_id, ownership_evidence, identifying_details)
      values (target.id, actor, btrim(p_description), btrim(p_details));
    return;
  end if;

  select * into request from public.claims
    where id = p_claim_id and item_id = target.id for update;
  if not found then raise exception 'claim_forbidden'; end if;

  if p_action = 'withdraw' then
    if actor <> request.claimant_id then raise exception 'claim_forbidden'; end if;
    if request.status <> 'pending' then raise exception 'claim_changed'; end if;
    update public.claims set status = 'withdrawn', withdrawn_at = now() where id = request.id;
    return;
  end if;

  if actor = request.claimant_id or (actor <> target.reporter_id and campus_role <> 'faculty') then
    raise exception 'claim_forbidden';
  end if;
  if p_action = 'return' then
    if target.status <> 'claimed' or request.status <> 'approved' or request.returned_at is not null then
      raise exception 'claim_changed';
    end if;
    update public.claims set returned_by = actor, returned_at = now() where id = request.id;
    update public.items set status = 'recovered' where id = target.id;
    return;
  end if;

  if p_action is null or p_action not in ('approve','reject') then raise exception 'claim_forbidden'; end if;
  if target.status <> 'open' or request.status <> 'pending' then raise exception 'claim_changed'; end if;
  update public.claims
    set status = case when p_action = 'approve' then 'approved' else 'rejected' end,
        verified_by = actor, verified_at = now()
    where id = request.id;
  if p_action = 'approve' then
    -- These are system closures, not individual decisions by the reviewer.
    update public.claims set status = 'rejected', verified_at = now(),
      verification_notes = 'Another claim was approved for this item.'
      where item_id = target.id and status = 'pending';
    update public.items set status = 'claimed' where id = target.id;
  end if;
end;
$$;

-- Only expose an invoker wrapper through PostgREST. Neither function accepts
-- a caller ID, reviewer ID, role, timestamp or arbitrary destination status.
create function public.manage_claim(
  p_action text, p_item_id uuid, p_claim_id uuid default null,
  p_description text default null, p_details text default null
) returns void language sql security invoker set search_path = '' as $$
  select campus_private.manage_claim(p_action, p_item_id, p_claim_id, p_description, p_details);
$$;
revoke execute on function campus_private.manage_claim(text,uuid,uuid,text,text),
  public.manage_claim(text,uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function campus_private.manage_claim(text,uuid,uuid,text,text),
  public.manage_claim(text,uuid,uuid,text,text) to authenticated;

commit;
