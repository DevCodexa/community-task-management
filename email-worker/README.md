# Email Worker

A long-running Node.js worker for both email queues in the Task Manager database.

## Runtime

Use Node.js 24 LTS for local development and production. Both Docker build stages
and the worker CI job use Node.js 24. Node.js 24 receives updates through April
2028; review the [Node.js release schedule](https://nodejs.org/en/about/previous-releases)
before its end of life. Rebuild and redeploy the worker image after changing the
runtime; updating this file does not change an already running deployment. CI
also runs the production Docker image against an isolated, disabled local backend
and verifies that its Node major version is 24. The test sends no real email and does not validate an already deployed
service or its external provider.

## Queues

- email_queue: welcome, task assignment, membership, and birthday messages. Uses BIGINT queue IDs and template_params.
- speaker_email_queue: speaker-related messages. Uses UUID queue IDs and speaker-specific template fields.
- email_send_logs stores the general queue reference in queue_id and the speaker queue reference in speaker_queue_id. Do not coerce UUIDs into the BIGINT field.

The embedded worker runs the speaker processor immediately on startup and then every five minutes. The shared general queue is owned by NotifyFlow; the embedded general processor is disabled unless `GENERAL_QUEUE_ENABLED=true` is explicitly set. Only enable it for a standalone installation after disabling the other general consumer and confirming claim/schema compatibility. When opted in, it invokes idempotent birthday enqueueing using the Europe/Istanbul calendar date and reconciles delivery markers. This is a source configuration change, not a production service change.

## Configuration

Set these environment variables in the worker's secret manager:

- SUPABASE_URL: the Supabase project URL.
- SUPABASE_SERVICE_ROLE_KEY: server-only service-role key. Never expose this key to the browser or commit it to Git.

- `BREVO_API_KEY`: preferred server-only provider key from the worker secret manager. Never put this in browser variables or Git.
- `BREVO_REQUIRE_ENV_KEY`: set to `true` after provisioning the key to refuse the legacy database fallback; defaults to `false` for compatibility.

Sender identity, limits and `enabled` are read from the backend-only `email_settings` table. If `BREVO_API_KEY` is set, the worker does not request the database's `brevo_api_key` row. Without it the worker temporarily falls back to that row unless strict mode is enabled. A missing or empty key makes settings loading fail and prevents sending.

Roll out to an isolated environment first: provision the key in the worker secret manager, deploy this worker, verify with an authorized controlled test, and enable strict mode. Other workers may still read the legacy database key; identify and migrate every consumer before removing or rotating the row. No key or settings are changed by merging this PR.

The service must run as a persistent Node.js process because it uses node-cron. A serverless deployment that suspends the process will not run this in-process schedule reliably; use an always-on worker or a protected scheduled endpoint that invokes the processors.

## Template safety

For locally rendered HTML, template markup must come from a trusted template author. `{{name}}` values are plain text and are HTML-escaped; the subject remains plain text. Dynamic attributes, including links and image URLs, as well as placeholders in scripts, styles, comments, SVG and template elements are rejected. There is no trusted-HTML placeholder. Use fixed, trusted links in the template until context-aware URL support is added.

Brevo-hosted templates (`brevo_template_id`) are rendered by Brevo, not this local renderer. Their parameter escaping and URL handling must be reviewed separately in Brevo before using untrusted values; the local checks do not establish their safety.

## Delivery claims and recovery

The worker claims a pending row atomically before calling Brevo. It includes the
claim UUID as Brevo's idempotency key, marks confirmed sends as sent, and treats
logging as best effort. It never automatically releases a claim: a timeout,
provider error, process crash, or failed queue update can have an unknown outcome.
This intentionally trades automatic retry for duplicate protection. Template
configuration errors detected before claiming still use the bounded retry policy.
Brevo's idempotency window is finite and is not a permanent exactly-once guarantee.

Inspect unresolved claims with a privileged, read-only database session:

```sql
SELECT 'general' AS queue, id::text, delivery_claimed_at
FROM public.email_queue WHERE status = 'pending' AND delivery_claim_token IS NOT NULL
UNION ALL
SELECT 'speaker' AS queue, id::text, delivery_claimed_at
FROM public.speaker_email_queue WHERE status = 'pending' AND delivery_claim_token IS NOT NULL;
```

An operator must compare each result with the worker's logs and Brevo delivery
records before deciding whether it was accepted and how to reconcile it. Do not
automatically reset or delete claimed rows: doing so can duplicate delivery.
The worker reports the queue ID and outcome category without printing provider
message IDs or raw provider errors in console logs. Consult restricted provider
records and the queue when reconciling uncertain deliveries.

**Deployment prerequisite:** apply the accompanying migration before starting this
version. Before enabling this worker, stop or update **every** other consumer and
manual-send route that uses these tables so they honor the same claim protocol.
In particular, OrionTeamMailWorker currently ignores these claims. The migration
prevents the birthday-date cancellation trigger from cancelling claimed jobs;
other queue mutation paths must also be reviewed. Until the other consumers are
updated or disabled, this change does not guarantee cross-service duplicate prevention.
Do not enable simultaneous old and new worker versions against the same queues.

## Local checks

From this directory:

\`\`\`sh
npm ci
npm test
\`\`\`

The automated tests cover template rendering, parameter normalization, and worker startup against a disabled local mock backend. The worker CI job also builds the Docker image. Provider delivery and queue retry behavior still require integration tests. Do not test by sending real email to community members; use a sandbox/test recipient and a controlled queue fixture.

The worker's `src/types_db.ts` contains the relevant definitions generated from
the Task Manager Supabase schema. Regenerate the types and update those
definitions when the database schema changes.
