# December schema release
The six previously missing production migrations were applied through the Supabase migration API. Do not replay them by timestamp alone: hosted migration history uses different generated versions.
Before deploying direct completion, comments or profile editing, compare live function definitions and schema against:
- 20261215000100_direct_member_completion.sql
- 20261215000200_task_comments.sql
- 20261215000300_self_profile_edit.sql
Apply only missing reviewed migrations in order. Keep existing mail links unchanged.
Verify active and archive counts, owner/admin RPC authorization, anonymous denial, optional HTTPS delivery and comment retention through archive/restore. Use synthetic records with rollback; never expose personal data in logs.
Record management and portal deployment commits and the shared Supabase project reference. Run both builds and portal tests before promotion. Do not mark hosted behavior verified solely from source code.

## Read-only catalog verification
Run against the intended shared project using an authorized SQL operator. Compare the output to the migration files; object presence alone does not prove behavior.
```sql
select table_name,column_name,column_default
from information_schema.columns
where table_schema='public' and table_name in ('tasks','archived_tasks')
  and column_name in ('task_kind','task_priority','requires_delivery_link','delivery_url')
order by 1,2;
select p.proname,has_function_privilege('authenticated',p.oid,'EXECUTE') as member_execute,
       has_function_privilege('anon',p.oid,'EXECUTE') as anonymous_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('transition_own_task','get_task_comments','add_task_comment','update_own_profile','set_own_preset_avatar','get_task_contributors')
order by 1;
select c.relname,c.relrowsecurity,has_table_privilege('anon',c.oid,'SELECT') as anonymous_read,
       has_table_privilege('authenticated',c.oid,'SELECT') as member_direct_read
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='private' and c.relname in ('task_comments','task_contributors','task_completion_actors');
```
Expect eight columns, each listed RPC present with member_execute=true and anonymous_execute=false, and private tables with RLS=true and both read flags=false. Investigate missing rows as well as false checks. No row contents are returned.
