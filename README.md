# CampusFind

CampusFind is a responsive campus lost-and-found demo. The campus is fictional. Signed-in students and faculty share reports through Supabase Postgres and private Storage.

## Preview locally

Use Node.js 20.9 or newer. Configure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local`. For a fresh project, apply migrations 001, 002 and 003 in order. For an existing installation apply only the missing migrations in order. Enable Confirm Email and select `public.campus_student_signup` for the Before User Created Auth hook.

```sh
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). For a production preview, run `npm run build` followed by `npm start`. Run `npm run typecheck` to check TypeScript independently.

## Demo walkthrough

1. Sign in as `student1@student.ac.in`. Choose **Report Lost**, enter a fictional item at Central Library and try selecting, previewing and removing a photo. Choose a JPEG, PNG or WebP up to 5 MiB and publish.
2. Reload **My Activity**. Check the new report and photo on Home, Explore, the item detail page and your profile. Use the Central Library map pin to check the count and filtered results.
3. In a separate browser profile sign in as `student2@student.ac.in`. Find the same report in Explore. It should be absent from your activity and have no edit or delete controls. Publish a **Found** item without a photo.
4. As the first student, edit your own report from its detail page. Replace the photo, save and refresh the second browser to see the update. Try removing the photo too.
5. Sign in as `admin@faculty.ac.in`. Publish a fictional report and verify that My Activity lists only your own submissions. Faculty can edit or delete campus reports. Only the original reporter can upload a replacement photo.
6. Delete only the test reports from their detail pages and check the refreshed board and map. Confirm signed-out visitors are redirected to login when opening a report.

Student signup requires a deliverable @student.ac.in email. Use the existing confirmed accounts for the fictional demo.

## Stage 5 setup

The current project has migrations 001, 002 and 003. No additional SQL or settings changes are needed for the claim and faculty fixes. Do not rerun those migrations. On a fresh project, apply all three once in order.

To check the installation, run this separate read-only query. Expect the function signature, two true index checks and false for both direct write checks.

```sql
select to_regprocedure('public.manage_claim(text,uuid,uuid,text,text)') as claim_function,
       to_regclass('public.claims_one_approval') is not null as single_approval,
       to_regclass('public.claims_one_active_per_user') is not null as one_active_per_user,
       has_column_privilege('authenticated','public.items','status','UPDATE') as direct_status_update,
       has_column_privilege('authenticated','public.claims','status','UPDATE') as direct_claim_update;
```

### Claim walkthrough

Run `npm run dev` and use [the login page](http://localhost:3000/login) in separate browser profiles, or sign out fully between accounts. Verify the email in the account menu before each step. Refresh other sessions after changes. Use only fictional answers and new test reports.

1. **Student One** (`student1@student.ac.in`) chooses **Report Found** and publishes a uniquely named item at Central Library. Open it and copy its URL. The finder sees **Review claims received** and cannot claim it, including by appending `/claim` to the report URL. A Lost report also has no claim action.
2. **Student Two** (`student2@student.ac.in`) finds the report on Home or Explore. Check **Claim this item** on both the card and detail page. Submit a description of at least 10 characters and a unique detail of at least 5 characters. Check **My Activity → My claims** for Pending, reload and reopen the report. It should link to the pending claim. Verify that `/faculty` and `/activity?view=campus` redirect to `/student`.
3. **Student One** checks **My Activity → Claims received** for the same reference and answers. Student Two may withdraw the pending claim and resubmit. For a database check, open Supabase Table Editor → claims and filter item_id by the report UUID from its URL. Verify that claimant_id is Student Two’s Auth UUID and only one row is pending.
4. **Faculty Admin** (`admin@faculty.ac.in`) signs in and checks that `/faculty` shows **Faculty dashboard**. Select **Review campus claims** or **My Activity → Campus claims**. Expand **Private ownership answers**, reject the pending test claim, and have Student Two refresh My claims and check Rejected.
5. **Student Two** submits a new claim on the same item. **Faculty Admin** refreshes the queue and approves the new pending claim. Confirm Approved under My claims and Awaiting pickup on the report. After a simulated handover, Student One or Faculty Admin can select **Confirm return**. Check Returned on the report.

6. **Privacy check**. Have Faculty Admin publish another Found report and Student Two submit a claim. Student One should see neither its private answers nor review controls, including when opening `/activity?view=campus`.
7. **Concurrent approval check**. On a fresh Found report by Student One, submit competing claims as Student Two and Faculty Admin. Open Claims received in two separate Student One sessions. Approve different pending claims at nearly the same time. After refresh expect one approved claim, one automatically rejected claim and an item awaiting pickup. The stale approval cannot override the winner. Confirm return only after handover.

Pending claims can be withdrawn by their claimant. The original finder and faculty can decide other users’ claims and confirm handover. A claim reference helps locate a record at pickup. Verify the identifying details before handing over the item. Deleting a report after its claims are closed also removes its claim history through the original foreign key.

### Troubleshooting and automated checks

If the administrator still reaches login, compare the confirmed Auth user UUID with profiles.id in the Supabase dashboard. Confirm that role is faculty on that same row. If profiles.email is populated it must match the Auth email. The private campus domain setting must permit the confirmed address. Signing in with an existing student session opens the student portal until you sign out.

Run `npm run typecheck`, `npm run build` and `node --test tests/*.cjs`. The regression tests exercise production routes and actions with simulated Supabase responses. Use the walkthrough to verify the actual project.

## Architecture

| Location | Responsibility |
| --- | --- |
| `app/` | Next.js App Router pages, metadata, shared layout, and global styles |
| `components/` | Navigation, hero, item browser and cards, report form, activity, and campus map |
| `lib/items.ts` | Item model, campus places, photo limits, filtering and date formatting |
| `lib/reports.ts`, `app/report/actions.ts` | Authenticated item queries, signed photo URLs, report writes and Storage cleanup |
| `lib/claims.ts`, `app/activity/claim-actions.ts`, `components/claim-*.tsx` | Private claims, review controls and handover confirmation |
| `app/auth-actions.ts`, `lib/supabase/`, `proxy.ts` | Supabase Auth, session refresh, profile access and role checks |
| `public/images/` | Hero image and legacy demo assets |

The interface uses Tailwind CSS 4 and shared CSS tokens and components. Framer Motion animates the homepage entrance and incoming item cards, and Lucide provides interface icons. CSS handles hover and route-entry effects. Motion respects the system’s reduced-motion preference.

The database assigns ownership from the authenticated UUID. The map uses the fixed campus layout with counts from published reports. Pages fetch current reports when opened or refreshed. Private photo URLs last one hour. Refresh the page to renew them. The upload endpoint needs room for a 5 MiB photo plus multipart overhead.

Legacy browser accounts and reports are ignored and left in place. No local records are automatically uploaded.

See [AGENTS.md](AGENTS.md) for implementation guidance and [PROGRESS.md](PROGRESS.md) for verification status and future work.
