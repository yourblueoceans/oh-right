# Oh Right! — notes for coding sessions

A dose log for two or more caregivers of a sick child. The user is a tired parent at
3 AM, one hand, often in the dark. Every screen must answer "who gave it, when, and is
it in date, in place?" faster than a text message would.

Stack: React 19 + Vite PWA, Firebase Firestore on the free Spark plan (no Blaze, no
Cloud Functions, no paid services). Merging to `main` deploys to heyohright.web.app.

## Design rules

The look is a pharmacy label: warm paper, near-black ink, one deep green for actions,
amber only for notices. Tokens live in `src/styles.css` `:root`; use them, never a raw
hex in a component.

These rules come from Anthropic's `frontend-design` skill, Paul Bakaus's
`impeccable` anti-pattern list and Vercel's Web Interface Guidelines, cut down to what
fits a medical utility. Legibility beats personality every time here: we are not a
landing page.

### Type and text
- One family: Atkinson Hyperlegible Next. Don't add a second font or a display face.
- Numbers use `tabular-nums` (already on `:root`). Times read `2h 10m ago`, not `2 hours and 10 minutes ago`.
- Use real typography: `…` not `...`, curly quotes in copy, a non-breaking space between a number and its unit (`5 mL`).
- Body text at least 1rem; nothing a parent must read under 0.85rem (the 0.72rem chart and fact labels are on the cleanup list).
- Plain American English, sentence case. Same word for the same thing everywhere ("care team", never "care group").

### Copy that reads like a person wrote it
Ban these in UI text: "Seamlessly", "Effortlessly", "Elevate", "Unlock", "Empower",
"Your journey", "We've got you covered", "Oops!", exclamation marks outside the app
name, and em dashes used as a pause. A button says what it does (`Log dose`, not
`Submit`). Error text says what happened and what to do next, in one sentence.
Never give or imply a dose recommendation; warnings stay soft ("Logged 3 times today").

### Things that make a screen look AI-made (don't add more of them)
- Colored side-tab borders (`border-left: 4px solid`) on cards or notices.
- Gradient text, purple or blue gradients, glows behind cards, neon on dark.
- A small uppercase, wide-tracked "eyebrow" label above every heading.
- "Big number + tiny label + three stat cards" as a default layout. Use it only where the number is the answer (the "last given" time).
- Cards inside cards; every section in its own rounded box with a shadow.
- Icons beside every heading or list item; emoji as icons.
- Bounce or elastic easing, things that float or pulse for no reason.
- Pure `#000` / `#fff` surfaces, gray text on a colored background.

### Layout and alignment
- Spacing comes from a 4px grid (4, 8, 12, 16, 24, 32). No 13px or 18px one-offs in new code.
- Text, buttons and card edges in one column share the same left edge. Check it at 320px.
- Long medicine names wrap on whole words; never break mid-word, never overflow.
- Must work at 320px wide and at 200% text size without horizontal scroll.

### Touch, focus, motion
- Touch targets at least 48×48px, primary action within thumb reach at the bottom.
- Every dialog: Esc closes, focus moves in, and returns to the button that opened it.
- Visible focus ring (`--ring`) on everything focusable.
- Motion only shows cause and effect (a dose landing on the list, a sheet opening): 150–250ms, ease-out, and nothing moves under `prefers-reduced-motion`.
- Night mode is dim and warm; check contrast in both schemes (WCAG AA, 4.5:1 for text).

## Before you open a UI pull request
1. `npm run build` and `npm test` pass.
2. `npm run test:e2e` passes, including `e2e/layout.spec.ts` (320px) and `e2e/accessibility.spec.ts` (axe).
3. Screenshots of every changed screen at 320px and 390px, light and dark, attached to the PR.
4. Read every new string out loud once. If it sounds like an ad or a chatbot, rewrite it.
