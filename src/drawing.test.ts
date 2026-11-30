import { describe, expect, it } from 'vitest';

import { PALETTES, STOVE_COLORS, isStoveColor, stoveColorStyles } from './drawing';

describe('stove colours', () => {
  it('offers red, black and grey', () => {
    expect(STOVE_COLORS).toEqual(['red', 'black', 'grey']);
    expect(Object.keys(PALETTES).sort()).toEqual(['black', 'grey', 'red']);
  });

  it('rejects other colours, white included', () => {
    expect(isStoveColor('white')).toBe(false);
    expect(isStoveColor('red')).toBe(true);
  });

  it('sets the three custom properties of the drawing', () => {
    expect(stoveColorStyles('grey')).toBe(
      `--stove-light: ${PALETTES.grey.light}; --stove-main: ${PALETTES.grey.main}; --stove-shade: ${PALETTES.grey.shade};`,
    );
  });
});
