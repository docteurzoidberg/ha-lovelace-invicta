import { LitElement, html, css, type CSSResultGroup, type PropertyValues } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';

import type { EntityRegistryEntry, HomeAssistant } from './ha-types';
import type { InvictaFonticaCardConfig } from './types';
import {
  assignRoles,
  deviceEntityIds,
  inAlarm,
  readStove,
  stoveDevices,
  watchedIds,
  type StoveEntities,
  type StoveView,
} from './stove';
import {
  GLASS,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  drawingStyles,
  isStoveColor,
  stoveColorStyles,
  stoveDrawing,
  type StoveColor,
} from './drawing';
import {
  DEFAULT_FLAME_RESOLUTION,
  FLAME_FPS,
  drawFlame,
  flameParams,
  flameSize,
  flameTarget,
  isFlameResolution,
  type FlameResolution,
  type FlameTarget,
} from './flame';
import {
  CONFIRM_TIMEOUT_MS,
  PendingWrites,
  clearAlarmCall,
  controlCall,
  controlEntity,
  powerCall,
  rangeOf,
  stepValue,
  valueOf,
  type Control,
  type ServiceCall,
} from './commands';
import { CARD_VERSION } from './const';
import { loadHaForm } from './editor';
import { localize } from './localize/localize';

console.info(
  `%c INVICTA-FONTICA-CARD \n%c  ${localize('common.version')} ${CARD_VERSION}    `,
  'color: orange; font-weight: bold; background: black',
  'color: white; font-weight: bold; background: dimgray',
);

declare global {
  interface Window {
    customCards?: { type: string; name: string; description: string; preview?: boolean; documentationURL?: string }[];
  }
}

// Make the card available in the dashboard card picker, with a live preview.
window.customCards = window.customCards || [];
window.customCards.push({
  type: 'invicta-fontica-card',
  name: localize('picker.name'),
  description: localize('picker.description'),
  preview: true,
  documentationURL: 'https://github.com/docteurzoidberg/ha-lovelace-invicta',
});

/** Name the Winet module gives itself until the user renames it. */
const MODULE_DEFAULT_NAME = 'NO NAME';

/** Delay before looking up the entity registry again after a failure, in milliseconds. */
const RETRY_MS = 10000;

/** Time constant of the flame transitions, in milliseconds. */
const FLAME_EASING_MS = 1500;
/** Period of the slow "breathing" of the flame, in milliseconds. */
const BREATHING_MS = 9000;

const percent = (value: number, total: number) => `${(value / total) * 100}%`;
/** What the on/off button does: turn on, turn off, or clear an alarm. */
type PowerAction = 'on' | 'off' | 'clear';
/**
 * True when the stove reached the state asked. Turning off and clearing an alarm go through
 * the final cleaning, during which the integration still reports the stove as on.
 */
const reached = (view: StoveView, action: PowerAction) =>
  action === 'on' ? view.on : action === 'off' ? !view.on || shuttingDown(view) : !inAlarm(view);
/** The stove is shutting down: another 022 toggle could light it again, so the button waits. */
const shuttingDown = (view: StoveView) => view.status === 'final_cleaning';
const CONFIRM_KEYS: Record<PowerAction, string> = {
  on: 'card.confirm_on',
  off: 'card.confirm_off',
  clear: 'card.confirm_clear_alarm',
};
const unit = (value: number | undefined, suffix: string) => (value === undefined ? '—' : `${value}${suffix}`);

@customElement('invicta-fontica-card')
export class InvictaFonticaCard extends LitElement {
  /** A new card finds the stove by itself when Home Assistant has a single one. */
  public static getStubConfig(): Record<string, unknown> {
    return {};
  }

  public static async getConfigElement(): Promise<HTMLElement> {
    await loadHaForm();
    return document.createElement('invicta-fontica-card-editor');
  }

  @property({ attribute: false }) public hass!: HomeAssistant;

  @state() private config!: InvictaFonticaCardConfig;

  /** Entities found for the stove, once resolved. */
  @state() private _entities?: StoveEntities;

  /** Translation key of a resolution error. */
  @state() private _error?: string;

  /** Translation key of the last failed command, shown until the next command. */
  @state() private _commandError?: string;

  /** Confirmation asked for this action. */
  @state() private _confirming?: PowerAction;

  /** Action sent, until the stove reaches its state. */
  @state() private _switching?: PowerAction;

  @query('canvas') private _canvas?: HTMLCanvasElement;

  private _switchTimer?: ReturnType<typeof setTimeout>;

  private _writes = new PendingWrites(
    (control, value) => {
      const entityId = this._entities && controlEntity(control, this._entities);
      if (!entityId) return Promise.reject(new Error(`no entity for ${control}`));
      return this._call(controlCall(control, entityId, value));
    },
    () => this.requestUpdate(),
    (_control, error) => this._fail(error),
  );

  private _deviceId?: string;

  /** What the last resolution was computed from, to resolve again only when it changes. */
  private _resolvedFrom?: string;

  /** Time of the last failed registry lookup: the next try waits RETRY_MS. */
  private _failedAt?: number;

  // ----- flame animation state -----
  private _flame: FlameTarget = flameTarget(undefined);
  private _intensity = 0;
  /** False until the stove state is first known: the flame then starts at its height, without a transition. */
  private _flameKnown = false;
  private _frameHandle?: number;
  private _lastTime?: number;
  private _lastFrame = -1;
  private _onScreen = true;
  private _observer?: IntersectionObserver;

  /** True while the flame animation loop runs (exposed for tests). */
  public get animating(): boolean {
    return this._frameHandle !== undefined;
  }

  private _t(key: string): string {
    return localize(key, this.hass?.language);
  }

  private _color(): StoveColor {
    return this.config.color ?? 'red';
  }

  private _resolution(): FlameResolution {
    return this.config.flame_resolution ?? DEFAULT_FLAME_RESOLUTION;
  }

  private _title(): string {
    if (this.config.name) return this.config.name;
    const device = this._deviceId ? this.hass?.devices?.[this._deviceId] : undefined;
    if (device?.name_by_user) return device.name_by_user;
    if (device?.name && device.name !== MODULE_DEFAULT_NAME) return device.name;
    // The module keeps "NO NAME" until renamed in its web UI: show the stove model instead.
    const model = [device?.manufacturer, device?.model].filter(Boolean).join(' ');
    return model || 'Invicta Fontica';
  }

  private _view(): StoveView | undefined {
    return this._entities && this.hass ? readStove(this.hass.states, this._entities) : undefined;
  }

  /** Find the stove device and its entities when the configuration or the registry changes. */
  private _resolve(): void {
    if (!this.hass || !this.config) return;
    const devices = stoveDevices(this.hass);
    const deviceId = this.config.device_id ?? (devices.length === 1 ? devices[0] : undefined);
    const ids = deviceId ? deviceEntityIds(this.hass, deviceId) : [];
    const key = JSON.stringify([deviceId, ids, this.config.entities ?? {}, devices.length]);
    if (key === this._resolvedFrom) return;
    if (this._failedAt !== undefined && Date.now() - this._failedAt < RETRY_MS) return;
    this._resolvedFrom = key;
    if (deviceId !== this._deviceId) {
      // Another stove: write what the user chose on the previous one, and forget its entities.
      this._writes.flush();
      this._entities = undefined;
      this._confirming = undefined;
    }
    this._deviceId = deviceId;

    if (!deviceId || ids.length === 0) {
      this._entities = undefined;
      this._error = devices.length > 1 && !deviceId ? 'error.several_stoves' : 'error.no_stove';
      return;
    }
    this._error = undefined;
    this.hass
      .callWS<Record<string, EntityRegistryEntry | null>>({
        type: 'config/entity_registry/get_entries',
        entity_ids: ids,
      })
      .then((entries) => {
        if (this._resolvedFrom !== key) return;
        this._failedAt = undefined;
        const entities = assignRoles(Object.values(entries), this.config.entities);
        this._entities = entities;
        this._error = entities.status ? undefined : 'error.no_status';
      })
      .catch((err) => {
        console.error('invicta-fontica-card: cannot read the entity registry', err);
        if (this._resolvedFrom !== key) return;
        this._error = 'error.no_stove';
        // Try again on a later update (Home Assistant may be restarting), at most every RETRY_MS.
        this._resolvedFrom = undefined;
        this._failedAt = Date.now();
        setTimeout(() => this.requestUpdate(), RETRY_MS);
      });
  }

  // ----- configuration and lifecycle -----

  public setConfig(config: InvictaFonticaCardConfig): void {
    if (!config) {
      throw new Error(localize('common.invalid_configuration'));
    }
    if (config.color !== undefined && !isStoveColor(config.color)) {
      throw new Error(`${localize('common.invalid_configuration')}: color (red, black, grey)`);
    }
    if (config.flame_resolution !== undefined && !isFlameResolution(config.flame_resolution)) {
      throw new Error(`${localize('common.invalid_configuration')}: flame_resolution (1, 2, 3, 4)`);
    }
    if (config.read_only !== undefined && typeof config.read_only !== 'boolean') {
      throw new Error(`${localize('common.invalid_configuration')}: read_only (true, false)`);
    }
    this.config = { ...config };
  }

  /** Height in rows of 50 px, for masonry dashboards. */
  public getCardSize(): number {
    return 8;
  }

  /** Size in sections dashboards: full width by default, half a section at least, height from the content. */
  public getGridOptions(): { columns: number; rows: 'auto'; min_columns: number } {
    return { columns: 12, rows: 'auto', min_columns: 6 };
  }

  public connectedCallback(): void {
    super.connectedCallback();
    if (typeof IntersectionObserver !== 'undefined') {
      this._observer = new IntersectionObserver((records) => {
        this._onScreen = records.some((record) => record.isIntersecting);
        this._updateAnimation();
      });
      this._observer.observe(this);
    }
    this._updateAnimation();
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this._observer?.disconnect();
    this._observer = undefined;
    this._stopAnimation();
    this._writes.flush();
    this._confirming = undefined;
  }

  protected shouldUpdate(changed: PropertyValues<this>): boolean {
    if (!this.config) return false;
    this._resolve();
    if (!changed.has('hass') || changed.size > 1) return true;
    // Only hass changed: re-render when one of the stove's states or the language changed.
    const old = changed.get('hass') as HomeAssistant | undefined;
    if (!old || old.language !== this.hass.language) return true;
    // The title comes from the device: re-render when it is renamed.
    if (this._deviceId && old.devices?.[this._deviceId] !== this.hass.devices?.[this._deviceId]) return true;
    return watchedIds(this._entities ?? {}).some((id) => old.states[id] !== this.hass.states[id]);
  }

  protected willUpdate(): void {
    const view = this._view();
    if (!view) return;
    for (const control of ['setpoint', 'power', 'fan'] as Control[]) {
      const entityId = this._entities && controlEntity(control, this._entities);
      const { step } = rangeOf(control, entityId ? this.hass.states[entityId] : undefined);
      // Half a step: a set point chosen in °F comes back rounded to the 0.5 °C of the stove.
      this._writes.settle(control, valueOf(control, view), step / 2);
    }
    if (this._switching !== undefined && reached(view, this._switching)) this._endSwitching();
    if (this._confirming !== undefined && !this._canAct(view, this._confirming)) this._confirming = undefined;
  }

  protected updated(): void {
    const view = this._view();
    this._flame = flameTarget(view);
    if (view && !this._flameKnown) {
      this._flameKnown = true;
      this._intensity = this._flame.intensity;
    }
    this._updateAnimation();
  }

  // ----- flame animation -----

  /** Run the loop only while it shows something moving and the card is on screen. */
  private _updateAnimation(): void {
    if (this._shouldAnimate()) {
      if (this._frameHandle === undefined) {
        // Starting (again): the first frame has no elapsed time.
        this._lastTime = undefined;
        this._frameHandle = requestAnimationFrame((time) => this._tick(time));
      }
    } else {
      this._stopAnimation();
      if (!this._moving()) this._drawFrame(0, true);
    }
  }

  private _moving(): boolean {
    return this._flame.animate || this._intensity > 0.01;
  }

  private _shouldAnimate(): boolean {
    return this._moving() && this.isConnected && this._onScreen && this._canvas != null;
  }

  private _stopAnimation(): void {
    if (this._frameHandle !== undefined) cancelAnimationFrame(this._frameHandle);
    this._frameHandle = undefined;
  }

  private _tick(time: number): void {
    const dt = this._lastTime === undefined ? 0 : time - this._lastTime;
    this._lastTime = time;
    const target = this._flame.intensity;
    this._intensity += (target - this._intensity) * (1 - Math.exp(-dt / FLAME_EASING_MS));
    if (Math.abs(target - this._intensity) < 0.002) this._intensity = target;

    const frame = Math.floor((time * FLAME_FPS) / 1000);
    if (frame !== this._lastFrame) {
      this._lastFrame = frame;
      this._drawFrame(time);
    }
    // Continue the same run (keeping _lastTime), or stop.
    this._frameHandle = undefined;
    if (this._shouldAnimate()) {
      this._frameHandle = requestAnimationFrame((next) => this._tick(next));
    } else {
      this._updateAnimation();
    }
  }

  private _drawFrame(time: number, clear = false): void {
    const ctx = this._canvas?.getContext('2d');
    if (!ctx) return;
    if (clear || this._intensity <= 0.01) {
      const { width, height } = flameSize(this._resolution());
      ctx.clearRect(0, 0, width, height);
      return;
    }
    const breathing = (1 + Math.sin((2 * Math.PI * time) / BREATHING_MS)) / 2;
    drawFlame(ctx, Math.floor((time * FLAME_FPS) / 1000), flameParams(this._intensity, breathing), this._resolution());
  }

  // ----- commands -----

  private _call({ domain, service, data }: ServiceCall): Promise<unknown> {
    // A promise in every case, even if the call throws before sending anything.
    return Promise.resolve().then(() => this.hass.callService(domain, service, data));
  }

  private _fail(error: unknown): void {
    console.error('invicta-fontica-card: command failed', error);
    this._commandError = 'error.command_failed';
  }

  /** Translated alarm, or the integration's own text for an alarm the card does not know. */
  private _alarmText(text: string): string {
    const key = `alarm.${text}`;
    const translated = localize(key, this.hass.language);
    return translated === key ? text : translated;
  }

  /** Temperature unit of Home Assistant, in which the climate entity gives its values. */
  private _temperatureUnit(): string {
    return this.hass.config?.unit_system?.temperature ?? '°C';
  }

  private _readOnly(): boolean {
    return this.config.read_only === true;
  }

  /** Value shown for a control: the one chosen by the user until the stove reports it. */
  private _shown(control: Control, view: StoveView): number | undefined {
    return this._writes.get(control) ?? valueOf(control, view);
  }

  private _step(control: Control, direction: 1 | -1): void {
    const view = this._view();
    const entityId = this._entities && controlEntity(control, this._entities);
    if (!view?.available || !entityId || this._readOnly()) return;
    const current = this._shown(control, view);
    if (current === undefined) return;
    const next = stepValue(current, direction, rangeOf(control, this.hass.states[entityId]));
    if (next === current) return;
    this._commandError = undefined;
    this._writes.set(control, next);
  }

  private _askPower(action: PowerAction): void {
    this._commandError = undefined;
    this._confirming = action;
  }

  /**
   * The action can be done now. In alarm the stove cannot be turned on: the alarm is cleared
   * first (with an older integration, turning off cleared it).
   */
  private _canAct(view: StoveView, action: PowerAction): boolean {
    if (!view.available || shuttingDown(view)) return false;
    if (action === 'clear') return inAlarm(view) && view.canClearAlarm && Boolean(this._entities?.clear_alarm);
    if (action === 'on') return !view.on && !inAlarm(view);
    return view.on;
  }

  private _confirmPower(): void {
    const action = this._confirming;
    const entityId = action === 'clear' ? this._entities?.clear_alarm : this._entities?.power_switch;
    const view = this._view();
    this._confirming = undefined;
    if (action === undefined || !entityId || this._readOnly() || !view || !this._canAct(view, action)) return;
    this._switching = action;
    this._switchTimer = setTimeout(() => this._endSwitching(), CONFIRM_TIMEOUT_MS);
    const call = action === 'clear' ? clearAlarmCall(entityId) : powerCall(entityId, action === 'on');
    this._call(call).catch((error: unknown) => {
      this._endSwitching();
      this._fail(error);
    });
  }

  private _endSwitching(): void {
    clearTimeout(this._switchTimer);
    this._switchTimer = undefined;
    this._switching = undefined;
  }

  // ----- rendering -----

  protected render() {
    if (!this.config) return html``;
    const size = flameSize(this._resolution());
    const flameBox = [
      `left: ${percent(GLASS.x, VIEW_WIDTH)}`,
      `top: ${percent(GLASS.y, VIEW_HEIGHT)}`,
      `width: ${percent(GLASS.width, VIEW_WIDTH)}`,
      `height: ${percent(GLASS.height, VIEW_HEIGHT)}`,
    ].join('; ');
    return html`
      <ha-card>
        <h1 class="card-header">${this._title()}</h1>
        <div class="card-content content">
          <div class="drawing" style=${stoveColorStyles(this._color())}>
            ${stoveDrawing()}
            <canvas width=${size.width} height=${size.height} style=${flameBox}></canvas>
          </div>
          <div class="values">${this._renderValues()}</div>
        </div>
      </ha-card>
    `;
  }

  private _renderValues() {
    if (this._error) return html`<div class="message">${this._t(this._error)}</div>`;
    const view = this._view();
    if (!view) return html`<div class="message">${this._t('error.loading')}</div>`;
    if (!view.available) return html`<div class="message warning">${this._t('card.unavailable')}</div>`;
    const alarms = view.alarms.length
      ? view.alarms.map((text) => this._alarmText(text)).join(', ')
      : this._t('card.no_alarm');
    return html`
      <div class="status ${view.alarms.length ? 'warning' : ''}">${this._t(`status.${view.status}`)}</div>
      <dl>
        <dt>${this._t('card.temperature')}</dt>
        <dd>${unit(view.temperature, ` ${this._temperatureUnit()}`)}</dd>
        <dt>${this._t('card.setpoint')}</dt>
        <dd>${this._renderControl('setpoint', view, ` ${this._temperatureUnit()}`)}</dd>
        <dt>${this._t('card.power')}</dt>
        <dd>${this._renderControl('power', view, '')}</dd>
        <dt>${this._t('card.fan')}</dt>
        <dd>${this._renderControl('fan', view, ' %')}</dd>
        <dt>${this._t('card.alarms')}</dt>
        <dd class=${view.alarms.length ? 'warning' : ''}>${alarms}</dd>
      </dl>
      ${this._renderPower(view)}
      ${this._commandError ? html`<div class="message warning">${this._t(this._commandError)}</div>` : ''}
    `;
  }

  /** A value with - and + buttons, or the value alone in read-only mode or without its entity. */
  private _renderControl(control: Control, view: StoveView, suffix: string) {
    const value = this._shown(control, view);
    const text = unit(value, suffix);
    const entityId = this._entities && controlEntity(control, this._entities);
    if (this._readOnly() || !entityId) return text;
    const range = rangeOf(control, this.hass.states[entityId]);
    const name = this._t(`card.${control}`);
    const pending = this._writes.get(control) !== undefined;
    return html`
      <span class="control">
        <button
          class="step"
          aria-label=${`${this._t('card.decrease')}: ${name}`}
          ?disabled=${value === undefined || value <= range.min}
          @click=${() => this._step(control, -1)}
        >
          −
        </button>
        <span class="value ${pending ? 'pending' : ''}">${text}</span>
        <button
          class="step"
          aria-label=${`${this._t('card.increase')}: ${name}`}
          ?disabled=${value === undefined || value >= range.max}
          @click=${() => this._step(control, 1)}
        >
          +
        </button>
      </span>
    `;
  }

  /**
   * On/off button, with a confirmation step: the stove takes minutes to light or to cool down.
   * In alarm it becomes the Clear alarm button, when the integration has one.
   */
  private _renderPower(view: StoveView) {
    if (this._readOnly() || !this._entities?.power_switch) return '';
    if (this._confirming !== undefined) {
      return html`
        <div class="power confirm">
          <span>${this._t(CONFIRM_KEYS[this._confirming])}</span>
          <button class="cancel" @click=${() => (this._confirming = undefined)}>${this._t('card.cancel')}</button>
          <button class="confirm" @click=${() => this._confirmPower()}>${this._t('card.confirm')}</button>
        </div>
      `;
    }
    const switching = this._switching !== undefined;
    const action: PowerAction = this._canAct(view, 'clear') ? 'clear' : view.on ? 'off' : 'on';
    const label = { on: 'card.turn_on', off: 'card.turn_off', clear: 'card.clear_alarm' }[action];
    return html`
      <div class="power">
        <button
          class="toggle ${action === 'clear' ? 'clear' : ''}"
          ?disabled=${switching || !this._canAct(view, action)}
          @click=${() => this._askPower(action)}
        >
          ${switching ? '…' : this._t(label)}
        </button>
      </div>
    `;
  }

  static get styles(): CSSResultGroup {
    return [
      drawingStyles,
      css`
        .content {
          display: flex;
          flex-wrap: wrap;
          gap: 16px;
          align-items: flex-start;
        }
        .drawing {
          position: relative;
          flex: 0 1 140px;
          max-width: 100%;
          aspect-ratio: ${VIEW_WIDTH} / ${VIEW_HEIGHT};
        }
        .drawing svg {
          display: block;
          width: 100%;
          height: 100%;
        }
        .drawing canvas {
          position: absolute;
          border-radius: 3px;
          image-rendering: auto;
        }
        .values {
          /* Beside the drawing when there is room, below it in a narrow card. */
          flex: 1 1 150px;
          min-width: 0;
          container-type: inline-size;
        }
        .values .status {
          font-size: 1.2em;
          font-weight: 500;
          margin-bottom: 8px;
        }
        .values dl {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          gap: 4px 12px;
          margin: 0;
        }
        .values dt {
          color: var(--secondary-text-color);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .values dd {
          margin: 0;
          text-align: right;
          white-space: nowrap;
        }
        .values .control {
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .values .control .value {
          min-width: 4.2em;
          text-align: center;
        }
        .values .control .pending {
          color: var(--primary-color);
          font-weight: 500;
        }
        .values button {
          font: inherit;
          color: var(--primary-text-color);
          background: var(--secondary-background-color, #e5e5e5);
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
          border-radius: 8px;
          cursor: pointer;
        }
        .values button:disabled {
          cursor: default;
          opacity: 0.4;
        }
        .values button.step {
          width: 32px;
          height: 32px;
          padding: 0;
          font-size: 1.2em;
          line-height: 1;
        }
        .values .power {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: flex-end;
          gap: 8px;
          margin-top: 12px;
        }
        .values .power button {
          min-height: 36px;
          padding: 0 16px;
        }
        .values .power.confirm span {
          flex: 1 1 auto;
        }
        .values .power button.confirm,
        .values .power button.toggle {
          color: var(--text-primary-color, #fff);
          background: var(--primary-color);
          border-color: var(--primary-color);
        }
        .values .power button.toggle.clear {
          background: var(--error-color, #db4437);
          border-color: var(--error-color, #db4437);
        }
        .values .message {
          color: var(--secondary-text-color);
        }
        .values .warning {
          color: var(--error-color, #db4437);
        }
        /* Too narrow for a label and its buttons on one line: label above, value below.
           Kept last so that it overrides the rules above. */
        @container (max-width: 250px) {
          .values dl {
            grid-template-columns: minmax(0, 1fr);
            gap: 0;
          }
          .values dd {
            text-align: left;
            margin-bottom: 6px;
          }
          .values .control {
            display: flex;
            gap: 2px;
          }
          .values button.step {
            width: 28px;
            height: 28px;
          }
          .values .control .value {
            flex: 1 1 auto;
            min-width: 0;
          }
          .values .power {
            justify-content: flex-start;
          }
        }
      `,
    ];
  }
}
