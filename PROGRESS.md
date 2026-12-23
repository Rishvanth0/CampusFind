# CampusFind progress

## Stage 4 — Supabase reports and photos

- The owner confirmed authentication and migrations 001 and 002 are deployed. Both migrations were reviewed. No new SQL, remote writes, dependency changes or legacy data imports were needed.
- Replaced sample listings and browser report reads with authenticated queries on both portals, Explore, detail pages, map counts, My Activity and profile history. Personal queries filter by reporter_id. Signed-out visitors see the public hero and a login prompt. A reload or fresh navigation fetches other users’ changes.
- Both report types use the existing form. The database sets reporter_id from auth.uid(). Server actions check the actor and edit version, respect the existing student and faculty policies, and leave recovery status alone. Edit and confirmed deletion are available on eligible detail pages.
- Added photo preview, replacement and removal. The private item-photos bucket accepts JPEG, PNG and WebP up to 5 MiB. New paths belong to the reporter. Only the reporter can upload replacements. Signed reads expire after an hour. Superseded files are removed after checking remaining references. Storage and database operations are separate, so interrupted requests can leave an unused file. The UI warns on detected cleanup failure.
- TypeScript passed. Turbopack and the dev server could not bind ports in the sandbox. An isolated Webpack production build using Next.js’s TypeScript API passed. In-process guest redirects and authenticated renders passed using simulated HTTP responses. The installed Supabase SDK simulation covered both roles, shared reads, personal filtering, map counts, photo validation, failed insert cleanup, stale edits, denied student edits and deletes, faculty permissions and deletion cleanup.
- Remaining verification includes live RLS, Storage, two-browser refresh, photo preview, keyboard and mobile testing via the README walkthrough. No live demo accounts or project data were changed. Claims, messaging, notifications and additional faculty tools remain deferred.

## Supabase authentication and profiles

- The project owner reports 001 is deployed and the two student accounts and one faculty account already exist. No remote SQL or account changes were made during this implementation.
- Email/password login, exact student.ac.in registration, logout and contact updates use server actions. Cookie refresh remains in Proxy. Server pages verify the Auth user and load the matching profile by UUID under RLS. Faculty maps to faculty_admin. No separate portals existed, so /student and /faculty reuse the homepage and animations with role-specific headings. Both routes and /profile require server authorization. Signed-in visitors to /, /login or /register reach their portal.
- The menu shows email and the stored name when available. Empty names fall back to the role label until the owner completes the profile. Profile edits cover name, phone, department and private avatar files. Existing demo storage is untouched. Guest activity and reports remain available, and signed-in reports use the Auth UUID in the same local report store.
- Deployment requires running only `supabase/migrations/002_auth_profiles.sql` once after 001 in SQL Editor. It configures the two exact domains, removes the campus_id update grant, locks account email changes, limits new avatar paths, initializes new signup details and defines a registration hook. In Authentication → Hooks, enable Before User Created using Postgres function `public.campus_student_signup`. Keep Confirm Email enabled and set Site URL to the application origin. The hook rejects non-student signups. Faculty must be provisioned and authorized administratively.
- TypeScript passed. The default build and dev server were blocked by sandbox port restrictions. An isolated production Webpack build with Next.js’s TypeScript API passed. In-process checks returned HTTP 307 for all three protected routes as a guest and HTTP 200 for home, login, registration, report, activity, map and Explore. Tests with the installed Supabase SSR client and mocked HTTP responses passed registration filtering, invalid credentials, unconfirmed email, session cookies, wrong-role redirects, UUID lookup, profile field allowlisting, missing profile rejection and logout.
- Remaining checks require live Supabase and a browser. Verify the hook and RLS, both roles, cookie refresh, contact and avatar updates and logout. Fictional inboxes cannot receive real confirmation links. Use existing confirmed accounts for the demo and a separate deliverable test account for signup. Report persistence, messaging, notifications and claims remain deferred.

## Phase 1

- Initialized a Next.js App Router project with TypeScript, Tailwind CSS, Framer Motion, and Lucide React.
- Built a responsive homepage with both report actions, an editorial hero, and six fictional item listings.
- Added combined keyword, category, and lost/found filters. Explore uses the same listing controls and offers item detail pages.
- Connected the five navigation destinations. The report form saves browser-local reports, My Activity shows submitted reports, and Campus Map links sample locations to filtered Explore results.
- Added reduced-motion handling, keyboard focus and form labels, responsive navigation, and continuity documentation.

## Phase 2

- Added split-screen registration and login, with Student and Faculty fields, duplicate email prevention, and password visibility.
- Added browser-local demo accounts and sessions. Accounts persist salted PBKDF2 password verifiers. Registration accepts reserved fictional email domains and phone numbers.
- Added a profile with editable contact information, a local profile photo, campus details, and individual report history. The navbar switches from Log in to an avatar menu with profile and logout actions.
- Linked signed-in reports to their account while preserving guest reports, the public board, and existing report URLs.

## Supabase foundation

- Added browser and request-scoped server clients, Next.js 16 Proxy cookie refresh, and a separate CampusRole type. Existing demo pages and storage remain unchanged. No database schema or portal behavior was added.
- Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in root `.env.local`, restart `npm run dev`, and open `http://localhost:3000/supabase-test`. Each reload requests Auth settings server-side. “Connected to Supabase Auth.” confirms endpoint access only.
- Future work includes individual accounts, verified student domain routing, and explicit faculty administrator authorization. Plan for a shared authenticated feed, user-scoped reports, claims, messages and notifications, student messaging, and faculty management of reports, claim verification, announcements and submissions for cleaning staff.

### Integration verification

TypeScript passed. The production build passed in an isolated copy with Webpack and Next.js’s TypeScript API. Turbopack and the development server could not bind ports here, and Webpack with the default TypeScript CLI could not parse its configuration output. The Git ignore rule matched in a temporary repository. Local Git history was unavailable.

The live Auth check reached the safe failure state because DNS resolution failed in the sandbox. Mocked success and HTTP 401 responses passed, as did anonymous Proxy access and simulated refresh cookie forwarding with cache headers. Browser checks and a live authenticated refresh remain unverified.

## Initial database migration

The user confirmed live Supabase Auth connectivity through `/supabase-test`. The earlier DNS limitation applied to the sandbox.

- Prepared `supabase/migrations/001_initial_schema.sql` for a fresh project. It creates seven application tables, private domain configuration, grants, RLS, Auth profile synchronization, review checks and two private Storage buckets. Existing Auth users are backfilled. Local demo accounts and reports stay in the browser.
- Keep Confirm Email enabled. Run the full transaction once in Supabase SQL Editor as postgres. Configure exact lowercase domains separately with the commented examples at the end of the file. The empty allowlist blocks all campus access. Staff-only domains require manual promotion by a trusted operator after identity verification. Changing email resets faculty access.
- For future integration, map demo campusId to campus_id and Lost/Found to lowercase report_type. Item status tracks recovery separately from claim decisions. The database uses faculty for the TypeScript faculty_admin concept. Contact details and avatars are private to the account and authorized faculty. Use non-personal labels for shared on-behalf reports.
- Upload new files under the user UUID with a unique filename in item-photos or avatars. Store object paths. Remove replaced files through Storage. Notifications require a trusted writer.
- Static review checked table and policy coverage, column grants and trigger logic. No local PostgreSQL runtime was available. No remote migration or frontend changes were made. Verify signup, domain enforcement, cross-account access, claim review and Storage with separate test identities before deployment.

## Verification

Phase 2 passed the project TypeScript check and account lifecycle tests with a simulated local storage backend and real Web Crypto. Tests covered both roles, duplicate email prevention, validation, wrong-password rejection, session recovery, profile and photo updates, logout, and report ownership. The production build passed with Webpack in an isolated copy using Next.js’s TypeScript API. In-process requests to the built app passed for all three account pages and the existing homepage, Explore, item detail, report, map, and activity routes. The workspace sandbox blocks the port binds required by the development server and Turbopack, so interactive browser checks remain pending.

### Phase 1 handoff

All 16 TypeScript source files passed syntax transpilation. The standalone item module passed strict TypeScript checking. Combined filters, dates, place references, image assets, and storage behavior with a simulated browser store passed targeted checks.

Dependency installation failed because the workspace could not resolve the npm registry, and the packages were unavailable in the local cache. The development server and production build were attempted and could not start without Next.js. Browser and dependency-aware build checks are pending an environment with registry access.

## Future phases

- Add status updates for returned items.
- Design a handoff flow when claim workflows are in scope.
- Add sorting and shareable filter state to Explore.

## Photography

The built-in image generation tool created the fictional editorial photography. The hero is `public/images/campus-essentials.webp`. The contact sheet was split into `public/images/earbuds.webp`, `bottle.webp`, `keys.webp`, `backpack.webp`, `notebook.webp`, and `glasses.webp`.

<details>
<summary>Image generation prompts</summary>

**Hero**

> Create a single landscape 3:2 editorial photograph for the CampusFind campus lost-and-found homepage. Overhead natural-light still life on warm cream stone: large muted burnt-orange canvas college backpack diagonally oriented and partly open near center left, white wireless earbud case below it on the tabletop, small keyring to the right, dark forest green notebook peeking out behind backpack on the right, and a rust orange notebook or strap near the top. Strong diagonal sunlight from upper left and realistic window shadows. Highly realistic rich tactile materials, beautiful modern independent magazine product photo. Fill the frame with the arrangement, no lettering, logos, people or watermark.

**Listings**

> One editorial contact sheet made of exactly 6 separate photorealistic product photographs in a precise 3-column by 2-row edge-to-edge grid, no margins or gaps. Overall 3:2 canvas, with each cell square. Each object is independently centered, fully contained in its own cell with generous surrounding space and resting on a warm neutral tabletop, shot at a soft overhead angle, realistic daylight shadows, understated college lost and found. Top row left: single pair of white wireless earbuds and an open white charging case on warm beige. Top row center: dusty blue insulated metal water bottle lying diagonally on pale sand. Top row right: a small brass keyring with two keys and a dark brown leather fob on cream. Bottom row left: olive-green fabric backpack on warm greige. Bottom row center: dark burgundy cloth notebook with an elastic closure on peach-beige. Bottom row right: dark tortoiseshell prescription eyeglasses on pale warm gray. No lettering, logos, graphics, borders or watermarks. Keep cells clearly independent for later cropping.

</details>
