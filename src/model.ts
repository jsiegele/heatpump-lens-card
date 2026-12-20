/** Turns Home Assistant states into what the card draws. No rendering here. */

export interface HassEntity {
  state: string;
  attributes: Record<string, unknown>;
}

export interface Hass {
  states: Record<string, HassEntity | undefined>;
  locale?: { language?: string };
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
}

export interface CardConfig {
  type: string;
  title?: string;
  /** false hides the title without removing it from the config. */
  show_title?: boolean;
  entities: Entities;
  /** Below this electrical power the supply line counts as idle. */
  min_power_w?: number;
  /** Dot speed factor: 1 = default, 2 = twice as fast, 0.5 = half. */
  flow_speed?: number;
  /** Range of the hot-water fill level. */
  dhw_min?: number;
  dhw_max?: number;
}

export type Mode = "heating" | "hot_water" | "cooling" | "idle";

export interface Model {
  power: number | undefined;
  /** Heat taken from the outside air, in W. */
  environment: number | undefined;
  compressorOn: boolean;
  mode: Mode;
  compressorSpeed: number | undefined;
  cop: number | undefined;
  /** Heat output divided by grid power, only while the compressor runs. */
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
  /** Heat goes into the floor: the pump runs and the heat pump heats or cools.
   *  The pump also circulates while the heat pump is off or charges hot water. */
  hcActive: boolean;
  drainPanTemp: number | undefined;
  drainPanHeater: boolean;
  heatingCable: boolean;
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
  return {
    power,
    environment: environmentOf(power, heat, cop),
    copNow: compressorOn && heat !== undefined && power ? heat / power : undefined,
    compressorOn,
    mode,
    compressorSpeed: num(hass, e.compressor_speed),
    cop,
    outsideTemp: num(hass, e.outside_temp),
    fanSpeed: num(hass, e.fan_speed),
    auxOn: isOn(hass, e.aux_heater),
    dhwTemp: num(hass, e.dhw_temp),
    dhwTarget: num(hass, e.dhw_target),
    dhwCharging: isOn(hass, e.dhw_charging),
    hcFlow: num(hass, e.hc_flow_temp),
    hcReturn: num(hass, e.hc_return_temp),
    roomTemp: num(hass, e.room_temp),
    roomTarget: num(hass, e.room_target),
    hcPump,
    hcActive: hcPump && (mode === "heating" || mode === "cooling"),
    drainPanTemp: num(hass, e.drain_pan_temp),
    drainPanHeater: isOn(hass, e.drain_pan_heater),
    heatingCable: isOn(hass, e.heating_cable),
  };
}
