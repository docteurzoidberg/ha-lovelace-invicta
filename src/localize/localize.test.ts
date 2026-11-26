import { afterEach, describe, expect, it } from 'vitest';

import { localize } from './localize';

describe('localize', () => {
  afterEach(() => localStorage.clear());

  it('uses English by default', () => {
    expect(localize('common.invalid_configuration')).toBe('Invalid configuration');
  });

  it('uses the language selected in Home Assistant', () => {
    localStorage.setItem('selectedLanguage', '"fr"');
    expect(localize('common.invalid_configuration')).toBe('Configuration invalide');
  });

  it('falls back to English for an unknown language', () => {
    localStorage.setItem('selectedLanguage', '"xx"');
    expect(localize('common.invalid_configuration')).toBe('Invalid configuration');
  });
});
