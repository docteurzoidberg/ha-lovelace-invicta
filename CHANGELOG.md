# Changelog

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
