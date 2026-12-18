# ADR-017 · A compact editor with a warm neutral palette

Accepted for C-1. Owner C.

The plan gets the most space. A geometric M and the lowercase wordmark «меблярник.»
give the product an identity without adding decoration to tools.

- Bundle Inter Variable locally under the SIL OFL. Its large x-height keeps Ukrainian
  labels legible at 13 px. Use tabular figures for stable dimensions. The type scale
  is 11, 12, 13, 14, 16 and 20 px.
- Use ten warm neutral steps from surface to ink. Keep one green accent for actions,
  selection and keyboard focus. Reserve danger, warning and success colors for status.
  Each semantic token has separate light and dark values. Follow the OS unless the
  root has a data-theme override. Do not store preferences in a project.
- Canvas consumers can use the canvas, grid, grid-major, wall, selection and guide
  CSS tokens. Maintain 4.5:1 contrast for normal text and 3:1 for essential graphics.
- Target 28 px rows, a 44 px toolbar, 56 px rail, 320 px catalog and a 280 px
  inspector adjustable from 240 to 420 px. Shell layout and saved widths follow C-1.
- Use one 20 px outline sprite with 1.5 px strokes. Use a label or an accessible
  icon with a shortcut hint where either is enough. No emoji or mixed icon styles.
- Prefer thin dividers, small corners and flat fills. Avoid gradients, glass,
  glow, raised cards, oversized padding and promotional copy. Use inline feedback
  for visible changes. Reserve dialogs for decisions that need to block editing.
- Animate only opacity or transforms for at most 150 ms. Respect reduced motion.
