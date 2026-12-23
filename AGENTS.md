# CampusFind contributor guide

## Scope and workflow

- Read `README.md` and `PROGRESS.md` before extending the project.
- Keep test listings, locations, and submitted examples fictional. Read published reports from Supabase only.
- Maintain the Next.js App Router structure. Put route metadata and layout in server components, and keep client components focused on browser state and interaction.
- Use the shared item shape and display components for the homepage, Explore, My Activity, and detail pages. Keep fictional campus locations in `lib/items.ts`.
- Leave legacy `campusfind.reports.v1` records untouched. They have no verified Supabase ownership.

## Supabase integration

- Keep the project URL and publishable key in the ignored root `.env.local`. Never log credentials or use a service-role key.
- Use `createClient()` from `lib/supabase/client.ts` in browser components and await the factory in `lib/supabase/server.ts` per server request. Next.js 16 uses root `proxy.ts` to refresh auth cookies. Verify identity and permissions again at protected data boundaries.
- Use `lib/supabase/session.ts` to verify Auth and retrieve the caller’s profile by UUID. Use `requireUser` on protected pages and repeat authorization in server actions. Require verified campus membership for every report view and mutation, including the map and personal history. Never use legacy demo accounts or browser state for authentication.
- Route students to `/student` and database faculty to `/faculty` (frontend `faculty_admin`). Use the confirmed Auth email and UUID. The nullable profiles.email copy must match when present. Keep /faculty and /activity?view=campus behind requireUser("faculty_admin"). The dashboard shares the board and links to the campus queue. Never trust a submitted role or metadata for privileges.
- Keep student registration restricted to the exact student.ac.in domain in the form action and Supabase Before User Created hook. Apply migration 002 after 001. Keep email confirmation enabled. Faculty authorization is administrative.
- Profile writes may include full_name, phone, department and the owner’s avatar path. Keep email, UUID, role and campus_id immutable to users. Do not backfill existing demo identities from browser data.
- Use the temporary `/supabase-test` route for a read-only Auth check. It requires no tables.

## Stage 4 reports

- Use `lib/reports.ts` for authenticated server reads and `app/report/actions.ts` for mutations. Filter personal history by the current user UUID in the query. The database sets reporter_id via auth.uid(). Omit reporter_id from write payloads.
- Keep report_type (lost or found) separate from recovery status. Recheck the account, stored ownership, role, on-behalf restriction and updated_at version when editing or deleting. Keep RLS enabled.
- Keep item-photos private. Accept JPEG, PNG and WebP up to 5 MiB. Use a fresh filename under the authenticated UUID, store only photo_path and sign reads. Faculty can remove another reporter’s photo but cannot upload into that reporter’s folder.
- Check failed writes and unused photo cleanup. Verify across student and faculty sessions, including the map, private activity and denied student edits. Next.js allows 6 MB for the multipart server action including overhead.

## Stage 5 claims

- Use migrations 001, 002 and 003 in order. Never edit an applied migration. The new workflow requires 003 before the app is used.
- Migrations 001 through 003 are deployed. Do not rerun them for the Stage 5 fixes. Use the existing manage_claim RPC and check the claimant’s own active row before reporting a successful submission.
- Compute claimState once in lib/reports.ts for cards, details and the form. Keep the claims embed filtered to the authenticated UUID and active statuses. Fetch only claim IDs in that embed. Preserve items without matching claims.
- Only open found reports from another user are eligible. Read availability from items.status and report type from items.report_type. Map claimed to Awaiting pickup and recovered to Returned. Approval alone does not confirm a return.
- Use `lib/claims.ts` for server reads and `app/activity/claim-actions.ts` for mutations via manage_claim. Keep evidence out of shared item queries, URLs, client logs and errors. Only the claimant, original reporter and authorized faculty can read it. Never accept roles or reviewer IDs from the form.
- Preserve the item-first row lock, unique active-claim and approved-claim indexes, restrictive membership policy, column revocations and report guard. Reject self-review. Verify ownership and status again in SQL on every transition, including physical return.
- Check withdrawal, resubmission, competing approvals, privacy, stale tabs and explicit handover using the README walkthrough. Live database tests require a project with migration 003.

## Design rules

- Use the paper, ink, and burnt-orange tokens in `app/globals.css`. Reserve orange for primary actions, links, and selected editorial accents.
- Use large serif display headings and readable sans-serif controls. Keep the main composition spacious, with restrained borders and realistic item photos.
- Reuse the existing button, card, navigation, and form patterns. Keep status labels because they communicate whether an item was lost or found.
- Check mobile layouts, keyboard focus, input labels, empty states, and reduced-motion behavior after changing an interaction.

## Verification

Run `npm run typecheck` and `npm run build`. After building, run `node --test tests/*.cjs` for offline action and route checks. These use simulated Supabase responses. Verify RLS and persistence separately with authorized test accounts. Use `npm run dev` to check navigation, combined search and filters, report submission and reload, and map-to-Explore links. Record relevant verification gaps in `PROGRESS.md`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
