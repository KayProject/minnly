# Brand guide and interface foundations

Colours come from the Minnly brand sheet. Structure, sizes and behaviour follow Apple's Human Interface Guidelines as ported to the web. These values go into `src/ui/tokens.css` before any component, and new code is checked against them.

## Colour

### Brand
| Name | Hex | RGB | Use |
|---|---|---|---|
| Candy Apple Red | `#DD0426` | 221 4 38 | The gift itself: primary actions, the amount, the gift page header |
| White | `#FFFFFF` | 255 255 255 | Text and marks on red and Night; raised surfaces in light theme |
| Night | `#121212` | 18 18 18 | Text in light theme; the background in dark theme |

The brand sheet also carries a red ramp and a grey ramp; the tokens below take their steps from those ramps.

### Semantic tokens
| Token | Light | Dark | Contrast checked |
|---|---|---|---|
| `--bg` | `#F7F5F4` | `#121212` | |
| `--surface` | `#FFFFFF` | `#1C1C1C` | |
| `--label` | `#121212` | `#FFFFFF` | 17.2 : 1 / 17.0 : 1 |
| `--label-secondary` | `#5C5A58` | `#A3A09D` | 6.3 : 1 / 7.2 : 1 |
| `--accent` | `#DD0426` | `#FF4D63` | 4.7 : 1 on bg / 5.8 : 1 on Night |
| `--on-accent` | `#FFFFFF` | `#FFFFFF` | 5.1 : 1 on red |
| `--separator` | `rgba(18,18,18,0.12)` | `rgba(255,255,255,0.14)` | |
| `--success`, `--warning` | set at build time, checked to 4.5 : 1 | | |

Brand red on Night is 3.7 : 1, below the 4.5 : 1 needed for text, so dark theme uses `#FF4D63` for red text and keeps `#DD0426` for filled surfaces under white text.

**Override, stated.** The page background is `#F7F5F4`, not pure white: the house rules forbid pure white page backgrounds. White stays for raised surfaces, for text on red and Night, and for the mark.

## Type

Sizes from the HIG iOS scale at the default size, in rem against a 16px root. Interface strings use the tight leading; running text opens to 1.5.

| Style | Size | rem | Line height | Weight |
|---|---|---|---|---|
| Large Title | 36 | 2.25 | 1.07 | 800 (display face) |
| Title 1 | 34 | 2.125 | 1.07 | 800 |
| Title 2 | 28 | 1.75 | 1.09 | 700 |
| Title 3 | 19 | 1.1875 | 1.13 | 600 |
| Headline | 16 | 1 | 1.16 | 600 |
| Body | 16 | 1 | 1.16 (1.5 for paragraphs) | 400 |
| Caption 1 | 15 | 0.9375 | 1.17 | 400 |
| Caption 2 | 14 | 0.875 | 1.18 | 400 |
| Footnote | 13 | 0.8125 | 1.19 | 400 |

12px is the floor for anything a person must read. Hierarchy comes from weight and colour before size.

**Faces.** The brand sheet sets names in a heavy geometric sans in capitals. Display: a self-hosted heavy geometric sans for titles and the gift amount (candidate to approve at the art-direction round). Body: the system stack `-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif`. Fonts are self-hosted; nothing is requested from a font CDN at runtime. Not Geist, not Space Grotesk.

## Spacing

One rhythm on a 4px base: `4 8 12 16 24 32 48 64 96`. Nothing in between.

| Relationship | Step |
|---|---|
| Inside a control or row | 4 to 12 |
| Between items in a group | 12 to 16 |
| Card padding | 16 on phones, 24 above |
| Between groups | 24 to 32 |
| Between page regions | 48 to 64 |
| Phone edge margin | 16 plus the safe-area inset |

## Targets

44 x 44 px minimum hit region for anything tappable, with at least 8px between adjacent targets. A small glyph sits inside a larger padded target.

## Shape and elevation

| Token | Value | Use |
|---|---|---|
| `--radius-1` | 4px | Inputs, chips |
| `--radius-2` | 8px | Cards, the gift panel (matches the brand sheet's panels) |
| `--radius-pill` | 999px | Buttons, from the shared pill button |
| `--elev-1` | `0 1px 2px rgba(18,18,18,0.08)` | Raised cards |
| `--elev-2` | `0 8px 24px rgba(18,18,18,0.12)` | Menus, sheets |

## Motion

| Token | Duration | Use |
|---|---|---|
| `--motion-fast` | 150ms | Press, toggle |
| `--motion-base` | 250ms | Sheets, menus |
| `--motion-slow` | 400ms | The gift opening, once |

Under `prefers-reduced-motion: reduce`, movement is replaced by a fade of 150ms or less. Nothing loops. No skeleton loaders.

## Components

- Buttons: the shared pill button, themed with its `--pill-*` variables. No other button style.
- Dropdowns: the shared select menu. Never a native `<select>` for a visible choice.
- Icons only where unavoidable: Remix Icon, fill style for pictures, line style for arrows, carets and ticks. Never Lucide.
- The name is drawn, not typed: `Wordmark` (heavy blocks, sliver counters), set beside the mark at about cap height. The mark's bow carries a 34-unit stroke and a red knot of 140 by 168 with a 22-unit gap around it.
- Liquid Glass only on the floating functional layer (the top bar over the gift page), with a solid fallback and solid surfaces under reduced transparency.

## Voice

Plain, warm, short. The giver's message is the loudest text on the gift page after the amount. No emojis. No "It's not X, it's Y". Errors say what happened and what to do next.

## Don'ts

Gradients, radial orbs, neon or pastel colours, purple and black schemes, coloured left stripes, bento grids, three cards in a row, three pricing tiers, check-mark bullets, terminal mockups, sparkle icons, animated arrows, fake testimonials.
