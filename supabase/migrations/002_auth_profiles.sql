-- Apply after 001. No existing Auth accounts or profile rows are rewritten.
begin;

insert into campus_private.domains (domain, allow_students)
values ('student.ac.in', true), ('faculty.ac.in', false)
on conflict (domain) do update set allow_students = excluded.allow_students;

-- Column grants from 001 include campus_id. Remove that grant even for
-- authenticated faculty. The profile_edit policy still requires auth.uid() = id.
revoke update (campus_id) on public.profiles from authenticated;
grant update (full_name, phone, department, avatar_url) on public.profiles to authenticated;

-- Only avatar object paths under the current account may be saved going forward.
alter table public.profiles add constraint profile_avatar_path
  check (avatar_url is null or avatar_url ~
    ('^' || id::text || '/[a-zA-Z0-9_-]+[.](webp|png|jpeg|jpg)$')) not valid;

-- The existing campus_sync_profile trigger runs this function. Read optional
-- display data once on INSERT. Never derive privileges from signup metadata.
create or replace function campus_private.sync_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  fields jsonb := new.raw_user_meta_data;
  roll text := btrim(fields ->> 'campus_id');
  display_name text := btrim(fields ->> 'full_name');
begin
  if tg_op = 'INSERT' then
    insert into public.profiles (id, email, full_name, phone, department, campus_id)
    values (new.id, new.email,
      case when length(display_name) between 2 and 80 then display_name end,
      nullif(left(btrim(fields ->> 'phone'), 24), ''),
      nullif(left(btrim(fields ->> 'department'), 80), ''),
      case when lower(new.email) ~ '^[^@[:space:]]+@student[.]ac[.]in$'
             and roll ~ '^[a-zA-Z0-9][a-zA-Z0-9 /-]{1,39}$' then roll end);
  else
    -- Block self-service changes through Auth as well as the profiles API.
    -- Permit Auth's anonymization on soft deletion.
    if old.email is distinct from new.email and new.deleted_at is null then
      raise exception 'Campus account email is fixed';
    end if;
    update public.profiles set email = new.email
      where id = new.id and email is distinct from new.email;
  end if;
  return new;
end;
$$;
revoke execute on function campus_private.sync_profile() from public, anon, authenticated;

-- Configure this function as the Before User Created hook in Supabase Auth.
-- The hook covers direct signup requests made outside the Next.js form.
create function public.campus_student_signup(event jsonb) returns jsonb
language plpgsql set search_path = '' as $$
begin
  if lower(coalesce(event -> 'user' ->> 'email', '')) !~ '^[^@[:space:]]+@student[.]ac[.]in$' then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403, 'message', 'Registration requires a student.ac.in address.'));
  end if;
  return '{}'::jsonb;
end;
$$;
revoke execute on function public.campus_student_signup(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.campus_student_signup(jsonb) to supabase_auth_admin;

commit;
