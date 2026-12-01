import { describe, expect, it } from 'vitest';

import type { EntityRegistryEntry, HassEntity } from './ha-types';
import { assignRoles, deviceEntityIds, readStove, roleOf, stoveDevices, type StoveEntities } from './stove';

// unique_id suffix written by the integration (key + "_" + model).
const MODEL = 'WinetProductModel.L023_1';

const entry = (entity_id: string, key: string, extra: Partial<EntityRegistryEntry> = {}): EntityRegistryEntry => ({
  entity_id,
  unique_id: `${key}_${MODEL}`,
  platform: 'invicta',
  device_id: 'stove1',
  disabled_by: null,
  ...extra,
});

// Registry of the test HA (tools/ha-test.sh card), with the real HA's renamed fan.
const ENTRIES = [
  entry('climate.no_name_stove_thermostat', 'climate'),
  entry('switch.no_name_stove_turn_on', 'on_off'),
  entry('binary_sensor.no_name_stove_power_on', 'on_off'),
  entry('number.no_name_stove_power_control', 'power'),
  entry('sensor.no_name_stove_power', 'power_set'),
  entry('fan.a_poele_stove_room_ventilation_fan', 'fan'),
  entry('sensor.no_name_stove_status', 'status'),
  entry('sensor.no_name_stove_alarms', 'alarms'),
  entry('binary_sensor.no_name_stove_no_pellets_alarm', 'alarm_no_pellets'),
  entry('binary_sensor.no_name_stove_offline_error', 'error_offline'),
  entry('sensor.no_name_stove_host', 'host', { disabled_by: 'integration' }),
];

const EXPECTED: StoveEntities = {
  thermostat: 'climate.no_name_stove_thermostat',
  power_switch: 'switch.no_name_stove_turn_on',
  power: 'number.no_name_stove_power_control',
  fan: 'fan.a_poele_stove_room_ventilation_fan',
  status: 'sensor.no_name_stove_status',
  alarms: 'sensor.no_name_stove_alarms',
  offline: 'binary_sensor.no_name_stove_offline_error',
};

const state = (entity_id: string, value: string, attributes: Record<string, unknown> = {}): HassEntity => ({
  entity_id,
  state: value,
  attributes,
  last_changed: '',
  last_updated: '',
});

function states(overrides: Record<string, Partial<HassEntity>> = {}): Record<string, HassEntity> {
  const base = [
    state(EXPECTED.thermostat!, 'heat', { current_temperature: 19, temperature: 20.5 }),
    state(EXPECTED.power_switch!, 'on'),
    state(EXPECTED.power!, '2'),
    state(EXPECTED.fan!, 'on', { percentage: 100 }),
    state(EXPECTED.status!, 'Standby'),
    state(EXPECTED.alarms!, 'No alarm'),
    state(EXPECTED.offline!, 'off'),
  ];
  return Object.fromEntries(base.map((s) => [s.entity_id, { ...s, ...overrides[s.entity_id] }]));
}

describe('roles', () => {
  it('recognises each role by domain and unique_id key', () => {
    expect(assignRoles(ENTRIES)).toEqual(EXPECTED);
  });

  it('tells the power switch from the power-on sensor, which share the key on_off', () => {
    expect(roleOf(entry('binary_sensor.x', 'on_off'))).toBeUndefined();
    expect(roleOf(entry('switch.x', 'on_off'))).toBe('power_switch');
  });

  it('does not take the power sensor (power_set) for the power control', () => {
    expect(roleOf(entry('sensor.x', 'power_set'))).toBeUndefined();
    expect(roleOf(entry('number.x', 'power'))).toBe('power');
  });

  it('ignores disabled and missing entries', () => {
    const roles = assignRoles([entry('climate.x', 'climate', { disabled_by: 'user' }), null]);
    expect(roles.thermostat).toBeUndefined();
  });

  it('recognises the entities of the invicta_winet domain, identified by the module', () => {
    const climate = entry('climate.poele_salon_thermostat', 'climate', {
      platform: 'invicta_winet',
      unique_id: 'climate_WINET-0A1B2C3D',
    });
    expect(roleOf(climate)).toBe('thermostat');
    const sensor = entry('sensor.poele_salon_puissance', 'power_set', {
      platform: 'invicta_winet',
      unique_id: 'power_set_WINET-0A1B2C3D',
    });
    expect(roleOf(sensor)).toBeUndefined();
  });

  it('applies the overrides of the configuration', () => {
    expect(assignRoles(ENTRIES, { fan: 'fan.other' }).fan).toBe('fan.other');
  });
});

describe('devices', () => {
  const hass = {
    entities: {
      'climate.a': { entity_id: 'climate.a', device_id: 'stove2', platform: 'invicta' },
      'sensor.b': { entity_id: 'sensor.b', device_id: 'stove1', platform: 'invicta' },
      'sensor.d': { entity_id: 'sensor.d', device_id: 'stove3', platform: 'invicta_winet' },
      'light.c': { entity_id: 'light.c', device_id: 'lamp', platform: 'hue' },
    },
  };

  it('lists the devices of the integration only', () => {
    expect(stoveDevices(hass)).toEqual(['stove1', 'stove2', 'stove3']);
  });

  it('lists the entities of one stove', () => {
    expect(deviceEntityIds(hass, 'stove1')).toEqual(['sensor.b']);
  });
});

describe('readStove', () => {
  it('reads every value', () => {
    expect(readStove(states(), EXPECTED)).toEqual({
      available: true,
      status: 'standby',
      on: true,
      canClearAlarm: false,
      temperature: 19,
      setpoint: 20.5,
      power: 2,
      fanPercent: 100,
      alarms: [],
    });
  });

  it.each([
    ['off', 'off'],
    ['wait_for_flame', 'waiting_flame'],
    ['power_on', 'power_on'],
    ['work', 'work'],
    ['brazier_cleaning', 'brazier_cleaning'],
    ['final_cleaning', 'final_cleaning'],
    ['standby', 'standby'],
    ['alarm', 'alarm'],
    ['alarm_memory', 'alarm_memory'],
  ])('decodes the status key %s of the integration 2.1', (key, status) => {
    expect(readStove(states({ [EXPECTED.status!]: { state: key } }), EXPECTED).status).toBe(status);
  });

  it.each([
    ['Off', 'off'],
    ['Waiting flame', 'waiting_flame'],
    ['Power on', 'power_on'],
    ['Working', 'work'],
    ['Brazier cleaning', 'brazier_cleaning'],
    ['Brazzier cleaning', 'brazier_cleaning'],
    ['Final cleaning', 'final_cleaning'],
    ['Standby', 'standby'],
    ['Alarm', 'alarm'],
    ['Alarm memory', 'alarm_memory'],
  ])('decodes the status text %s', (text, status) => {
    expect(readStove(states({ [EXPECTED.status!]: { state: text } }), EXPECTED).status).toBe(status);
  });

  it('lists the active alarms', () => {
    const view = readStove(states({ [EXPECTED.alarms!]: { state: 'Failed ignition, No pellets' } }), EXPECTED);
    expect(view.alarms).toEqual(['Failed ignition', 'No pellets']);
  });

  it('lists the active alarms of the integration 2.1, from their keys', () => {
    const alarms = {
      state: 'failed_ignition',
      attributes: { active_alarms: ['failed_ignition', 'no_pellets', 'new_one'] },
    };
    const view = readStove(states({ [EXPECTED.alarms!]: alarms }), EXPECTED);
    expect(view.alarms).toEqual(['Failed ignition', 'No pellets', 'new_one']);
  });

  it('has no alarm when the alarms sensor of the integration 2.1 is none', () => {
    const alarms = { state: 'none', attributes: { active_alarms: [] } };
    expect(readStove(states({ [EXPECTED.alarms!]: alarms }), EXPECTED).alarms).toEqual([]);
  });

  it.each([
    ['the status is unavailable', { [EXPECTED.status!]: { state: 'unavailable' } }],
    ['the status is unknown to the card', { [EXPECTED.status!]: { state: 'Unknown' } }],
    ['the module is offline', { [EXPECTED.offline!]: { state: 'on' } }],
  ])('is unavailable when %s', (_label, overrides) => {
    const view = readStove(states(overrides), EXPECTED);
    expect(view.available).toBe(false);
    expect(view.status).toBe('unknown');
  });

  it('leaves a value empty when its entity is unavailable or missing', () => {
    const view = readStove(states({ [EXPECTED.thermostat!]: { state: 'unavailable' } }), {
      ...EXPECTED,
      fan: undefined,
    });
    expect(view.temperature).toBeUndefined();
    expect(view.fanPercent).toBeUndefined();
    expect(view.available).toBe(true);
  });
});
