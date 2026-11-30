// Form of the visual editor (ha-form schema), its labels and the cleanup of the configuration
// it produces. Kept apart from the editor element so it can be tested without Home Assistant.

import { STOVE_COLORS } from './drawing';
import { DEFAULT_FLAME_RESOLUTION } from './flame';
import { localize } from './localize/localize';
import { PLATFORMS, ROLES, type Role } from './stove';
import type { InvictaFonticaCardConfig } from './types';

/** Subset of the ha-form schema used by the editor. */
export type FormSchema =
  | { name: string; selector: Record<string, unknown>; required?: boolean }
  | { type: 'grid'; name: ''; schema: FormSchema[] }
  | { type: 'expandable'; name: string; schema: FormSchema[] };

/** Roles listed in the editor, in display order. */
export const EDITOR_ROLES: Role[] = [
  'thermostat',
  'power_switch',
  'clear_alarm',
  'power',
  'fan',
  'status',
  'alarms',
  'offline',
];

export function editorSchema(language?: string): FormSchema[] {
  return [
    { name: 'device_id', selector: { device: { filter: PLATFORMS.map((integration) => ({ integration })) } } },
    { name: 'name', selector: { text: {} } },
    {
      type: 'grid',
      name: '',
      schema: [
        {
          name: 'color',
          required: true,
          selector: {
            select: {
              mode: 'dropdown',
              options: STOVE_COLORS.map((value) => ({ value, label: localize(`editor.colors.${value}`, language) })),
            },
          },
        },
        { name: 'flame_resolution', selector: { number: { min: 1, max: 4, step: 1, mode: 'slider' } } },
      ],
    },
    { name: 'read_only', selector: { boolean: {} } },
    {
      type: 'expandable',
      name: 'entities',
      schema: EDITOR_ROLES.map((role) => ({
        name: role,
        selector: {
          entity: { filter: PLATFORMS.map((integration) => ({ integration, domain: ROLES[role].domain })) },
        },
      })),
    },
  ];
}

/** Path of a form field: the expandable section adds its name in front of the fields it holds. */
interface LabelOptions {
  path?: (string | number)[];
}

const inEntities = (options?: LabelOptions) => options?.path?.includes('entities') === true;

/** Label of a form field, in the Home Assistant language. */
export function editorLabel(schema: { name: string }, language?: string, options?: LabelOptions): string {
  if (inEntities(options) && schema.name !== 'entities') return localize(`editor.entity.${schema.name}`, language);
  return localize(`editor.${schema.name}`, language);
}

/** Help text under a form field, if it has one. */
export function editorHelper(schema: { name: string }, language?: string, options?: LabelOptions): string | undefined {
  if (inEntities(options) && schema.name !== 'entities') return undefined;
  const key = `editor.help.${schema.name}`;
  const text = localize(key, language);
  return text === key ? undefined : text;
}

/** Values shown in the form: the defaults of the card where the configuration has none. */
export function formData(config: InvictaFonticaCardConfig): Record<string, unknown> {
  return { color: 'red', flame_resolution: DEFAULT_FLAME_RESOLUTION, read_only: false, ...config };
}

/** Remove empty fields and default values, so the YAML only holds what the user chose. */
export function cleanConfig(value: Record<string, unknown>): InvictaFonticaCardConfig {
  const config: Record<string, unknown> = { ...value };
  for (const key of ['device_id', 'name']) {
    if (config[key] === '' || config[key] === null || config[key] === undefined) delete config[key];
  }
  if (config.color === 'red') delete config.color;
  if (config.flame_resolution === DEFAULT_FLAME_RESOLUTION) delete config.flame_resolution;
  if (config.read_only !== true) delete config.read_only;
  const entities = Object.fromEntries(
    Object.entries((config.entities as Record<string, unknown> | undefined) ?? {}).filter(
      ([, id]) => typeof id === 'string' && id !== '',
    ),
  );
  if (Object.keys(entities).length) config.entities = entities;
  else delete config.entities;
  return config as InvictaFonticaCardConfig;
}
