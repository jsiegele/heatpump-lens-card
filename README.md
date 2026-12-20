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

Labels are German. Built and tested with a Bosch heat pump read through
[EMS-ESP](https://emsesp.org); any heat pump whose values are available as Home
Assistant entities works.

## What it shows

- **COP** (top left): speedometer with the COP right now (heat output ÷ grid power),
  the daily COP above it.
- **Außenluft** (outside air, top): heat taken from the air (heat output − grid power),
  outside temperature, fan speed. The fan spins while the compressor runs.
- **Strom** (grid power, left): electrical power of the compressor.
- **Wärmepumpe** (centre): inner ring = compressor speed, coloured by mode (heating,
  hot water, cooling, idle). Outer ring = share of grid power (red) and environment
  heat (green).
- The two feed lines are drawn as thick as their share of the heat.
- **Warmwasser** (hot water): tank temperature as a fill level, target temperature.
- **Heizstab** (heating rod): feeds the hot-water tank directly.
- **Fußbodenheizung** (underfloor heating): two straight lines, flow down on the right,
  return up on the left, each with its temperature (or a loop with `circuit_style: loop`,
  captions with `circuit_labels: true`); room temperature and target inside.
  The circuit counts as running only while the circuit pump runs **and** the heat pump
  heats, cools or defrosts (EMS-ESP keeps the pump on while the heat pump is off or charges hot
  water). Otherwise one straight grey line is drawn, without flow and return.
- **Kondenswanne** (condensate drain pan, bottom right): pan temperature and whether
  the pan heater or the heating cable runs. While one of them heats, the line from the
  heat pump carries a flow and the contour turns orange.
- **Störung** (error, bottom left): appears only while an error is active, with the
  error code and since when. Takes the EMS-ESP *last error code* sensors of the heat pump
  and the thermostat; an error counts as active while it has no end time yet.
- **Abtauen** (defrost, same place): while the heat pump defrosts (activity `defrost`),
  an ice-blue circle bottom left. The dots on the outside-air line then run back from
  the heat pump to the outdoor unit, the COP gauge shows the daily figure instead of a
  meaningless 0, and the floor circuit keeps flowing, since the heat for thawing comes
  from the floor. An active error takes precedence over the defrost circle.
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
show_drain_pan: true # false hides the condensate pan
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
```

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
zeigt den aktuellen COP, darüber den Tageswert. Beim Abtauen erscheint links unten
(am Platz der Störungsanzeige) ein eisblauer Kreis „Abtauen“, und die Punkte laufen von
der Wärmepumpe zurück zur Außeneinheit. Installation über
Einstellungen → Marketplace → *Add from link*, Konfiguration siehe oben. Die Karte
übernimmt die Sprache aus deinem HA-Profil; mit `language: de` bzw. `language: en` lässt
sie sich fest einstellen.

## License

MIT
