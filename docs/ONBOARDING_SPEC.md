# CVN Residents Onboarding Module: Build Spec

**For:** Claude Code, building the ConVo Neighborhood portal (Next.js on Vercel + Supabase).
**Status:** The database layer is written and tested. The pages still need to be built.
**Source:** 37 contractor tests and forms reviewed, rewritten and completed from CVN's Google Forms (November 30, 2026).

---

## 1. What this module does

Every new Resident (contractor) goes through one onboarding path inside their workstation dashboard:

1. They take tests in order, stage by stage.
2. Multiple-choice and checkbox answers are graded instantly.
3. Written answers go to their mentor's grading queue.
4. When every test in a stage is passed, the mentor signs the stage off. That unlocks the next stage.

This follows the CVN Training Structure: *Demonstrate understanding + demonstrate application + supervisor confirmation.* The motto is *Your Position. Your Pace. Your Potential.*, so there are no time limits on the path itself.

## 2. The onboarding path

| Stage | Tests |
|---|---|
| 1. Welcome to the Neighborhood | Contractor Onboarding Information (profile)<br>Request For Your Contractor Handbook<br>Do You Really Know Yourself? (reflection) |
| 2. Paying Closer Attention to Detail | Module 1: Paying Closer Attention to Detail<br>THE REAL: Paying Closer Attention to Detail |
| 3. CVN Systems & Tools | Understanding Google Docs<br>Understanding Google Sheets<br>(OCD) Operations Compliance Dashboard<br>Studying Your Work!<br>Scholarly Sources Versus Popular Sources<br>Using ChatGPT As A CVN Professional<br>Using Claude As A CVN Professional<br>Using Google Gemini As A CVN Professional<br>Milanote: Our Branding Portal<br>Learn LivePlan |
| 4. Professionalism & People | Professional Respect<br>Emotional Intelligence<br>Professional Presentation<br>Universal Engagement<br>Understanding Different Types of Audiences<br>Knowing Your Clients, Partners, Brand Ambassadors and Prospects<br>Networking Knowledge Test |
| 5. Business Foundations | What Is a Business?<br>What Is a Business Plan?<br>What Is Consulting?<br>What Is Marketing?<br>What Is a Salesperson?<br>What Is a Buyer?<br>What Is an Investor?<br>What Does Raising Capital Look Like?<br>What Does Scaling a Business Look Like?<br>Franchising a Business<br>What Is a Blog? |
| 6. Branding | Learning Branding<br>The Brand Course |

**Supervisor review forms.** These are filled in by mentors about their supervisees and are not part of the Resident path:
- Job Seeker Consultant: Supervisor Feedback
- Interviewer / Supervisor / Auditor Feedback

**Not included here:**
- **Contractor Application:** becomes the portal's Resident registration flow.
- **Job Seeker Application:** becomes the Neighbors / Job Seeker intake.

Both stay in Google Forms until those flows are built.

## 3. Rules

| Rule | Value |
|---|---|
| Stage order | Stage N unlocks only when every earlier stage is complete |
| Inside a stage | Tests can be taken in any order |
| Pass mark | 80% for graded tests. Profile and reflection forms only need to be submitted |
| Auto-graded | Multiple-choice, checkboxes (all correct boxes and nothing else), and short text with accepted answers (case and punctuation ignored) |
| Mentor-graded | Paragraph answers with points. The attempt shows "Waiting for your mentor" until they are graded |
| Retakes | Allowed 24 hours after a graded failed attempt. Nobody can retake while an attempt is waiting for grading |
| Mentor check-in | After 3 attempts, the Resident must meet their mentor. The mentor adds a note with `onb_mentor_note`, which unlocks the next attempt |
| Stage sign-off | Mentor or staff only. Requires every test in the stage to be done. Nobody can sign off their own stage or grade their own work |
| Staff | `profiles.account_type` is one of owner, part_owner, admin, c_suite, board, mentor or supervisor. A supervisor also manages anyone whose `profiles.supervisor_id` points to them |

## 4. Files in this package

```
supabase/migrations/20261130000000_onboarding.sql   tables, RLS, grading functions, progress view
supabase/seed/onboarding_seed.sql                   6 stages, 35 tests, 2 review forms, 549 items, 252 answer keys
data/onboarding_tests.json                          the same content as JSON (source of truth for the seed)
```

The migration and seed were run on Postgres and tested end to end:
- A Resident completed all 6 stages and passed all 35 tests.
- A Resident who chose wrong answers failed, with 45%.
- Stage locks, retake blocks and the self-grading block all held.
- Residents could not read the answer keys.

## 5. Data model (summary)

- `onboarding_stages`: the 6 stages, in order.
- `onboarding_tests`: one row per test. `kind` is one of test, reflection, profile or supervisor_review. `google_form_id` keeps the link to the legacy form.
- `onboarding_items`: the questions and blocks inside a test. `kind` is one of section, video, multiple_choice, checkboxes, short_text, paragraph, scale or date.
  - `options` holds the choice strings, or `{min, max, min_label, max_label}` for scales.
  - `media` holds `{youtube_id}`.
- `onboarding_item_keys`: the answer keys. **Only staff can read this table.**
- `onboarding_attempts` and `onboarding_answers`: each Resident's attempts, scores and mentor comments.
- `onboarding_stage_signoffs`: mentor confirmation per stage.
- `onboarding_reviews`: submissions of the two supervisor review forms.
- `onboarding_progress` (view): one row per Resident per stage, with tests_total, tests_done, unlocked, complete and awaiting_grading.

The migration creates a minimal `profiles` table only if the portal hasn't made one yet. If the portal's `profiles` table uses different role names, update `onb_is_staff()`.

## 6. API (Supabase RPC)

| Call | Who | What it does |
|---|---|---|
| `rpc('onb_start_attempt', { p_test })` | Resident | Returns the attempt id. Reuses an open attempt and enforces locks and retake rules |
| `rpc('onb_submit_attempt', { p_attempt, p_answers })` | Resident | `p_answers` is `{ "<item id>": value }`. Choices are **0-based indexes**: an int for multiple choice, an int[] for checkboxes. Scale is a number, date is an ISO string, text is a string. Returns the attempt with its score and status |
| `rpc('onb_grade_answer', { p_answer, p_points, p_comment })` | Mentor/staff | Grades one written answer and recalculates the attempt |
| `rpc('onb_sign_off_stage', { p_user, p_stage, p_notes })` | Mentor/staff | Confirms a stage |
| `rpc('onb_mentor_note', { p_attempt, p_note })` | Mentor/staff | Clears the "meet your mentor" lock |
| `rpc('onb_submit_review', { p_test, p_supervisee, p_answers })` | Mentor/staff | Submits a supervisor review form |
| `from('onboarding_progress').select()` | Everyone (filtered by RLS) | Data for the dashboards |

Read tests and items directly: `from('onboarding_tests')` and `from('onboarding_items')`. Never select `onboarding_item_keys` on the Resident side.

## 7. Pages to build

**Resident workstation:**
1. **Onboarding dashboard.** Show the 6 stages as a game-board path (CVN Career GameBoard style, gold and orange, retro 70s). Each stage shows locked, open or complete, with a progress bar.
2. **Test player.**
   - Header: title, description (links clickable), duration and pass mark.
   - Section blocks act as headings. Video blocks embed YouTube from `media.youtube_id`.
   - The answer form follows `kind`. Required fields are validated before submitting.
   - **Shuffle the answer choices** for multiple-choice and checkbox items each attempt, but always submit the **original** 0-based index. Many correct answers are stored first, so without shuffling a Resident could pass by always picking the top option. Don't shuffle True/False or "A./B./C./D." lettered options.
   - Autosave the draft locally until it is submitted.
3. **Result screen.**
   - Score, pass or fail, and `feedback` for each wrong answer.
   - Do not reveal the correct choice. Show "Waiting for your mentor" when written answers are pending.
   - Show the retake time when the Resident failed.

**Mentor / supervisor workstation:**
4. **Grading queue.** Submitted attempts from their Residents, oldest first. Each written answer gets a points box (0 to the item's points) and a comment.
5. **Resident progress board.** The `onboarding_progress` view for their Residents, with buttons for stage sign-off and the mentor check-in note.
6. **Supervisor reviews.** The two review forms, rendered with the same test player and saved with `onb_submit_review`.

**Owner / admin:**
7. **Content editor.** Edit tests, items and answer keys. Setting an item's points to 0 makes it ungraded.
8. **Reports.** Pass rates per test, hardest questions (most wrong answers), and average time to finish each stage.

## 8. Owner to-dos before launch

- **Set answer keys for 5 questions in THE REAL**, which depend on the videos:
  - "What do you need to do to pay closer attention to detail? (The main thing)"
  - The four "Did you hear the word … in this video?" questions

  They are seeded as ungraded, with the note "OWNER: set the answer key".
- **Images from Google Forms were not copied.** Two are in the Business Plan test (executive summary and example plan). If you want them, upload them to Supabase Storage and add them as items.
- **Contractor Onboarding Information** replaces "Please Submit Your Personal Credentials Here".
  - It collects contact and role details only.
  - **Do not** collect Social Security numbers, birth certificates, passports or bank details in the portal's onboarding. Use a secure HR or payroll provider, or an e-sign tool with encrypted storage.
- **Emotional Intelligence and Do You Really Know Yourself?** were rewritten without questions about therapy, trauma, religion or beliefs. Asking contractors those questions creates legal and privacy risk. They now cover workplace EI skills and professional self-reflection.
- **Facts used in answer keys.** Check these against the handbook:
  - HQ is Austin, Texas.
  - The founder is Minister McNeese.
  - Brand colors are gold tones and orange.
  - The official logo is the gold handshake coin.
  - CVN's approved AI tools are Claude and ChatGPT, with Gemini covered in training.

## 9. Editing content later

Edit `data/onboarding_tests.json` and regenerate the seed, or use the content editor (page 7).

Item ids are derived from the test slug and the item's position. Inserting a question in the middle shifts the ids of everything after it, so add new questions at the end of a test.
