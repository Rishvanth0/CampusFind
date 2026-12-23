# CampusFind

CampusFind is a responsive campus lost-and-found demo. The campus is fictional. Signed-in students and faculty share reports through Supabase Postgres and private Storage.

## Preview locally

Use Node.js 20.9 or newer. Configure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local`. For a fresh project, apply migrations 001 and 002 in order. On an existing 001 installation, apply only 002. Enable Confirm Email and select `public.campus_student_signup` for the Before User Created Auth hook.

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

Stage 4 uses migrations 001 and 002 as deployed. No new SQL is needed. Student signup requires a deliverable @student.ac.in email. Use the existing confirmed accounts for the fictional demo.

## Architecture

| Location | Responsibility |
| --- | --- |
| `app/` | Next.js App Router pages, metadata, shared layout, and global styles |
| `components/` | Navigation, hero, item browser and cards, report form, activity, and campus map |
| `lib/items.ts` | Item model, campus places, photo limits, filtering and date formatting |
| `lib/reports.ts`, `app/report/actions.ts` | Authenticated item queries, signed photo URLs, report writes and Storage cleanup |
| `app/auth-actions.ts`, `lib/supabase/`, `proxy.ts` | Supabase Auth, session refresh, profile access and role checks |
| `public/images/` | Hero image and legacy demo assets |

The interface uses Tailwind CSS 4 and shared CSS tokens and components. Framer Motion animates the homepage entrance and incoming item cards, and Lucide provides interface icons. CSS handles hover and route-entry effects. Motion respects the system’s reduced-motion preference.

The database assigns ownership from the authenticated UUID. The map uses the fixed campus layout with counts from published reports. Pages fetch current reports when opened or refreshed. Private photo URLs last one hour. Refresh the page to renew them. The upload endpoint needs room for a 5 MiB photo plus multipart overhead.

Legacy browser accounts and reports are ignored and left in place. No local records are automatically uploaded.

See [AGENTS.md](AGENTS.md) for implementation guidance and [PROGRESS.md](PROGRESS.md) for verification status and future work.
