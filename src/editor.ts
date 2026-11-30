// Visual editor of the card, built on the ha-form element of Home Assistant.

import { LitElement, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';

import type { HomeAssistant } from './ha-types';
import type { InvictaFonticaCardConfig } from './types';
import { cleanConfig, editorHelper, editorLabel, editorSchema, formData } from './editor-schema';

declare global {
  interface Window {
    loadCardHelpers?: () => Promise<{
      createCardElement(config: Record<string, unknown>): HTMLElement;
    }>;
  }
}

/**
 * Make sure ha-form is defined. Home Assistant loads it with the editors of its own cards,
 * which may not have been opened yet: asking a built-in card for its editor loads it.
 */
export async function loadHaForm(): Promise<void> {
  if (customElements.get('ha-form')) return;
  try {
    const helpers = await window.loadCardHelpers?.();
    const card = helpers?.createCardElement({ type: 'entities', entities: [] });
    const cardClass = card?.constructor as { getConfigElement?: () => Promise<unknown> } | undefined;
    await cardClass?.getConfigElement?.();
  } catch (err) {
    console.warn('invicta-fontica-card: cannot load the Home Assistant form', err);
  }
}

@customElement('invicta-fontica-card-editor')
export class InvictaFonticaCardEditor extends LitElement {
  @property({ attribute: false }) public hass?: HomeAssistant;

  @state() private _config?: InvictaFonticaCardConfig;

  public setConfig(config: InvictaFonticaCardConfig): void {
    this._config = config;
  }

  private _label = (schema: { name: string }, _data?: unknown, options?: { path?: (string | number)[] }) =>
    editorLabel(schema, this.hass?.language, options);

  private _helper = (schema: { name: string }, options?: { path?: (string | number)[] }) =>
    editorHelper(schema, this.hass?.language, options);

  protected render() {
    if (!this.hass || !this._config) return nothing;
    return html`
      <ha-form
        .hass=${this.hass}
        .data=${formData(this._config)}
        .schema=${editorSchema(this.hass.language)}
        .computeLabel=${this._label}
        .computeHelper=${this._helper}
        @value-changed=${this._changed}
      ></ha-form>
    `;
  }

  private _changed(event: CustomEvent<{ value: Record<string, unknown> }>): void {
    event.stopPropagation();
    const config = cleanConfig(event.detail.value);
    this._config = config;
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config }, bubbles: true, composed: true }));
  }
}
