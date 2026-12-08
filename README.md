# ConVo Neighborhood Portal

The CVN workstation portal: one login for Neighbors, Job Seekers, Residents, Kinfolks, staff and leadership.

**Stack:** Next.js (App Router) on Vercel, with Supabase for auth and the database.

## What's built (Phase 1)

- **Accounts.** Sign up and log in with email/password or Google. People choose Neighbor, Job Seeker, Resident or Kinfolk. Staff and leadership roles are set by the Owner only.
- **Workstation dashboard.** Each account type sees its own view.
- **Resident Onboarding.**
  - 6 stages and 35 tests, with auto-grading, mentor grading, retake rules and stage sign-off.
  - Choices are shuffled on every attempt.
  - Answer keys never reach the browser.
- **Mentor tools.** Grading queue, Resident progress, stage sign-off, the 3-attempt check-in, and supervisor review forms.
- **Owner controls.** Set each person's account type and supervisor.

## Database

Run the files in `supabase/migrations/` in order in the Supabase SQL editor:

1. `20261130000000_portal_core.sql`
2. `20261130000001_onboarding.sql`

Then run `supabase/content/onboarding_content.sql` (the questions). The answer keys are loaded privately and are **not** in this public repo.

The full module spec is in `docs/ONBOARDING_SPEC.md`.

## Environment variables (Vercel)

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

The Supabase integration on Vercel sets both of these automatically.

## Make the first Owner

1. Sign up on the live site.
2. In the Supabase SQL editor, run:

   ```sql
   update public.profiles set account_type = 'owner' where email = 'YOUR EMAIL';
   ```

## Virtual Workstation (dual screen)

`/workstation` gives every approved contractor (Resident), C-Suite member, firm team member and the Owner the same dual-screen desk:
movable, resizable windows on two screens, an iframe for every portal page and every Back Office Portal platform from the OCD,
logins kept under a coin Lottie cover, sticky notes, and (for masters) the Owner Master Checklist and its guide.

To switch it on:

1. Run `supabase/migrations/20261214000000_virtual_workstation.sql` in the Supabase SQL editor. It only adds new tables.
2. In Vercel, add an environment variable `CVN_VAULT_KEY` set to a long random phrase (32+ characters). It encrypts saved logins. Don't change it later, or saved logins must be entered again.

Lotties are built by `python3 design/lottie/build_lotties.py` into `public/lottie/cvn-*.json`.

## Next phases

- Booking with text alerts
- Portal chat
- Client projects for Neighbors
- Google Sheets conversation sync
- Vision board (to replace Milanote)
