import type { LovelaceCardConfig } from './ha-types';
import type { StoveColor } from './drawing';
import type { FlameResolution } from './flame';
import type { StoveEntities } from './stove';

export interface InvictaFonticaCardConfig extends LovelaceCardConfig {
  /** Card title; defaults to the device name. */
  name?: string;
  /** Device of the stove; optional when Home Assistant has a single Invicta stove. */
  device_id?: string;
  /** Colour of the stove body: red (default), black or grey. */
  color?: StoveColor;
  /** Flame detail: the 10 x 16 prototype grid times 1 to 4 (default 2, 20 x 32 pixels). */
  flame_resolution?: FlameResolution;
  /** Show the values only, without any command (for example on a wall tablet). */
  read_only?: boolean;
  /** Replace the entity found for a role (rarely needed). */
  entities?: StoveEntities;
}
