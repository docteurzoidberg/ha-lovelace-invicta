// Animated flame of the stove window.
//
// The noise and heat-to-colour functions come from the card prototype (an integer fire
// effect for small LED matrices). The flame is driven by an intensity from 0 (no flame)
// to 1 (full power), derived from the stove status and power.

import type { StoveView } from './stove';

/**
 * Flame resolution: the prototype grid (10 x 16 cells) is multiplied by this factor (option
 * flame_resolution), and the noise scales with it, so the flame keeps its shape with finer pixels.
 */
export const FLAME_RESOLUTIONS = [1, 2, 3, 4] as const;
export type FlameResolution = (typeof FLAME_RESOLUTIONS)[number];
export const DEFAULT_FLAME_RESOLUTION: FlameResolution = 2;

export const isFlameResolution = (value: unknown): value is FlameResolution =>
  (FLAME_RESOLUTIONS as readonly unknown[]).includes(value);

/** Flame grid size for a resolution, one canvas pixel per cell (the browser smooths it when scaling). */
export function flameSize(resolution: FlameResolution): { width: number; height: number } {
  return { width: 10 * resolution, height: 16 * resolution };
}
/** Frames per second of the flame movement. */
export const FLAME_FPS = 12;

export interface FlameTarget {
  /** 0 = no flame, 1 = full power. */
  intensity: number;
  /** False when nothing burns: no animation loop needed. */
  animate: boolean;
}

const burning = (intensity: number): FlameTarget => ({ intensity, animate: true });

/** Flame wanted for a stove state (see the card requirements, plan step 0). */
export function flameTarget(view: StoveView | undefined): FlameTarget {
  const none: FlameTarget = { intensity: 0, animate: false };
  if (!view || !view.available) return none;
  switch (view.status) {
    // In alarm the stove stops burning and heating. While waiting for the flame, the
    // pellets are not lit yet: the glass stays dark (user's request, 2026-11-30). The final
    // cleaning only blows the brazier out, often after a failed ignition: no flame either
    // (user's request, 2026-11-30).
    case 'off':
    case 'unknown':
    case 'alarm':
    case 'alarm_memory':
    case 'waiting_flame':
    case 'final_cleaning':
      return none;
    case 'power_on':
      return burning(0.3);
    case 'work': {
      // Power 2 to 5 on the Fontica 8 (a lower power counts as 2). The user found the flame
      // too low at power 2 twice: it now fills about 3/4 of the glass at power 2 and all of
      // it at power 5 (74, 85, 94, 98 % of the height, measured on the noise).
      const power = Math.min(5, Math.max(2, view.power ?? 3));
      return burning(0.72 + ((power - 2) / 3) * 0.28);
    }
    case 'brazier_cleaning':
      return burning(0.2);
    case 'standby':
      // Embers only.
      return burning(0.08);
  }
}

export interface FlameParams {
  flameHeight: number;
  heatSpots: number;
  xAttenuation: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Noise parameters for an intensity. The prototype kept xAttenuation at 500 (flame width)
 * and moved flameHeight and heatSpots between 300 and 1000; the range is wider here so that
 * low intensities give embers and full power fills the whole glass (flameHeight 2300).
 */
export function flameParams(intensity: number, breathing = 0): FlameParams {
  const level = Math.min(1, Math.max(0, intensity)) * (1 - 0.12 * breathing);
  return {
    flameHeight: Math.max(1, Math.round(lerp(120, 2300, level))),
    heatSpots: Math.max(1, Math.round(lerp(450, 1100, level))),
    xAttenuation: 500,
  };
}

// ----- prototype noise (integer arithmetic of the original C code) -----

const apow = (a: number, b: number) => 1000 + Math.trunc(((a - 1000) * b) / 1000);

function rnd(x: number, y: number): number {
  const X = x ^ 64228;
  const Y = y ^ 61356;
  return ((((Math.imul(X, 71521) + Math.imul(Y, 13547)) ^ 35135) % 1000) + 1000) % 1000;
}

/** Heat (0..1000) of a cell at frame t; y = 0 is the top row. */
export function flameHeat(
  x: number,
  y: number,
  t: number,
  params: FlameParams,
  resolution: FlameResolution = DEFAULT_FLAME_RESOLUTION,
): number {
  const { flameHeight, heatSpots, xAttenuation } = params;
  const { width: w, height: h } = flameSize(resolution);
  const attenuation =
    Math.trunc((Math.trunc(((h - y) * 1000) / h) * 1000) / flameHeight) +
    (xAttenuation === 0
      ? 0
      : Math.max(
          0,
          apow(1000 - Math.trunc(((x + 1) * (w - x) * 4000) / ((w + 2) * (w + 2))), Math.trunc(1000000 / xAttenuation)),
        ));

  let n = 0;
  let sumCoeff = 0;
  // Octaves from 8 to 1 prototype cells; the flame rises by one prototype cell per frame.
  for (let i = 8 * resolution; i > 0; i >>= 1) {
    const yy = y + Math.trunc((t * 8 * resolution) / i);
    const xi = Math.trunc(x / i);
    const yi = Math.trunc(yy / i);
    const dx = x % i;
    const dy = yy % i;
    const r00 = rnd(xi, yi);
    const r01 = rnd(xi, yi + 1);
    const r10 = rnd(xi + 1, yi);
    const r11 = rnd(xi + 1, yi + 1);
    n += Math.trunc((((r00 * (i - dx) + r10 * dx) * (i - dy) + (r01 * (i - dx) + r11 * dx) * dy) * i) / (i * i));
    sumCoeff += i;
  }
  const exponent = Math.trunc((Math.trunc(1000000 / heatSpots) * 1000) / (attenuation + 1000));
  return Math.max(0, apow(Math.trunc(n / sumCoeff), exponent) - attenuation);
}

/** Colour of a heat value: dark red to yellow-white. */
export function heatColor(heat: number): [number, number, number] {
  const r = Math.min(255, (heat * 255) / 333);
  const g = Math.min(255, Math.max(0, ((heat - 333) * 255) / 333));
  const b = Math.min(255, Math.max(0, ((heat - 667) * 255) / 333));
  return [r, g, b];
}

/** Draw one frame into a canvas context of flameSize(resolution). */
export function drawFlame(
  ctx: CanvasRenderingContext2D,
  frame: number,
  params: FlameParams,
  resolution: FlameResolution,
): void {
  const { width, height } = flameSize(resolution);
  const image = ctx.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = heatColor(flameHeat(x, y, frame, params, resolution));
      const i = (y * width + x) * 4;
      image.data[i] = r;
      image.data[i + 1] = g;
      image.data[i + 2] = b;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}
