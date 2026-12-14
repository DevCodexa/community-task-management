# December schema release
The six previously missing production migrations were applied through the Supabase migration API. Do not replay them by timestamp alone: hosted migration history uses different generated versions.
Before deploying direct completion, comments or profile editing, compare live function definitions and schema against:
- 20261215000100_direct_member_completion.sql
- 20261215000200_task_comments.sql
- 20261215000300_self_profile_edit.sql
Apply only missing reviewed migrations in order. Keep existing mail links unchanged.
Verify active and archive counts, owner/admin RPC authorization, anonymous denial, optional HTTPS delivery and comment retention through archive/restore. Use synthetic records with rollback; never expose personal data in logs.
Record management and portal deployment commits and the shared Supabase project reference. Run both builds and portal tests before promotion. Do not mark hosted behavior verified solely from source code.
