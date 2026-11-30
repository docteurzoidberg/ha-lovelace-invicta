import { afterEach, describe, expect, it, vi } from 'vitest';

import type { HomeAssistant } from './ha-types';
import { cleanConfig, editorHelper, editorLabel, editorSchema, formData, type FormSchema } from './editor-schema';
import { InvictaFonticaCardEditor } from './editor';
import { InvictaFonticaCard } from './invicta-fontica-card';
import en from './localize/languages/en.json';
import fr from './localize/languages/fr.json';

const names = (schema: FormSchema[]): string[] =>
  schema.flatMap((item) => ('schema' in item ? [item.name, ...names(item.schema)] : [item.name])).filter(Boolean);

describe('editor schema', () => {
  it('offers the device, the options and every entity role', () => {
    expect(names(editorSchema('en'))).toEqual([
      'device_id',
      'name',
      'color',
      'flame_resolution',
      'read_only',
      'entities',
      'thermostat',
      'power_switch',
      'clear_alarm',
      'power',
      'fan',
      'status',
      'alarms',
      'offline',
    ]);
  });

  it('only lists Invicta devices and entities of the right domain', () => {
    const schema = editorSchema('en');
    expect(schema[0]).toEqual({
      name: 'device_id',
      selector: { device: { filter: [{ integration: 'invicta_winet' }, { integration: 'invicta' }] } },
    });
    const entities = schema.find((item) => item.name === 'entities') as { schema: FormSchema[] };
    expect(entities.schema[0]).toEqual({
      name: 'thermostat',
      selector: {
        entity: {
          filter: [
            { integration: 'invicta_winet', domain: 'climate' },
            { integration: 'invicta', domain: 'climate' },
          ],
        },
      },
    });
  });

  it('translates the colour names', () => {
    const grid = editorSchema('fr')[2] as { schema: { selector: { select?: { options: unknown[] } } }[] };
    expect(grid.schema[0].selector.select?.options).toEqual([
      { value: 'red', label: 'Rouge' },
      { value: 'black', label: 'Noir' },
      { value: 'grey', label: 'Gris' },
    ]);
  });

  it('labels every field in English and in French', () => {
    for (const language of ['en', 'fr']) {
      for (const item of names(editorSchema(language))) {
        const path = ['thermostat', 'power_switch', 'clear_alarm', 'power', 'fan', 'status', 'alarms', 'offline'].includes(item)
          ? ['entities']
          : [];
        const label = editorLabel({ name: item }, language, { path });
        expect(label, `${language} ${item}`).not.toMatch(/^editor\./);
      }
    }
    expect(editorLabel({ name: 'fan' }, 'fr', { path: ['entities'] })).toBe('Ventilation');
    expect(editorLabel({ name: 'color' }, 'fr')).toBe('Couleur du poêle');
  });

  it('has help texts only where useful', () => {
    expect(editorHelper({ name: 'device_id' }, 'en')).toContain('single Invicta stove');
    expect(editorHelper({ name: 'color' }, 'en')).toBeUndefined();
    expect(editorHelper({ name: 'fan' }, 'en', { path: ['entities'] })).toBeUndefined();
  });

  it('shows the card defaults in the form', () => {
    expect(formData({ type: 'custom:invicta-fontica-card' })).toEqual({
      type: 'custom:invicta-fontica-card',
      color: 'red',
      flame_resolution: 2,
      read_only: false,
    });
  });

  it('keeps only the choices of the user in the configuration', () => {
    expect(
      cleanConfig({
        type: 'custom:invicta-fontica-card',
        device_id: '',
        name: '',
        color: 'red',
        flame_resolution: 2,
        read_only: false,
        entities: { fan: '', thermostat: undefined },
      }),
    ).toEqual({ type: 'custom:invicta-fontica-card' });
    expect(
      cleanConfig({
        type: 'custom:invicta-fontica-card',
        device_id: 'abc',
        color: 'grey',
        flame_resolution: 4,
        read_only: true,
        entities: { fan: 'fan.other', status: '' },
      }),
    ).toEqual({
      type: 'custom:invicta-fontica-card',
      device_id: 'abc',
      color: 'grey',
      flame_resolution: 4,
      read_only: true,
      entities: { fan: 'fan.other' },
    });
  });

  it('has the same translation keys in English and in French', () => {
    const keys = (obj: object, prefix = ''): string[] =>
      Object.entries(obj).flatMap(([key, value]) =>
        typeof value === 'object' ? keys(value as object, `${prefix}${key}.`) : [`${prefix}${key}`],
      );
    expect(keys(fr).sort()).toEqual(keys(en).sort());
  });
});

describe('editor element', () => {
  afterEach(() => document.body.replaceChildren());

  it('is returned by the card', async () => {
    const editor = await InvictaFonticaCard.getConfigElement();
    expect(editor).toBeInstanceOf(InvictaFonticaCardEditor);
  });

  it('gives ha-form the configuration and reports the cleaned changes', async () => {
    const editor = document.createElement('invicta-fontica-card-editor') as InvictaFonticaCardEditor;
    editor.hass = { language: 'fr', states: {} } as unknown as HomeAssistant;
    editor.setConfig({ type: 'custom:invicta-fontica-card', color: 'black' });
    document.body.append(editor);
    await editor.updateComplete;
    const form = editor.shadowRoot!.querySelector('ha-form') as HTMLElement & {
      data: Record<string, unknown>;
      computeLabel: (schema: { name: string }) => string;
    };
    expect(form.data).toMatchObject({ color: 'black', flame_resolution: 2 });
    expect(form.computeLabel({ name: 'name' })).toBe('Titre');

    const changed = vi.fn();
    editor.addEventListener('config-changed', (event) => changed((event as CustomEvent).detail.config));
    form.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: { ...form.data, color: 'red', name: 'Salon' } },
      }),
    );
    expect(changed).toHaveBeenCalledWith({ type: 'custom:invicta-fontica-card', name: 'Salon' });
  });
});
