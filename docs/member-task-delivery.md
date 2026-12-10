# Member task delivery (#124)
Migration: `20261210210000_member_task_delivery.sql`. Source-only, not applied to production.
- Existing task statuses are unchanged. Backlog → started; started/in_progress → completed; final done and archive remain admin actions.
- Admin may mark tasks that require a delivery URL. Legacy tasks default false, so historical work is not blocked. Resource link and submission link remain separate.
- Verified active member mapping and task ownership are checked under locks, inside a narrow private function and public invoker RPC; direct table writes are still admin-only. URL validation and completion/points triggers remain authoritative.
- Management Kanban quietly reloads on visible-window focus and every 60 seconds. No tasks Realtime publication is enabled; its DELETE events could expose identifiers. Database status changes are atomic, UI sync is eventual.
- The old schema remains usable after app deployment: the portal hides transition controls without capability metadata, management probes the columns before enabling the requirement setting, and archive reads work with either schema. Reopened/reassigned tasks clear stale submission URLs.
- Apply reviewed migration only after dependency/deadline migrations and backlog review. Test real member A/B, admin, anonymous, inactive member, concurrent starts, duplicate completion, archive and both UIs before enabling. #86 release gate stays open.
- Rollback app first if needed; keep submitted links and schema until safe migration reviewed, never drop evidence blindly.
