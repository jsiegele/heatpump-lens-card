# Heat Pump Lens Card

A Home Assistant card that shows an air-to-water heat pump as a live flow diagram:
grid power and outside air go into the heat pump, heat goes to the hot-water tank
and the underfloor heating circuit.

The look is inspired by the [EnerLens card](https://github.com/wawersich/enerlens-card)
(round nodes, dimmed lines, travelling dots). This is a separate, small project and
not affiliated with EnerLens.

| Light | Dark |
|---|---|
| ![Light theme](docs/preview-light.png) | ![Dark theme](docs/preview-dark.png) |

Texts in English and German (the card follows your Home Assistant profile, see
[Languages](#languages)). Built and tested with a Bosch heat pump read through
[EMS-ESP](https://emsesp.org); any heat pump whose values are available as Home
Assistant entities works.

## What it shows

- **COP** (top left): speedometer with the COP right now (heat output ÷ grid power),
  the daily COP above it. A running heating rod (`aux_power`) counts on both sides: its
  heat equals its power, so the COP drops towards 1 while it runs.
- **Außenluft** (outside air, top): heat taken from the air (heat output − grid power),
  outside temperature, fan speed. The fan spins while the compressor runs.
- **Strom** (grid power, left): electrical power of the compressor. With `aux_power`
  the heating rod is added while it runs, and the label below says how much of it is
  the rod, e.g. "inkl. Heizstab 2,97 kW".
- **Wärmepumpe** (centre): inner ring = compressor speed, coloured by mode (heating,
  hot water, cooling, idle). Outer ring = share of grid power (red) and environment
  heat (green).
- The two feed lines are drawn as thick as their share of the heat.
- **Warmwasser** (hot water): tank temperature as a fill level, target temperature.
- **Heizstab** (heating rod): it sits in the indoor unit, so it is drawn inside the heat
  pump circle, and only while it runs. The centre then splits: compressor power on the
  left, heating rod power on the right (yellow), both in kW, and the label below reads
  "mit Heizstab". Without `aux_power` the right half says "Ein".
- **Fußbodenheizung** (underfloor heating): two straight lines, flow down on the right,
  return up on the left, each with its temperature (or a loop with `circuit_style: loop`,
  captions with `circuit_labels: true`); room temperature and target inside.
  The circuit counts as running only while the circuit pump runs **and** the heat pump
  heats, cools or defrosts (EMS-ESP keeps the pump on while the heat pump is off or charges hot
  water). Otherwise one straight grey line is drawn, without flow and return.
- **Abtauen · Wanne** (outdoor unit, bottom right): one circle in two halves.
  - Left half, **defrost**: the energy used for defrosting today, in kWh. Below the
    circle its share of today's heat for heating, e.g. "Abtauen heute 2,0 %".
  - Right half, **condensate drain pan**: pan temperature.
  - The half that is running right now is in colour, the other one grey: the defrost
    half while the heat pump defrosts (activity `defrost`), the pan half while the pan
    heater or the heating cable runs. Both can run at the same time; the pan usually
    heats during and after a defrost so the melt water drains.
  - The hair line from the heat pump carries a dot while either half runs.
  - While defrosting, the dots on the outside-air line run back from the heat pump to
    the outdoor unit, the COP gauge shows the daily figure instead of a meaningless 0,
    and the floor circuit keeps flowing, since the heat for thawing comes from the floor.
- **Störung** (error, bottom left): appears only while an error is active, with the
  error code and since when. Takes the EMS-ESP *last error code* sensors of the heat pump
  and the thermostat; an error counts as active while it has no end time yet.
- Dots only travel on lines that are active. Tap a node to open its history.

## Installation

Home Assistant 2026.11 or later (Marketplace):

1. Settings → Marketplace → **Add from link**, enter
   `https://github.com/jsiegele/heatpump-lens-card`, type *Dashboard*.
2. Install, then reload the browser.

Manual: download `wp-lens-card.js` from the latest
[release](https://github.com/jsiegele/heatpump-lens-card/releases), copy it to
`config/www/wp-lens-card/` and add `/local/wp-lens-card/wp-lens-card.js` as a
JavaScript module resource.

## Configuration

Only `entities.power` is required. Everything else is optional; a missing entity hides
its part. The example uses the entity names EMS-ESP creates.

```yaml
type: custom:wp-lens-card
title: Wärmepumpe
show_title: true     # false hides the title
language: en         # en or de; default: the language of your HA profile
flow_speed: 1        # dot speed: 2 = twice as fast, 0.5 = half
min_power_w: 20      # below this the grid line counts as idle
dhw_min: 35          # hot-water fill level range, °C
dhw_max: 70
circuit_style: lines # underfloor heating: lines (two straight lines) or loop
circuit_labels: false # true adds the captions Vorlauf / Rücklauf to the temperatures
show_drain_pan: true # false hides the pan half of the outdoor circle
entities:
  power: sensor.boiler_compressor_current_power          # W or kW
  heat_output: sensor.boiler_compressor_power_output     # W or kW; without it the
                                                         # environment heat is estimated from cop
  compressor_on: binary_sensor.boiler_hp_compressor
  activity: sensor.boiler_compressor_activity            # "heating", "hot water", ...
  compressor_speed: sensor.boiler_compressor_speed
  cop: sensor.boiler_cop_total_daily
  outside_temp: sensor.boiler_outside_temperature
  fan_speed: sensor.boiler_fan_speed
  aux_heater: switch.boiler_el_heater_step_1
  aux_power: sensor.boiler_heizstab_leistung             # W or kW, see below
  dhw_temp: sensor.boiler_reservoir_temp_tw1
  dhw_target: sensor.boiler_dhw_set_temperature
  dhw_charging: binary_sensor.boiler_dhw_charging
  hc_flow_temp: sensor.boiler_current_flow_temperature
  hc_return_temp: sensor.boiler_current_hc1_return_flow_temperature
  room_temp: sensor.thermostat_hc1_current_room_temperature
  room_target: number.thermostat_hc1_selected_room_temperature
  hc_pump: binary_sensor.boiler_heating_pump
  drain_pan_temp: sensor.boiler_drain_pan_temp_ta4                      # condensate pan
  drain_pan_heater: binary_sensor.boiler_condensate_reservoir_heating_ea0
  heating_cable: switch.boiler_heating_cable
  error:                                                 # one entity or a list
    - sensor.boiler_last_error_code
    - sensor.thermostat_last_error_code
  defrost_energy: sensor.boiler_energy_defrost           # kWh counter, see below
  heat_energy: sensor.boiler_energy_heating              # kWh counter, for the share
```

### Heating rod power

EMS-ESP reports the rod's stage, not its power: `sensor.boiler_aux_heater_level` in
percent of the full rod (33 % = stage 1 of 3). A template helper turns it into watts;
for a 9 kW rod (Buderus/Bosch WLW186i) that is level × 90 W:

```jinja
{{ (states('sensor.boiler_aux_heater_level') | float * 90) | round(0) }}
```

Give it the device class `power` and the unit `W`. Without `aux_power` the card shows the
running rod from `aux_heater` without a figure and leaves it out of the grid power and
the COP.

### Defrost energy

`defrost_energy` is an energy counter of the defrosts in kWh. EMS-ESP 3.10 or later
creates it as `sensor.boiler_energy_defrost` (`nrgdefrost`) on heat pumps that report it.
The card shows how much it grew since midnight; it reads that from the Home Assistant
statistics, so no extra helper is needed. The counter needs a `state_class` (`total` or
`total_increasing`), and the first figure appears once Home Assistant has recorded the
counter for a while. With `heat_energy` (the heat supplied for heating, also a kWh
counter) the card adds the share in percent. Without `defrost_energy` the defrost half
shows only the icon, lit while defrosting.

The heat output reported by the heat pump is its own estimate, not a heat meter. The
environment heat and the momentary COP are therefore indicative; compare them with
the heat pump's energy counters for a balance.

## Development

```sh
npm install
npm run build        # dist/wp-lens-card.js
npm run typecheck
# Tests: model logic, plus rendering in Chromium (after a build; CHROMIUM=<path> optional)
npm test
# PNG preview, light and dark, from sample states (needs a Chromium for Playwright):
node scripts/preview.mjs scripts/sample-states.json /tmp/preview [chromium-path] [en|de]
```

### Languages

The card speaks English and German and follows the language of your HA profile
(English for any other language). The texts live in [src/i18n.ts](src/i18n.ts): to add a
language, copy the `en` block, translate it, add it to `LANGUAGES` and open a pull
request. A test checks that every language has every text.

## Deutsch

| ![Helles Design](docs/preview-de-light.png) | ![Dunkles Design](docs/preview-de-dark.png) |
|---|---|

Wärmepumpen-Flusskarte für Home Assistant im Look der EnerLens-Card. Strom (links) und
Außenluft (oben) fließen in die Wärmepumpe, die Wärme geht in den Warmwasserspeicher
und den Heizkreis der Fußbodenheizung (Vorlauf rechts nach unten, Rücklauf links nach oben;
nur bei laufender Pumpe und Heiz-/Kühlbetrieb). Der COP-Tacho
zeigt den aktuellen COP, darüber den Tageswert. Rechts unten zeigt ein geteilter Kreis
die Außeneinheit: links die Energie fürs Abtauen heute (mit `defrost_energy`, z. B.
`sensor.boiler_energy_defrost` ab EMS-ESP 3.10, und dem Anteil an der Heizwärme mit
`heat_energy`), rechts die Temperatur der Kondenswanne. Was gerade läuft, ist farbig,
der Rest grau; beides kann gleichzeitig laufen. Beim Abtauen laufen die Punkte von der
Wärmepumpe zurück zur Außeneinheit. Läuft der Heizstab, teilt sich der
Wärmepumpen-Kreis: links die Leistung des Verdichters, rechts die des Heizstabs, beide in kW.
Mit `aux_power` zählt der Strom-Kreis den Heizstab dazu („inkl. Heizstab 2,97 kW“), und der
COP rechnet ihn mit ein (Vorlage für den Helfer siehe *Heating rod power*). Störungen erscheinen links unten. Installation über
Einstellungen → Marketplace → *Add from link*, Konfiguration siehe oben. Die Karte
übernimmt die Sprache aus deinem HA-Profil; mit `language: de` bzw. `language: en` lässt
sie sich fest einstellen.

## License

MIT
