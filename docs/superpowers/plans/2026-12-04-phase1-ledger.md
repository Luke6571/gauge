# SDD ledger — plan: /Users/mac/claude/Web of Knowledge/docs/superpowers/plans/2026-12-04-phase1-skeleton.md
Pre-flight: T3 requireOwner → consumed by T4/T5/T7 (same signature) OK; T4 deleteObject(bucket,key) → T5 OK; T4 presign/complete endpoints → T6 image upload, T7 FileUpload OK; T5 saveNote(sb,id,content,plainText) → T6 via server action OK.
Ruling: scaffold create-next-app in job tmp dir and copy in — folder name "Web of Knowledge" is not a valid npm name and dir is non-empty — cost if wrong: none.
Task 1: complete (commits 333e6f2..43baa4a, tests: npm test →    Duration  212ms (import 78%, transform 9%, tests 9%, worker 5%))
Task 2: Ruling: link_types has no owner_id (global seed, read-only to authenticated) — plan's "every row has owner_id" would make seeds invisible — cost if wrong: small migration later.
Task 2: Ruling: Step 5 (supabase db push) deferred to a guided setup with the user — needs their cloud account/project ref — cost if wrong: none, migration is ready.
Task 2: complete (commits 43baa4a..93c15c8, tests: npm test →    Duration  6.12s (tests 98%, import 1%, transform 1%))
Task 3: Ruling: src/middleware.ts → src/proxy.ts — Next 16.5 renamed middleware to proxy — cost if wrong: none.
Task 3: Ruling: cacheComponents is on in Next 16.5; any page reading searchParams/cookies/DB must put that work inside <Suspense> — applies to Task 7 pages — cost if wrong: build fails (caught by build).
Task 3: Ruling: proxy returns 401 JSON for /api/* (not a redirect) and lets /api/mcp through for its own bearer auth (Phase 3) — cost if wrong: MCP route must check its token itself (it will).
Task 3: complete (commits 93c15c8..41993c8, tests: npm test →    Duration  6.16s (tests 98%, import 1%, transform 1%))
Task 4: Ruling: test used r2=9.48 GB (plan said 9.4) — 9.4+0.05 GB still fits under 9.5 so the plan's case could not overflow — cost if wrong: none.
Task 4: Ruling: added complete-route tests (key must be under owner prefix; object must exist with declared size) — security gap not covered by plan — cost if wrong: none.
Task 4: Ruling: Supabase-bucket ops use a service-role client after requireOwner(); small images also skip Supabase if its 1 GB would be exceeded — cost if wrong: small.
Task 4: Ruling: Step 7 (create R2/B2/Supabase buckets + CORS, curl upload) deferred to guided cloud setup with user — cost if wrong: none.
Task 4: complete (commits 41993c8..7147761, tests: npm test →    Duration  6.07s (tests 93%, import 5%, transform 1%))
Task 5: Ruling: added src/lib/files.ts purgeFiles() shared by deleteNode/deleteNote, and node deletion also purges files attached to its notes (notes cascade, so their files would orphan) — cost if wrong: none.
Task 5: complete (commits 7147761..eb182d1, tests: npm test →    Duration  6.30s (tests 92%, import 6%, transform 1%))
Task 6: Ruling: math is inserted via slash menu (/equation, /inline math) and edited by clicking, not auto-converted from typed $…$ — BlockNote 0.57 has no built-in input rule for custom inline content; functional first — cost if wrong: small UX follow-up (add input rule in design pass).
Task 6: Ruling: added src/lib/upload-client.ts (presign → PUT with progress → complete) with tests, shared by editor images and Task 7 FileUpload — cost if wrong: none.
Task 6: complete (commits eb182d1..24ca6de, tests: npm test →    Duration  6.53s (tests 70%, environment 14%, import 11%, transform 5%, worker 1%))
Task 7: Ruling: callback also accepts ?token_hash=&type= (verifyOtp), with tests — lets the E2E sign in via an admin-generated link and matches Supabase SSR email templates — cost if wrong: none.
Task 7: Ruling: E2E (e2e/phase1.spec.ts) written and listed but NOT run; Steps 2/4 (run), 6 (deploy) pending the user's cloud accounts — cannot run without Supabase/R2/B2 credentials — cost if wrong: UI bugs surface at first real run; unit+schema suites and next build are green.
Task 7: Ruling: dark-mode CSS from the scaffold removed (light only) — clashed with light editor theme; design pass later — cost if wrong: none.
Task 7: complete (commits 24ca6de..74f9ce3, tests: npm test →              at least ~522ms faster with isolate: false — reuses workers across files instead of one per file)
Final review: opus reviewer (fable unavailable — needs paid credits)
Final: fixed presigned PUT carried empty-body CRC32 checksum (R2 would reject uploads) — presign.test.ts RED→GREEN, suite 74/74
Final: fixed orphaned objects when /complete fails (size mismatch or insert error now deletes the object) — complete/route.test.ts RED→GREEN, suite 74/74
Final: fixed images removed from a note leaving stored files (saveNote purges unreferenced attachments older than 5 min) — notes.test.ts RED→GREEN, suite 74/74
Final: Ruling: CORS ExposeHeaders fix is documentation only (README), no automated test possible — verified at first real PDF view — cost if wrong: large PDFs load slowly.
Final: Ruling: orphan sweep for abandoned uploads (tab closed mid-upload) deferred — needs a scheduled job; /complete cleanup covers the failure cases — cost if wrong: rare invisible bytes until a sweep exists.
Final: minor (deferred): proxy sign-out cookies dropped on redirect / possible /login redirect loop for a non-owner
Final: minor (deferred): bucket choice race with parallel uploads (0.5 GB margin makes it low-risk)
Final: minor (deferred): /complete trusts client mime (owner-only)
Final: minor (deferred): swallowed errors in deleteNode notes select / purgeFiles partial failure
Final: minor (deferred): silent failures in DeleteFileButton/DeleteNoteButton; saveNote "Saved" when note no longer exists
Final: minor (deferred): autosave loses ≤1 s on tab close; failed save retries only on next edit
Final: minor (deferred): no error.tsx boundary
Final: minor (deferred): level/parent change doesn't re-check children (matters for Phase 2 drag/move)
