import { afterEach, describe, expect, it, vi } from 'vitest';

import type { HomeAssistant } from './ha-types';
import { InvictaFonticaCard } from './invicta-fontica-card';

const MODEL = 'WinetProductModel.L023_1';
const IDS = {
  'climate.stove_thermostat': 'climate',
  'switch.stove_turn_on': 'on_off',
  'number.stove_power_control': 'power',
  'fan.stove_fan': 'fan',
  'sensor.stove_status': 'status',
  'sensor.stove_alarms': 'alarms',
  'binary_sensor.stove_offline_error': 'error_offline',
};

function fakeHass(status: string, alarms = 'No alarm', language = 'fr'): HomeAssistant {
  const st = (entity_id: string, state: string, attributes: Record<string, unknown> = {}) => ({
    entity_id,
    state,
    attributes,
    last_changed: '',
    last_updated: '',
  });
  const states = Object.fromEntries(
    [
      st('climate.stove_thermostat', 'heat', { current_temperature: 19, temperature: 20.5 }),
      st('switch.stove_turn_on', 'on'),
      st('number.stove_power_control', '3'),
      st('fan.stove_fan', 'on', { percentage: 75 }),
      st('sensor.stove_status', status),
      st('sensor.stove_alarms', alarms),
      st('binary_sensor.stove_offline_error', 'off'),
    ].map((s) => [s.entity_id, s]),
  );
  return {
    language,
    states,
    entities: Object.fromEntries(
      Object.keys(IDS).map((id) => [id, { entity_id: id, device_id: 'stove1', platform: 'invicta' }]),
    ),
    devices: { stove1: { id: 'stove1', name: 'NO NAME', name_by_user: 'Poêle du salon' } },
    callService: vi.fn(),
    callWS: vi.fn(async ({ entity_ids }: { entity_ids: string[] }) =>
      Object.fromEntries(
        entity_ids.map((id) => [
          id,
          {
            entity_id: id,
            unique_id: `${IDS[id as keyof typeof IDS]}_${MODEL}`,
            platform: 'invicta',
            device_id: 'stove1',
            disabled_by: null,
          },
        ]),
      ),
    ) as HomeAssistant['callWS'],
  };
}

async function mount(hass: HomeAssistant, config: Record<string, unknown> = {}): Promise<InvictaFonticaCard> {
  const card = document.createElement('invicta-fontica-card') as InvictaFonticaCard;
  card.setConfig({ type: 'custom:invicta-fontica-card', ...config });
  card.hass = hass;
  document.body.append(card);
  await card.updateComplete;
  await vi.waitFor(() => expect(card.shadowRoot?.querySelector('dl')).not.toBeNull());
  return card;
}

const text = (card: InvictaFonticaCard) => card.shadowRoot?.textContent?.replace(/\s+/g, ' ') ?? '';

describe('invicta-fontica-card', () => {
  it('is defined as a custom element', () => {
    expect(customElements.get('invicta-fontica-card')).toBe(InvictaFonticaCard);
  });

  it('is listed in the dashboard card picker', () => {
    expect(window.customCards).toContainEqual(expect.objectContaining({ type: 'invicta-fontica-card' }));
  });

  it('rejects a missing configuration', () => {
    const card = new InvictaFonticaCard();
    expect(() => card.setConfig(undefined as never)).toThrow('Invalid configuration');
  });
});

describe('rendering', () => {
  afterEach(() => document.body.replaceChildren());

  it('shows the stove values in the Home Assistant language', async () => {
    const card = await mount(fakeHass('Working'));
    const shown = text(card);
    expect(shown).toContain('Poêle du salon');
    expect(shown).toContain('Chauffe');
    expect(shown).toContain('19 °C');
    expect(shown).toContain('20.5 °C');
    expect(shown).toContain('75 %');
    expect(shown).toContain('Aucune');
  });

  it('translates the active alarms', async () => {
    const card = await mount(fakeHass('Alarm', 'No pellets'));
    expect(text(card)).toContain('Plus de granulés');
  });

  it('uses the configured name', async () => {
    const card = await mount(fakeHass('Standby', 'No alarm', 'en'), { name: 'Living room' });
    expect(text(card)).toContain('Living room');
    expect(text(card)).toContain('Stand-by');
  });

  it('re-renders only when a stove entity changes', async () => {
    const hass = fakeHass('Standby');
    const card = await mount(hass);
    const render = vi.spyOn(card as unknown as { render: () => unknown }, 'render');
    card.hass = { ...hass, states: { ...hass.states, 'light.kitchen': hass.states['sensor.stove_status'] } };
    await card.updateComplete;
    expect(render).not.toHaveBeenCalled();
    card.hass = {
      ...hass,
      states: { ...hass.states, 'sensor.stove_status': { ...hass.states['sensor.stove_status'], state: 'Off' } },
    };
    await card.updateComplete;
    expect(render).toHaveBeenCalled();
    expect(text(card)).toContain('Éteint');
  });
});
