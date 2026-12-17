# Zentra — December 18 release handoff

The source backlog is closed on merge by the user's convention. This checklist is a release operation record, not proof of production acceptance. Do not confuse source completion with deployment.

## Read-only production check (18 December, Istanbul)
Target Supabase project `vbokappwelyrvoxnkigp` responded successfully. Profile and member identity functions and useful_links exist. All eight checked event and settings columns are absent; task_mail_links, consume_task_mail_link, cancel_own_event_ticket, notify_task_contributor_insert and speakers_member_submit_neutral policy are absent. These are concrete schema gaps, not merely different migration timestamps. No production changes were made.

## Before publishing
- [ ] Merge reviewed source PRs; record exact fork SHA; transfer to DevCodexa management repository through user-approved process.
- [ ] Compare live definitions and history for all pending migrations; do not blindly replay. Check deadline notices, scoped links, storage, single-use guard and member presence prerequisites; then Dec 17 capacity, cancellation, speaker, contributor, public consent migrations; then Dec 18 account guard, menu order and idea workspaces. Apply approved missing migrations in order, not by matching timestamps alone.
- [ ] Run `supabase/audits/december_release_catalog.sql` with operator privileges, all rows true after intended rollout. Presence alone does not prove semantics; run existing private community and mail worker gates and isolated regression suite too.
- [ ] Publish independent management and member apps, record actual deployed SHA and aliases; verify Auth callback/allowlist, origin isolation, no token logging and rollback plan.
- [ ] Run `scripts/check-portal-release.mjs`; verify real Admin, Super Admin, two normal accounts, outsider and anon; test profile editing, own-task links, task completion, notes, scores, settings, useful-link CRUD, idea submissions/reviews, event registration and QR/cancel.
- [ ] NotifyFlow is authoritative general queue owner; verify actual Render version, single scheduler, operator access, claims, dedupe, controlled recipient, scoped task link flag and provider fragment. Do not dispatch existing pending messages as a test.
- [ ] Record evidence, observed new defects as independent issues, and release date. Do not mark unchecked boxes as passed.

The historical #86 issue is retired as a source tracker; this checklist retains all release blockers. #4 and #26 historical implementation records are linked, not evidence of live execution. #408 records inconclusive historical area loss separately. No Auth changes, production migration, deployment or mail send in this PR.
