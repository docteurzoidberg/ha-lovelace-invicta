import { describe, expect, it } from 'vitest';

import { flameHeat, flameParams, flameSize, flameTarget, heatColor, isFlameResolution } from './flame';
import type { StoveStatus, StoveView } from './stove';

const view = (status: StoveStatus, extra: Partial<StoveView> = {}): StoveView => ({
  available: true,
  status,
  on: status !== 'off',
  canClearAlarm: false,
  alarms: [],
  ...extra,
});

/** Total heat of a frame. */
function totalHeat(intensity: number, resolution: 1 | 2 | 3 | 4 = 2): number {
  const { width, height } = flameSize(resolution);
  let sum = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) sum += flameHeat(x, y, 7, flameParams(intensity), resolution);
  return sum / (width * height);
}

describe('flameTarget', () => {
  it('shows no flame when the stove is off, unknown or unavailable', () => {
    expect(flameTarget(view('off'))).toMatchObject({ intensity: 0, animate: false });
    expect(flameTarget(view('unknown'))).toMatchObject({ intensity: 0, animate: false });
    expect(flameTarget(view('work', { available: false }))).toMatchObject({ intensity: 0, animate: false });
    expect(flameTarget(undefined)).toMatchObject({ intensity: 0, animate: false });
  });

  it('grows with the power while heating', () => {
    const heights = [1, 2, 3, 4, 5].map((power) => flameTarget(view('work', { power })).intensity);
    expect(heights).toEqual([...heights].sort((a, b) => a - b));
    expect(heights[4]).toBe(1);
  });

  it('already gives a high flame at power 2, the lowest of the Fontica 8', () => {
    const [two, three, four, five] = [2, 3, 4, 5].map((power) => flameTarget(view('work', { power })).intensity);
    expect(two).toBeGreaterThanOrEqual(0.7);
    expect(two).toBeLessThan(three);
    expect(three).toBeLessThan(four);
    expect(four).toBeLessThan(five);
  });

  it('keeps only embers in stand-by, below every other running state', () => {
    const standby = flameTarget(view('standby')).intensity;
    for (const status of ['power_on', 'work', 'brazier_cleaning'] as const) {
      expect(flameTarget(view(status)).intensity).toBeGreaterThan(standby);
    }
    expect(standby).toBeGreaterThan(0);
  });

  it('shows no flame while waiting for the flame, before the pellets are lit', () => {
    expect(flameTarget(view('waiting_flame'))).toMatchObject({ intensity: 0, animate: false });
  });

  it('shows no flame during the final cleaning, which only blows the brazier out', () => {
    expect(flameTarget(view('final_cleaning'))).toMatchObject({ intensity: 0, animate: false });
  });

  it('goes out in the alarm states, where the stove stops burning', () => {
    expect(flameTarget(view('alarm'))).toMatchObject({ intensity: 0, animate: false });
    expect(flameTarget(view('alarm_memory'))).toMatchObject({ intensity: 0, animate: false });
  });
});

describe('flame drawing', () => {
  it('gives more heat for a higher intensity', () => {
    const heats = [0.08, 0.3, 0.6, 1].map((intensity) => totalHeat(intensity));
    expect(heats).toEqual([...heats].sort((a, b) => a - b));
    expect(heats[0]).toBeGreaterThan(0);
  });

  it('burns at the bottom, not at the top, for embers', () => {
    const params = flameParams(0.08);
    const { width, height } = flameSize(2);
    const row = (y: number) =>
      Array.from({ length: width }, (_, x) => flameHeat(x, y, 3, params)).reduce((a, b) => a + b);
    expect(row(0)).toBe(0);
    expect(row(height - 1)).toBeGreaterThan(0);
  });

  it('keeps the same flame at every resolution', () => {
    const base = totalHeat(1, 1);
    for (const resolution of [2, 3, 4] as const) {
      expect(totalHeat(1, resolution)).toBeGreaterThan(base * 0.6);
      expect(totalHeat(1, resolution)).toBeLessThan(base * 1.6);
    }
  });

  it('goes from red to yellow-white as the heat rises', () => {
    expect(heatColor(200)[1]).toBe(0);
    expect(heatColor(900)[1]).toBe(255);
  });

  it('accepts resolutions 1 to 4 only', () => {
    expect([1, 2, 3, 4].every(isFlameResolution)).toBe(true);
    expect([0, 5, '2', 1.5].some(isFlameResolution)).toBe(false);
    expect(flameSize(2)).toEqual({ width: 20, height: 32 });
  });
});
