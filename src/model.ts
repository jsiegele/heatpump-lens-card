/** Turns Home Assistant states into what the card draws. No rendering here. */

export interface HassEntity {
  state: string;
  attributes: Record<string, unknown>;
}

export interface Hass {
  states: Record<string, HassEntity | undefined>;
  locale?: { language?: string };
  /** Home Assistant's websocket call; used to read today's energy from the statistics. */
  callWS?: <T>(message: Record<string, unknown>) => Promise<T>;
}

export interface Entities {
  power: string;
  /** Heat the compressor delivers right now; environment = heat - power. */
  heat_output?: string;
  compressor_on?: string;
  activity?: string;
  compressor_speed?: string;
  cop?: string;
  outside_temp?: string;
  fan_speed?: string;
  aux_heater?: string;
  /** Electrical power of the heating rod (W or kW). Added to the grid power and the COP. */
  aux_power?: string;
  dhw_temp?: string;
  dhw_target?: string;
  dhw_charging?: string;
  hc_flow_temp?: string;
  hc_return_temp?: string;
  room_temp?: string;
  room_target?: string;
  hc_pump?: string;
  /** Condensate drain pan of the outdoor unit and its frost protection. */
  drain_pan_temp?: string;
  drain_pan_heater?: string;
  heating_cable?: string;
  /** EMS-ESP "last error code" sensors (heat pump, thermostat): one or a list. */
  error?: string | string[];
  /** Energy counter of the defrosts (kWh, total_increasing); the card shows today's part. */
  defrost_energy?: string;
  /** Heat supplied for heating (kWh counter); gives the defrost share in percent. */
  heat_energy?: string;
}

export interface CardConfig {
  type: string;
  title?: string;
  /** Card language, e.g. "en" or "de"; default: the language of the HA profile. */
  language?: string;
  /** false hides the title without removing it from the config. */
  show_title?: boolean;
  entities: Entities;
  /** Below this electrical power the supply line counts as idle. */
  min_power_w?: number;
  /** Dot speed factor: 1 = default, 2 = twice as fast, 0.5 = half. */
  flow_speed?: number;
  /** false hides the condensate pan even with drain_pan_temp set; default true. */
  show_drain_pan?: boolean;
  /** Underfloor heating drawn as two straight lines (default) or as a loop. */
  circuit_style?: "lines" | "loop";
  /** Captions "Vorlauf" / "Rücklauf" on the temperature boxes; default false. */
  circuit_labels?: boolean;
  /** Range of the hot-water fill level. */
  dhw_min?: number;
  dhw_max?: number;
}

export type Mode = "heating" | "hot_water" | "cooling" | "defrost" | "idle";

export interface Model {
  /** Compressor power in W, without the heating rod. */
  power: number | undefined;
  /** Heating rod power in W; undefined without aux_power. */
  auxPower: number | undefined;
  /** What the heat pump draws in all: compressor plus heating rod. */
  gridPower: number | undefined;
  /** Heat taken from the outside air, in W. */
  environment: number | undefined;
  compressorOn: boolean;
  mode: Mode;
  compressorSpeed: number | undefined;
  cop: number | undefined;
  /** Heat output divided by grid power, only while the compressor heats or cools:
   *  during defrost the output is 0 and a COP of 0 would look like a fault.
   *  A running heating rod counts on both sides: its heat equals its power. */
  copNow: number | undefined;
  outsideTemp: number | undefined;
  fanSpeed: number | undefined;
  auxOn: boolean;
  dhwTemp: number | undefined;
  dhwTarget: number | undefined;
  dhwCharging: boolean;
  hcFlow: number | undefined;
  hcReturn: number | undefined;
  roomTemp: number | undefined;
  roomTarget: number | undefined;
  hcPump: boolean;
  /** Water flows through the floor: the pump runs and the heat pump heats, cools
   *  or defrosts (then it takes heat back from the floor to thaw the evaporator).
   *  The pump also circulates while the heat pump is off or charges hot water. */
  hcActive: boolean;
  drainPanTemp: number | undefined;
  drainPanHeater: boolean;
  heatingCable: boolean;
  /** Errors that are still active, in the order of the configured entities. */
  errors: ActiveError[];
}

export interface ActiveError {
  entity: string;
  /** Display code, e.g. "A11"; the number when the display code is "--". */
  code: string;
  /** Start as "dd.mm.yyyy hh:mm". */
  since: string;
}

/**
 * EMS-ESP writes the last error with its start and, once it is over, its end:
 * heat pump "A11(3221) 04.12.2026 07:32 - now" while active, "... - 04.12.2026 07:43"
 * after; thermostat without an end while active, "...-04.12.2026 07:43" after.
 * So: a start date followed by nothing or by "- now" means the error persists.
 */
export function parseActiveError(state: string | undefined): Omit<ActiveError, "entity"> | undefined {
  const match = /^(\S+?)\((\d+)\)\s+(\d{2}\.\d{2}\.\d{4} \d{2}:\d{2})\s*(?:-\s*now)?\s*$/.exec(state ?? "");
  if (!match) return undefined;
  const [, display, number, since] = match;
  return { code: /^-+$/.test(display) ? number : display, since };
}

function activeErrors(hass: Hass, ids: string | string[] | undefined): ActiveError[] {
  const list = typeof ids === "string" ? [ids] : (ids ?? []);
  return list.flatMap((entity) => {
    const error = parseActiveError(hass.states[entity]?.state);
    return error ? [{ entity, ...error }] : [];
  });
}

function num(hass: Hass, id?: string): number | undefined {
  if (!id) return undefined;
  const value = Number.parseFloat(hass.states[id]?.state ?? "");
  return Number.isFinite(value) ? value : undefined;
}

/** Power in W, whether the sensor reports W or kW. */
function watts(hass: Hass, id?: string): number | undefined {
  const value = num(hass, id);
  if (value === undefined || !id) return undefined;
  return hass.states[id]?.attributes.unit_of_measurement === "kW" ? value * 1000 : value;
}

/** From the heat output if there is one, else estimated from the COP. */
function environmentOf(power?: number, heat?: number, cop?: number): number | undefined {
  if (power === undefined) return undefined;
  if (heat !== undefined) return Math.max(0, heat - power);
  if (cop !== undefined) return Math.max(0, power * (cop - 1));
  return undefined;
}

function isOn(hass: Hass, id?: string): boolean {
  return id !== undefined && hass.states[id]?.state === "on";
}

/** EMS-ESP reports the activity as free text ("heating", "hot water", ...). */
function modeOf(activity: string | undefined, compressorOn: boolean): Mode {
  const text = (activity ?? "").toLowerCase();
  if (text.includes("defrost") || text.includes("abtau")) return "defrost";
  if (text.includes("hot water") || text.includes("dhw") || text.includes("warmwasser")) {
    return "hot_water";
  }
  if (text.includes("cool") || text.includes("kühl")) return "cooling";
  if (text.includes("heat") || text.includes("heiz")) return "heating";
  return compressorOn ? "heating" : "idle";
}

export function buildModel(hass: Hass, e: Entities): Model {
  const compressorOn = e.compressor_on
    ? isOn(hass, e.compressor_on)
    : (num(hass, e.power) ?? 0) > 0;
  const activity = e.activity ? hass.states[e.activity]?.state : undefined;
  const power = watts(hass, e.power);
  const cop = num(hass, e.cop);
  const heat = watts(hass, e.heat_output);
  const mode = modeOf(activity, compressorOn);
  const hcPump = isOn(hass, e.hc_pump);
  const auxPower = watts(hass, e.aux_power);
  const aux = auxPower ?? 0;
  return {
    power,
    auxPower,
    gridPower: power === undefined ? undefined : power + aux,
    environment: environmentOf(power, heat, cop),
    copNow: compressorOn && mode !== "defrost" && heat !== undefined && power ? (heat + aux) / (power + aux) : undefined,
    compressorOn,
    mode,
    compressorSpeed: num(hass, e.compressor_speed),
    cop,
    outsideTemp: num(hass, e.outside_temp),
    fanSpeed: num(hass, e.fan_speed),
    auxOn: isOn(hass, e.aux_heater) || aux > 0,
    dhwTemp: num(hass, e.dhw_temp),
    dhwTarget: num(hass, e.dhw_target),
    dhwCharging: isOn(hass, e.dhw_charging),
    hcFlow: num(hass, e.hc_flow_temp),
    hcReturn: num(hass, e.hc_return_temp),
    roomTemp: num(hass, e.room_temp),
    roomTarget: num(hass, e.room_target),
    hcPump,
    hcActive: hcPump && (mode === "heating" || mode === "cooling" || mode === "defrost"),
    drainPanTemp: num(hass, e.drain_pan_temp),
    drainPanHeater: isOn(hass, e.drain_pan_heater),
    heatingCable: isOn(hass, e.heating_cable),
    errors: activeErrors(hass, e.error),
  };
}

/** Defrost energy as a share of the heat supplied, both counted since midnight. */
export function defrostShare(defrost: number | undefined, heat: number | undefined): number | undefined {
  if (defrost === undefined || heat === undefined || heat <= 0) return undefined;
  return defrost / heat;
}
