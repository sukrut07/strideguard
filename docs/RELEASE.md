# Vercel release checks

Use the repository root and vercel.json with both services. Set STRIDEGUARD_ENV to production, disable both demo flags, keep NEXT_PUBLIC_API empty (or `/api`) for `/api`, and match `WEB_ORIGIN`, `NEXT_PUBLIC_SITE_URL`, and allowed Supabase Auth URLs to each deployed origin (`https://strideguard.vercel.app` and `https://strideguard-gewx.vercel.app`). BACKEND_URL comes from the service binding. Keep service-role, media and OAuth secrets server-side. Redeploy after public variable changes.

Allow the exact /login, /workspace and /reset URLs for each active deployment origin in Supabase Auth. Use the Supabase provider callback in Google Cloud, then enable Google in Supabase with its client ID and secret. Verify with a test account. Clinical access requires separate administrator approval.

Apply schema migrations in order (`001`–`005`). Schema 003 supports profile intake through a versioned history field when PostgREST explicitly reports a missing profile column. Prefer 004 for native JSON profiles and immutable visit setup. Existing encoded histories remain readable via the API. Do not publish the multi-role workspace before 004 and 005 are installed and tested. Confirm approved clinician rows before the restrictive read policies in 005.

Check /api/health, /api/ready (which reports `schema: "complete"` once `004` and `005` are installed, or `"migration_required"` when missing), anonymous denial on /api/patients, canonical URLs, Google handoff and a synthetic approved patient journey after each release. Readiness alone does not replace full schema verification. Do not log patient content. Revert the Vercel alias to the last verified deployment on a regression.

## Live report release

The live-1 snapshot uses existing assessment JSON fields. No additional schema migration is required beyond 001–005. Inspect PostgREST schema metadata for patients.profile, assessments.guided_key, diagnosis, follow_up, revisions, workspace_roles, movement_logs, report_grants and camera_links. Missing items block promotion of the multi-role build. A successful health response does not establish that these fields exist. Never apply access-policy changes from an application request.

Use a disposable staging project and a fictional approved account to test registration, live intake, a restricted plan, an unscored attempt, saving, history, PDF output and consent withdrawal. Confirm anonymous and non-clinician POST requests to /api/live-reports return 401 and 403 respectively. Confirm a second clinician cannot read the original account’s report.
