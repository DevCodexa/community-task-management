# Area disappearance investigation (#332)

Read-only hosted database inspection on 2026-12-16 (Task Manager project): `org_areas` has 8 records, all 8 with `deleted_at IS NULL`; none currently has `area_leader_id IS NULL`. The live `org_areas_area_leader_id_fkey` references members with `ON DELETE SET NULL`; the department foreign key references org_departments with `ON DELETE CASCADE`. Deleting an area itself cascades to area members and projects. The current area list uses a left/optional leader embedding rather than an inner join. No database data was changed.

The area edit form nevertheless required a leader, preventing edits to an existing leaderless area. The related code change permits an existing area to remain unassigned; creating a new area retains the existing leader requirement. Null leaders are not included in membership insert payloads.

These observations do not establish whether older records were hard-deleted or which action caused the reported loss. Compare verified backups/audit history and run the member-delete and membership-removal regression against isolated fixtures before closing. Do not invent or restore records without approval.

## 2026-12-18 — source isolation
A department switch could previously allow an earlier asynchronous list result to replace the newly selected department's areas. The list now invalidates stale requests, clears previous department state, and updates the name and areas together. This corrects a reproducible display race, not evidence of historical deletion. The unresolved backup/audit investigation is separately tracked in #408; no records were restored or deleted.
