# Portal notification producer candidate (#85)

This is a **non-delivering review candidate**, intentionally outside the versioned
migration chain. Existing task assignment triggers already enqueue mail without a
portal link. Applying this candidate is not a cutover: it stages a separate,
private outbox, never writes to email_queue, and has no automatic schedule or
worker. No live SQL, SMTP, cron or worker changes are authorized by this PR.

The service-only configuration accepts an exact HTTPS DNS origin with trailing
slash (no credentials, path, query or fragment). No default origin is seeded.
Task links select a UUID, never an authentication token. No welcome or external
attendee email is modified. Assignment intents are staged on creation, reassignment,
deadline changes or reopening; changes invalidate prior intents. Existing tasks
are not retroactively assigned. Reminder staging uses 09:00 Europe/Istanbul on
the calendar day before the deadline and catches up until the actual deadline.
Repeated staging uses one key per kind/task/assignee/deadline. Cancelled keys can
be reactivated if the same assignment returns; the candidate does not track
delivery and must not be consumed as if it did.

Run npm run test:portal after npm ci. The new isolated SQL tests execute the
proposal in PGlite. No real recipient or provider is used.

Before #85/#26 can close: agree with the existing worker on an atomic claim/
delivery/cancellation protocol, revalidate task/member state (including address,
active status, title and deadline) at handoff, preserve delivered keys and
cancel expired reminders, configure the real portal origin and templates,
replace the legacy task assignment trigger atomically to avoid double sends,
verify hosted schema/role privileges and concurrency, and enable an authenticated
scheduler. Do not grant anon access or automatically activate this proposal.

## Task Manager revalidation

Service-only `refresh_portal_task_notices(p_now)` now refreshes active staged
intents from current task/member/config values. It preserves the original
idempotency key and due time, cancels missing/inactive recipients, stale
assignments, deleted/completed tasks and expired reminders, and fails closed
when the portal origin is absent. It returns counts only. No cancelled intent
is reactivated by refresh. Locks protect the snapshot within the transaction;
a future atomic queue handoff must repeat these checks in that same transaction,
not treat a previous refresh as authorization to send. This proposal remains
non-delivering, outside the deployment chain, and does not change worker code.
