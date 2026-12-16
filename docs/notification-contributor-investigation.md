# Notification production investigation — 2026-12-17

Read-only hosted inspection found `private.task_contributors` with task_id/member_id and no INSERT notification trigger. The existing task-assignment trigger and the service-only reminder staging RPC are present. The assignment enum is separate from new-task announcements. Actual live assignment/recipient verification remains necessary.

Both email_queue and email_send_logs returned zero rows in the Istanbul-time window 2026-11-12 20:56–20:59. The original observed 20:57 cancellation cannot be attributed to completion, reassignment or deadline changes on that evidence. Do not invent a cause; check retained exports or backups if available.

This proposal adds a recipient-scoped contributor notice and does not send mail, change queue processing, or replay historical notifications. The regression fixture uses synthetic identities; production schema rollout and end-to-end tests remain separate.
