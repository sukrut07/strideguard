# Vercel release checks

Use the repository root and vercel.json with both services. Set STRIDEGUARD_ENV to production, disable both demo flags, keep NEXT_PUBLIC_API empty for /api, and use https://strideguard-gewx.vercel.app for WEB_ORIGIN, NEXT_PUBLIC_SITE_URL and Supabase Site URL. BACKEND_URL comes from the service binding. Keep service-role, media and OAuth secrets server-side. Redeploy after public variable changes.

Allow the exact /login, /workspace and /reset URLs on that origin in Supabase Auth. Use the Supabase provider callback in Google Cloud, then enable Google in Supabase with its client ID and secret. Verify with a test account. Clinical access requires separate administrator approval.

Apply schema migrations in order. Schema 003 supports profile intake through a versioned history field when PostgREST explicitly reports a missing profile column. Prefer 004 for native JSON profiles and immutable visit setup. Existing encoded histories remain readable via the API. Do not publish the multi-role workspace before 004 and 005 are installed and tested. Confirm approved clinician rows before the restrictive read policies in 005.

Check /api/health, /api/ready, anonymous denial on /api/patients, canonical URLs, Google handoff and a synthetic approved patient journey after each release. Readiness alone does not verify schema versions. Do not log patient content. Revert the Vercel alias to the last verified deployment on a regression.
