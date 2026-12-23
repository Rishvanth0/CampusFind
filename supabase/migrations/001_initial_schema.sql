-- CampusFind, fresh Supabase project. Run once as postgres in SQL Editor.
-- No membership until the operator configures exact domains (examples below).
begin;

create schema campus_private;
revoke all on schema campus_private from public, anon, authenticated;
grant usage on schema campus_private to authenticated;

create table campus_private.domains (
  domain text primary key check (
    length(domain) <= 253 and
    domain ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?([.][a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$'
  ),
  allow_students boolean not null default false
);
alter table campus_private.domains enable row level security;
revoke all on campus_private.domains from public, anon, authenticated;

-- Incomplete profiles are expected immediately after Auth signup.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text check (length(btrim(full_name)) >= 2 and length(full_name) <= 80),
  phone text check (length(btrim(phone)) between 1 and 24),
  department text check (length(btrim(department)) between 1 and 80),
  campus_id text check (campus_id ~ '^[a-zA-Z0-9][a-zA-Z0-9 /-]{1,39}$'),
  avatar_url text check (length(avatar_url) between 1 and 2048),
  role text not null default 'student' check (role in ('student','faculty')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.profiles.campus_id is 'Roll number or employee ID. Self-reported, never used for authorization.';

create function campus_private.sync_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles as p (id, email) values (new.id, new.email)
  on conflict (id) do update set email = excluded.email,
    role = case when lower(p.email) is distinct from lower(excluded.email)
                then 'student' else p.role end;
  return new;
end;
$$;
create trigger campus_sync_profile after insert or update of email on auth.users
for each row execute function campus_private.sync_profile();
insert into public.profiles (id, email) select id, email from auth.users
on conflict (id) do nothing;

-- Check the current Auth record, never raw_user_meta_data or stale JWT email.
-- Only this caller's role is returned. NULL denies access.
create function campus_private.current_role_name() returns text
language sql stable security definer set search_path = '' as $$
  select p.role from auth.users u
  join public.profiles p on p.id = u.id
  join campus_private.domains d on d.domain = lower(split_part(u.email,'@',2))
  where u.id = auth.uid() and u.email_confirmed_at is not null
    and u.email ~ '^[^@[:space:]]+@[^@[:space:]]+$'
    and u.deleted_at is null and not u.is_anonymous
    and (u.banned_until is null or u.banned_until <= now())
    and (d.allow_students or p.role = 'faculty')
$$;

create table public.items (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.profiles on delete cascade,
  title text not null check (length(btrim(title)) > 0 and length(title) <= 80),
  category text not null check (category in ('Electronics','Accessories','Bags','Stationery','Other')),
  description text not null check (length(btrim(description)) > 0 and length(description) <= 700),
  report_type text not null check (report_type in ('lost','found')),
  location text not null check (length(btrim(location)) between 1 and 160),
  item_date date not null,
  photo_path text check (length(photo_path) <= 255 and photo_path ~ ('^' || reporter_id::text || '/[a-zA-Z0-9_-]+[.](jpg|jpeg|png|webp)$')),
  photo_alt text check (length(photo_alt) <= 300),
  status text not null default 'open' check (status in ('open','claimed','recovered')),
  collection_point text check (length(btrim(collection_point)) between 1 and 160),
  reported_on_behalf_of text check (length(btrim(reported_on_behalf_of)) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.items.reported_on_behalf_of is 'Shared non-personal label, for example Cleaning staff. Never enter contact details.';
create index items_photo on public.items (photo_path) where photo_path is not null;
create index items_feed on public.items (created_at desc, id);
create index items_by_reporter on public.items (reporter_id, created_at desc);
create index items_filter on public.items (status, report_type, category, item_date desc);

create table public.claims (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items on delete cascade,
  claimant_id uuid not null default auth.uid() references public.profiles on delete cascade,
  ownership_evidence text not null check (length(btrim(ownership_evidence)) between 1 and 5000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  verified_by uuid references public.profiles on delete set null,
  verified_at timestamptz,
  verification_notes text check (length(verification_notes) <= 2000),
  created_at timestamptz not null default now(),
  unique (item_id, claimant_id),
  check (claimant_id <> verified_by),
  check ((status = 'pending' and verified_at is null and verified_by is null and verification_notes is null)
      or (status <> 'pending' and verified_at is not null))
);
create unique index claims_one_approval on public.claims (item_id) where status = 'approved';
create index claims_by_user on public.claims (claimant_id, created_at desc);
create index claims_queue on public.claims (status, created_at);
create index claims_reviewer on public.claims (verified_by);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  item_id uuid references public.items on delete set null,
  participant_a uuid not null default auth.uid() references public.profiles on delete cascade,
  participant_b uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  check (participant_a <> participant_b)
);
create unique index conversations_pair on public.conversations
  (item_id, least(participant_a,participant_b), greatest(participant_a,participant_b));
create index conversations_a on public.conversations (participant_a, created_at desc);
create index conversations_b on public.conversations (participant_b, created_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles on delete cascade,
  content text not null check (length(btrim(content)) between 1 and 5000),
  created_at timestamptz not null default now()
);
create index messages_thread on public.messages (conversation_id, created_at, id);
create index messages_sender on public.messages (sender_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles on delete cascade,
  notification_type text not null check (length(btrim(notification_type)) between 1 and 64),
  title text not null check (length(btrim(title)) between 1 and 160),
  message text not null check (length(btrim(message)) between 1 and 3000),
  is_read boolean not null default false,
  item_id uuid references public.items on delete set null,
  created_at timestamptz not null default now()
);
create index notifications_inbox on public.notifications (recipient_id, created_at desc);
create index notifications_item on public.notifications (item_id);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.profiles on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 160),
  content text not null check (length(btrim(content)) between 1 and 10000),
  created_at timestamptz not null default now()
);
create index announcements_feed on public.announcements (created_at desc);
create index announcements_author on public.announcements (author_id);

create function campus_private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger profiles_updated before update on public.profiles
for each row execute function campus_private.touch_updated_at();
create trigger items_updated before update on public.items
for each row execute function campus_private.touch_updated_at();

-- The client cannot supply reviewer identity or time. Only pending claims
-- can be decided. Review notes are visible to the claimant.
create function campus_private.stamp_review() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status <> 'pending' or new.status not in ('approved','rejected')
     or campus_private.current_role_name() is distinct from 'faculty'
     or auth.uid() = old.claimant_id then
    raise exception 'Invalid claim decision';
  end if;
  new.verified_by := auth.uid();
  new.verified_at := now();
  return new;
end;
$$;
create trigger claims_review before update of status, verification_notes on public.claims
for each row execute function campus_private.stamp_review();

revoke execute on all functions in schema campus_private from public, anon, authenticated;
grant execute on function campus_private.current_role_name() to authenticated;

alter table public.profiles enable row level security;
alter table public.items enable row level security;
alter table public.claims enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.announcements enable row level security;

revoke all on public.profiles, public.items, public.claims, public.conversations,
  public.messages, public.notifications, public.announcements from public, anon, authenticated;
grant usage on schema public to authenticated;
grant select on public.profiles, public.items, public.claims, public.conversations,
  public.messages, public.notifications, public.announcements to authenticated;
grant update (full_name, phone, department, campus_id, avatar_url) on public.profiles to authenticated;
grant insert (title, category, description, report_type, location, item_date, photo_path,
  photo_alt, collection_point, reported_on_behalf_of),
  update (title, category, description, report_type, location, item_date, photo_path,
  photo_alt, collection_point, reported_on_behalf_of, status), delete on public.items to authenticated;
grant insert (item_id, ownership_evidence), update (status, verification_notes) on public.claims to authenticated;
grant insert (item_id, participant_b) on public.conversations to authenticated;
grant insert (conversation_id, content) on public.messages to authenticated;
grant update (is_read) on public.notifications to authenticated;
grant insert (title, content), update (title, content), delete on public.announcements to authenticated;

-- A restrictive membership gate applies alongside each permissive policy.
create policy campus_members_only on public.profiles as restrictive for all to authenticated
  using ((select campus_private.current_role_name()) is not null)
  with check ((select campus_private.current_role_name()) is not null);
create policy campus_members_only on public.items as restrictive for all to authenticated
  using ((select campus_private.current_role_name()) is not null)
  with check ((select campus_private.current_role_name()) is not null);
create policy campus_members_only on public.claims as restrictive for all to authenticated
  using ((select campus_private.current_role_name()) is not null)
  with check ((select campus_private.current_role_name()) is not null);
create policy campus_members_only on public.conversations as restrictive for all to authenticated
  using ((select campus_private.current_role_name()) is not null)
  with check ((select campus_private.current_role_name()) is not null);
create policy campus_members_only on public.messages as restrictive for all to authenticated
  using ((select campus_private.current_role_name()) is not null)
  with check ((select campus_private.current_role_name()) is not null);
create policy campus_members_only on public.notifications as restrictive for all to authenticated
  using ((select campus_private.current_role_name()) is not null)
  with check ((select campus_private.current_role_name()) is not null);
create policy campus_members_only on public.announcements as restrictive for all to authenticated
  using ((select campus_private.current_role_name()) is not null)
  with check ((select campus_private.current_role_name()) is not null);

create policy profile_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select campus_private.current_role_name()) = 'faculty');
create policy profile_edit on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy campus_feed on public.items for select to authenticated using (true);
create policy report_create on public.items for insert to authenticated
  with check (reporter_id = (select auth.uid()) and
    (reported_on_behalf_of is null or (select campus_private.current_role_name()) = 'faculty'));
create policy report_edit on public.items for update to authenticated
  using ((select campus_private.current_role_name()) = 'faculty'
    or (reporter_id = (select auth.uid()) and reported_on_behalf_of is null))
  with check ((select campus_private.current_role_name()) = 'faculty'
    or (reporter_id = (select auth.uid()) and reported_on_behalf_of is null));
create policy report_remove on public.items for delete to authenticated
  using ((select campus_private.current_role_name()) = 'faculty'
    or (reporter_id = (select auth.uid()) and reported_on_behalf_of is null));

create policy claim_read on public.claims for select to authenticated
  using (claimant_id = (select auth.uid()) or (select campus_private.current_role_name()) = 'faculty');
create policy claim_submit on public.claims for insert to authenticated
  with check (claimant_id = (select auth.uid()) and status = 'pending'
    and exists (select 1 from public.items i where i.id = item_id
                and i.status = 'open' and i.reporter_id <> (select auth.uid())));
create policy claim_decide on public.claims for update to authenticated
  using ((select campus_private.current_role_name()) = 'faculty'
         and status = 'pending' and claimant_id <> (select auth.uid()))
  with check ((select campus_private.current_role_name()) = 'faculty'
         and status in ('approved','rejected') and verified_by = (select auth.uid()));

-- Require an item at creation. Deleting the report detaches the private thread.
create policy conversation_read on public.conversations for select to authenticated
  using ((select auth.uid()) in (participant_a, participant_b));
create policy conversation_start on public.conversations for insert to authenticated
  with check (participant_a = (select auth.uid()) and item_id is not null);
-- The subquery also runs under conversations RLS.
create policy message_read on public.messages for select to authenticated
  using (exists (select 1 from public.conversations c where c.id = conversation_id
                and (select auth.uid()) in (c.participant_a, c.participant_b)));
create policy message_send on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and exists (
    select 1 from public.conversations c where c.id = conversation_id
      and (select auth.uid()) in (c.participant_a, c.participant_b)));

-- Only trusted server/database processes may generate notifications.
create policy inbox_read on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));
create policy inbox_mark on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid())) with check (recipient_id = (select auth.uid()));

create policy campus_news on public.announcements for select to authenticated using (true);
create policy news_publish on public.announcements for insert to authenticated
  with check ((select campus_private.current_role_name()) = 'faculty' and author_id = (select auth.uid()));
create policy news_edit on public.announcements for update to authenticated
  using ((select campus_private.current_role_name()) = 'faculty' and author_id = (select auth.uid()))
  with check ((select campus_private.current_role_name()) = 'faculty' and author_id = (select auth.uid()));
create policy news_delete on public.announcements for delete to authenticated
  using ((select campus_private.current_role_name()) = 'faculty' and author_id = (select auth.uid()));

-- Private buckets. Use Supabase Storage API paths <auth uid>/<random-id>.<extension>.
-- Store stable paths, never expiring signed URLs. Upload a new path to replace a file.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('item-photos','item-photos',false,5242880,array['image/jpeg','image/png','image/webp']),
  ('avatars','avatars',false,2097152,array['image/jpeg','image/png','image/webp']);

-- Supabase manages storage.objects grants and RLS. No UPDATE policy means
-- no upserts or moves. Only published item images are shared with peers.
create policy campus_image_read on storage.objects for select to authenticated
  using (bucket_id in ('item-photos','avatars')
    and (select campus_private.current_role_name()) is not null
    and (owner_id = (select auth.uid())::text
      or (select campus_private.current_role_name()) = 'faculty'
      or (bucket_id = 'item-photos' and exists (
        select 1 from public.items i where i.photo_path = storage.objects.name))));
create policy campus_image_add on storage.objects for insert to authenticated
  with check (bucket_id in ('item-photos','avatars')
    and (select campus_private.current_role_name()) is not null
    and owner_id = (select auth.uid())::text
    and name ~ ('^' || (select auth.uid())::text || '/[a-zA-Z0-9_-]+[.](jpg|jpeg|png|webp)$'));
create policy campus_image_remove on storage.objects for delete to authenticated
  using (bucket_id in ('item-photos','avatars')
    and (select campus_private.current_role_name()) is not null
    and (owner_id = (select auth.uid())::text
      or (bucket_id = 'item-photos' and (select campus_private.current_role_name()) = 'faculty')));

commit;

-- Operator examples ONLY. Replace placeholders and run separately as postgres.
-- insert into campus_private.domains (domain, allow_students)
-- values ('students.example.edu', true), ('staff.example.edu', false);
-- After independently verifying the faculty member's identity and Auth UUID:
-- update public.profiles p set role = 'faculty'
-- from auth.users u join campus_private.domains d on d.domain = lower(split_part(u.email,'@',2))
-- where p.id = u.id and u.id = '<verified-uuid>'::uuid and u.email_confirmed_at is not null
-- returning p.id, p.role;
-- update public.profiles set role = 'student' where id = '<verified-uuid>'::uuid;
