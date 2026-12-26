# Interface

## Typefaces

Installed from npm, bundled with the game and served from the same origin. Only the four Latin WOFF2 files named here
are used. Both families are under the SIL Open Font License 1.1 (OFL-1.1); the licence text ships in each package's
`LICENSE` file.

| Family | Package | Files | Copyright | Upstream |
| --- | --- | --- | --- | --- |
| IM Fell DW Pica | `@fontsource/im-fell-dw-pica` 6.0.0 | latin 400 normal, 400 italic | © 2010 Igino Marini | iginomarini.com |
| Alegreya Sans | `@fontsource/alegreya-sans` 6.0.0 | latin 400 normal, 700 normal | © 2013 The Alegreya Sans Project Authors | github.com/huertatipografica/Alegreya-Sans |

## Drawings

Everything else in the interface is original work made for HOLLOWBOUND, drawn by code in this repository. No third-party
icon sets, controller artwork, textures or map images were used.

| Drawing | Source |
| --- | --- |
| Emblems of the eight characters, the seal, item, weapon and map icons | `src/ui/icons.ts` |
| Key caps, mouse and controller button glyphs | `src/ui/glyphs.ts` |
| Parchment texture | `src/ui/paper.ts` |
| Survey map: walls, hatching, washes, water, compass, frame | `src/ui/survey.ts`, `src/ui/map.ts` |
| Layout, rules, focus marks and bars | `src/ui/ui.css` |

Xbox and PlayStation button names and shapes are shown only to tell players which control to press. They are trademarks
of their owners, who have no part in this game.

## Checks

    npx vite --port 5188
    node tools/viewer/ui_shot.mjs OUTDIR all --w 1920 --h 1080
    node tools/viewer/ui_nav.mjs
