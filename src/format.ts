// Numbers shown the way the user chose in their Home Assistant profile (20.5 or 20,5).

import type { HomeAssistant } from './ha-types';

/** Locale for numbers, from the number format of the user profile ("language" by default). */
export function numberLocale(hass: Pick<HomeAssistant, 'language' | 'locale'>): string | undefined {
  switch (hass.locale?.number_format) {
    case 'comma_decimal':
      return 'en-US';
    case 'decimal_comma':
      return 'de';
    case 'space_comma':
      return 'fr';
    case 'system':
      return undefined;
    default:
      return hass.locale?.language ?? hass.language;
  }
}

/** A value with at most one decimal, in the user's number format. */
export function formatNumber(value: number, hass: Pick<HomeAssistant, 'language' | 'locale'>): string {
  return new Intl.NumberFormat(numberLocale(hass), { maximumFractionDigits: 1, useGrouping: false }).format(value);
}
