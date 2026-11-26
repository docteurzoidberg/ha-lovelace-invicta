// Front view of the Invicta Fontica 8, drawn from photos of the stove (card plan, "visual reference").
//
// A rounded column: black top with a round lid, coloured body (red, black or grey) with
// vents on the sides, a cast-iron front panel with slats above and below the glass door,
// a coloured drawer at the bottom and a black base. The flame canvas is laid over the glass.

import { css, svg } from 'lit';

export const STOVE_COLORS = ['red', 'black', 'grey'] as const;
export type StoveColor = (typeof STOVE_COLORS)[number];

export const isStoveColor = (value: unknown): value is StoveColor =>
  typeof value === 'string' && (STOVE_COLORS as readonly string[]).includes(value);

/** Body colours (light, main, shade) taken from the photos. */
export const PALETTES: Record<StoveColor, { light: string; main: string; shade: string }> = {
  red: { light: '#c3383d', main: '#a8282d', shade: '#6e1519' },
  black: { light: '#3d3e41', main: '#2a2b2d', shade: '#151516' },
  grey: { light: '#787a7e', main: '#5d5f63', shade: '#393a3d' },
};

/** Drawing size in viewBox units; the card scales it. */
export const VIEW_WIDTH = 100;
export const VIEW_HEIGHT = 200;

/** Glass of the door, where the flame canvas goes (viewBox units). */
export const GLASS = { x: 33, y: 60, width: 34, height: 56 };

const slats = (count: number, top: number, step: number, x1: number, x2: number) =>
  Array.from(
    { length: count },
    (_, i) => svg`<line class="slat" x1=${x1} x2=${x2} y1=${top + i * step} y2=${top + i * step} />`,
  );

const vents = (count: number, top: number, step: number) =>
  Array.from(
    { length: count },
    (_, i) => svg`
      <line class="vent" x1="7.5" x2="13" y1=${top + i * step} y2=${top + i * step} />
      <line class="vent" x1="87" x2="92.5" y1=${top + i * step} y2=${top + i * step} />`,
  );

/** The stove drawing; colours come from the --stove-* custom properties (see stoveColorStyles). */
export function stoveDrawing() {
  return svg`
    <svg class="stove" viewBox="0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}" role="img" aria-hidden="true">
      <defs>
        <linearGradient id="body" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stop-color="var(--stove-shade)" />
          <stop offset="0.18" stop-color="var(--stove-main)" />
          <stop offset="0.5" stop-color="var(--stove-light)" />
          <stop offset="0.82" stop-color="var(--stove-main)" />
          <stop offset="1" stop-color="var(--stove-shade)" />
        </linearGradient>
        <linearGradient id="front" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stop-color="#232427" />
          <stop offset="0.45" stop-color="#36373b" />
          <stop offset="1" stop-color="#26272a" />
        </linearGradient>
        <linearGradient id="metal" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="#3a3b3e" />
          <stop offset="1" stop-color="#1d1e20" />
        </linearGradient>
      </defs>

      <!-- base and top -->
      <rect x="5" y="186" width="90" height="9" rx="4" fill="#1a1a1b" />
      <rect x="4" y="9" width="92" height="9" rx="3" fill="url(#metal)" />
      <ellipse cx="50" cy="10" rx="20" ry="2.2" fill="#2c2d30" />
      <circle cx="50" cy="7.5" r="2.4" fill="#4a4b4f" />

      <!-- body, side vents and drawer -->
      <rect x="6" y="18" width="88" height="168" fill="url(#body)" />
      ${vents(6, 26, 3.2)}
      ${vents(6, 160, 3.2)}
      <rect x="20" y="164" width="60" height="22" fill="url(#body)" stroke="#000" stroke-opacity="0.35" stroke-width="0.6" />

      <!-- cast-iron front panel -->
      <rect x="19" y="18" width="62" height="146" rx="1.5" fill="url(#front)" stroke="#121314" stroke-width="1" />
      ${slats(8, 24, 3.6, 25, 75)}
      ${slats(5, 132, 3.6, 25, 75)}

      <!-- door -->
      <rect x="27" y="54" width="46" height="70" rx="4" fill="#2a2b2e" stroke="#151617" stroke-width="1" />
      <rect class="glass" x=${GLASS.x} y=${GLASS.y} width=${GLASS.width} height=${GLASS.height} rx="2" />
      <circle cx="76.5" cy="90" r="2.6" fill="#55575b" stroke="#1d1e20" stroke-width="0.6" />
    </svg>
  `;
}

export const drawingStyles = css`
  .stove .slat {
    stroke: #1b1c1e;
    stroke-width: 1.5;
    stroke-linecap: round;
  }
  .stove .vent {
    stroke: #000;
    stroke-opacity: 0.45;
    stroke-width: 1.1;
    stroke-linecap: round;
  }
  .stove .glass {
    fill: #0b0b0c;
  }
`;

/** CSS custom properties of a colour, for the element that contains the drawing. */
export function stoveColorStyles(color: StoveColor): string {
  const p = PALETTES[color];
  return `--stove-light: ${p.light}; --stove-main: ${p.main}; --stove-shade: ${p.shade};`;
}
