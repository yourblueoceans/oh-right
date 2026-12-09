# Welcome cover scene

`scene.html` is the three.js scene behind `src/assets/welcome/hero.webp` (no sticker) and
`sticker.webp` (the sticker patch, pressed on by CSS). We made it, so there is no license to track.

Re-render: `npm i three@0.170` in a scratch folder with `scene.html` and the Atkinson woff2 as
`font.woff2`, serve it, then `W=1600 H=1200 node render.cjs out.png "?sr=1.5708&cx=1.35&camz=12&w=1600&h=1200&so=0.26"`
(add `&nost=1` for the cover without the sticker). Crop to (306,112)-(1384,1032); the sticker
patch is 200px around (742,711) of the full frame. If the crop changes, update the
`.hero-sticker` percentages in `src/styles.css`.
