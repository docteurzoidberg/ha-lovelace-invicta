# Invicta pellet stove card

A Lovelace card for Home Assistant that shows an Invicta pellet stove with its fire burning live, its values and its
commands. It reads the entities of the [Invicta integration](https://github.com/docteurzoidberg/ha-invicta), which
talks to the Winet Control Wi-Fi module of the stove.

![The card on a heating stove](docs/images/card.png)

It is made for the Invicta Fontica 8 (Winet Control module, firmware 0.42), the only stove it has been tried with.

## Features

- **Drawing of the stove** in red, black or grey, with an animated flame behind the glass that follows the state of
  the stove:

  | State | Flame |
  |---|---|
  | Off | none |
  | Waiting for flame | none: the pellets are not lit yet |
  | Ignition | small flame that grows |
  | Heating | high flame, higher with the power (already well visible at the lowest powers) |
  | Brazier cleaning | low flame |
  | Final cleaning | none: the fan only blows the brazier out |
  | Stand-by | embers |
  | Alarm, alarm memory | none: the stove no longer burns; the state is shown in red |
  | Unknown or module offline | glass off |

  Changes are smooth. The animation stops when the card is off screen, removed, or when nothing burns.
- **Values**: state, room temperature, set point, power, room fan, active alarms. "Stove unavailable" when the module
  does not answer.
- **Commands**:
  - set point from 5 to 40 °C by 0.5 °C, power from 2 to 5, room fan from 50 to 100 % by 5 %, with − and + buttons.
    Like the web interface of the module, the value is written 1.25 s after the last click, so a burst of clicks
    gives a single write. The chosen value stays highlighted until the stove reports it.
  - on/off, after a confirmation. The button waits during the final cleaning: the stove is shutting down, and
    another on/off order could light it again.
  - in an alarm state, the button becomes **Clear alarm** (after a confirmation): the stove runs its final cleaning,
    then goes off. It cannot be turned on before. This needs the integration's Clear alarm button (integration on
    the aiowinet library); with an older integration, turning off clears the alarm, as before.
  - a failed command is reported in the card.
- **Visual editor** with the stove picked from a list, and no entity to enter: the card finds the entities of the
  stove by itself.
- **Sections dashboards**: a full section by default, half a section at least, height from the content.
- English and French, following the language of Home Assistant.

| Colours | Editor |
|---|---|
| ![The three colours](docs/images/colours.png) | ![The visual editor](docs/images/editor.png) |

## Requirements

- Home Assistant with the [Invicta integration](https://github.com/docteurzoidberg/ha-invicta) set up. The card has
  been tried with Home Assistant 2026.11.
- A recent browser or the Home Assistant app.

## Installation

### Manual

1. Download `invicta-fontica-card.js` from the [latest release](https://github.com/docteurzoidberg/ha-lovelace-invicta/releases/latest).
2. Copy it to `/config/www/invicta/invicta-fontica-card.js` on Home Assistant (for example through the Samba share or
   the File editor app).
3. Add the resource: **Settings → Dashboards → ⋮ → Resources → Add resource**, URL
   `/local/invicta/invicta-fontica-card.js`, type **JavaScript module**. After an update, change the URL (for example
   `/local/invicta/invicta-fontica-card.js?v=2`) so that browsers load the new file.

### Marketplace

In the Marketplace of Home Assistant 2026.11 or later (it replaces HACS, reached from **Settings**), add
`https://github.com/docteurzoidberg/ha-lovelace-invicta` as a custom repository of type **Dashboard** with the link
button at the top, then install "Invicta Fontica Card". The Marketplace adds the resource itself.

## Use

Edit a dashboard, **Add card**, and pick **Invicta pellet stove** in the community cards. With a single Invicta stove
in Home Assistant, nothing needs to be set. The same card in YAML:

```yaml
type: custom:invicta-fontica-card
```

### Options

| Option | Default | Description |
|---|---|---|
| `device_id` | the only Invicta stove | Device of the stove. Needed only with several Invicta stoves. |
| `name` | name of the device | Title of the card. While the module keeps its default name "NO NAME", the title is the stove model, for example "Invicta Fontica 8". |
| `color` | `red` | Colour of the stove: `red`, `black` or `grey`. |
| `flame_resolution` | `2` | Detail of the flame, from `1` to `4` (grid of 10 × 16 pixels times this factor). More detail uses a little more processor. |
| `read_only` | `false` | `true` shows the values only, without any command (for example on a wall tablet). |
| `entities` | found from the device | Replaces an entity found automatically, by role: `thermostat`, `power_switch`, `clear_alarm`, `power`, `fan`, `status`, `alarms`, `offline`. |

Example with every option:

```yaml
type: custom:invicta-fontica-card
device_id: 20e52b7d5b9cd0543d6371c3172e515a
name: Living room
color: grey
flame_resolution: 3
read_only: false
entities:
  fan: fan.living_room_stove_fan
```

The entities are recognised by the unique id the integration gives them, so renaming an entity or changing its
entity id does not break the card.

## Development

The card is written in TypeScript with [Lit](https://lit.dev) and built with Rollup. Node 22 or later; packages are
managed with Yarn 1, run through `npx` (no global install needed):

```bash
npx --yes yarn@1 install --frozen-lockfile
npx --yes yarn@1 build    # lint, type check, unit tests, then dist/invicta-fontica-card.js
npx --yes yarn@1 start    # rebuild on every change and serve dist/ on port 5000
```

With `start` running, add `http://<development machine>:5000/invicta-fontica-card.js` as a dashboard resource to try
the card on a Home Assistant instance: it is rebuilt on every change (refresh the page).

Unit tests use [Vitest](https://vitest.dev) with happy-dom (`npx --yes yarn@1 test`). Commands are best tried against
the fake Winet module of the integration (`tests/fake_winet.py` in
[ha-invicta](https://github.com/docteurzoidberg/ha-invicta)) rather than a real stove.

Publishing a GitHub release attaches the built card to it (`.github/workflows/release.yml`).

## Credits

Started in 2022 from the [boilerplate card](https://github.com/custom-cards/boilerplate-card) of the Home Assistant
custom cards community; the build, the card and the editor have since been rewritten. The flame is drawn with a
noise algorithm on a small pixel grid.

## License

[MIT](LICENSE)
