# Changelog

## 2.1.1 - 2026-12-02

### Changed

- Status 7 (stand-by) is shown as "Waiting to restart" (French: "Attente de rallumage"), as the stove's panel and the
  integration 2.2 say.

## 2.1.0 - 2026-12-01

### Changed

- New look, in the style of Home Assistant cards: the stove on a glow that follows its state (orange while it lights
  or heats, red in alarm), a status chip, the room temperature in large digits, set point, power and fan in three
  tiles with round − and + buttons, and a large on/off button.
- Only Home Assistant theme variables and icons: the card follows light, dark and custom themes. Text on the orange
  button can be changed with the `invicta-on-heat-color` theme variable.
- Narrow cards show one tile per line.
- Numbers follow the number format of the user profile (20,5 °C in French).
- Reads the status and alarms sensors of the integration 2.1 (translated keys, `active_alarms` attribute), as well as
  the English texts of the earlier versions.
- No "Alarms: none" line any more: active alarms are shown under the status, in red.
- README in English and French, with a picture of every state; Marketplace (HACS) validation in the build.

## 2.0.0 - 2026-11-30

First working version of the card; everything before was a prototype drawing the stove with a flame, without any
entity.

### Added

- Stove found from its device, entities recognised by their unique id; any entity can be replaced in the options.
- State, room temperature, set point, power, room fan and active alarms, in English and French.
- Flame driven by the state and the power of the stove, with smooth changes; no flame in alarm.
- Drawing of the Fontica 8 in red, black or grey (`color`), flame detail from 1 to 4 (`flame_resolution`).
- Commands: set point, power and room fan with − and + buttons, written once 1.25 s after the last click; on/off
  after confirmation, disabled during the final cleaning.
- `read_only` option: values only, without commands.
- Visual editor, card picker entry with a live preview, size for sections dashboards.
- Clear alarm button of the integration used in an alarm state.
- Entities of the integration's `invicta_winet` domain (version 2.0), as well as the older `invicta` domain.

### Changed

- Build rewritten for Node 22: Lit 3, TypeScript 6, Rollup 4, ESLint 10, Prettier 3, Vitest; `custom-card-helpers` and
  the Material editor components removed.
- The animation only runs while the card is on screen and something burns.
