import en from './languages/en.json';
import fr from './languages/fr.json';

type Messages = { [key: string]: string | Messages };

const languages: Record<string, Messages> = { en, fr };

function lookup(messages: Messages | undefined, key: string): string | undefined {
  let node: string | Messages | undefined = messages;
  for (const part of key.split('.')) {
    if (node === undefined || typeof node === 'string') return undefined;
    node = node[part];
  }
  return typeof node === 'string' ? node : undefined;
}

/**
 * Translate a key such as "card.temperature" into the Home Assistant language
 * (hass.language, else the language stored by the frontend), falling back to English.
 */
export function localize(key: string, language?: string): string {
  const selected = language ?? localStorage.getItem('selectedLanguage') ?? 'en';
  const lang = selected.replace(/['"]+/g, '').split(/[-_]/)[0];
  return lookup(languages[lang], key) ?? lookup(languages.en, key) ?? key;
}
