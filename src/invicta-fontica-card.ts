import { LitElement, html, css, type CSSResultGroup, type PropertyValues } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';

import type { EntityRegistryEntry, HomeAssistant } from './ha-types';
import type { InvictaFonticaCardConfig } from './types';
import {
  assignRoles,
  deviceEntityIds,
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
import { CARD_VERSION } from './const';
import { localize } from './localize/localize';

console.info(
  `%c INVICTA-FONTICA-CARD \n%c  ${localize('common.version')} ${CARD_VERSION}    `,
  'color: orange; font-weight: bold; background: black',
  'color: white; font-weight: bold; background: dimgray',
);

declare global {
  interface Window {
    customCards?: { type: string; name: string; description: string }[];
  }
}

// Make the card available in the dashboard card picker.
window.customCards = window.customCards || [];
window.customCards.push({
  type: 'invicta-fontica-card',
  name: 'Invicta Fontica Stove Card',
  description: 'A card to see and manage Invicta Fontica pellet stove',
});

/** Time constant of the flame transitions, in milliseconds. */
const FLAME_EASING_MS = 1500;
/** Period of the slow "breathing" of the flame, in milliseconds. */
const BREATHING_MS = 9000;

const percent = (value: number, total: number) => `${(value / total) * 100}%`;

@customElement('invicta-fontica-card')
export class InvictaFonticaCard extends LitElement {
  public static getStubConfig(): Record<string, unknown> {
    return {};
  }

  @property({ attribute: false }) public hass!: HomeAssistant;

  @state() private config!: InvictaFonticaCardConfig;

  /** Entities found for the stove, once resolved. */
  @state() private _entities?: StoveEntities;

  /** Translation key of a resolution error. */
  @state() private _error?: string;

  @query('canvas') private _canvas?: HTMLCanvasElement;

  private _deviceId?: string;

  /** What the last resolution was computed from, to resolve again only when it changes. */
  private _resolvedFrom?: string;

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
    return device?.name_by_user || device?.name || 'Invicta Fontica';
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
    this._resolvedFrom = key;
    this._deviceId = deviceId;

    if (!deviceId) {
      this._entities = undefined;
      this._error = devices.length === 0 ? 'error.no_stove' : 'error.several_stoves';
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
        const entities = assignRoles(Object.values(entries), this.config.entities);
        this._entities = entities;
        this._error = entities.status ? undefined : 'error.no_status';
      })
      .catch((err) => {
        console.error('invicta-fontica-card: cannot read the entity registry', err);
        if (this._resolvedFrom === key) this._error = 'error.no_stove';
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
    this.config = { ...config };
  }

  public getCardSize(): number {
    return 6;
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
  }

  protected shouldUpdate(changed: PropertyValues<this>): boolean {
    if (!this.config) return false;
    this._resolve();
    if (!changed.has('hass') || changed.size > 1) return true;
    // Only hass changed: re-render when one of the stove's states or the language changed.
    const old = changed.get('hass') as HomeAssistant | undefined;
    if (!old || old.language !== this.hass.language) return true;
    return watchedIds(this._entities ?? {}).some((id) => old.states[id] !== this.hass.states[id]);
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
    return this._moving() && this.isConnected && this._onScreen && this._canvas !== undefined;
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
    const unit = (value: number | undefined, suffix: string) => (value === undefined ? '—' : `${value}${suffix}`);
    const alarms = view.alarms.length
      ? view.alarms.map((text) => localize(`alarm.${text}`, this.hass.language)).join(', ')
      : this._t('card.no_alarm');
    return html`
      <div class="status ${view.alarms.length ? 'warning' : ''}">${this._t(`status.${view.status}`)}</div>
      <dl>
        <dt>${this._t('card.temperature')}</dt>
        <dd>${unit(view.temperature, ' °C')}</dd>
        <dt>${this._t('card.setpoint')}</dt>
        <dd>${unit(view.setpoint, ' °C')}</dd>
        <dt>${this._t('card.power')}</dt>
        <dd>${unit(view.power, '')}</dd>
        <dt>${this._t('card.fan')}</dt>
        <dd>${unit(view.fanPercent, ' %')}</dd>
        <dt>${this._t('card.alarms')}</dt>
        <dd class=${view.alarms.length ? 'warning' : ''}>${alarms}</dd>
      </dl>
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
        .values .message {
          color: var(--secondary-text-color);
        }
        .values .warning {
          color: var(--error-color, #db4437);
        }
      `,
    ];
  }
}
