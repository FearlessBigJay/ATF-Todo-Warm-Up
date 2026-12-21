-- =============================================================================
-- TaskFlow RLS / data-isolation test suite (database level)
--
-- Runs entirely inside one transaction and ALWAYS rolls back: it finishes by
-- raising either 'RLS_TESTS_PASSED (n checks)' or 'RLS_TEST_FAILED: <reason>'.
-- Nothing is persisted. Run it with the Supabase SQL editor, psql, or the
-- Supabase MCP `execute_sql` tool as the `postgres` role.
--
-- It impersonates real API callers by switching to the `authenticated` / `anon`
-- roles and setting `request.jwt.claims`, exactly as PostgREST does.
-- =============================================================================
do $$
declare
  user_a uuid := gen_random_uuid();
  user_b uuid := gen_random_uuid();
  list_a uuid;
  list_b uuid;
  task_a uuid;
  task_a2 uuid;
  task_b uuid;
  n int;
  pos int;
  checks int := 0;
  ok boolean;

begin
  -- Fixture users (trigger creates their profiles).
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values
    (user_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-a@test.invalid', '{"full_name":"Alice Test"}', now(), now()),
    (user_b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-b@test.invalid', '{"full_name":"Bob Test"}',   now(), now());

  select count(*) into n from public.profiles where id in (user_a, user_b);
  if n <> 2 then raise exception 'RLS_TEST_FAILED: signup trigger did not create profiles'; end if;
  checks := checks + 1;

  -- ===================== act as USER A =====================================
  perform set_config('request.jwt.claims', json_build_object('sub', user_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  insert into public.lists (name) values ('Alice list') returning id into list_a;
  select user_id = user_a into ok from public.lists where id = list_a;
  if not ok then raise exception 'RLS_TEST_FAILED: list owner not taken from auth.uid()'; end if;
  checks := checks + 1;

  -- A cannot create a list on behalf of B (user_id is not insertable at all).
  begin
    insert into public.lists (name, user_id) values ('Forged', user_b);
    raise exception 'RLS_TEST_FAILED: A inserted a list with forged user_id';
  exception when insufficient_privilege then checks := checks + 1;
  end;

  insert into public.tasks (list_id, title) values (list_a, 'Alice task one') returning id, position into task_a, pos;
  if pos <> 1 then raise exception 'RLS_TEST_FAILED: first task position expected 1, got %', pos; end if;
  insert into public.tasks (list_id, title) values (list_a, 'Alice task two') returning id, position into task_a2, pos;
  if pos <> 2 then raise exception 'RLS_TEST_FAILED: second task position expected 2, got %', pos; end if;
  checks := checks + 2;

  -- Completing sets completed_at; reopening clears it.
  update public.tasks set is_completed = true where id = task_a;
  select completed_at is not null into ok from public.tasks where id = task_a;
  if not ok then raise exception 'RLS_TEST_FAILED: completed_at not set on completion'; end if;
  update public.tasks set is_completed = false where id = task_a;
  select completed_at is null into ok from public.tasks where id = task_a;
  if not ok then raise exception 'RLS_TEST_FAILED: completed_at not cleared on reopen'; end if;
  checks := checks + 2;

  -- Validation constraints.
  begin
    insert into public.tasks (list_id, title) values (list_a, '   ');
    raise exception 'RLS_TEST_FAILED: blank task accepted';
  exception when check_violation then checks := checks + 1;
  end;
  begin
    insert into public.lists (name) values ('');
    raise exception 'RLS_TEST_FAILED: empty list name accepted';
  exception when check_violation then checks := checks + 1;
  end;
  begin
    insert into public.lists (name) values (repeat('x', 61));
    raise exception 'RLS_TEST_FAILED: over-long list name accepted';
  exception when check_violation then checks := checks + 1;
  end;

  -- A cannot transfer their list to B.
  begin
    update public.lists set user_id = user_b where id = list_a;
    raise exception 'RLS_TEST_FAILED: A changed list owner';
  exception when insufficient_privilege then checks := checks + 1;
  end;

  -- Summary view shows correct counts for A.
  select open_count into n from public.list_summaries where id = list_a;
  if n <> 2 then raise exception 'RLS_TEST_FAILED: open_count expected 2, got %', n; end if;
  checks := checks + 1;

  -- ===================== act as USER B =====================================
  perform set_config('request.jwt.claims', json_build_object('sub', user_b, 'role', 'authenticated')::text, true);

  select count(*) into n from public.lists;
  if n <> 0 then raise exception 'RLS_TEST_FAILED: B can read A''s lists'; end if;
  select count(*) into n from public.lists where id = list_a;  -- direct ID manipulation
  if n <> 0 then raise exception 'RLS_TEST_FAILED: B can read A''s list by id'; end if;
  select count(*) into n from public.tasks;
  if n <> 0 then raise exception 'RLS_TEST_FAILED: B can read A''s tasks'; end if;
  select count(*) into n from public.tasks where id = task_a;
  if n <> 0 then raise exception 'RLS_TEST_FAILED: B can read A''s task by id'; end if;
  select count(*) into n from public.list_summaries;
  if n <> 0 then raise exception 'RLS_TEST_FAILED: B can read A''s list summaries'; end if;
  select count(*) into n from public.profiles;
  if n <> 1 then raise exception 'RLS_TEST_FAILED: B sees % profiles (expected only own)', n; end if;
  checks := checks + 6;

  update public.lists set name = 'Hacked' where id = list_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'RLS_TEST_FAILED: B renamed A''s list'; end if;
  delete from public.lists where id = list_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'RLS_TEST_FAILED: B deleted A''s list'; end if;
  update public.tasks set title = 'Hacked', is_completed = true where id = task_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'RLS_TEST_FAILED: B updated A''s task'; end if;
  delete from public.tasks where id = task_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'RLS_TEST_FAILED: B deleted A''s task'; end if;
  update public.profiles set full_name = 'Hacked' where id = user_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'RLS_TEST_FAILED: B updated A''s profile'; end if;
  checks := checks + 5;

  -- B cannot insert a task into A's list (RLS WITH CHECK + composite FK).
  begin
    insert into public.tasks (list_id, title) values (list_a, 'Injected');
    raise exception 'RLS_TEST_FAILED: B inserted a task into A''s list';
  exception when insufficient_privilege or foreign_key_violation then checks := checks + 1;
  end;

  -- B cannot reorder A's list via RPC.
  begin
    perform public.reorder_tasks(list_a, array[task_a, task_a2]);
    raise exception 'RLS_TEST_FAILED: B reordered A''s tasks';
  exception when no_data_found then checks := checks + 1;
  end;

  -- B cannot move their own task into A's list (list_id is not updatable).
  insert into public.lists (name) values ('Bob list') returning id into list_b;
  insert into public.tasks (list_id, title) values (list_b, 'Bob task') returning id into task_b;
  begin
    update public.tasks set list_id = list_a where id = task_b;
    raise exception 'RLS_TEST_FAILED: B moved a task into A''s list';
  exception when insufficient_privilege then checks := checks + 1;
  end;

  -- ===================== act as ANON (signed out) ==========================
  reset role;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
  begin
    perform 1 from public.lists;
    raise exception 'RLS_TEST_FAILED: anon can read lists';
  exception when insufficient_privilege then checks := checks + 1;
  end;
  begin
    perform 1 from public.tasks;
    raise exception 'RLS_TEST_FAILED: anon can read tasks';
  exception when insufficient_privilege then checks := checks + 1;
  end;
  begin
    perform 1 from public.profiles;
    raise exception 'RLS_TEST_FAILED: anon can read profiles';
  exception when insufficient_privilege then checks := checks + 1;
  end;
  begin
    insert into public.lists (name) values ('anon list');
    raise exception 'RLS_TEST_FAILED: anon can create lists';
  exception when insufficient_privilege then checks := checks + 1;
  end;

  -- ===================== verify as superuser ===============================
  reset role;
  select name = 'Alice list' into ok from public.lists where id = list_a;
  if not coalesce(ok, false) then raise exception 'RLS_TEST_FAILED: A''s list was modified by another user'; end if;
  select title = 'Alice task one' and not is_completed into ok from public.tasks where id = task_a;
  if not coalesce(ok, false) then raise exception 'RLS_TEST_FAILED: A''s task was modified by another user'; end if;
  checks := checks + 2;

  -- A's own reorder works; deleting A's list cascades to its tasks.
  perform set_config('request.jwt.claims', json_build_object('sub', user_a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.reorder_tasks(list_a, array[task_a2, task_a]);
  select position into pos from public.tasks where id = task_a2;
  if pos <> 1 then raise exception 'RLS_TEST_FAILED: reorder did not persist'; end if;
  delete from public.lists where id = list_a;
  reset role;
  select count(*) into n from public.tasks where list_id = list_a;
  if n <> 0 then raise exception 'RLS_TEST_FAILED: deleting a list did not cascade to tasks'; end if;
  checks := checks + 2;

  raise exception 'RLS_TESTS_PASSED (% checks)', checks;
end
$$;
