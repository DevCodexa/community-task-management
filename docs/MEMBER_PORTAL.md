# Separate member application

Historical source tracking: #87. Active release acceptance: #86 and #4. Source lives in `apps/member-portal`; management remains at root.
They share one Supabase project. Build outputs, entry points and deployments are
independent. Portal source never imports the admin layout, roster or task editors.

## Local setup and builds

Install once at repository root with `npm ci` (one existing lockfile). The child
package is a separate app with scripts, not a separately installed dependency tree.
Set browser-safe `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in root `.env.local`.
Use `VITE_MEMBER_PORTAL_URL=http://localhost:5174` for management development.

- Management: `npm run dev`, `npm run build` (root `dist`).
- Portal: `npm run dev:portal` (port 5174), `npm run build:portal`
  (`apps/member-portal/dist`).
- Checks: `npm run typecheck`, `npm run typecheck:portal`, `npm run lint`,
  `npm run test:portal`.

The portal can also run its scripts via `npm --prefix apps/member-portal run dev`
after the root install. No provider or service-role key belongs in either client.

## Separate deployment

Use a second hosting project against the same repository. Build from repository
root with `npm ci` and `npm run build:portal`; publish `apps/member-portal/dist`.
Apply the SPA rewrite and response headers in `apps/member-portal/vercel.json`
to that hosting project (or equivalent host configuration). Do not accidentally
reuse the management output directory/configuration. Direct URLs must serve the
portal's HTML. This PR does not create or switch hosting projects.

Set management `VITE_MEMBER_PORTAL_URL` to the portal's HTTPS origin, with no
credentials/query/fragment/subpath. `/profile` leaves the management app; missing,
invalid or same-origin configuration shows a clear unavailable message. Retired
`/profile/:token` links remain retired. Tokens are never copied into a URL.

Existing password accounts can sign in now. Session storage is origin-scoped:
a different portal origin needs its own login; clicking Profile is one navigation,
not cross-origin SSO. Mail links/PKCE/expiry and validated return destinations
remain #82. There is no public signup form in this first release.

## Database and release prerequisites

The profile uses only the no-argument `get_my_profile()` RPC. That resolves member
identity in PostgreSQL; caller-supplied member IDs/emails never select a profile.
The app clears data across account changes. Null RPC result means unregistered;
RPC/network failure offers retry. Missing client configuration renders a friendly
error instead of a blank page.

Read-only inspection on 2026-11-13 found the live Task Manager project healthy but
`get_my_profile()` absent. The existing migration
`20261111172605_authenticated_self_profile.sql` must be reviewed and deployed with
its prerequisites; merging frontend changes cannot create it. Do not add an
anonymous table fallback to hide this failure.

Do not invite new users or expose attendee registration until #76 (task writes),
#79 (identity/read/score isolation), and #86 (real role tests and rollout) are done.
The legacy shared member/task read policies are not a private-score contract.
No production migration, registration or mail delivery is performed here.

## Remaining work

#78 dashboard/deadline display; #79 privacy; #80 real completion timestamp and
score/resource-link contracts; #81 private notes; #82 personal link entry;
#83 external registration; #84 QR tickets; #85 reminder producer; #86 rollout.
The initial internal welcome excludes the panel link; task emails include it.
External attendee registration confirmation includes panel/ticket entry.

## Task dashboard (issue #78)

The portal shows profile/contact data and separate active/completed task tables,
search, eight-row pagination, self-profile-scoped `?task=<id>` detail links,
counts and a labelled chart. URL identifiers never cause a different member's
record to be fetched. No edit/delete/complete task actions exist in this app.

Deadline thresholds are rolling durations: yellow at <=72 hours, orange at <=24
hours, overdue red after the exact deadline. Display uses Europe/Istanbul. Backlog
is active too. Completed/done are terminal; green/red timing requires actual
`completed_at`. Missing dates are labelled unknown, never guessed from updated_at.
The current RPC does not supply completed_at, so historic completion timing stays
unknown until #80. Current lists come from tasks, not archived_tasks; archive
history remains part of #80. Scores, external resource URLs and notes are not
implemented by this dashboard PR. Warning pulse has an explicit off switch and
respects prefers-reduced-motion. The clock updates once a minute; Refresh fetches
a fresh profile. This is not a realtime subscription or reminder sender.

Tests use synthetic data and component rendering. Browser smoke was attempted,
but local Chromium failed creating its process-singleton socket with Operation
not permitted. Real browser/mobile/keyboard verification remains a release gate
in #86; no visual QA or live Auth/SQL success is claimed by these fixtures.

## December 18 source handoff

The implementation umbrella #87 is retired on merge; it is not another feature backlog. The later approved controlled member task delivery/completion and profile editing supersede the historical read-only source descriptions above. Direct unauthorized mutations remain denied. Active hosted acceptance is consolidated in #86 (both deployments, migrations, signed-in role isolation, real task links, external QR/tickets, NotifyFlow ownership and delivery), with #4 covering production CRUD and #408 covering historical missing-area investigation. New independently reproduced problems receive their own bug issue.

After a reviewed release, run the credential-free route gate from the repository root with Node.js 20+:

```sh
MANAGEMENT_SMOKE_ORIGIN=https://your-management.example \\
PORTAL_SMOKE_ORIGIN=https://your-portal.example \\
MAIL_SMOKE_ORIGIN=https://your-mail.example \\
node scripts/check-portal-release.mjs
````

It checks management and portal HTML identities, portal deep routes and no-referrer headers. It never submits a form, sends mail, authenticates, or proves DB readiness. The mail origin is validated for separation but not requested. Run `node --test tests/portal-release-smoke.test.mjs` for isolated tests. Record real session/CRUD/provider evidence under #86/#4, not as an inference from passing this route test.
