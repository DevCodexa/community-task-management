# Portal mail delivery

Task Manager owns the database migration `20261209115243_portal_mail_queue.sql`.
OrionTeamMailWorker reads `public.email_queue`. It uses the service-role-only
`claim_portal_mail` RPC for the three portal templates and its existing claim
path for every other job. The old SQL under `supabase/proposals` is a test
prototype. Deploy only the versioned migration.

## Release order

1. Apply the versioned migration with the worker paused. The private config starts empty, so task assignment continues to use the original template. Existing queue rows, templates and send logs retain their current values.
2. Deploy the coordinated worker release with scheduling disabled. Verify the portal URL opens the independently deployed member application and confirm its Auth callback configuration.
3. Set the single `private.portal_mail_config.origin` to the exact HTTPS portal origin with its trailing slash. Configure `VITE_MEMBER_PORTAL_URL` for both frontends. The first config row schedules reminders for already open tasks, without resending assignments, tickets or welcome messages.
4. Review old pending jobs separately. Enable the one general queue consumer only for the intended recipients. Queue IDs and claims are available to approved operators through the mail dashboard.

## Delivery behavior

| Event | Queue template | Timing |
| --- | --- | --- |
| Task assigned, reassigned, reopened or deadline changed | portal_task_assigned | Immediately eligible |
| Open task with a deadline | portal_task_reminder | 09:00 Europe/Istanbul on the previous calendar day |
| Verified event registration creates a ticket | portal_ticket_confirmed | Immediately eligible |

The worker catches up on a missed reminder until the deadline. A service claim
rechecks the current assignee, active member, address, task state, deadline,
portal origin or event/ticket eligibility before returning a deliverable row.
Changing a task supersedes its obsolete unclaimed notices. Already claimed or
delivered jobs retain their identity. A provider request already in flight cannot
be recalled. Revoked or cancelled tickets cannot be claimed for a new send.
Every link contains only the task or ticket ID. The ticket QR reference, login
tokens and personal notes stay out of email. Internal welcome mail is unchanged.

Run `npm run test:portal` and `node --test tests/mail-producer-contract.test.mjs`
against a disposable database. Coordinates and credentials for the live database
are unnecessary for these tests.

Management users with the server-assigned mail role `admin` or `operator` can open **E-posta paneli** from their profile menu. Configure `VITE_MAIL_DASHBOARD_URL` to the standalone HTTPS mail origin. The link opens a separate sign-in and carries no session, token or recipient information. API authorization remains in the worker. This setting is independent of the member portal origin embedded in notices.
