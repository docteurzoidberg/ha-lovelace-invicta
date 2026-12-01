<p align="right"><b>🇫🇷 <a href="README.fr.md">Lire en français</a></b> · 🇬🇧 English</p>

<h1 align="center">Invicta pellet stove card</h1>

<p align="center">
  A Lovelace card for Home Assistant that shows your Invicta pellet stove with its fire burning live, its values and
  its commands, in the colours of your theme.
</p>

<p align="center">
  <a href="#-installation"><img src="https://img.shields.io/badge/Marketplace-dashboard-41BDF5.svg?style=for-the-badge" alt="Marketplace dashboard"></a>
  <img src="https://img.shields.io/badge/Home%20Assistant-2026.11%2B-18BCF2.svg?style=for-the-badge&logo=homeassistant&logoColor=white" alt="Home Assistant 2026.11+">
  <a href="https://github.com/docteurzoidberg/ha-lovelace-invicta/releases/latest"><img src="https://img.shields.io/github/v/release/docteurzoidberg/ha-lovelace-invicta.svg?style=for-the-badge" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/docteurzoidberg/ha-lovelace-invicta.svg?style=for-the-badge" alt="License"></a>
</p>

<p align="center">
  <a href="https://my.home-assistant.io/redirect/hacs_repository/?owner=docteurzoidberg&repository=ha-lovelace-invicta&category=plugin"><img src="https://my.home-assistant.io/badges/hacs_repository.svg" alt="Open in the Marketplace"></a>
</p>

<p align="center">
  <img src="docs/images/card-2.1.png" alt="The card on a heating stove" width="460">
</p>

It reads the entities of the [Invicta WiNET integration](https://github.com/docteurzoidberg/ha-invicta), which talks
to the WiNET Control Wi-Fi module of the stove.

> [!NOTE]
> Made for the Invicta Fontica 8 (WiNET Control module, firmware 0.42), the only stove it has been tried with.

## ✨ Features

- 🔥 **The stove, alive**: a drawing of the Fontica 8 in red, black or grey, with an animated flame behind the glass
  and a glow that follow the state of the stove. Changes are smooth; the animation stops when the card is off screen,
  removed, or when nothing burns.
- 🎨 **Follows your theme**: light, dark or custom themes. The card only uses the theme variables of Home Assistant
  (texts, card background, dividers, heating and error colours) and Home Assistant icons.
- 🌡️ **Values**: state, active alarms, room temperature, set point, power, room fan. "Stove unavailable" when the
  module does not answer.
- 🎛️ **Commands**:
  - set point from 5 to 40 °C by 0.5 °C, power from 2 to 5, room fan from 50 to 100 % by 5 %, with − and + buttons.
    Like the web interface of the module, the value is written 1.25 s after the last click, so a burst of clicks
    gives a single write. The chosen value stays highlighted until the stove reports it.
  - on/off, after a confirmation. The button waits during the final cleaning: the stove is shutting down, and
    another on/off order could light it again.
  - in an alarm state, the button becomes **Clear alarm** (after a confirmation): the stove runs its final cleaning,
    then goes off. It cannot be turned on before.
  - a failed command is reported in the card.
- 🧩 **Visual editor**: the stove is picked from a list, no entity to enter; the card finds them by itself.
- 📐 **Any dashboard**: full width or half a section in sections dashboards, one tile per line in narrow columns.
- 🌍 English and French, following the language of Home Assistant.

## 📸 Every state of the stove

![The card in each state: off, ignition, heating, final cleaning, stand-by, alarm](docs/images/states.png)

| State | Card | Flame |
|---|---|---|
| Off | neutral, **Turn on** button | none |
| Waiting for flame | orange, glow | none: the pellets are not lit yet |
| Ignition | orange, glow | small flame that grows |
| Heating | orange, glow | high flame, higher with the power (already well visible at the lowest powers) |
| Brazier cleaning | orange, glow | low flame |
| Final cleaning | orange, glow; **Turn off** waits | none: the fan only blows the brazier out |
| Stand-by | neutral | embers |
| Alarm, alarm memory | red, glow, active alarms, **Clear alarm** button | none: the stove no longer burns |
| Unknown or module offline | "Stove unavailable" | glass off |

| Three colours | Visual editor |
|:---:|:---:|
| <img src="docs/images/colours-2.1.png" alt="The card in red, black and grey" width="420"> | <img src="docs/images/editor-2.1.png" alt="The visual editor" width="420"> |

## 📦 Installation

You need Home Assistant 2026.11 or later with the [Invicta WiNET integration](https://github.com/docteurzoidberg/ha-invicta)
set up.

### Marketplace (recommended)

The Marketplace is built into Home Assistant since 2026.11 (it replaces HACS) and is reached from **Settings**.

1. Click the **Open your Home Assistant instance** button above: it opens the Marketplace and offers to add the
   repository. Or, in the Marketplace, add `https://github.com/docteurzoidberg/ha-lovelace-invicta` with the link
   button at the top (type: dashboard).
2. Install **Invicta Fontica Card**. The Marketplace adds the dashboard resource itself.
3. Reload the page of your browser (or restart the app).

<details>
<summary>Manual installation</summary>

1. Download `invicta-fontica-card.js` from the [latest release](https://github.com/docteurzoidberg/ha-lovelace-invicta/releases/latest).
2. Copy it to `/config/www/invicta/invicta-fontica-card.js` on Home Assistant (for example through the Samba share or
   the File editor app).
3. Add the resource: **Settings → Dashboards → ⋮ → Resources → Add resource**, URL
   `/local/invicta/invicta-fontica-card.js`, type **JavaScript module**. After an update, change the URL (for example
   `/local/invicta/invicta-fontica-card.js?v=2`) so that browsers load the new file.

</details>

## ⚙️ Use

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

<details>
<summary>Example with every option</summary>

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

</details>

The entities are recognised by the unique id the integration gives them, so renaming an entity or changing its
entity id does not break the card.

<details>
<summary>Theme variable</summary>

Text on the orange **Turn on** button is dark, readable on the heating colour of every theme. A theme can change it
with `invicta-on-heat-color`.

</details>

## 🧪 Development

<details>
<summary>Build, tests and releases</summary>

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
the fake WiNET module of the integration (`tests/fake_winet.py` in
[ha-invicta](https://github.com/docteurzoidberg/ha-invicta)) rather than a real stove.

Publishing a GitHub release attaches the built card to it (`.github/workflows/release.yml`); the Marketplace installs
that file. The build workflow also runs the Marketplace (HACS) validation.

</details>

## 🙏 Credits

Started in 2022 from the [boilerplate card](https://github.com/custom-cards/boilerplate-card) of the Home Assistant
custom cards community; the build, the card and the editor have since been rewritten. The flame is drawn with a
noise algorithm on a small pixel grid.

## 📄 License

[MIT](LICENSE)
