# Zentra Work / TTC URL cutover (#126)

Read-only inventory (2026-12-11 Istanbul):
- Management project community-task-management, production alias https://oriontechcommunity.vercel.app/ (verified in Vercel).
- Member portal project orion-community-member-portal, production alias https://orion-community-member-portal.vercel.app/ (verified in Vercel).
- Shared Supabase private.portal_mail_config.origin currently https://orion-community-member-portal.vercel.app/ (read-only query).
- Notify Flow worker uses https://notify-flow-mail-worker.onrender.com/; no rename required.
- Proposed free Vercel aliases: zentra-work.vercel.app and ttc-task-portal.vercel.app; availability is NOT established, no domain reserved or purchased.

## Coordinated cutover
1. Obtain explicit owner selection and check alias availability in the existing projects. No additional paid project or custom domain needed. Keep both old aliases attached.
2. Confirm both projects build from the intended Zentra fork/main and correct root directories. Set the exact canonical member portal HTTPS origin in VITE_MEMBER_PORTAL_URL in both apps; set the new allowed Auth Site URL and exact callback paths in Supabase. Retain old callbacks while legacy links remain valid. Verify management login flows before changing Site URL.
3. Deploy both apps, verify both aliases, old links, /auth/confirm, /task/view, existing tickets, and real A/B role separation. Update approved private.portal_mail_config origin through a reviewed change; do not rewrite historical email links or reset queue claims. Existing claim code rebuilds pending notice parameters from the configured origin.
4. Verify mail worker dashboard links, CORS dependencies and rendered CTA in approved test messages. If #131 is enabled, test the URL fragment survives redirect and Brevo click tracking is off. Never paste the secret into logs. Existing email links on the old origin must still work; do not remove old aliases while emails remain in use.
5. Only after production smoke passes, decide whether old aliases remain as serving aliases or path/query/fragment-preserving redirects. Redirecting /auth/confirm before validation can break old authentication links. No automatic removal.
6. Rollback: keep previous production deployments and aliases, restore previous environment/Auth configuration and private.portal_mail_config.origin. Do not resend mail or roll back shared DB blindly.

## Local preflight
Run `node scripts/check-portal-cutover.mjs <management-origin> <portal-origin> <mail-origin>` with the selected public HTTPS origins. This checks syntax/distinctness and prints required paths only. It does not claim domain availability or test actual authentication; use the release checklist above.

Status: inventory and runbook ready; owner has not chosen new aliases. No deployment, environment, DNS, Supabase configuration or queue changes made.
