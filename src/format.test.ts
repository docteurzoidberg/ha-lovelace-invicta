import { describe, expect, it } from 'vitest';

import { formatNumber, numberLocale } from './format';

describe('formatNumber', () => {
  it('follows the language by default', () => {
    expect(formatNumber(20.5, { language: 'fr' })).toBe('20,5');
    expect(formatNumber(20.5, { language: 'en' })).toBe('20.5');
    expect(formatNumber(21, { language: 'fr' })).toBe('21');
  });

  it('follows the number format of the user profile', () => {
    expect(formatNumber(20.5, { language: 'fr', locale: { language: 'fr', number_format: 'comma_decimal' } })).toBe(
      '20.5',
    );
    expect(formatNumber(20.5, { language: 'en', locale: { language: 'en', number_format: 'decimal_comma' } })).toBe(
      '20,5',
    );
    expect(numberLocale({ language: 'en', locale: { language: 'en', number_format: 'system' } })).toBeUndefined();
  });

  it('keeps one decimal at most, without grouping', () => {
    expect(formatNumber(19.25, { language: 'en' })).toBe('19.3');
    expect(formatNumber(1000, { language: 'en' })).toBe('1000');
  });
});
