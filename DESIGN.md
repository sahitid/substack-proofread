# Proofread design kit — "ink & paper"

The product is a proofreading desk for writers. The design should feel like
an editor's marked-up manuscript: warm paper, dark ink, one orange pen.
Editorial print, not software chrome. Inspirations: Wispr Flow's blog
(EB Garamond display type, cream paper, hairline rules, hand-drawn line
ornaments) and ReadMe's restraint.

## Principles

1. **Paper, not panels.** One warm cream surface; white only for things that
   are literally pages (the manuscript sheet, cards). No gradients, no glows.
2. **Ink does the work.** Hierarchy comes from type size and weight, not from
   boxes and shadows. Borders are 1px ink-tinted hairlines; shadows are
   nearly banned.
3. **One orange pen.** Substack orange is THE accent — the logo, the primary
   action, the underline flourish. If two orange things compete on one
   screen, remove one.
4. **A human hand.** The flourishes are drawn lines (loops, underline
   strokes), not geometric decorations. No emoji in the interface.
5. **Left-aligned and unafraid of air.** Editorial layouts read left. Section
   breaks are hairline rules, not background changes.

## Color

| Token          | Hex       | Use |
| -------------- | --------- | --- |
| paper          | `#FAF6EB` | page background |
| card           | `#FFFFFF` | sheets, cards, inputs |
| ink            | `#232019` | headings, body text, primary borders-on-hover |
| ink-soft       | `#4A443B` | body on cream |
| ink-muted      | `#5E574B` | secondary text |
| ink-faint      | `#94897A` | metadata, placeholders |
| ink-whisper    | `#ABA091` | disabled, timestamps |
| rule           | `#E1D8C5` | hairlines, card borders |
| rule-soft      | `#EDE6D6` | subtle inner rules |
| wash           | `#F4EEE1` | hover fills, code blocks |
| orange         | `#FF6719` | THE accent (Substack nod) |
| orange-deep    | `#D4551A` | orange text on paper (AA) |
| orange-wash    | `#FBEEE1` | active-state fills |
| ins-green      | `#2E7A44` | suggested insertions |
| del-red        | `#A6402E` | suggested deletions |
| amber-wash     | `#FFF7E0` / border `#EAD9A0` | lock notices |

## Type

- **Display & headings:** EB Garamond (variable, w/ true italics). Headlines
  are large (40–80px), tight leading (1.05–1.12), with ONE italic accent
  word. Section headings follow the pattern `Your <em>drafts</em>`.
- **UI & body-on-cream:** Public Sans. 14–16px, normal weight; semibold for
  emphasis. Never bold-everything.
- **Manuscript body (the editor):** EB Garamond 19px / 1.75 — the draft
  should read like a book page.
- Small labels: 11–12px Public Sans semibold, sentence case (no
  TRACKING-WIDE-UPPERCASE labels except tiny status chips).

## Shape & surface

- Radii: 8px cards/buttons/inputs, 10px the manuscript sheet, 4px status
  chips. Full-round only for dots and avatars.
- Borders: 1px `rule` on white; hover darkens border toward ink; focus ring
  is a 1.5px orange border, no glow.
- Shadows: none, except the manuscript sheet (one whisper: `0 1px 2px
  rgba(35,32,25,.05)`) and floating overlays (modals, toasts).
- Buttons: flat fills, 8px radius, 1px border. Primary = orange fill +
  orange-deep border. Secondary = white fill + rule border. Hover = fill
  shift only — nothing moves or lifts.

## Iconography

- Drawn-line icons, 1.7px stroke, round caps, 16–17px, `currentColor`.
- No emoji anywhere in the UI (the footer's 🧡 is copy, not UI, and stays).
- Ornaments are hand-drawn strokes: the headline underline flourish and the
  loop squiggle. Slight imperfection is the point; never use geometric
  swooshes or gradient blobs.
- The logo (orange rounded square, white rule + caret) is untouchable.

## Motion

- Editing states (suggestions, presence dots, demo vignettes) may animate;
  chrome may not. 120–160ms ease fills, no translate/scale hovers.
- Respect `prefers-reduced-motion` with fully-informative static frames.

## Voice

- Sentence case everywhere. Short declaratives. No em dashes.
- Substack is always named plainly ("Push to Substack", "Log in with
  Substack") — the product is proudly a companion, not a clone.
