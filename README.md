# Bay Area Together

A phone-first web app for the **F26 Shelter and Homeless Services** team (CMU Silicon Valley). People can find shelters and free community events without an account. Volunteers can find shifts and check people in. Shelter managers can update listings and schedule recurring activities.

- **Live app:** https://liyuey-cmu-f25.github.io/BayAreaConnect/
- **Style guide (UI visual requirements):** https://sammyr-cmu-f25.github.io/bay-area-together-styleguide/
- **Requirements traceability:** [REQUIREMENTS_TRACE.md](REQUIREMENTS_TRACE.md), which maps every user story, story-review comment and think-aloud incident to the screen and rule that implements it.

## Operation instructions

### Use the deployed app
Open the live link on a phone or a laptop. You don't need to sign in to browse.

| Role | How to get there | What to try |
|---|---|---|
| Guest / person seeking help | Just open the app | **Shelters**: search `94607`, `Oakland` or `Harbor House` and try the filters. **Events**: pick a type or dates, open an event, register with a preferred name, then cancel it from **Saved**. **Help** explains the labels |
| Volunteer (Maya Chen) | Account menu (top right) → **Sign in** → *Continue as Maya* | **Shifts**: read the schedule-change notice, filter shifts, open *Donation sorting* → **Sign up**. **Check-in**: open today's event, search `Jamie`, **Check in participant** |
| Manager (Elena Ruiz, Harbor House Outreach) | Sign in → *Continue as Elena* | **Quick update** beds on the Overview, or **Edit shelter information** to change hours, then **Save & publish changes** or **Discard unsaved changes**. **Create new event**: enter details → schedule → **Publish recurring activity**. **Activities → Manage dates → Edit** one date |
| Manager of another provider (Sam Okafor) | Sign in → *Continue as Sam* | Shows the "approved managers only" rule: Sam can't edit Harbor House |

**Demo tools** (account menu): **Simulate connection loss** shows saved results with their sync time (Story STY-6). **Reset demo data** restores the starting data.

### Run locally
Requires Node.js 18 or later.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 34 business-rule tests (Vitest)
npm run build      # production build in dist/
# Deploy: push to main; GitHub Actions (.github/workflows/deploy.yml) tests, builds and publishes to GitHub Pages
```

## Technology stack

| Layer | Choice |
|---|---|
| UI | React 18 (function components and hooks) |
| Routing | React Router 6 (`HashRouter`, so deep links work on GitHub Pages) |
| Build | Vite 5 |
| State and storage | React context plus **localStorage** (no back-end) |
| Icons | Lucide (`lucide-react`, stroke 2), as the style guide specifies |
| Fonts | Manrope (headings) and DM Sans (body) from Google Fonts |
| Styles | Plain CSS. Part 1 is the style guide's `styleguide.css`, copied verbatim. Part 2 is app layout that reuses only style guide tokens |
| Tests | Vitest unit tests for every business rule |
| Hosting | GitHub Pages |

### Project structure
```
src/
  lib/        time.js (America/Los_Angeles), geo.js (location verification), rules.js (business rules),
              seed.js (demo data), store.jsx (localStorage state), rules.test.js
  components/ Layout (navbars, bottom bar), ui (chips, freshness, alerts, fields, accordion…), icons
  pages/      public/ (Find, ShelterDetail, EventDetail, Saved), volunteer/, manager/, SignIn
```

## Limitations (incomplete functionality and hard-coded data)
- **No back-end.** All data lives in the browser's localStorage, so each device has its own copy. Changes made on one phone are not visible on another. Use **Reset demo data** to start over.
- **Hard-coded demo data.** The 9 shelters, 4 providers, activities, shifts, registrations and users are invented. Dates are generated relative to *today* in America/Los_Angeles so the demo always looks current.
- **Sign-in is simulated.** You choose a demo account; there are no passwords and no account creation.
- **Location search uses a built-in Bay Area list** (16 cities and their ZIP codes) instead of a geocoding service. Street addresses are checked by their city or ZIP only, and distances are straight-line estimates.
- **"Use my location"** maps GPS to the nearest listed city.
- **Call shelter** and **Directions** hand off to the device's phone app and to Google Maps. They need a phone or a browser with a calling app.
- **Schedule-change notices** appear only inside the volunteer workspace on the same device. No SMS, email or push.
- **Offline mode** is detected from the browser's online status, or with the demo toggle. Only the last shelter search is saved for offline use.
- **Check-in** opens only on the event day; mistaken check-ins can be undone the same day. Walk-ins (people who didn't register) can't be added yet.
- **Registrations** can be canceled only on the device where they were made.
- A map view, languages other than English, and the provider partner/team sections in the style guide's navbar are not part of the first increment.

## AI usage
AI (Claude Code) was used to build this increment. See [AI_USAGE.md](AI_USAGE.md) for the prompts, the chat history and which parts of the AI output were used, revised or ignored.
