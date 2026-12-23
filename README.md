# TaskFlow

*A clearer space for everything you need to get done.*

TaskFlow is a task and list manager built for the ATF Warm-Up Exercise. You can create an account, organise work into lists, and add, edit, complete, reopen, reorder and delete tasks. Your data follows you to any device and stays private to your account, which is enforced by the database itself rather than the UI.

| | |
|---|---|
| **Live app** | https://atf-todo.netlify.app |
| **Repository** | https://github.com/FearlessBigJay/ATF-Todo-Warm-Up |
| **Demo video** | [Watch the TaskFlow walkthrough on Google Drive](https://drive.google.com/file/d/1whNncyerEqih9-z3Qd_yW-BGl7BlBb-C/view?usp=drivesdk) (a short tour of the live app: sign-up, lists, tasks and sign-out) |
| **Demo account** | Provided separately with the submission (never committed). |

---

## Features

**Accounts and sessions**
- Email + password sign-up and sign-in with Supabase Auth. Passwords are hashed by Supabase and never stored by the app.
- Sessions persist across refreshes and refresh automatically (PKCE flow).
- Every app route is protected: signed-out visitors are sent to `/login` and returned to the page they asked for after signing in.
- Clear errors for duplicate accounts, wrong credentials, unconfirmed emails, rate limits and network failures.
- Password rules are shown live as you type, with a show/hide toggle on password fields.
- Forgot-password email flow, plus a "change password" option in Settings.
- Sign out from the sidebar, the account menu or Settings.

**Lists**
- Create, rename and delete lists. Names are trimmed and must be 1–60 characters; the database enforces this too.
- Deleting asks for confirmation and states how many tasks will be deleted with the list.
- Each list shows live open/completed counts in the sidebar, on the dashboard and on list cards.

**Tasks**
- Add tasks with Enter. Empty tasks are rejected, text is trimmed, and the input clears immediately so pressing Enter twice can't create a duplicate.
- Edit inline (Enter saves, Esc cancels), complete, reopen and delete tasks.
- Open tasks come first in your own order; completed tasks are struck through, muted and grouped below.
- All / Open / Done filters (stored in the URL) and a "Clear completed" action.
- Optional due dates with *Today*, *Tomorrow* and overdue indicators.
- Drag-and-drop reordering with mouse or keyboard (Space to pick up, arrow keys to move). The order is saved with one RPC call.
- Search across all lists (press `/` to focus the search box).

**Dashboard**
- Personal greeting and today's date.
- List count, open and completed totals, and overall completion %. All numbers come from the database.
- "Up next": open tasks with the soonest due first; recently updated lists with progress bars.

**Experience**
- Desktop sidebar layout; on mobile, a bottom tab bar with a central "new list" button and bottom-sheet dialogs.
- Light, dark and system themes.
- Skeleton loaders, designed empty states, toast feedback and an offline banner.
- Instant optimistic updates that roll back with an error toast if the server rejects the change.
- Expired sessions are detected; the user is signed out with a message.
- Accessibility: semantic landmarks, skip link, visible focus rings, labelled controls, errors linked to their fields with `aria-describedby`, keyboard-only operation, screen-reader announcements for drag-and-drop, reduced-motion support, and colours chosen for AA contrast.

## Tech stack

| Layer | Choice |
|---|---|
| UI | React 19, TypeScript, Vite 8 |
| Styling | Tailwind CSS v4 with CSS-variable design tokens; shadcn/ui-style components on Radix primitives; Lucide icons; Inter Variable (self-hosted) |
| Routing | React Router |
| Server state | TanStack Query (caching, invalidation, optimistic updates with rollback) |
| Forms | React Hook Form + Zod |
| Backend | Supabase Auth, Postgres, Row Level Security, `supabase-js` |
| Drag & drop | dnd-kit (pointer, touch and keyboard sensors) |
| Testing | Vitest, React Testing Library, user-event, jsdom |
| Quality | ESLint (typescript-eslint, react-hooks, jsx-a11y), `tsc` strict mode |
| Hosting | Netlify (static SPA; Vercel config also included) + Supabase |

## Architecture

```
src/
├── App.tsx                 # Providers, route tree (code-split per page)
├── components/
│   ├── ui/                 # Button, Input, Dialog, AlertDialog, DropdownMenu, Checkbox…
│   ├── layout/             # AppShell, Sidebar, Topbar, MobileNav, UserMenu
│   └── route-guards.tsx    # ProtectedRoute / PublicOnlyRoute
├── features/
│   ├── lists/              # list queries & mutations, create/rename/delete dialogs
│   ├── tasks/              # task queries & mutations, TaskItem, TaskComposer, pure utils
│   └── profile/            # profile query & update
├── lib/                    # supabase client, validation schemas, error mapping, dates
├── pages/                  # dashboard, lists, list detail, search, settings, auth pages
├── providers/              # AuthProvider (session state), ThemeProvider
└── test/                   # in-memory Supabase fake + integration tests
supabase/
├── migrations/             # schema, RLS, grants, triggers, view, RPC
└── tests/rls_isolation.sql # database-level isolation test (always rolls back)
scripts/
├── rls-isolation-test.mjs  # end-to-end isolation test against the live API
└── seed-demo.mjs           # seeds the demo account through the API (RLS applies)
```

- **No custom backend.** The browser talks to Supabase with the publishable key. All authorization lives in Postgres (RLS + grants), so there is no server code to get wrong.
- **TanStack Query.** Every task query returns `Task[]` under the `['tasks', …]` key, so an optimistic change updates the list view, dashboard and search results together and can be rolled back from one snapshot.
- **List counts.** These come from a `security_invoker` view (`list_summaries`). While a list is open, its counts are computed from the cached tasks, so they update immediately.

## Database schema

```
auth.users ─┬─< profiles (id PK/FK)          full_name, avatar_url, created_at, updated_at
            ├─< lists     (id PK, user_id FK) name, created_at, updated_at
            └─< tasks     (id PK, user_id FK, list_id)
                          title, is_completed, completed_at, due_date, position, created_at, updated_at
                          FK (list_id, user_id) → lists (id, user_id)  ON DELETE CASCADE
```

- **Constraints:** names and titles must already be trimmed and non-empty (`check (x = btrim(x))`), with length limits of 60 (list), 500 (task) and 100 (name).
- **Indexes:** `lists(user_id, updated_at desc)`, `tasks(list_id, position)`, `tasks(user_id, is_completed)`, and a partial `tasks(user_id, due_date)` index for open, dated tasks.
- **Triggers:**
  - `updated_at` is maintained on every table.
  - A profile row is created automatically on sign-up.
  - New tasks are appended to the end of their list.
  - `completed_at` is set and cleared automatically.
  - The parent list's `updated_at` changes whenever its tasks change, which feeds "recently updated".
- **`list_summaries` view:** each list with its `open_count` and `completed_count` (`security_invoker = true`, so the caller's RLS applies).
- **`reorder_tasks(list_id, ids[])`:** a `SECURITY INVOKER` RPC that checks the caller owns the list.
- **Deletes cascade:** user → lists → tasks.

## Security and Row Level Security

1. **RLS is enabled on every table.** Each policy is limited to the `authenticated` role and checks ownership with `(select auth.uid()) = user_id` (or `= id` for profiles). Update policies have both `USING` and `WITH CHECK`, so a row can't be handed to another user.
2. **The client can never set an owner.** `user_id` defaults to `auth.uid()`, and the API roles have **column-level** insert/update privileges that exclude `user_id` (and `list_id` on update). Sending a forged `user_id` fails with *permission denied*.
3. **Task and list ownership can't drift apart.** A composite foreign key `tasks(list_id, user_id) → lists(id, user_id)` guarantees a task's owner is always its list's owner. The task insert policy also checks list ownership.
4. **Signed-out users get nothing.** `anon` has no privileges on any table, view or function.
5. **Privileged helpers are unreachable.** The sign-up trigger is `SECURITY DEFINER` but lives in a non-exposed `private` schema with `EXECUTE` revoked. Everything callable from the API is `SECURITY INVOKER`. Supabase's security advisor reports **0 issues**.
6. **The frontend is not trusted.** The client never filters by user ID for security; RLS decides which rows exist.
7. **No secrets ship.** Only the URL and publishable key are in the bundle; `.env*` is git-ignored and the service-role key is never used. Raw database errors are mapped to friendly messages. No `dangerouslySetInnerHTML`.
8. **Hosting headers.** `vercel.json` sets a strict Content-Security-Policy (no inline scripts), HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` and `Permissions-Policy`. Vercel serves HTTPS only.

The isolation tests are described under [Testing](#testing).

## Local setup

Prerequisites: Node.js ≥ 20.19 (developed on Node 26) and a Supabase project.

```bash
git clone <repo-url> taskflow && cd taskflow
npm install
cp .env.example .env.local        # then fill in your project's URL and publishable key
```

Apply the schema: open the Supabase SQL editor and run `supabase/migrations/20261221160000_initial_schema.sql`, or use `supabase db push` with the Supabase CLI.

### Environment variables

| Variable | Description |
|---|---|
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key (`sb_publishable_…`) or legacy anon key. Safe in browsers because RLS protects the data. **Never** use the service-role key. |

### Scripts

```bash
npm run dev         # start the dev server at http://localhost:5173
npm run build       # typecheck and build for production into dist/
npm run preview     # serve the production build locally
npm run lint        # ESLint (TypeScript, React Hooks, jsx-a11y)
npm run typecheck   # tsc --build
npm test            # Vitest unit + integration tests
npm run test:rls    # end-to-end isolation test against the live project (see below)
npm run seed:demo   # seed the demo account (needs DEMO_EMAIL / DEMO_PASSWORD)
```

## Testing

| Suite | What it covers |
|---|---|
| `src/lib/*.test.ts`, `src/features/tasks/task-utils.test.ts` | Zod schemas (login, sign-up, password rules, list and task validation), sorting, filtering, counts, reordering, due dates, error mapping (raw DB errors never leak), LIKE escaping. |
| `src/test/auth.test.tsx` | Protected-route redirects for every app route, return-to-original-page after login, session restore on refresh, sign-in validation and invalid credentials, password toggle, sign-up validation, success, duplicate account (both Supabase modes), email-confirmation screen, sign out from the menu and the sidebar. |
| `src/test/lists-and-tasks.test.tsx` | Empty states; list create, trim, empty-name rejection, rename, delete with confirmation, cancel and cascade; sidebar counts; another user's lists hidden and their list id showing "not found"; task create via Enter, trim, empty rejection, no duplicate on repeated Enter, complete/reopen with counts, edit with Esc cancel, delete, All/Open/Done filters, clear completed, rollback on network failure; real dashboard stats; search. |
| `supabase/tests/rls_isolation.sql` | Runs inside Postgres as real `authenticated`/`anon` callers in a transaction that always rolls back. ~35 checks: forged `user_id`, ownership transfer, cross-user read/update/delete by ID, injecting tasks into another user's list, moving tasks across owners, RPC abuse, anon access, constraints, cascade. |
| `scripts/rls-isolation-test.mjs` | The same attacks through the public REST API with two real accounts, exactly as a browser (or an attacker with dev tools) could. |

The component tests use an in-memory Supabase fake (`src/test/fake-supabase.ts`) that scopes rows per user. The real RLS guarantees are proven by the last two suites, which run against Postgres itself.

CI (`.github/workflows/ci.yml`) runs lint, typecheck, tests and the production build on every push and pull request.

## Deployment

### 1. Supabase (production project)

1. Apply `supabase/migrations/*.sql`. It enables RLS on every table.
2. **Authentication → URL Configuration**
   - *Site URL:* `https://atf-todo.netlify.app`
   - *Redirect URLs:* `https://atf-todo.netlify.app/**` and `http://localhost:5173/**`
3. **Authentication → Sign In / Providers → Email:** choose one:
   - **Turn off "Confirm email"** so new users can sign in immediately (recommended for judging), or
   - keep it on **and configure custom SMTP** (Authentication → Emails → SMTP). Supabase's built-in mailer only delivers to your project's team members and is limited to a few emails per hour, so without custom SMTP outside users never receive their link.

### 2. Netlify (live) or Vercel

**Netlify:** import the repo (build settings come from `netlify.toml`) and add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` under Site configuration → Environment variables. `public/_redirects` handles SPA routing and `public/_headers` sets the security headers.

**Vercel:**


1. Push the repo to GitHub, then on vercel.com go to **Add New → Project** and import it. The framework (Vite) is detected from `vercel.json`.
2. Add the environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (Production and Preview).
3. Deploy. `vercel.json` handles SPA rewrites, security headers and long-term caching of hashed assets.

### 3. Verify

Sign up with a fresh email, create lists and tasks, refresh, sign out and back in, and try a second browser. Then run `npm run test:rls`.

## Known limitations

- **Email confirmation and the built-in mailer.** See Deployment step 1.3. With confirmation on and no custom SMTP, only team-member addresses receive confirmation and reset emails.
- **Reordering on phones.** The drag handle appears on screens ≥ 640 px wide; on phones the order is still respected but can't be changed.
- **Single-user data model.** There is no list sharing (deliberately left out because it needs its own authorization model). There is no Google sign-in, because it needs OAuth credentials.
- **No real-time sync between tabs.** Other devices see changes on refocus or refresh (TanStack Query refetches on window focus).
- **Account deletion** is not self-service; it requires the Supabase dashboard.
