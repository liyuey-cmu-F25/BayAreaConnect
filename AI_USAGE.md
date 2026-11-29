# AI usage

**Tool:** Claude Code (Anthropic, model Claude Opus 5.5), running in VS Code.
**Scope:** Building and deploying the first product increment (this repository).

> The full chat transcript should be exported from Claude Code and attached next to this file as `ai-chat-history.md` (in VS Code: open the conversation → … → Export). The summary below records the prompts and what was done with the output.

## Prompt 1 (team member, verbatim)
> I need to finish this application. here is the requirement REQUIREMENT MUST BE FOLLOWED 100% . here are user stories including MVP Following is comment on userstory, which need to be fixed when implementing functionality. here is style guide THE APPLICATION MUST FOLLOW STYLE GUIDE EXACTLY "The style guide plays the role of the UI visual requirements. Link to your deployed style guide: https://sammyr-cmu-f25.github.io/bay-area-together-styleguide/ Links to the style guide sources: https://github.com/sammyr-cmu-F25/bay-area-together-styleguide" and here is link to figma interactive framework https://www.figma.com/design/FOItha73nh7XCOuKyLa2pu/Task4?node-id=72-354&t=LdajpiH3eFNTffjn-0. LET ME KNOW IF YOU CANNOT ACCESS ANY OF THIS. IF YOU CAN ACCESS THIS. BUILD AN APPLICATION AND DEPLOY. UPDATE ME INCREMENTALLY

**Inputs the AI read:** `requirement.txt`, `userstory_comments.txt`, the Jama exports `16663_Requirements.doc` (23 user stories, NFRs, business rules and 28 embedded prototype screenshots) and `16662_Prototype.doc` (interaction framework and think-aloud reports), plus the deployed style guide (HTML, CSS and images).
**Not accessible:** the Figma file (HTTP 403, private). The style guide's GitHub source repo was also not found (private), but the deployed page contains the same CSS. The prototype screenshots embedded in the Jama export were used instead of Figma.

## Prompt 2 (team member, verbatim)
> can you prompt me a way to help you access figma it is important

**AI output:** three options: a Figma personal access token with read-only scope, exporting frames to PNG, or making the link public. **Used:** reported to the team; no token was supplied during this session.

## What the AI produced, and how it was used

| Output | Status |
|---|---|
| Style guide CSS copied verbatim into `src/styles.css` (Part 1) | **Used as-is** |
| App layout CSS built from style guide tokens (Part 2) | **Used** |
| Business rules (`rules.js`), including the answers to every story-review comment (service types list, staffing rules, required fields, address verification, shelter creation, shift creation, publish validation) | **Used**; to be reviewed by the team against Jama, and the Jama stories updated to match |
| Screens for all 23 stories, matching the prototype screenshots | **Used** |
| Fixes for all 11 think-aloud incidents | **Used** |
| Demo seed data (shelters, events, shifts, people) | **Used** (invented data; see README Limitations) |
| 29 unit tests | **Used** |
| README, traceability matrix, this file | **Used** |
| Revisions made during the session after visual testing: "Oakland" search wrongly matching "West Oakland …" by name (fixed: an exact city name wins); buttons overflowing at 390 px (fixed); account pill wrapping on small phones (fixed); every seeded event looking "stale" (fixed); featured check-in event moved to dinner after 1 PM so the demo always has a live event | **Revised** |
| A dynamic "today's event" time window that changed with the clock | **Ignored**, in favour of the lunch/dinner choice |

## Follow-ups for the team
- Update the Jama user stories with the specifics now implemented (see `REQUIREMENTS_TRACE.md` §2).
- Review the demo data names, addresses and phone numbers (all fictional, 555 numbers).
- After the Heuristic Evaluation Lab, fix severity 3–4 issues.
