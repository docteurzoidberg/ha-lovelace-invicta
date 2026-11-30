// Commands of the stove: bounds of the adjustable values, the Home Assistant actions that
// change them, and the delayed writes that group quick clicks like the module web UI.

import type { HassEntity } from './ha-types';
import type { StoveEntities, StoveView } from './stove';

/** Values the card can step up and down. */
export type Control = 'setpoint' | 'power' | 'fan';

export const CONTROLS: Control[] = ['setpoint', 'power', 'fan'];

export interface Range {
  min: number;
  max: number;
  step: number;
}

/** Bounds of the stove (integration constants), used when an entity does not give its own. */
export const DEFAULT_RANGES: Record<Control, Range> = {
  setpoint: { min: 5, max: 40, step: 0.5 },
  power: { min: 2, max: 5, step: 1 },
  fan: { min: 50, max: 100, step: 5 },
};

/** The module web UI writes a value 1.25 s after the last click on its + and - buttons. */
export const WRITE_DELAY_MS = 1250;

/** How long a written value is shown before the entity reports it, in milliseconds. */
export const CONFIRM_TIMEOUT_MS = 15000;

/** Entity role that carries each control. */
export const CONTROL_ROLE = { setpoint: 'thermostat', power: 'power', fan: 'fan' } as const;

const positive = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
const finite = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/** Bounds of a control, read from its entity's attributes when it has them. */
export function rangeOf(control: Control, entity?: HassEntity): Range {
  const fallback = DEFAULT_RANGES[control];
  const attrs = entity?.attributes ?? {};
  switch (control) {
    case 'setpoint':
      return {
        min: finite(attrs.min_temp) ?? fallback.min,
        max: finite(attrs.max_temp) ?? fallback.max,
        step: positive(attrs.target_temp_step) ?? fallback.step,
      };
    case 'power':
      return {
        min: finite(attrs.min) ?? fallback.min,
        max: finite(attrs.max) ?? fallback.max,
        step: positive(attrs.step) ?? fallback.step,
      };
    case 'fan':
      // The fan entity accepts 0 to 100 %, but the stove starts at 50 %.
      return { ...fallback, step: positive(attrs.percentage_step) ?? fallback.step };
  }
}

/** Current value of a control in the stove view. */
export function valueOf(control: Control, view: StoveView): number | undefined {
  switch (control) {
    case 'setpoint':
      return view.setpoint;
    case 'power':
      return view.power;
    case 'fan':
      return view.fanPercent;
  }
}

/**
 * Next value on the step grid above (direction 1) or below (-1), within bounds. A value off
 * the grid goes to the nearest grid value in that direction (21.3 by 0.5: 21.5 up, 21.0 down).
 */
export function stepValue(value: number, direction: 1 | -1, range: Range): number {
  const index = (value - range.min) / range.step;
  const epsilon = 1e-6;
  const steps = direction > 0 ? Math.floor(index + epsilon) + 1 : Math.ceil(index - epsilon) - 1;
  const next = range.min + steps * range.step;
  // Round away floating point noise (0.5 steps add up exactly, but other steps may not).
  const rounded = Math.round(next * 1000) / 1000;
  return Math.min(range.max, Math.max(range.min, rounded));
}

export interface ServiceCall {
  domain: string;
  service: string;
  data: Record<string, unknown>;
}

/** Home Assistant action that writes a control. */
export function controlCall(control: Control, entityId: string, value: number): ServiceCall {
  switch (control) {
    case 'setpoint':
      return { domain: 'climate', service: 'set_temperature', data: { entity_id: entityId, temperature: value } };
    case 'power':
      return { domain: 'number', service: 'set_value', data: { entity_id: entityId, value } };
    case 'fan':
      return { domain: 'fan', service: 'set_percentage', data: { entity_id: entityId, percentage: value } };
  }
}

/** Home Assistant action that turns the stove on or off with its power switch. */
export function powerCall(entityId: string, on: boolean): ServiceCall {
  return { domain: 'switch', service: on ? 'turn_on' : 'turn_off', data: { entity_id: entityId } };
}

/** Home Assistant action that clears an alarm with the integration's button. */
export function clearAlarmCall(entityId: string): ServiceCall {
  return { domain: 'button', service: 'press', data: { entity_id: entityId } };
}

/** Entity of a control, if the stove has it. */
export function controlEntity(control: Control, entities: StoveEntities): string | undefined {
  return entities[CONTROL_ROLE[control]];
}

interface Pending {
  value: number;
  /** Waiting for the write delay, then sent (the entity may not report the value yet). */
  phase: 'waiting' | 'sent';
  /** Write delay while waiting, confirmation timeout once sent. */
  timer?: ReturnType<typeof setTimeout>;
}

/**
 * Values chosen by the user and not yet reported by the stove.
 *
 * A click sets the pending value and restarts the write delay; when it expires the value
 * is written once. The value stays pending until the entity reports it, the write fails
 * or CONFIRM_TIMEOUT_MS has passed, so the card does not jump back to the old value.
 */
export class PendingWrites {
  private _pending = new Map<Control, Pending>();

  constructor(
    private readonly _write: (control: Control, value: number) => Promise<unknown>,
    /** Called when a pending value appears, changes or goes away. */
    private readonly _changed: () => void,
    /** Called when a write fails. */
    private readonly _failed: (control: Control, error: unknown) => void,
    private readonly _delay = WRITE_DELAY_MS,
  ) {}

  /** Pending value of a control. */
  public get(control: Control): number | undefined {
    return this._pending.get(control)?.value;
  }

  /** True while a control waits for its write delay. */
  public waiting(control: Control): boolean {
    return this._pending.get(control)?.phase === 'waiting';
  }

  /** Choose a value: it is written after the write delay, unless another one replaces it. */
  public set(control: Control, value: number): void {
    this._drop(control);
    const pending: Pending = { value, phase: 'waiting' };
    pending.timer = setTimeout(() => this._send(control, pending), this._delay);
    this._pending.set(control, pending);
    this._changed();
  }

  /** Forget a sent value once the stove reports it, give or take `tolerance`. */
  public settle(control: Control, reported: number | undefined, tolerance = 0): void {
    const pending = this._pending.get(control);
    if (pending?.phase !== 'sent' || reported === undefined) return;
    if (Math.abs(reported - pending.value) <= tolerance + 1e-6) {
      this._drop(control);
      this._changed();
    }
  }

  /** Write the values still waiting for their delay now (card removed from the page). */
  public flush(): void {
    for (const [control, pending] of this._pending) {
      if (pending.phase !== 'waiting') continue;
      clearTimeout(pending.timer);
      this._send(control, pending);
    }
  }

  private _drop(control: Control): void {
    const pending = this._pending.get(control);
    if (pending?.timer !== undefined) clearTimeout(pending.timer);
    this._pending.delete(control);
  }

  private _send(control: Control, pending: Pending): void {
    pending.phase = 'sent';
    pending.timer = setTimeout(() => {
      if (this._pending.get(control) !== pending) return;
      this._pending.delete(control);
      this._changed();
    }, CONFIRM_TIMEOUT_MS);
    this._changed();
    this._write(control, pending.value).catch((error: unknown) => {
      if (this._pending.get(control) === pending) {
        this._drop(control);
        this._changed();
      }
      this._failed(control, error);
    });
  }
}
