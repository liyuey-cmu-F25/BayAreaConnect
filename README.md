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
| Volunteer (Emma Chen) | Account menu (top right) → **Sign in** → *Continue as Emma* | **Shifts**: three open sample shifts. Open *Donation sorting* → **Sign up**; *Evening intake desk* shows a full shift. **Check-in**: sign up for the *Riverside family dinner check-in*; on the event day open it under **Check-in**, search a name and **Check in participant** |
| Manager (Sophia Ruiz, Harbor House Outreach) | Sign in → *Continue as Sophia* | **Quick update** beds on the Overview, or **Edit shelter information** to change hours, then **Save & publish changes** or **Discard unsaved changes**. **Create new event**: enter details → schedule → **Publish recurring activity**. **Activities → Manage dates → Edit** one date |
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

### Backend with real-time updates (optional)
Without a backend, the app runs in **demo mode** and data stays in each browser. With the backend, everyone shares one database. When anyone creates, updates or deletes a shelter, shift, registration or activity date, every open screen updates within a second. The footer shows **Live updates on**.

1. `cp .env.example .env` and fill it in (each setting is explained in the file).
2. **Database:**
   - **Supabase:** set `SUPABASE_URL` and `SUPABASE_SECRET_KEY`, then paste [`server/supabase/schema.sql`](server/supabase/schema.sql) into Supabase → SQL Editor → Run, **once**.
   - **SQLite (no account needed):** leave the Supabase values empty.
3. `npm run server` starts the API on http://localhost:8787. It seeds the sample data **only if the database is empty** and never wipes existing data. Every sample (hard-coded) event date gets sample participants: upcoming dates are partly filled (spots stay open) and ended dates get attendance and volunteers. This runs at start-up and every hour; real registrations are never changed. Set `SAMPLE_HISTORY=false` to turn this off.
4. Point the front end at it with `VITE_API_URL=http://localhost:8787` in `.env`, then run `npm run dev`. For one URL that serves both the app and the API, use `npm run build` with `VITE_API_URL=/` and then `npm run server`.
5. `npm test` runs the rules and backend tests. `npm run test:supabase` checks your real Supabase project and then undoes its test changes.
6. `npm run test:remote` tests the **live** site (GitHub Pages + Render + Supabase) in a real Chrome browser at phone width: 45 checks across guest, volunteer and manager flows, live updates, capacity under load and API safety. It undoes every change and confirms the sample data is unchanged.

**How it works:** the browser sends each action (register, sign up, save shelter, …) to `POST /api/action`. The server applies the **same business rules** as the front end, one action at a time, so two people can never take the last spot. It saves the changed rows in one database transaction, then pushes them to every browser over Server-Sent Events (`GET /api/events`). Other endpoints: `GET /api/state` (all data) and `GET /api/health`. `POST /api/admin/reset` (header `x-admin-key: ADMIN_KEY`) deliberately restores fresh sample data for everyone.

**Deploy:** the `Dockerfile` builds the app and serves it with the API from one URL. On Render: New → Blueprint → this repo ([`render.yaml`](render.yaml)), then enter `SUPABASE_URL` and `SUPABASE_SECRET_KEY`. To make the GitHub Pages site use the backend instead, add a repository variable `VITE_API_URL` and set `ALLOW_ORIGIN` on the server.

## Technology stack

| Layer | Choice |
|---|---|
| UI | React 18 (function components and hooks) |
| Routing | React Router 6 (`HashRouter`, so deep links work on GitHub Pages) |
| Build | Vite 5 |
| State and storage | React context. Demo mode uses **localStorage**; server mode uses the backend plus live patches |
| Backend | Node.js 24 (`node:http`, no framework), Server-Sent Events for real time |
| Database | **Supabase Postgres** (via its REST API and one transactional SQL function), or SQLite (`node:sqlite`) for local use |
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
- **Demo mode vs server mode.** The public GitHub Pages site runs in demo mode (data stays on each device) unless `VITE_API_URL` is configured. Server mode shares data and updates live, but needs the backend deployed somewhere that keeps running (Render's free tier sleeps after inactivity, so the first visit can take about 30 seconds).
- **Sample data in server mode** is seeded once, with dates relative to that day. Over time it ages; an admin can restore fresh sample data with `POST /api/admin/reset`.
- **Hard-coded demo data.** The 9 shelters, 4 providers, activities, shifts, registrations and users are invented. Dates are generated relative to *today* in America/Los_Angeles so the demo always looks current.
- **Sign-in is simulated.** You choose a demo account; there are no passwords and no account creation. The backend trusts the chosen account, so it isn't secure against someone pretending to be a manager.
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
