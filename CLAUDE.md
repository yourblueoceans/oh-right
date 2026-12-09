# Oh Right! — notes for coding sessions

A dose log for two or more caregivers of a sick child. The user is a tired parent at
3 AM, one hand, often in the dark. Every screen must answer "who gave it, when, and is
it in date, in place?" faster than a text message would.

Stack: React 19 + Vite PWA, Firebase Firestore on the free Spark plan (no Blaze, no
Cloud Functions, no paid services). Merging to `main` deploys to heyohright.web.app.

## Design rules

The look is grouped surfaces, as Apple Health and Toss build them: a light, nearly neutral
page, white cards on it (a hairline instead of a shadow at night), near-black ink, one saturated
green for actions, amber only for notices. Tints of beige or a child's color under text made
everything look muddy (tester feedback 12-08); color goes into solid marks instead. Tokens live in `src/styles.css` `:root`; use them, never a raw
hex in a component.

These rules come from Anthropic's `frontend-design` skill, Paul Bakaus's
`impeccable` anti-pattern list and Vercel's Web Interface Guidelines, cut down to what
fits a medical utility. Legibility beats personality every time here: we are not a
landing page.

### Type and text
- One family: Atkinson Hyperlegible Next. Don't add a second font or a display face.
- Numbers use `tabular-nums` (already on `:root`). Times read `2h 10m ago`, not `2 hours and 10 minutes ago`.
- Use real typography: `…` not `...`, curly quotes in copy, a non-breaking space between a number and its unit (`5 mL`).
- Weight carries the hierarchy, not lighter gray (`--muted` is already near the 4.5:1 floor). 800 only for the medicine name, the "ago" time and solid buttons; 600 for who gave it and links; 400–500 in `--muted` for clock times, counts and strength. Section titles ("Today", "For emergencies") are 1.25rem 800 in full ink: size and weight say where a new part starts.
- Body text at least 1rem; nothing a parent must read under 0.85rem. Printed-label caps (below) and the captions under report numbers may go to 0.8rem.
- Plain American English, sentence case in copy, buttons and headings. Same word for the same thing everywhere ("care team", never "care group").

### The pharmacy label is our one signature
Inside a medicine card (home and report), the drug name is 800 weight in its own case
("Amoxicillin", not "AMOXICILLIN"): capitals hide a word's shape, which slows grandparents
and caregivers reading English as a second language. Short field labels (`PLAN`, `EXPIRES`,
`KEPT AT`) stay printed-label caps: 0.05–0.06em tracking, muted ink. Use caps nowhere else:
not on screen headings, chips, buttons or a child's name. The card head is the medicine's mark (`MedIcon`: its kind, white on the child's color, 48px rounded square, as Apple Health gives each medicine a colored shape), then the name at 1.3rem, with a hairline under the head so the name never blends into the dose time. It is always two lines, name then strength, with a `›` at the
right across both, so every card lines up whatever the name length. The head opens the
medicine's details (plan, reminder, Edit); the home card itself shows only the last
dose, who gave it, a thin line that fills from that dose to the parent's own plan time (amber once it passes), today's count and next time, and one full-width Log dose button at the bottom. Every card shows a kind picture; a medicine saved as "something else" takes one from its unit. Log dose is a tonal button (`btn-tonal`); the solid green is kept for Mark as given, the step that records. The mark takes the child's color (picked from six named swatches, never color alone: the child's heading and badge say the name), so whose medicine it is reads before the name. The same mark heads the details sheet, the confirm sheet, Medicines and History. The details sheet lists its facts one per row on a white grouped list, each row a picture in a soft green square plus a value. With two or more medicines, Today opens with one "now" panel on soft green (`--brand-soft`; a solid green block was tried 12-09 and read as too heavy): a short line of time from the last dose anyone gave (filled check, by whom) to the next plan time (open clock), each with the child's badge. Next is the soonest plan time across every scheduled medicine (`upNext`): one that just passed leads, one missed by more than a whole interval drops out, and the following one or two show small under it. Never a black slab or a solid color slab; it is the one colored block on the screen. It is the one big-number block; don't add another. Emergency medicines (EpiPen, rescue inhaler) sit under "For emergencies" and answer "in date, in place" instead: expiry month, where it's kept, and a recent use as big as a dose.

### Read by picture and number, not grammar
Some caregivers read English as a second language; some are grandparents. A fact on a card
or a list row is an icon plus a value (`✓ 2 doses`, `◷ Dec 6, 2:44 PM`, a person's circle
plus their name), never a sentence like "2 doses · last Dec 6 by Dan". Use the plainest
word for a state (Given, Next, Expires, Undo) and the same one everywhere. Space, not
lines, separates areas: the page is a step darker than its cards, lists sit on their own
surface, 32px between sections and 12px inside one. A form or a set of tips that sits on the page
goes on a `.panel` surface too, never loose text. A tab's title stands alone, with no gray sentence under it (Apple and Toss large titles); Today names the child there only when there is one. Each tab has one "How it works" button by its
title: a sheet of three or four picture steps, one plain line each. No manual pages. Copy is
family-neutral ("caregiver", "parent", example names, not Mom/Dad), and "care team", never "group".

### Copy that reads like a person wrote it
Ban these in UI text: "Seamlessly", "Effortlessly", "Elevate", "Unlock", "Empower",
"Your journey", "We've got you covered", "Oops!", exclamation marks outside the app
name, and em dashes used as a pause. A button says what it does (`Log dose`, not
`Submit`). Error text says what happened and what to do next, in one sentence.
Never give or imply a dose recommendation; warnings stay soft ("Logged 3 times today").

### Things that make a screen look AI-made (don't add more of them)
- Colored side-tab borders (`border-left: 4px solid`) on cards or notices.
- Gradient text, purple or blue gradients, glows behind cards, neon on dark.
- Glass cards. Glass is only for surfaces that float over scrolling content, as iOS 26 does: the sticky header, the tab bar, the toast, and the dimmed page behind a sheet. The tab bar floats 12px off the edges as one rounded bar (iOS 26, Toss) and stays nearly solid so its labels read over any card. The dim behind a sheet is dark and barely blurred: a heavy blur of a beige page read as gray mud.
- A small uppercase, wide-tracked "eyebrow" label above every heading (field labels on the medicine card are the exception above).
- "Big number + tiny label + three stat cards" as a default layout. Use it only where the number is the answer (the "last given" time).
- Cards inside cards; every section in its own rounded box with a shadow.
- Icons beside every heading or list item; emoji as icons. Icons do belong on every button you press (Save is a check, Close and Cancel an ✕, Next an arrow) and on facts read at a glance (where it's kept, expiry, kind of medicine, the plan's interval and limit, sticker or QR, an ingredient), and each notice kind has its own picture, because older caregivers and sitters new to English read the picture first. One set only: Lucide through `src/ui/components/Icon.tsx`, 2px stroke, sized to the text. An icon may draw itself on once (`<Icon draw />`, SF Symbols 7's Draw On) when the state it stands for has just appeared: a notice in the confirm sheet, the tab you just picked, the steps of How it works. Never on a timer or on every render.
- Bounce or elastic easing, things that float or pulse for no reason. No repeating highlight on a timer ("every 4 seconds"): eyes learn to skip it within a day, and WCAG 2.2.2 needs a way to stop anything that moves past 5 seconds. Mark the moment a state changes (a dose arriving, a plan time passing) once, then stay still.
- Pure `#000` / `#fff` surfaces, gray text on a colored background.

### Where things live (tab bar)
More than one child: each child's list sits under its own heading (`.kid-group`, no wash behind the cards: the marks carry the color), and its heading has a rounded-square initial badge (caregivers are circles) and folds that child's list; folded, it still says the count and the last dose. Today never folds a card by default (the answer must show without a tap). History folds each medicine to one line and older days to their date; print shows everything.

Four tabs at the bottom, icon plus one word: **Today** (dose cards, emergency cards, today's records),
**Medicines** (every medicine for each child: add, edit, hide; emergency expiry and place;
School handoff; stickers), **History** (the report), **Team** (care team, invites, the printable Sitter guide, your name, another
phone, feedback, need-help-now numbers, about, leave). A tab navigates, it never acts: "Log dose" and "Add a medicine" are
buttons on a screen, not tabs (Apple HIG). Switching tabs doesn't slide; pushing into a page under a
tab (School handoff) does, with a Back button. Sheets cover the bar. A sticker tap, first setup and
joining have no bar. Don't add a fifth tab; a new area goes inside one of the four.

### Layout and alignment
- Spacing comes from a 4px grid (4, 8, 12, 16, 24, 32). No 13px or 18px one-offs in new code.
- Text, buttons and card edges in one column share the same left edge. Check it at 320px.
- Long medicine names wrap on whole words; never break mid-word, never overflow.
- Must work at 320px wide and at 200% text size without horizontal scroll.

### Touch, focus, motion
- Touch targets at least 48×48px, primary action within thumb reach at the bottom.
- Every dialog: Esc closes, focus moves in, and returns to the button that opened it.
- Visible focus ring (`--ring`) on everything focusable.
- Motion only shows cause and effect: a dose landing in its card, a record arriving from the other phone, a number rolling when it changes, a sheet opening, a sticker's label pressing on, the read-back of a card that has a dose you haven't seen yet, and the one outline on a card that a tap in the "now" panel pointed to. Opening the app (a fresh load, or back after a minute away) plays one short arrival on Today's answer and nothing else: the check is pressed on, the time settles, the line from the last dose fills to where you are now on every card, and the cards rise into place one after another (position only, never opacity; about 1 s). A card you just recorded on, or that the "now" panel pointed to, gets one wash of the action green across it that fades (behind the text, never over it). The answer is readable from the first frame; tab switches move nothing. Today waits (up to 1.5 s) until every list has answered, so it appears whole instead of jumping. The Welcome screen opens on a full-bleed `--brand-soft` cover holding the headline and its proof: two cards of the real app stacked with depth (Dan's phone behind, yours in front with the now panel's last-given and next). No illustrations or 3D renders (a rendered bottle was tried 12-09 and read as cheap); the real UI is the picture. Its example (Dan presses once, it lands on yours) is the one place motion plays on its own, once, before anyone depends on the app. No logo splash: the first frame is the app's own paper color (Apple HIG, Launching). Use the curves in `styles.css` (`--spring` is iOS's critically damped spring: quick start, long soft landing, no overshoot; `--spring-calm` slower still); never a visible bounce. Keep travel short (about 12px), scale gentle (0.82 at most for a mark, 0.975 for a press) and blur at 2px or less, so things glide instead of pop. Presses give under the finger fast (~120ms) and settle back slower (~420ms). Nothing moves under `prefers-reduced-motion`.
- Night mode is dim and warm; check contrast in both schemes (WCAG AA, 4.5:1 for text).

## Before you open a UI pull request
1. `npm run build` and `npm test` pass.
2. `npm run test:e2e` passes, including `e2e/layout.spec.ts` (320px) and `e2e/accessibility.spec.ts` (axe).
3. Screenshots of every changed screen at 320px and 390px, light and dark, attached to the PR.
4. Read every new string out loud once. If it sounds like an ad or a chatbot, rewrite it.
