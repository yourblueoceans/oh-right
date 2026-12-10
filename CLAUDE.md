# Oh Right! — notes for coding sessions

A dose log for two or more caregivers of a sick child. The user is a tired parent at
3 AM, one hand, often in the dark. Every screen must answer "who gave it, when, and is
it in date, in place?" faster than a text message would.

Stack: React 19 + Vite PWA, Firebase Firestore on the free Spark plan (no Blaze, no
Cloud Functions, no paid services). Merging to `main` deploys to heyohright.web.app.

## Design rules

**`docs/DESIGN.md` is the one design standard.** Read it before any change to a screen, style,
icon, motion or UI string. It holds the color and type tables, the medicine card anatomy, button
levels, the motion list, copy rules, what was rejected and why, and a list of places the code
still breaks the standard. If a request conflicts with it, change `docs/DESIGN.md` first (with a
line in its decision log), then the screen. Tokens live in `src/styles.css` `:root`; use them,
never a raw hex in a component.

The short version, for when you only touch logic:
- Order when rules collide: medication safety > readable in 3 seconds > consistency > personality.
- Grouped surfaces (Apple Health, Toss): light page, white cards, near-black ink, one green for
  actions, amber only for notices. A child's color goes into solid marks, never tints under text.
- One font (Atkinson Hyperlegible Next), `tabular-nums`. Weights 400/500/600/800 only. Caps only
  for the short field labels inside a medicine card (`PLAN`, `EXPIRES`, `KEPT AT`).
- Doses: non-breaking space before the unit (`5 mL`), no trailing zero, always a leading zero
  (`0.5 mL`), mL for liquids (no tsp, cc), no QD/q6h. Never give or imply a dose recommendation.
- A fact is an icon plus a value, not a sentence. Lucide only, via `src/ui/components/Icon.tsx`.
- 4px grid, 48px touch targets, works at 320px and 200% text, AA contrast in light and dark.
- Motion only for cause and effect, once, on `--spring`; nothing on a timer; nothing under
  `prefers-reduced-motion`.
- Four tabs (Today, Medicines, History, Team). No fifth tab; tabs navigate, never act.
- No AI tells: gradients, glows, glass cards, side-tab borders, eyebrow labels, 3D or drawn
  illustrations, "Seamlessly"/"Unlock"/"Oops!", exclamation marks outside the app name.

## Before you open a UI pull request
1. `npm run build` and `npm test` pass.
2. `npm run test:e2e` passes, including `e2e/layout.spec.ts` (320px) and `e2e/accessibility.spec.ts` (axe).
3. Screenshots of every changed screen at 390px light and dark; the full 320px and 390px set (and videos for motion) only just before merge.
4. Read every new string out loud once. If it sounds like an ad or a chatbot, rewrite it.
