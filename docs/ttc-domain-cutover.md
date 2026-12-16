# TTC domain cutover (#126)

Verified Vercel projects from the linked account on 2026-12-16:

| Application | Vercel project | TTC alias | Legacy alias |
|---|---|---|---|
| Management | community-task-management | https://ttc-community-management.vercel.app | https://oriontechcommunity.vercel.app |
| Member portal | orion-community-member-portal | https://ttc-task-portal.vercel.app | https://orion-community-member-portal.vercel.app |

The management production build is sourced from DevCodexa/community-task-management; the portal production build is sourced from codelovingcat/zentra-work-management. Preserve the explicit transfer and release workflow. Do not disconnect Git, remove legacy aliases, or auto-promote a deployment as part of this change.

## Release gates
- Verify both current domain assignments and exact deployed SHA; a READY build is not proof of production alias assignment.
- Verify VITE_MEMBER_PORTAL_URL in both apps and TASK_DIRECT_LINK_ENABLED / portal link origin in the worker without printing credentials. Do not enable the worker flag before scoped-link SQL is deployed and tested.
- Review hosted Supabase Site URL, exact callback allowlist, email templates and any recovery/invite flows. Retain only necessary verified redirects. Never copy bearer credentials between origins.
- Check API CORS and worker dashboard origin allowlists; validate origin restrictions, no wildcard credentialed CORS.
- Run login, expired link, task selector, scoped task link, registration, ticket and sign-out smoke tests from both application origins with authorized test accounts; test existing legacy links. Do not forward fragments containing credentials in generic redirects.
- Verify automatic production domain assignment is disabled where intended; stage the reviewed release, test it, then manually promote it. Keep previous deployment and old aliases for rollback.

## Rollback
Do not remove old aliases until the transition is verified. If the staged release fails, retain the previous production assignment and restore only reviewed configuration changes. Recheck both origins and email-link behavior before retrying.

This PR records the observed aliases and the plan only. Hosted Auth settings, environment values, worker CORS and signed-in tests have not been verified. No domain, environment, database or production changes are made by this PR. Keep #126 open until verification is complete.
