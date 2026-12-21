# M7 — Print-native Card/Object graphic system

Confirmed intent: one presentation/print-like fixed composition rendered consistently across page widths, **not** a conventional responsive layout.

## Model
- **Card** = equal CSS Grid with integer `columns` and `rows`. Cards can contain other Cards and single-payload **Items**.
- Each direct child occupies a zero-ambiguity 1-indexed **grid rectangle** `area:{x1,y1,x2,y2}`. Starts are inclusive, ends exclusive. A 2×2 Card child occupying the left column is `{x1:1,y1:1,x2:2,y2:3}`.
- The Page is a master Card with stacked section Cards. Header/nav and footer are semantic Grid Cards and keep their website navigation roles.
- **Height constraint:** a Card with `constrainHeight:true` sets `aspect-ratio:1 / heightFactor`, i.e. height = its own width × heightFactor. With `false`, grid rows use content heights. Intended especially for stacked Page section Cards.
- No breakpoints or automatic number-of-columns changes. Children retain their cells at every screen size; **Item overflow clips by default** and internal scrolling is opt-in with visually hidden scrollbars and document scroll chaining.
- **Page unit** 1u = page width / 100 via 1cqw. All layout spacing, typographic sizes, padding, radii and heights are based on page width.
- Card backgrounds: `transparent,white,grey-100,grey-200,grey-300,grey-600,black`. No saturated colors.
- **Master spacing:** `site.design.pad` and `site.design.gap` are independent numerical multiples of `u`, default `1u` each. Every Card must set `padding` and `gap` to `x1`, `x2`, or `x4` (the multiplier of the corresponding master). Even 1-object Cards and transparent grouping Cards have at least `1×` padding. No `padding:none` Card.
- Optional `border` field per Card (legacy JSON name) now **renders as CSS `outline`**, not a layout border. The site-wide `site.design.cardBorders` is currently **on** and enables outlines on all Cards (including the master Page, navigation, footer and transparent grouping Cards). The `outline` is `1px solid color-mix(in srgb, currentColor 20%, transparent)` with a `-1px` offset: it takes no layout space, and adapts automatically to light text on dark Cards. The JSON property names remain for backward compatibility.

## Authoring
The desktop Studio inspector edits the selected Card's grid divisions, background, gap, padding, border, height toggle/factor. A child shows x1,y1,x2,y2 fields. New Card children receive the next free cell, extending row count if needed. Decreasing rows/columns that would strand a child is blocked. The root Add action wraps atomic objects in a 1×1 section Card.

## Compatibility and acceptance
The canonical content was migrated and remains JSON-only. The renderer tolerates legacy cards for older handoffs, while model validation enforces strong geometry on new cards with grid fields. Existing project/post datasets and URLs remain unchanged. The public website remains noindex while sample content is unapproved.

This is a deliberate trade-off: text and links on very narrow screens can become tiny. Users may zoom, just as with a printed layout. The site does not invent mobile breakpoints to compensate. Preview at wide and narrow widths to verify **same composition and cell coordinates**, not mobile reflow.

## M7 refinement — fill and breathing room
Every grid child fills its assigned grid cell (`width:100%; height:100%`). Every nested Card likewise fills the full dimensions of its parent cell; free space inside the Card comes from **its own** padding, not an unexplained inset outside it. The Page is a master grid Card with stacked header, content and footer child Cards; header/content/footer apply the same base padding and gap as other Cards. Spacing accrues through nesting. `site.design.pad` and `site.design.gap` are editable in the desktop Page inspector, while each Card inspector offers 1×, 2× or 4× independently. The main hero, working formats and closing composition deliberately use 2× breathing room. No breakpoint repositioning.


## V3 approved refinement (2026-10-16)
The user calls the author-facing layout primitive **Box**; existing JSON `type: "card"` stays compatible. Boxes may explicitly use zero padding (`x0`), transparent background and no outline, sparingly for neutral structural cases. This supersedes mandatory positive padding only; default spacing, positive gap multipliers, explicit grids, fixed proportional composition and the existing typography stay unchanged. Explicit local outline-off overrides the site-wide outline switch. Technical wrappers/groups remain internal, with no separate author-facing primitive or properties.

Studio selection stays on the canvas and property editing stays in the sidebar. Templates remain connected; bound value editing changes the current page's properties, with shared binding changes confined to shared editing. Clipping produces warnings only. See the living V3 roadmap for scope and acceptance.


## Content Box — approved 2026-10-17

A Content Box is one Box: the template owns placement; the Page/Record owns its internal grid, padding, appearance and children. Assembly replaces the placeholder rather than nesting another Box inside it. Simple templates use a root Content Box; shared sections keep a meaningful layout parent. The semantic `<main>` is a neutral technical landmark (zero padding, no Card outline/rounding). This user-approved refinement supersedes the earlier visual Main-Card and nested-slot contracts. Preserve authored appearance during editor hover/selection. Storage names remain compatible. See the [Content Box contract](AUTHORING_REFERENCE.md#content-box--approved-2026-10-17).
