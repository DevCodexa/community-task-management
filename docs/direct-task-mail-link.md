# Direct task mail links (#131)
Two repositories: deploy this schema and portal first, then enable the matching Notify Flow worker. New task notices only. Existing sent links cannot change retroactively.
The recipient receives a random 256-bit bearer capability in a URL fragment, not an email address. The worker stores only its SHA-256 digest via the service-only claimed-mail RPC. The portal clears the fragment and reads the bound task via a POST RPC without issuing an Auth session. Scope is title, description, deadline, status, points only. No notes, profile, list, mutation or ticket access. Seven-day reusable read-only link (explicit choice for forwarded/reopened mail); unlike an account login it does not consume an OTP or create a session. Reassignment, email change, inactive member, task deletion/archiving revoke access, including reassignment back. Reopening the original email works until expiration; refresh of the scrubbed page does not.
Before enabling delivery check Brevo click tracking is disabled for these transactional links and no third-party scripts capture fragments. Do not log tokens or add them to stored queue/preview payloads. Apply reviewed migration, verify roles, link expiry/revocation and real approved test email, then enable the worker flag. Keep existing profile login separately. No live settings changed.

## Release acceptance checklist
- Confirm the deployed portal and worker commits implement the same capability RPC contract before enabling the worker flag.
- Check the presence and service-only grant of issue_task_mail_link and the public read-only capability RPC; verify the private capability table is not directly readable by either browser role.
- Use an approved synthetic task and recipient to test the link, expiration and revocation; never log the fragment or send a real member test without approval.
- Confirm ordinary authenticated task links still resolve only to the signed-in member's own tasks.
- If capability setup is absent, retain the existing authenticated task-link flow rather than weakening authentication. Do not enable an unverified delivery path.
