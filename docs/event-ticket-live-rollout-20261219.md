# #518: live event and ticket rollout

The source PRs were merged but production has not received the required schema. Recheck live definitions and migration history, not just repository timestamps. Do not replay already applied migrations with different timestamps.

## Ordered production prerequisites (only when absent)

1. 20261217210100_owner_ticket_cancellation.sql
2. 20261217210400_public_event_content_and_consent.sql (check published summary/location constraints before backfill)
3. 20261218214000_auto_event_registration_page.sql
4. 20261218214200_event_checkin_rows.sql
5. 20261218223100_event_publication_and_delete.sql (depends on 2/3)
6. 20261218223200_personal_ticket_visibility.sql
7. 20261219005100_admin_event_record_management.sql (depends on 5/6, verify email_queue columns and enum)
8. 20261219005200_event_consent_admin_rpc.sql (depends on 2)
9. 20261219010000_personal_ticket_hide_requires_inactive.sql (depends on 6)

No real event, ticket, attendee or mail is deleted by migration installation. Guest signup/mail enablement (#487) is separately gated; do not install guest receipt workflow as a side effect of this repair. Actual consent text/URL must be entered by an authorized admin; do not invent it.

Verify all public RPC signatures, authenticated grants, anon denials, owner-only visibility and administrator role restrictions. Test expired ticket hide, active ticket cancel (then hide), checked-in past ticket hide, foreign ticket denied, admin removal with unrelated events unchanged and no real email sent. Existing records are retained for personal ticket hide; only explicitly confirmed admin removal deletes associated records. Verify production user operations after deployment. Do not close #518 merely because a PR was merged.
