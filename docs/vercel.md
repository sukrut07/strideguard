# Vercel Services

Import the repository root with the project framework left on auto-detect.
Use the root vercel.json. Next.js serves the public site and forwards /api/*
to the internal FastAPI app, dropping the /api prefix. The proxy exposes API
routes to browsers, so FastAPI must still enforce authentication.

Set NEXT_PUBLIC_SITE_URL and WEB_ORIGIN to the deployed origin. Configure
NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY for the browser,
and SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for the backend. Keep the
service key private. Leave NEXT_PUBLIC_API unset or use /api. Vercel supplies
BACKEND_URL at runtime. Never set it manually.

Run vercel dev from the linked repository root. Check /documentation, then
request /api/patients without credentials. Expect 401 with hosted storage
configured. A 503 indicates missing storage settings or a missing binding.
Run node web/tests/vercel-proxy.mjs to check routing without a project link.

The web build and the first backend pose analysis need access to Google
Cloud Storage for the pinned model. Local Ollama and offline ML scripts are
outside this deployment. Check function bundle size, upload limits and
background job completion on a preview before processing recordings.

## Python bundle

Vercel uses the Python 3.12 project and uv.lock in backend. Run
`cd backend && uv sync --frozen` to reproduce the API environment.
The locked metadata substitutes headless OpenCV for MediaPipe's desktop
contrib package. Keep Matplotlib because MediaPipe imports its drawing
utilities at startup. The separate requirements-dev.txt is for local tests
and Docker. It includes SciPy as the reference for signal parity tests.
Check the Linux bundle size again whenever upgrading native dependencies.
