// Find the entities of an Invicta stove and read its state from them.
//
// Entities are recognised by their domain and by the key that starts their unique_id
// ("<key>_<module id>", set by the integration and never changed), so renaming an entity or
// changing its entity_id does not break the card.

import type { EntityRegistryEntry, HassEntity, HomeAssistant } from './ha-types';

/** Integration domains: invicta_winet since version 2.0, invicta before. */
export const PLATFORMS = ['invicta_winet', 'invicta'] as const;

/** Whether a registry entry belongs to the integration. */
export function isStovePlatform(platform: string | undefined): boolean {
  return (PLATFORMS as readonly (string | undefined)[]).includes(platform);
}

export type Role = 'thermostat' | 'power_switch' | 'clear_alarm' | 'power' | 'fan' | 'status' | 'alarms' | 'offline';

export const ROLES: Record<Role, { domain: string; key: string }> = {
  thermostat: { domain: 'climate', key: 'climate' },
  power_switch: { domain: 'switch', key: 'on_off' },
  // Since the integration moved to the aiowinet library: available only in alarm.
  clear_alarm: { domain: 'button', key: 'clear_alarm' },
  power: { domain: 'number', key: 'power' },
  fan: { domain: 'fan', key: 'fan' },
  status: { domain: 'sensor', key: 'status' },
  alarms: { domain: 'sensor', key: 'alarms' },
  offline: { domain: 'binary_sensor', key: 'error_offline' },
};

export type StoveEntities = Partial<Record<Role, string>>;

/**
 * States of the status sensor, by status code: the enum keys of the integration (2.1 and later,
 * translated by Home Assistant), then the English texts of the earlier versions.
 */
export const STATUS_TEXTS: Record<string, StoveStatus> = {
  off: 'off',
  wait_for_flame: 'waiting_flame',
  power_on: 'power_on',
  work: 'work',
  brazier_cleaning: 'brazier_cleaning',
  final_cleaning: 'final_cleaning',
  standby: 'standby',
  alarm: 'alarm',
  alarm_memory: 'alarm_memory',
  Off: 'off',
  'Waiting flame': 'waiting_flame',
  'Power on': 'power_on',
  Working: 'work',
  'Brazier cleaning': 'brazier_cleaning',
  // Spelling of the integration before its move to the aiowinet library.
  'Brazzier cleaning': 'brazier_cleaning',
  'Final cleaning': 'final_cleaning',
  Standby: 'standby',
  Alarm: 'alarm',
  'Alarm memory': 'alarm_memory',
};

export type StoveStatus =
  | 'off'
  | 'waiting_flame'
  | 'power_on'
  | 'work'
  | 'brazier_cleaning'
  | 'final_cleaning'
  | 'standby'
  | 'alarm'
  | 'alarm_memory'
  | 'unknown';

/** State of the alarms sensor when no alarm is active: integration 2.1 and later, then earlier. */
export const NO_ALARM_STATES = ['none', 'No alarm'];

/**
 * Alarm keys of the integration (2.1 and later, attribute active_alarms of the alarms sensor),
 * with the English texts of the earlier versions, which the card translates.
 */
export const ALARM_KEY_TEXTS: Record<string, string> = {
  smoke_probe_failure: 'Smoke probe failure',
  smoke_overtemperature: 'Smoke overtemperature',
  extractor_malfunction: 'Extractor malfunction',
  failed_ignition: 'Failed ignition',
  no_pellets: 'No pellets',
  lack_of_pressure: 'Lack of pressure',
  thermal_safety: 'Thermal safety',
  open_pellet_compartment: 'Open pellet compartment',
};

/** Active alarms as English texts: from the alarm keys of the integration, or its earlier text. */
function alarmTexts(alarms: HassEntity): string[] {
  const keys = alarms.attributes.active_alarms;
  if (Array.isArray(keys)) return keys.map((key) => ALARM_KEY_TEXTS[String(key)] ?? String(key));
  if (NO_ALARM_STATES.includes(alarms.state)) return [];
  return alarms.state
    .split(',')
    .map((text) => text.trim())
    .filter(Boolean);
}

export interface StoveView {
  /** False when the module does not answer or the status cannot be read. */
  available: boolean;
  status: StoveStatus;
  /**
   * Power switch state. Off in status 0; in alarm, off since the integration moved to the
   * aiowinet library (on before, when turning off cleared the alarm).
   */
  on: boolean;
  /** The integration offers its Clear alarm button now (only in alarm). */
  canClearAlarm: boolean;
  temperature?: number;
  setpoint?: number;
  power?: number;
  fanPercent?: number;
  /** Active alarms, integration texts (English), in register bit order. */
  alarms: string[];
}

const domainOf = (entityId: string): string => entityId.split('.', 1)[0];

/** Role of a registry entry of the integration, or undefined. */
export function roleOf(entry: Pick<EntityRegistryEntry, 'entity_id' | 'unique_id'>): Role | undefined {
  const domain = domainOf(entry.entity_id);
  return (Object.keys(ROLES) as Role[]).find((role) => {
    const { domain: wanted, key } = ROLES[role];
    return domain === wanted && (entry.unique_id === key || entry.unique_id.startsWith(`${key}_`));
  });
}

/** Device ids of the integration's entities, in a stable order. */
export function stoveDevices(hass: Pick<HomeAssistant, 'entities'>): string[] {
  const ids = new Set<string>();
  for (const entry of Object.values(hass.entities ?? {})) {
    if (isStovePlatform(entry.platform) && entry.device_id) ids.add(entry.device_id);
  }
  return [...ids].sort();
}

/** Entity ids of the integration on one device. */
export function deviceEntityIds(hass: Pick<HomeAssistant, 'entities'>, deviceId: string): string[] {
  return Object.values(hass.entities ?? {})
    .filter((entry) => isStovePlatform(entry.platform) && entry.device_id === deviceId)
    .map((entry) => entry.entity_id)
    .sort();
}

/** Assign roles from registry entries, then apply the user's overrides. */
export function assignRoles(entries: (EntityRegistryEntry | null)[], overrides: StoveEntities = {}): StoveEntities {
  const found: StoveEntities = {};
  for (const entry of entries) {
    if (!entry || entry.disabled_by) continue;
    const role = roleOf(entry);
    if (role && !found[role]) found[role] = entry.entity_id;
  }
  return { ...found, ...overrides };
}

const usable = (entity: HassEntity | undefined): entity is HassEntity =>
  entity !== undefined && entity.state !== 'unavailable' && entity.state !== 'unknown';

const numberOf = (value: unknown): number | undefined => {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(n) ? n : undefined;
};

/** Read the stove state from Home Assistant states. */
export function readStove(states: Record<string, HassEntity>, entities: StoveEntities): StoveView {
  const get = (role: Role) => {
    const id = entities[role];
    return id ? states[id] : undefined;
  };
  const status = get('status');
  const offline = get('offline');
  const thermostat = get('thermostat');
  const alarms = get('alarms');
  const statusCode: StoveStatus = usable(status) ? (STATUS_TEXTS[status.state] ?? 'unknown') : 'unknown';
  const available = usable(status) && statusCode !== 'unknown' && offline?.state !== 'on';

  return {
    available,
    status: available ? statusCode : 'unknown',
    on: get('power_switch')?.state === 'on',
    // A button never pressed is 'unknown' (its state is the time of the last press).
    canClearAlarm: get('clear_alarm') !== undefined && get('clear_alarm')?.state !== 'unavailable',
    temperature: usable(thermostat) ? numberOf(thermostat.attributes.current_temperature) : undefined,
    setpoint: usable(thermostat) ? numberOf(thermostat.attributes.temperature) : undefined,
    power: usable(get('power')) ? numberOf(get('power')?.state) : undefined,
    fanPercent: usable(get('fan')) ? numberOf(get('fan')?.attributes.percentage) : undefined,
    alarms: usable(alarms) ? alarmTexts(alarms) : [],
  };
}

/** The stove is in alarm: it stopped burning and waits for the user. */
export const inAlarm = (view: StoveView): boolean => view.status === 'alarm' || view.status === 'alarm_memory';

/** Entity ids the card depends on: a change of any of their states re-renders it. */
export function watchedIds(entities: StoveEntities): string[] {
  return Object.values(entities).filter((id): id is string => Boolean(id));
}
