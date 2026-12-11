---
name: provenote
description: Find why a photo carries the AI label, and write a clean copy with the same pixels.
colors:
  bar: "#141414"
  ground: "#1f1f1f"
  panel: "#2a2a2a"
  panel-head: "#333333"
  panel-open: "#303030"
  well: "#171717"
  cell: "#3b3b3b"
  line: "#3a3a3a"
  edge: "#111111"
  control: "#3d3d3d"
  control-hover: "#474747"
  control-line: "#505050"
  ink: "#ececea"
  ink-2: "#c8c8c4"
  muted: "#a3a39f"
  dim: "#8c8c88"
  paper: "#dededa"
  paper-hover: "#f4f4f1"
  on-paper: "#161616"
  red: "#ff8f74"
  red-swatch: "#e0553b"
  red-cell: "#6a3328"
  yellow: "#e8c66e"
  yellow-swatch: "#d6ad37"
  yellow-cell: "#5c4f26"
  green: "#82cc9a"
  green-swatch: "#4caa6e"
  green-cell: "#2f4c38"
  blue: "#9dbde6"
typography:
  hero:
    fontFamily: "Schibsted Grotesk Variable, system-ui, sans-serif"
    fontSize: "36px"
    fontWeight: 650
    lineHeight: 1.1
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Schibsted Grotesk Variable, system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Schibsted Grotesk Variable, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.005em"
  body:
    fontFamily: "Schibsted Grotesk Variable, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Schibsted Grotesk Variable, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.3
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 400
    fontFeature: "tnum"
rounded:
  hair: "1px"
  cell: "2px"
  control: "3px"
  panel: "4px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
components:
  button-primary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.on-paper}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.paper-hover}"
    textColor: "{colors.on-paper}"
  button-primary-disabled:
    backgroundColor: "{colors.control}"
  button-quiet:
    backgroundColor: "{colors.control}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  button-quiet-hover:
    backgroundColor: "{colors.control-hover}"
  panel:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.panel}"
  panel-head:
    backgroundColor: "{colors.panel-head}"
    textColor: "{colors.ink-2}"
    typography: "{typography.label}"
    padding: "9px 16px"
  segmented-on:
    backgroundColor: "{colors.control-hover}"
    textColor: "{colors.ink}"
    rounded: "{rounded.cell}"
    height: "36px"
  photo-cell:
    backgroundColor: "{colors.cell}"
    rounded: "{rounded.cell}"
    size: "76px"
  photo-cell-red:
    backgroundColor: "{colors.red-cell}"
  photo-cell-yellow:
    backgroundColor: "{colors.yellow-cell}"
  photo-cell-green:
    backgroundColor: "{colors.green-cell}"
---

# Design System: provenote

## Overview

**Creative North Star: "The Library Module"**

The web app looks like the Lightroom Classic Library module. Its users know that room. Graphite panels sit on a dark ground. Photos sit in square cells. Color labels carry the verdict. Labels and values sit in metadata rows.

The surface is dense and calm. One body size (15px) does most of the work. Color is rare. When color appears, it is a label: red, yellow or green, with one meaning each. The main action is a light gray button, the way Lightroom's Import and Export buttons are.

**Key Characteristics:**
- Graphite tones in steps, from the near-black bar to the lighter photo cell.
- Panels with a darker header strip, a count at the right, and a disclosure triangle when the panel collapses.
- Photos in square cells. The cell takes the tint of the photo's label.
- Three label colors, each with a text tone, a swatch tone and a cell tint.
- Light gray primary button. Never a colored one.

## Colors

A neutral graphite ramp plus three Lightroom label colors. Blue is for state only.

### Primary
- **Print Paper** (paper): the primary button and the photo block in the file map. It is the only light surface. Hover goes to **Bright Paper** (paper-hover). Text on it is **Press Black** (on-paper).

### Secondary
- **Label Red** (red, red-swatch, red-cell): the file has a mention that triggers the AI label. Text in red, swatch in red-swatch, photo cell in red-cell. The confirm panel border uses red-swatch.
- **Label Yellow** (yellow, yellow-swatch, yellow-cell): edit history only. It should not trigger the label.
- **Label Green** (green, green-swatch, green-cell): nothing to remove, or the copy is proved identical.
- **Neutral info** (ink-2 text, dim swatch): a label with no verdict, for example an unreadable file.

The cell tints (red-cell, yellow-cell, green-cell) are literals in the stylesheet. They have no custom property, so write the hex, not `var(--red-cell)`.

### Tertiary
- **Focus Blue** (blue): the focus ring only. Text selection uses a deeper blue (#3f6aa3).

### Neutral
- **Bar** (bar): top bar, footer and the sticky mobile action bar.
- **Ground** (ground): page background.
- **Panel** (panel) and **Panel Head** (panel-head): panel body and its header strip. Panel Head also fills the table header.
- **Open Row** (panel-open): an expanded file row.
- **Well** (well): recessed areas. The import well, notes, the fix box, the map strip and the segmented control.
- **Cell** (cell): the neutral photo cell.
- **Line** (line) and **Edge** (edge): row dividers inside a panel, and the outer edge of panels and wells.
- **Control** (control, control-hover, control-line): quiet buttons and the selected segment.
- **Ink** (ink, ink-2, muted, dim): primary text, secondary text, labels and hints, icons and pale marks.

### Named Rules
**The Label Rule.** Red, yellow and green each mean one thing, everywhere. Red triggers the label. Yellow is history only. Green is clean. Use no other hue to carry meaning.

**The Ladder Rule.** In a Label, the text uses the bright tone and the swatch uses the saturated tone. A photo cell uses the dark tint. Other sanctioned uses: the confirm panel border (red-swatch), the flagged map block (#b03c27), the proof banner (green on a 14% green-swatch fill), and bare label text for a cause name, a verdict or a status line.

**The Paper Rule.** The primary action is light gray on graphite. Do not color it.

## Typography

**Body Font:** Schibsted Grotesk Variable (with system-ui)
**Mono Font:** JetBrains Mono (with ui-monospace), 400 and 500

**Character:** A plain, slightly tight grotesk for all text. Mono only for hashes, byte locations and raw values. Both fonts are self-hosted.

### Hierarchy
- **Hero** (650, 36px, 1.1, -0.025em): the empty-state question only. 30px at 720px and below. Max 18ch.
- **Headline** (600, 24px, 1.2): page title, for example the count of analysed photos.
- **Title** (600, 17px, 1.3): cause titles and the confirm title.
- **Body** (400, 15px, 1.5): default. Prose at 14px with 1.55 line height in panels. Max 72ch.
- **Label** (600, 13px): panel headers, label text, field captions (400 and muted).
- **Mono** (400, 13px, tabular): hashes and locations.

### Named Rules
**The One Size Rule.** Body at 15px does most of the work. Hierarchy comes from weight and ink tone more than from size.

**The Tabular Rule.** Sizes, counts and hashes use tabular numerals so that columns stay aligned.

## Layout

The page is a column: top bar (56px min), main area, footer bar. The main area is 1360px max with 24px padding. The workspace is a two-column grid: content and a 336px side panel, 16px gap. The side panel is sticky at 16px from the top.

Spacing uses 8, 12, 16 and 24px. Panel bodies have 16px padding. File rows use a fixed grid: checkbox, 56px cell, name, state, toggle.

The empty state is a 1.15fr / 0.85fr grid: question and import well at left, the sample panel at right.

At 960px and below, the workspace is one column. The side panel moves first on the result screen. A sticky bar at the bottom keeps the primary action in reach. The step picker moves under the brand. At 720px and below, metadata rows stack, and cells go to 64px and 48px.

## Elevation & Depth

Depth comes from tone. Recessed areas are darker than the panel (well). Raised areas are lighter (panel head, control). Edges are a 1px near-black line.

### Shadow Vocabulary
- **Well inset** (`box-shadow: inset 0 2px 10px rgba(0,0,0,0.55)`): the import well only.
- **Cell lip** (`box-shadow: inset 0 1px 0 rgba(255,255,255,0.05)`): the top edge of a photo cell.
- **Print drop** (`box-shadow: 0 1px 3px rgba(0,0,0,0.6)`): the thumbnail inside a cell.
- **Segment lift** (`box-shadow: 0 1px 2px rgba(0,0,0,0.5)`): the selected segment.

### Named Rules
**The Tone Before Shadow Rule.** Show depth with a darker or lighter graphite first. Use only the four shadows above, and only in their roles.

## Shapes

Corners are small and tight: 4px for panels and wells, 3px for buttons and notes, 2px for cells, swatches and segments, 1px for map blocks. Swatches are 10px squares. Borders are 1px. Panels clip their content.

## Components

### Buttons
- **Shape:** tight corners (3px), 40px min height, 16px side padding, 14px text.
- **Primary:** Print Paper with Press Black text, 600. Hover to Bright Paper. Disabled goes to Control with gray text.
- **Quiet:** Control fill, Control Line border, Ink text. Hover to Control Hover.
- **Icon button:** 40px square, transparent, muted icon. Hover gets the Control fill.
- **Focus:** 2px Focus Blue outline, 2px offset, on every control.

### Panels
- **Corner Style:** 4px, 1px Edge border, Panel fill.
- **Header:** Panel Head strip, 9px 16px padding, Label type in ink-2, count at the right in muted tabular 13px.
- **Collapse:** a content panel header is a toggle with a 12px triangle. The triangle turns 90 degrees in 150ms.

### Photo Cell (signature)
A square cell (76px, 56px in rows) holds the thumbnail with contain fit. The cell takes the tint of the photo's label. Cells sit in a grid of three, 6px apart.

### Labels
A 10px square swatch plus 13px 600 text in the label's text tone. Swatch and text always go together.

### Metadata Rows
A two-column grid. The label column is muted. It is right-aligned in panels (110px or 180px wide). In file detail and at 720px and below, it is left-aligned.

### Segmented Control
A recessed Well track with 3px padding. The selected segment is Control Hover with Segment lift and 600 weight.

### File Map (signature)
A strip of blocks in file order, inside a Well track. Metadata blocks are graphite. The flagged block is a deep red. The photo block is Print Paper, so the untouched pixels read as the print. A click opens a detail note below. Fills are literals: metadata #4c4c4a, structure #3a3a3a, flagged #b03c27 with white text. Blocks are 44px wide at least. A block too narrow for its size hides the size and keeps its label (container query).

### Proof Banner
A 3px-corner strip, green text on rgba(76, 170, 110, 0.14), with a check icon. It states that the pixels are identical. Use it only for that proof.

### Inputs
Checkboxes are 18px with the Print Paper accent.

## Do's and Don'ts

### Do:
- **Do** tint the photo cell with its label tint (red-cell, yellow-cell, green-cell).
- **Do** pair label text with its swatch in a Label. Use bare label text only for a cause name, a verdict or a status line.
- **Do** put the primary action in Print Paper, one per panel.
- **Do** separate rows with a 1px Line, and panels with a 1px Edge.
- **Do** keep the primary action reachable on phones with the sticky bottom bar.

### Don't:
- **Don't** use red, yellow or green for decoration or for a meaning outside the Label Rule.
- **Don't** use blue for anything but focus and selection.
- **Don't** color the primary button.
- **Don't** add shadows outside the four in the shadow vocabulary.
- **Don't** use corners larger than 4px.
