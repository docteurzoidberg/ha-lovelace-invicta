import type { LovelaceCardConfig } from './ha-types';
import type { StoveEntities } from './stove';

export interface InvictaFonticaCardConfig extends LovelaceCardConfig {
  /** Card title; defaults to the device name. */
  name?: string;
  /** Device of the stove; optional when Home Assistant has a single Invicta stove. */
  device_id?: string;
  /** Replace the entity found for a role (rarely needed). */
  entities?: StoveEntities;
}
