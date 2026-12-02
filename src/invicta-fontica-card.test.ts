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
  'button.stove_clear_alarm': 'clear_alarm',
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
      st('button.stove_clear_alarm', status.startsWith('Alarm') ? 'unknown' : 'unavailable'),
    ].map((s) => [s.entity_id, s]),
  );
  return {
    language,
    states,
    entities: Object.fromEntries(
      Object.keys(IDS).map((id) => [id, { entity_id: id, device_id: 'stove1', platform: 'invicta' }]),
    ),
    devices: { stove1: { id: 'stove1', name: 'NO NAME', name_by_user: 'Poêle du salon' } },
    callService: vi.fn(async () => undefined),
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

  it('fills a section of the dashboard, half of it at least', () => {
    expect(new InvictaFonticaCard().getGridOptions()).toEqual({ columns: 12, rows: 'auto', min_columns: 6 });
  });

  it('is shown with a live preview in the card picker', () => {
    expect(window.customCards).toContainEqual(expect.objectContaining({ type: 'invicta-fontica-card', preview: true }));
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
    expect(shown).toContain('20,5 °C');
    expect(shown).toContain('75 %');
    expect(card.shadowRoot!.querySelector('.alarms')).toBeNull();
  });

  it('translates the active alarms', async () => {
    const card = await mount(fakeHass('Alarm', 'No pellets'));
    expect(text(card)).toContain('Plus de granulés');
  });

  it('shows the stove model while the module keeps its default name', async () => {
    const hass = fakeHass('Standby', 'No alarm', 'en');
    hass.devices = { stove1: { id: 'stove1', name: 'NO NAME', manufacturer: 'Invicta', model: 'Fontica 8' } };
    const card = await mount(hass);
    expect(card.shadowRoot!.querySelector('.name')!.textContent).toBe('Invicta Fontica 8');
  });

  it('uses the configured name', async () => {
    const card = await mount(fakeHass('Standby', 'No alarm', 'en'), { name: 'Living room' });
    expect(text(card)).toContain('Living room');
    expect(text(card)).toContain('Waiting to restart');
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

  it('rejects an unknown colour or flame resolution', () => {
    const card = new InvictaFonticaCard();
    expect(() => card.setConfig({ type: 'custom:invicta-fontica-card', color: 'white' as never })).toThrow('color');
    expect(() => card.setConfig({ type: 'custom:invicta-fontica-card', flame_resolution: 8 as never })).toThrow(
      'flame_resolution',
    );
  });

  it('sizes the flame canvas from the resolution', async () => {
    const card = await mount(fakeHass('Working'), { flame_resolution: 3, color: 'grey' });
    const canvas = card.shadowRoot!.querySelector('canvas')!;
    expect([canvas.width, canvas.height]).toEqual([30, 48]);
    expect(card.shadowRoot!.querySelector('.drawing')!.getAttribute('style')).toContain('--stove-main: #5d5f63');
  });

  it('animates while the stove burns and stops when the card is removed', async () => {
    const card = await mount(fakeHass('Working'));
    expect(card.animating).toBe(true);
    card.remove();
    expect(card.animating).toBe(false);
  });

  it('shows the flame at its height at once, without a transition from zero', async () => {
    const card = await mount(fakeHass('Working'));
    expect((card as unknown as { _intensity: number })._intensity).toBeGreaterThan(0.6);
  });

  it('does not animate when the stove is off', async () => {
    const card = await mount(fakeHass('Off'));
    expect(card.animating).toBe(false);
  });
});

describe('commands', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  const buttons = (card: InvictaFonticaCard) => [...card.shadowRoot!.querySelectorAll('button')];
  const button = (card: InvictaFonticaCard, label: string) => {
    const found = buttons(card).find((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').includes(label));
    if (!found) throw new Error(`no button ${label}`);
    return found;
  };
  const click = async (card: InvictaFonticaCard, label: string) => {
    button(card, label).click();
    await card.updateComplete;
  };

  it('groups quick clicks into one write, after the delay of the web UI', async () => {
    const hass = fakeHass('Working', 'No alarm', 'en');
    const card = await mount(hass);
    vi.useFakeTimers();
    await click(card, 'Increase: Set point');
    await click(card, 'Increase: Set point');
    await click(card, 'Increase: Set point');
    expect(text(card)).toContain('22 °C');
    await vi.advanceTimersByTimeAsync(1000);
    expect(hass.callService).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);
    expect(hass.callService).toHaveBeenCalledTimes(1);
    expect(hass.callService).toHaveBeenCalledWith('climate', 'set_temperature', {
      entity_id: 'climate.stove_thermostat',
      temperature: 22,
    });
  });

  it('writes the power and the fan through their entities', async () => {
    const hass = fakeHass('Working', 'No alarm', 'en');
    const card = await mount(hass);
    vi.useFakeTimers();
    await click(card, 'Decrease: Power');
    await click(card, 'Increase: Fan');
    await vi.advanceTimersByTimeAsync(1250);
    expect(hass.callService).toHaveBeenCalledWith('number', 'set_value', {
      entity_id: 'number.stove_power_control',
      value: 2,
    });
    expect(hass.callService).toHaveBeenCalledWith('fan', 'set_percentage', {
      entity_id: 'fan.stove_fan',
      percentage: 80,
    });
  });

  it('disables a button at the bound of its value', async () => {
    const hass = fakeHass('Working', 'No alarm', 'en');
    const card = await mount(hass);
    await click(card, 'Decrease: Power');
    expect(button(card, 'Decrease: Power').disabled).toBe(true);
    expect(button(card, 'Increase: Power').disabled).toBe(false);
  });

  it('asks before turning the stove off', async () => {
    const hass = fakeHass('Working', 'No alarm', 'en');
    const card = await mount(hass);
    await click(card, 'Turn off');
    expect(text(card)).toContain('Turn the stove off?');
    await click(card, 'Cancel');
    expect(hass.callService).not.toHaveBeenCalled();
    await click(card, 'Turn off');
    await click(card, 'Confirm');
    expect(hass.callService).toHaveBeenCalledWith('switch', 'turn_off', { entity_id: 'switch.stove_turn_on' });
    expect(button(card, '…').disabled).toBe(true);
  });

  it('waits for the end of the final cleaning before another on/off', async () => {
    const card = await mount(fakeHass('Final cleaning', 'No alarm', 'en'));
    expect(button(card, 'Turn off').disabled).toBe(true);
  });

  it('turns the stove on after confirmation', async () => {
    const hass = fakeHass('Off', 'No alarm', 'en');
    hass.states['switch.stove_turn_on'] = { ...hass.states['switch.stove_turn_on'], state: 'off' };
    const card = await mount(hass);
    await click(card, 'Turn on');
    expect(text(card)).toContain('Turn the stove on?');
    await click(card, 'Confirm');
    expect(hass.callService).toHaveBeenCalledWith('switch', 'turn_on', { entity_id: 'switch.stove_turn_on' });
  });

  it('shows a failed command', async () => {
    const hass = fakeHass('Working', 'No alarm', 'en');
    hass.callService = vi.fn(async () => Promise.reject(new Error('refused')));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const card = await mount(hass);
    await click(card, 'Turn off');
    await click(card, 'Confirm');
    await vi.waitFor(() => expect(text(card)).toContain('The command failed'));
    expect(text(card)).toContain('Turn off');
  });

  it('clears an alarm with the integration button, after confirmation', async () => {
    const hass = fakeHass('Alarm', 'No pellets', 'en');
    hass.states['switch.stove_turn_on'] = { ...hass.states['switch.stove_turn_on'], state: 'off' };
    const card = await mount(hass);
    expect(text(card)).not.toContain('Turn on');
    await click(card, 'Clear alarm');
    expect(text(card)).toContain('Clear the alarm?');
    await click(card, 'Confirm');
    expect(hass.callService).toHaveBeenCalledWith('button', 'press', { entity_id: 'button.stove_clear_alarm' });
  });

  it('cannot turn on a stove in alarm without a clear button', async () => {
    const hass = fakeHass('Alarm memory', 'No pellets', 'en');
    hass.states['button.stove_clear_alarm'] = { ...hass.states['button.stove_clear_alarm'], state: 'unavailable' };
    hass.states['switch.stove_turn_on'] = { ...hass.states['switch.stove_turn_on'], state: 'off' };
    const card = await mount(hass);
    expect(button(card, 'Turn on').disabled).toBe(true);
  });

  it('still turns off a stove in alarm with an older integration (switch on, no button)', async () => {
    const hass = fakeHass('Alarm', 'No pellets', 'en');
    delete hass.states['button.stove_clear_alarm'];
    const card = await mount(hass);
    expect(button(card, 'Turn off').disabled).toBe(false);
  });

  it('reads both spellings of the brazier cleaning status', async () => {
    for (const status of ['Brazier cleaning', 'Brazzier cleaning']) {
      document.body.replaceChildren();
      const card = await mount(fakeHass(status, 'No alarm', 'en'));
      expect(text(card)).toContain('Brazier cleaning');
    }
  });

  it('has no command in read-only mode', async () => {
    const card = await mount(fakeHass('Working'), { read_only: true });
    expect(buttons(card)).toHaveLength(0);
    expect(text(card)).toContain('20,5 °C');
  });

  it('rejects a read_only that is not a boolean', () => {
    const card = new InvictaFonticaCard();
    expect(() => card.setConfig({ type: 'custom:invicta-fontica-card', read_only: 'yes' as never })).toThrow(
      'read_only',
    );
  });
});

describe('review fixes', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it('looks up the registry again after a failure', async () => {
    const hass = fakeHass('Working', 'No alarm', 'en');
    const lookup = hass.callWS;
    let calls = 0;
    hass.callWS = vi.fn(async (message: Record<string, unknown>) => {
      calls += 1;
      if (calls === 1) throw new Error('restarting');
      return lookup(message);
    }) as HomeAssistant['callWS'];
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.useFakeTimers();
    const card = document.createElement('invicta-fontica-card') as InvictaFonticaCard;
    card.setConfig({ type: 'custom:invicta-fontica-card' });
    card.hass = hass;
    document.body.append(card);
    await vi.waitFor(() => expect(text(card)).toContain('No Invicta stove found'));
    await vi.advanceTimersByTimeAsync(10000);
    await vi.waitFor(() => expect(text(card)).toContain('Heating'));
    expect(calls).toBe(2);
  });

  it('shows the temperatures in the unit of Home Assistant', async () => {
    const hass = fakeHass('Working', 'No alarm', 'en');
    hass.config = { unit_system: { temperature: '°F' } };
    const card = await mount(hass);
    expect(text(card)).toContain('20.5 °F');
  });

  it('shows the integration text of an alarm it cannot translate', async () => {
    const card = await mount(fakeHass('Alarm', 'Some new alarm', 'fr'));
    expect(text(card)).toContain('Some new alarm');
  });

  it('drops an on/off confirmation that no longer applies', async () => {
    const hass = fakeHass('Off', 'No alarm', 'en');
    hass.states['switch.stove_turn_on'] = { ...hass.states['switch.stove_turn_on'], state: 'off' };
    const card = await mount(hass);
    (card.shadowRoot!.querySelector('button.toggle') as HTMLButtonElement).click();
    await card.updateComplete;
    expect(text(card)).toContain('Turn the stove on?');
    card.hass = {
      ...hass,
      states: {
        ...hass.states,
        'switch.stove_turn_on': { ...hass.states['switch.stove_turn_on'], state: 'on' },
        'sensor.stove_status': { ...hass.states['sensor.stove_status'], state: 'Working' },
      },
    };
    await card.updateComplete;
    expect(text(card)).not.toContain('Turn the stove on?');
    expect(hass.callService).not.toHaveBeenCalled();
  });

  it('reports no stove for a configured device without entities', async () => {
    const card = document.createElement('invicta-fontica-card') as InvictaFonticaCard;
    card.setConfig({ type: 'custom:invicta-fontica-card', device_id: 'removed' });
    card.hass = fakeHass('Working', 'No alarm', 'en');
    document.body.append(card);
    await card.updateComplete;
    expect(text(card)).toContain('No Invicta stove found');
  });
});
