# StrideGuard contributor map

Read [guided workflows](docs/guided/README.md), [clinical limitations](docs/CLINICAL-LIMITATIONS.md) and web/AGENTS.md before editing. Keep camera inference and experimental models separate from clinical decisions.

- Web entry points live under web/src/app. Workspace account.tsx and clinic.tsx handle Supabase sessions and navigation. The role portal, plan review and reports are in workspace/guided.tsx. Studio and peer connections live in studio.tsx and pair.tsx. Keep one MediaPipe monitor in detector.ts.
- FastAPI identity and clinician gates are separate. New roles need a server policy, scoped queries, database migration and denied-access tests. Do not trust editable user metadata. Preserve local loopback checks.
- For a new movement, update backend/guided.py, the studio library and live/engine.ts. Test both sides, missing landmarks, incorrect cycles, interruptions and time gaps. Add manual alternatives and keep unsupported movements illustration-only.
- Version protocol changes. Do not recalculate a signed record using changed patient demographics. Preserve independent timing and clinician review in backend/mobility.py.
- Model updates require licensed data, disjoint participant and recording splits, subgroup evaluation and model-card changes. Never infer demographic labels. Avoid editing generated vision assets, build directories or model artifacts by hand.
- See docs/guided/README.md for installation, testing, migration and deployment instructions. Use fictional data. Exclude secrets, captures, pairing tokens and patient records from repository changes.

- Check docs/RELEASE.md before deployment. Verify the target schema using metadata only.
