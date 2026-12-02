# Requirements traceability: First Product Increment

Sources: Jama *Requirements* (F26SHS-SET-9, NFRs, TXT-28), Jama *Prototype* (Interaction Framework, think-aloud reports), the user-story review comments and the style guide.
"Rule" is a function in `src/lib/rules.js`. Business rules are covered by `src/lib/rules.test.js`.

## 1. User stories

| Story | Acceptance criteria (summary) | Where | How it is met |
|---|---|---|---|
| STY-5 Find shelters by location | City, ZIP, shelter name or address → Search → matches or "no shelters match", no account or GPS | Services tab (`Find.jsx`) | Every query is verified first (`geo.resolveLocation`). Results are within 10 mi and nearest first. There's an empty state with a next step. Browsing needs no account, and GPS is an optional shortcut |
| STY-7 Compare availability | Name, address, status, available/total beds when known, intake hours, last update | Shelter cards | Each card shows a status chip (color, icon and word), freshness, address with distance, beds (or "call for today's count"), today's intake and "Last updated …" |
| STY-6 Currency of information | Unconfirmed today, or saved results during an interruption → flag it, show update/sync time, warn | Cards, detail, offline banner | "Confirmation needed" warning when not updated in the last 7 days (team decision: a rolling window replaces "unconfirmed for the current day", which flagged shelters updated hours earlier once midnight passed; `CONFIRM_WINDOW_DAYS` in rules.js), plus a **Call first** action. Offline searches show saved results with "saved {time}… may have changed" |
| STY-8 View shelter details | Availability, intake schedule, address, provider, update time, access requirements, provider notes, "does not reserve a bed" notice | Shelter information | All fields shown. Access requirements and notes use accordions. A capacity bar is included |
| STY-9 Contact a shelter | Call shelter opens the dialer with the published number | Shelter detail and cards | `tel:` link. Disabled if there's no public phone |
| STY-10 Get directions | Directions opens a maps service with the address | Shelter detail, event pages | Google Maps directions URL with the published address |
| STY-11 View event detail | Description, date, time, location, access requirements, current availability | Event details | All shown, plus a registration bar ("18 of 20 registered · 2 left") |
| STY-12 Find community events | Location + optional service type → name, date, time, location, availability, or "no events match" | Events tab | Location verified. Service-type filter plus a When filter. Event cards show all fields, with a "Free" tag |
| STY-13 Register a participant | Preferred name and optional comment → check capacity → reserve one place with a reference, or report failure without exceeding capacity | Event details → You're registered | Rule `register`: name required. Ended, canceled and full events are refused with a next step. The reference number is saved, and the registration is listed under **Saved** |
| STY-14 Find volunteer shifts | Signed in; location and date range → Apply shift filters → shifts with remaining openings, or none | Volunteer → Find a shift | Filters apply only when you press the button. Date range is validated. Cards show "x of y staffed · n remaining" |
| STY-15 Review a shift | Date, time, location, manager, responsibilities, preparation instructions | Shift details | All shown |
| STY-16 Sign up for a shift | Not already assigned → Sign up → record one assignment, or report "full" without exceeding capacity | Shift details | Rule `signUp`, with a separate message for each outcome (see comments) |
| STY-17 View my confirmed shift | Confirmation, current date/time, location, manager, responsibilities, arrival instructions | My shift | Shows the confirmation time and live date/time, which reflect manager changes |
| STY-18 View shelter information for editing | Authorized manager → form with saved values, plus who saved and when | Edit shelter information | "Last saved by … · time". Managers of other providers see "You can't edit this shelter" |
| STY-19 Update shelter details | Validate, publish with manager name and time, or flag invalid entries and leave the listing unchanged | Edit shelter information | Rule `validateShelter`/`saveShelter`: inline errors plus an error summary. Nothing is published when validation fails |
| STY-20 Discard unsaved changes | Restore saved values without changing the public listing | Edit shelter information | **Discard unsaved changes** (enabled only when there are edits) shows a confirmation |
| STY-21 Set up recurring events | Valid details → Continue to schedule → keeps all fields and opens schedule setup without publishing | Create an activity, step 1 | Details are kept as a draft and survive leaving the page. Nothing is published |
| STY-22 Publish recurring activity | Publish future occurrences with their own capacities; never open past or canceled ones | Step 2 → Activity page | Rule `publishActivity`: past dates are excluded, skipped dates are saved as canceled, and each date has its own capacity, slots and volunteer shift |
| STY-23 Change one occurrence | **This occurrence** + valid changes → only that date changes | Activity → Dates → Edit | Rule `updateOccurrence` with **This occurrence** or **This and future** |
| STY-24 Receive schedule updates | A date, time or location change notifies assigned volunteers with the revised details | Volunteer home and My shift | A notice is created for every assigned volunteer, with the new details. Cancellations notify too |
| STY-25 View event participants | Assigned volunteer → names, references, statuses, totals, plus a "not checked in" filter | Check-in page | Only check-in volunteers for that event can open it (privacy) |
| STY-26 Find a registered participant | Preferred name → matches with reference and status, or none | Check-in page | Search by name or reference, with a "no registration matches" state |
| STY-27 Check in a participant | Record arrival and time exactly once; update totals | Check-in page | Rule `checkIn`: a second attempt is refused and the button becomes "Already checked in" |

## 2. Story-review comments (fixed)

| Comment | Resolution |
|---|---|
| 5.1.1 Needs a story for opening Find services. *What if the address is incorrect? Any verification?* | Find services is the home screen and **Services** tab. Every query is verified: empty input, short input, malformed ZIP ("ZIP codes have 5 digits"), unknown ZIP, and unknown place ("We couldn't find … Try: Oakland…"). Nothing is searched until the place resolves |
| 5.1.7 Needs a story for viewing community events | **Events** tab: event list → View event |
| 5.1.8 *What service types are available? Be specific.* | A fixed list of exactly **Meals, Laundry, Showers, Clothing, Benefits** (`SERVICE_TYPES`), each with a description shown in the filter and in Create activity |
| 5.1.9 New registrations must be saved; more stories for the scenarios | Registrations are saved in localStorage with a reference and listed under **Saved → My registrations**. Separate scenarios: success, missing name, duplicate name (confirm), full, ended, canceled |
| 5.1.11 *Creation of new shifts must be specified* | Publishing an activity with volunteer slots creates one shift per date (`publishActivity`). Changing a date's slots changes that shift |
| 5.1.12 *What does checking current staffing mean? Rules? More than one scenario* | Staffing rules are written out in the app (`STAFFING_RULES`): confirm only while an opening remains; no duplicates; no overlapping shifts; sign-up closes at shift start; canceled shifts closed. Each outcome has its own message and next step |
| 5.1.14 *Missing a story to create a new shelter* | **Add a shelter** (Overview and Shelters table) uses the same validation. New shelters also become activity locations |
| 5.1.17 *Are all fields mandatory? What happens with invalid information?* | Required: title, type, location, start, end, capacity, volunteer slots (marked *). Optional: access requirements, comment. Invalid entries show inline plus a summary and you stay on step 1 |
| 5.1.18 *Can one publish missing or invalid data?* | No. `publishActivity` re-validates details and schedule; on failure it returns you to the step with errors and says "Nothing was published" |

## 3. Think-aloud incidents (fixed)

| Participant / incident | Fix |
|---|---|
| P1-1 Search bar disappeared after Search | The search form stays at the top. Results appear below it, and the query is kept in the URL |
| P1-2 Nearest shelter unclear | Results are sorted by distance, the first card gets a **Nearest** tag, and each card shows distance |
| P1-3 Bottom menu inconsistent between shelters and events | One bottom bar for each role (Services · Events · Saved, or Services · Events · Shifts · Check-in) on every public screen |
| P1-4 Not obvious an event is free | **Free** tag on every event card and event page |
| P2-1 Duplicate date on the first event-details page | Step 1 has no date fields. Dates are only on step 2 |
| P2-2 No search bar on check-in | **Find participant** search (STY-26) |
| P3-1 Search by shelter name | Name and street matching in the shelter search |
| P4-1 Repeats dropdown not clickable | A working **Repeats** select (Weekly / Every day) plus a **One-time / Recurring** toggle |
| P5-1 Create event jumps to provider view | Every manager screen stays in the same forest "Provider workspace" navbar |
| P6-1 (High) Sign-up flow unclear | Shift lists show only **View details**. **Sign up** is on the details page and leads to a confirmation page |
| P6-2 Apply shift filters doesn't work | Filters apply when you press **Apply shift filters**, with validation and a **Clear filters** button |

## 4. Business rules (F26SHS-TXT-28)
- Guests browse without an account; registration needs only a preferred name. ✔
- Only approved managers can edit their provider's shelters and events (`canManage`). Sam can't edit Harbor House. ✔
- Registrations and sign-ups are confirmed only if capacity remains; past and canceled events can't be registered for. ✔
- Every listing shows its last-updated time. Freshness: green under 6 h, amber 6–24 h, amber + "stale" over 24 h. ✔

## 5. Interaction framework
- **Phone first, responsive.** Designed at 375–390 px; at 760 px and up, cards use a grid and pages split into two columns; at 900 px and up, a top navbar replaces the bottom bar.
- **Transient vs sovereign postures.** Key facts are on the cards; managers get full forms, a dashboard and a table.
- **Design principles.** Essential info first, freshness on everything, labeled actions ("Check availability & register", "Save & publish changes"), and optional comment fields everywhere.
- **Patterns.** Navigation tabs (bottom bar plus Shelter/Events toggle), search filters, accordions, input feedback (inline errors plus summaries and confirmations) and structured format (time dropdowns, date pickers, number fields).

## 6. Heuristic evaluation fixes (Team Healthcare, 46 problems)

**Severity 4 and 3 (all fixed)**

| Problem | Evaluator(s) | Fix |
|---|---|---|
| Events locked to Today / 7 / 30 days (sev 4) | Michael | **Pick dates** adds a validated From–To range |
| Can't cancel an event registration (sev 3) | Arthur, Michael, Jun, Kush | **Cancel registration** with a confirmation step, on the event page, the confirmation page and Saved. The spot is released (`cancelRegistration`) |
| Can't cancel a shelter reservation (sev 3) | Ivy | Not applicable: shelters can't be reserved (STY-8, "viewing does not reserve a bed"). The cancellation she asked for is covered by cancelling event registrations |
| No Help or FAQ (sev 3) | Arthur (also Jun, Samiyah sev 1) | **Help** page (navbar, account menu, footer): task answers, a status-label key, event types including Benefits, 911/211. Results link to "What do the labels mean?" |
| Search errors not announced (sev 3) | Arthur | Error container has `role="alert"` / `aria-live="assertive"` |
| "Use my location" takes too much space (sev 3) | Michael | Now a compact chip in one quick-pick row |
| Manager table overflows on mobile; events empty until Search (sev 3) | Samiyah | Stacked cards on phones, table on wider screens. Events list all upcoming Bay Area events before a search |
| "Discard unsaved changes" doesn't revert (sev 3) | Samiyah | Restores every field, is disabled when there are no edits, asks for confirmation and confirms beside the buttons. Verified in the browser |
| Location lost switching Shelter ↔ Events (sev 3) | Jun | The last location is remembered and the results load automatically on the other tab |

**Severity 2 and 1 (fixed where they made sense)**
- **Naming:** "Shelters" used for the tab, toggle and headings. Manager screens say "activity" throughout. Editor labels match the public page ("Shelter name", "Provider notes"). The Shelter/Events toggle is kept, as the interaction framework specifies.
- **"Spots"** instead of "places".
- **A failed search clears old results.**
- **"Remove from saved"** button, with "Saved on this device" as a note. Saved items can also be removed from the Saved page.
- **Same button order on every shelter card**, with accessible names ("View details for …").
- **Information shown once:** one freshness line per card (clock time plus "ago"), one merged notice, and no repeated bed counts. Plain sections replace one-line accordions. The bar is labeled "beds taken".
- **Shelter filters:** Beds now, Intake today, Families, Women, Youth, Pets OK, Wheelchair access, plus "Clear all". Managers set "Who it serves".
- **Recurring events grouped into one card,** with chips for the other dates.
- **City and ZIP autocomplete.** Quick picks stay visible. Sort note made more visible. Results get an H2 heading.
- **Role-aware intro text.** The role is always shown in the header. The same core tabs (Shelters · Events · Saved) appear for every public role. The parent tab stays highlighted on detail pages.
- **Already registered on this device:** shows the registration instead of a blank form, with "Register another person".
- **Undo a mistaken check-in;** withdrawal message with **Undo**.
- **Manager form:** daily fields first, Listing and Intake collapsible (they open automatically on errors), overnight intake must be confirmed, and leaving with unsaved changes prompts first.
- **Quick bed update** (− / + stepper and Publish, status set from the count) on the Overview, as in the style guide.
- **Past activity dates** folded into a "Past and started dates" section. The date editor opens right under the selected date.
- **Shift rules** shown above the shift list and beside Sign up.

## 7. Style guide conformance
Colors, type scale, buttons (pill, 56/48/44 px), status chips (filled, with icon and word), outlined tags, freshness dots, alerts that always state a next step, progress bars (amber at 80 %, numbers as text), list groups, cards (status → when → how to get there, actions at the bottom), cream public navbar and forest provider navbar, mobile bottom bar, segmented pill and underline tabs, striped table with a required "Last updated" column, arch thumbnail, Lucide icons with stroke 2, 3 px Ember focus ring with 4 px offset, 14 px minimum text and 44 px minimum touch targets.
