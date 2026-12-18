# NotifyFlow queue metadata rollout

- Apply `20261218220000_mail_queue_metadata.sql` only after merging/reviewing this PR. Existing historical rows stay untouched. For pending zero-attempt legacy jobs the current eligible time may be shown; previously attempted records with unknown initial plan display an em dash.
- New metadata records the first eligibility time (not a guaranteed cron execution time); retry timing stays separate.
- Keep the legacy superseded error string and existing atomic claim/reenqueue logic; cancellation_reason captures observable state at the transition, never reconstructs old history.
- Merge NotifyFlow UI/API companion after schema is available. Verify migration using column/trigger catalog and synthetic fixture tests, then manually publish worker. Do not replay failed mail.
- Release prerequisite: old live portal_mail_message/claim/sync functions still omit the overdue template; 20261210155000_task_deadline_notices.sql is a separate rollout requiring worker paused and review of overdue queue. Do not run blindly.
