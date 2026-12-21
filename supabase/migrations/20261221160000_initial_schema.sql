-- =============================================================================
-- TaskFlow — initial schema
--
-- Tables:   profiles, lists, tasks
-- View:     list_summaries (security_invoker, so RLS of the caller applies)
-- RPC:      reorder_tasks (security invoker, RLS applies)
--
-- Security model
--   * RLS is enabled on every table in the exposed `public` schema.
--   * Every policy is scoped `to authenticated` AND checks ownership against
--     auth.uid(); `anon` has no privileges at all.
--   * `user_id` columns default to auth.uid() and are NOT grantable for
--     insert/update, so the client can never choose (or change) an owner.
--   * tasks(list_id, user_id) references lists(id, user_id): a task can only
--     ever belong to a list owned by the same user (ownership cannot drift).
--   * Privileged helpers (SECURITY DEFINER) live in the unexposed `private`
--     schema and cannot be called through the Data API.
-- =============================================================================

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Shared trigger: keep updated_at current
-- -----------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- profiles
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text check (full_name is null or char_length(full_name) <= 100),
  avatar_url  text check (avatar_url is null or char_length(avatar_url) <= 2048),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.profiles is 'Public profile data for each auth user (1:1 with auth.users).';

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- Create a profile automatically when a user signs up.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 100), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- -----------------------------------------------------------------------------
-- lists
-- -----------------------------------------------------------------------------
create table public.lists (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint lists_name_trimmed check (name = btrim(name)),
  constraint lists_name_length  check (char_length(name) between 1 and 60),
  -- Target for the composite FK from tasks (enforces task/list same owner).
  constraint lists_id_user_id_key unique (id, user_id)
);

comment on table public.lists is 'Task lists owned by a single user.';

create index lists_user_id_updated_at_idx on public.lists (user_id, updated_at desc);

create trigger lists_set_updated_at
  before update on public.lists
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- tasks
-- -----------------------------------------------------------------------------
create table public.tasks (
  id            uuid primary key default gen_random_uuid(),
  list_id       uuid not null,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title         text not null,
  is_completed  boolean not null default false,
  completed_at  timestamptz,
  due_date      date,
  position      integer not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint tasks_title_trimmed check (title = btrim(title)),
  constraint tasks_title_length  check (char_length(title) between 1 and 500),
  constraint tasks_list_owner_fkey
    foreign key (list_id, user_id) references public.lists (id, user_id) on delete cascade
);

comment on table public.tasks is 'Tasks inside a list. user_id always equals the owning list''s user_id.';

create index tasks_list_id_position_idx   on public.tasks (list_id, position);
create index tasks_user_id_completed_idx  on public.tasks (user_id, is_completed);
create index tasks_user_id_due_date_idx   on public.tasks (user_id, due_date) where due_date is not null and not is_completed;

-- Before insert: append to end of list when no position given.
-- Before update: maintain completed_at.
create or replace function private.tasks_before_write()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.position is null then
      select coalesce(max(t.position), 0) + 1
        into new.position
        from public.tasks t
       where t.list_id = new.list_id;
    end if;
    if new.is_completed then
      new.completed_at := coalesce(new.completed_at, now());
    end if;
  elsif tg_op = 'UPDATE' then
    if new.is_completed and not old.is_completed then
      new.completed_at := now();
    elsif not new.is_completed then
      new.completed_at := null;
    end if;
  end if;
  return new;
end;
$$;

create trigger tasks_before_write
  before insert or update on public.tasks
  for each row execute function private.tasks_before_write();

create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function private.set_updated_at();

-- Touch the parent list so "recently updated lists" reflects task activity.
-- Runs as the caller, so RLS on lists still applies.
create or replace function private.touch_parent_list()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- Assigning name to itself only needs the column privilege clients already
  -- have; lists_set_updated_at then bumps updated_at.
  update public.lists
     set name = name
   where id = coalesce(new.list_id, old.list_id);
  return null;
end;
$$;

create trigger tasks_touch_parent_list
  after insert or update or delete on public.tasks
  for each row execute function private.touch_parent_list();

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.lists    enable row level security;
alter table public.tasks    enable row level security;

-- profiles: read/update own row only (rows are created by the signup trigger).
create policy "profiles: select own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy "profiles: update own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- lists: full CRUD on own rows only.
create policy "lists: select own" on public.lists
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "lists: insert own" on public.lists
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "lists: update own" on public.lists
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "lists: delete own" on public.lists
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- tasks: full CRUD on own rows only; inserts must target a list the user owns.
create policy "tasks: select own" on public.tasks
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "tasks: insert own into own list" on public.tasks
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.lists l
       where l.id = list_id
         and l.user_id = (select auth.uid())
    )
  );

create policy "tasks: update own" on public.tasks
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "tasks: delete own" on public.tasks
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- Privileges (column-level: owners are never client-supplied)
-- -----------------------------------------------------------------------------
revoke all on public.profiles, public.lists, public.tasks from anon, authenticated;

grant select                          on public.profiles to authenticated;
grant update (full_name, avatar_url)  on public.profiles to authenticated;

grant select, delete                  on public.lists to authenticated;
grant insert (name)                   on public.lists to authenticated;
grant update (name)                   on public.lists to authenticated;

grant select, delete                  on public.tasks to authenticated;
grant insert (list_id, title, due_date, position)           on public.tasks to authenticated;
grant update (title, is_completed, due_date, position)      on public.tasks to authenticated;

-- -----------------------------------------------------------------------------
-- list_summaries: lists with live task counts (respects caller's RLS)
-- -----------------------------------------------------------------------------
create view public.list_summaries
with (security_invoker = true)
as
select
  l.id,
  l.user_id,
  l.name,
  l.created_at,
  l.updated_at,
  count(t.id) filter (where not t.is_completed)::int as open_count,
  count(t.id) filter (where t.is_completed)::int     as completed_count
from public.lists l
left join public.tasks t on t.list_id = l.id
group by l.id;

revoke all on public.list_summaries from anon, authenticated;
grant select on public.list_summaries to authenticated;

-- -----------------------------------------------------------------------------
-- reorder_tasks: persist a new ordering for a list in one round-trip.
-- SECURITY INVOKER: RLS limits the update to the caller's own tasks, and the
-- list ownership check rejects foreign list ids explicitly.
-- -----------------------------------------------------------------------------
create or replace function public.reorder_tasks(p_list_id uuid, p_task_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.lists l
     where l.id = p_list_id and l.user_id = (select auth.uid())
  ) then
    raise exception 'List not found' using errcode = 'P0002';
  end if;

  update public.tasks t
     set position = o.ord
    from unnest(p_task_ids) with ordinality as o(id, ord)
   where t.id = o.id
     and t.list_id = p_list_id;
end;
$$;

revoke all on function public.reorder_tasks(uuid, uuid[]) from public, anon;
grant execute on function public.reorder_tasks(uuid, uuid[]) to authenticated;
