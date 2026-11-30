import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CONFIRM_TIMEOUT_MS,
  DEFAULT_RANGES,
  PendingWrites,
  WRITE_DELAY_MS,
  controlCall,
  powerCall,
  rangeOf,
  stepValue,
} from './commands';
import type { HassEntity } from './ha-types';

const entity = (attributes: Record<string, unknown>): HassEntity => ({
  entity_id: 'x.y',
  state: 'on',
  attributes,
  last_changed: '',
  last_updated: '',
});

describe('rangeOf', () => {
  it('reads the bounds of the climate and number entities', () => {
    expect(rangeOf('setpoint', entity({ min_temp: 7, max_temp: 35, target_temp_step: 0.5 }))).toEqual({
      min: 7,
      max: 35,
      step: 0.5,
    });
    expect(rangeOf('power', entity({ min: 2, max: 5, step: 1 }))).toEqual({ min: 2, max: 5, step: 1 });
  });

  it('keeps the stove fan minimum of 50 %', () => {
    expect(rangeOf('fan', entity({ percentage_step: 5 }))).toEqual({ min: 50, max: 100, step: 5 });
  });

  it('falls back to the stove bounds', () => {
    expect(rangeOf('setpoint')).toEqual(DEFAULT_RANGES.setpoint);
    expect(rangeOf('power', entity({ step: 0 }))).toEqual(DEFAULT_RANGES.power);
  });
});

describe('stepValue', () => {
  const setpoint = DEFAULT_RANGES.setpoint;

  it('steps on the grid and stays within bounds', () => {
    expect(stepValue(20.5, 1, setpoint)).toBe(21);
    expect(stepValue(20.5, -1, setpoint)).toBe(20);
    expect(stepValue(40, 1, setpoint)).toBe(40);
    expect(stepValue(5, -1, setpoint)).toBe(5);
    expect(stepValue(2, -1, DEFAULT_RANGES.power)).toBe(2);
    expect(stepValue(95, 1, DEFAULT_RANGES.fan)).toBe(100);
  });

  it('goes from a value off the grid to the nearest grid value in the direction', () => {
    expect(stepValue(21.3, 1, setpoint)).toBe(21.5);
    expect(stepValue(21.2, -1, setpoint)).toBe(21);
    expect(stepValue(72, -1, DEFAULT_RANGES.fan)).toBe(70);
    expect(stepValue(72, 1, DEFAULT_RANGES.fan)).toBe(75);
  });
});

describe('service calls', () => {
  it('uses the actions of the integration entities', () => {
    expect(controlCall('setpoint', 'climate.t', 21)).toEqual({
      domain: 'climate',
      service: 'set_temperature',
      data: { entity_id: 'climate.t', temperature: 21 },
    });
    expect(controlCall('power', 'number.p', 3)).toEqual({
      domain: 'number',
      service: 'set_value',
      data: { entity_id: 'number.p', value: 3 },
    });
    expect(controlCall('fan', 'fan.f', 95)).toEqual({
      domain: 'fan',
      service: 'set_percentage',
      data: { entity_id: 'fan.f', percentage: 95 },
    });
    expect(powerCall('switch.s', false)).toEqual({
      domain: 'switch',
      service: 'turn_off',
      data: { entity_id: 'switch.s' },
    });
  });
});

describe('PendingWrites', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const make = (write = vi.fn(async () => undefined)) => {
    const changed = vi.fn();
    const failed = vi.fn();
    return { writes: new PendingWrites(write, changed, failed), write, changed, failed };
  };

  it('writes once, the delay after the last click', () => {
    const { writes, write } = make();
    writes.set('setpoint', 21);
    vi.advanceTimersByTime(WRITE_DELAY_MS - 100);
    writes.set('setpoint', 21.5);
    vi.advanceTimersByTime(WRITE_DELAY_MS - 100);
    writes.set('setpoint', 22);
    expect(writes.waiting('setpoint')).toBe(true);
    vi.advanceTimersByTime(WRITE_DELAY_MS);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith('setpoint', 22);
    expect(writes.waiting('setpoint')).toBe(false);
  });

  it('delays each control on its own', () => {
    const { writes, write } = make();
    writes.set('power', 4);
    vi.advanceTimersByTime(WRITE_DELAY_MS / 2);
    writes.set('fan', 80);
    vi.advanceTimersByTime(WRITE_DELAY_MS / 2);
    expect(write.mock.calls).toEqual([['power', 4]]);
    vi.advanceTimersByTime(WRITE_DELAY_MS / 2);
    expect(write.mock.calls).toEqual([
      ['power', 4],
      ['fan', 80],
    ]);
  });

  it('keeps showing a sent value until the stove reports it', () => {
    const { writes } = make();
    writes.set('power', 4);
    vi.advanceTimersByTime(WRITE_DELAY_MS);
    writes.settle('power', 3);
    expect(writes.get('power')).toBe(4);
    writes.settle('power', 4);
    expect(writes.get('power')).toBeUndefined();
  });

  it('settles a value reported within the tolerance', () => {
    const { writes } = make();
    writes.set('setpoint', 70.5);
    vi.advanceTimersByTime(WRITE_DELAY_MS);
    writes.settle('setpoint', 70.7, 0.25);
    expect(writes.get('setpoint')).toBeUndefined();
  });

  it('does not settle a value still waiting for its delay', () => {
    const { writes } = make();
    writes.set('power', 4);
    writes.settle('power', 4);
    expect(writes.get('power')).toBe(4);
  });

  it('forgets a sent value after the confirmation timeout', () => {
    const { writes, changed } = make();
    writes.set('fan', 80);
    vi.advanceTimersByTime(WRITE_DELAY_MS);
    changed.mockClear();
    vi.advanceTimersByTime(CONFIRM_TIMEOUT_MS);
    expect(writes.get('fan')).toBeUndefined();
    expect(changed).toHaveBeenCalled();
  });

  it('reports a failed write and forgets its value', async () => {
    const error = new Error('refused');
    const { writes, failed } = make(vi.fn(async () => Promise.reject(error)));
    writes.set('setpoint', 22);
    await vi.advanceTimersByTimeAsync(WRITE_DELAY_MS);
    expect(failed).toHaveBeenCalledWith('setpoint', error);
    expect(writes.get('setpoint')).toBeUndefined();
  });

  it('writes the waiting values at once on flush', () => {
    const { writes, write } = make();
    writes.set('power', 5);
    writes.flush();
    expect(write).toHaveBeenCalledWith('power', 5);
    vi.advanceTimersByTime(WRITE_DELAY_MS);
    expect(write).toHaveBeenCalledTimes(1);
  });
});
