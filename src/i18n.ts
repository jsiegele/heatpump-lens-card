/** Card texts per language. English is the fallback for any other language.
 *  To add a language: copy `en`, translate, and add it to LANGUAGES. */
import type { Mode } from "./model";

export interface Strings {
  grid: string;
  gridSub: string;
  /** Second line under the grid circle while the heating rod runs. */
  gridWithAux: (power: string) => string;
  air: string;
  fan: (speed: string) => string;
  compressor: string;
  compressorOff: string;
  modes: Record<Mode, string>;
  cop: string;
  copNow: string;
  copDay: string;
  copDaily: (cop: string) => string;
  dhw: string;
  target: (temp: string) => string;
  charging: string;
  floor: string;
  room: string;
  flow: string;
  return: string;
  aux: string;
  /** Second line under the heat pump while the heating rod runs. */
  withAux: string;
  on: string;
  off: string;
  pan: string;
  panAndCable: string;
  panHeater: string;
  cable: string;
  panOff: string;
  /** Second line under the defrost circle. */
  defrostSub: string;
  /** Second line under the outdoor circle: share of today's heat used to defrost. */
  defrostToday: (share?: string) => string;
  defrostRunning: string;
  defrostAndPan: string;
  /** Title of the outdoor circle (defrost + drain pan). */
  outdoor: string;
  fault: string;
  faults: (count: number) => string;
  /** date as "dd.mm.", time as "hh:mm" (EMS-ESP gives day before month). */
  since: (date: string, time: string) => string;
}

const en: Strings = {
  grid: "Power",
  gridSub: "Grid",
  gridWithAux: (power) => `incl. heating rod ${power}`,
  air: "Outside air",
  fan: (speed) => `Fan ${speed}`,
  compressor: "Compressor",
  compressorOff: "Compressor off",
  modes: { heating: "Heating", hot_water: "Hot water", cooling: "Cooling", defrost: "Defrost", idle: "Standby" },
  cop: "COP",
  copNow: "now",
  copDay: "Ø day",
  copDaily: (cop) => `Ø day ${cop}`,
  dhw: "Hot water",
  target: (temp) => `Target ${temp}`,
  charging: "charging",
  floor: "Floor heating",
  room: "Room",
  flow: "Flow",
  return: "Return",
  aux: "Heating rod",
  withAux: "with heating rod",
  on: "On",
  off: "Off",
  pan: "Drain pan",
  panAndCable: "Pan + cable on",
  panHeater: "Pan heater on",
  cable: "Heating cable on",
  panOff: "Heating off",
  defrostSub: "Outdoor unit",
  defrostToday: (share) => (share ? `Defrost today ${share}` : "Defrost today"),
  defrostRunning: "Defrosting",
  defrostAndPan: "Defrost + pan on",
  outdoor: "Defrost · Pan",
  fault: "Fault",
  faults: (count) => `${count} faults`,
  since: (date, time) => `since ${date} ${time}`,
};

const de: Strings = {
  grid: "Strom",
  gridSub: "Netz",
  gridWithAux: (power) => `inkl. Heizstab ${power}`,
  air: "Außenluft",
  fan: (speed) => `Lüfter ${speed}`,
  compressor: "Verdichter",
  compressorOff: "Verdichter aus",
  modes: { heating: "Heizen", hot_water: "Warmwasser", cooling: "Kühlen", defrost: "Abtauen", idle: "Bereit" },
  cop: "COP",
  copNow: "jetzt",
  copDay: "Ø Tag",
  copDaily: (cop) => `Ø Tag ${cop}`,
  dhw: "Warmwasser",
  target: (temp) => `Soll ${temp}`,
  charging: "lädt",
  floor: "Fußbodenheizung",
  room: "Raum",
  flow: "Vorlauf",
  return: "Rücklauf",
  aux: "Heizstab",
  withAux: "mit Heizstab",
  on: "Ein",
  off: "Aus",
  pan: "Kondenswanne",
  panAndCable: "Wanne + Kabel an",
  panHeater: "Wannenheizung an",
  cable: "Heizkabel an",
  panOff: "Heizung aus",
  defrostSub: "Außeneinheit",
  defrostToday: (share) => (share ? `Abtauen heute ${share}` : "Abtauen heute"),
  defrostRunning: "Abtauen läuft",
  defrostAndPan: "Abtauen + Wanne an",
  outdoor: "Abtauen · Wanne",
  fault: "Störung",
  faults: (count) => `${count} Störungen`,
  since: (date, time) => `seit ${date} ${time}`,
};

const LANGUAGES: Record<string, Strings> = { en, de };

/** "de", "de-AT" and "de_CH" all pick German; anything unknown picks English. */
export function stringsFor(language: string | undefined): Strings {
  const base = (language ?? "en").toLowerCase().split(/[-_]/)[0];
  return LANGUAGES[base] ?? en;
}
