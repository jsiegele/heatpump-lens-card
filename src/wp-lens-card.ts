import { LitElement, type TemplateResult, html, nothing, svg } from "lit";
import { type CardConfig, type Hass, type Mode, type Model, buildModel, defrostShare } from "./model";
import { changeToday } from "./stats";
import { copColor, copGauge } from "./gauge";
import { type Strings, stringsFor } from "./i18n";
import { styles } from "./styles";

const VIEW_W = 420;
const VIEW_H = 470;

/** Colour palette: blue, green, orange, red, yellow, light blue. */
const COLOR = {
  supply: "#d22d2d",
  air: "#54a05a",
  dhw: "#d22d2d",
  hc: "#e68f4e",
  hcReturn: "#7abbe0",
  pan: "#3a8df7",
  error: "#d22d2d",
  panHeat: "#e68f4e",
  aux: "#e6b422",
  /** Heat going out to thaw the outdoor unit. */
  defrost: "#7abbe0",
};

/** Defrost has its own circle bottom left; the heat pump itself shows "heating". */
type HeatPumpMode = Exclude<Mode, "defrost">;

const MODE_COLOR: Record<HeatPumpMode, string> = {
  heating: "#e68f4e",
  hot_water: "#d22d2d",
  cooling: "#3a8df7",
  idle: "#9e9e9e",
};

type NodeKey = "supply" | "air" | "hp" | "dhw" | "hc" | "cop" | "outdoor" | "error";

const NODES: Record<NodeKey, { x: number; y: number; r: number }> = {
  air: { x: 210, y: 80, r: 34 },
  supply: { x: 61, y: 215, r: 40 },
  hp: { x: 210, y: 215, r: 52 },
  /** COP gauge in the corner: column of the grid node, row of the outside air. */
  cop: { x: 61, y: 80, r: 34 },
  dhw: { x: 359, y: 215, r: 40 },
  hc: { x: 210, y: 390, r: 42 },
  /** Outdoor unit, column of the hot water, row and size of the underfloor heating:
   *  left half defrost, right half condensate pan. */
  outdoor: { x: 359, y: 390, r: 42 },
  /** Active error, bottom left, in the column of the grid node; its label lines up
   *  with the underfloor heating's (same bottom edge). */
  error: { x: 61, y: 398, r: 34 },
};

/** Every line runs from where the heat or power comes from to where it goes.
 *  The heating rod sits in the indoor unit: it is drawn inside the heat pump. */
const LINK_KEYS = ["supply", "air", "dhw", "hc", "hcReturn", "outdoor"] as const;
type LinkKey = (typeof LINK_KEYS)[number];
type CircuitKey = "hc" | "hcReturn";

const PATHS: Record<Exclude<LinkKey, CircuitKey>, string> = {
  air: "M210 80 L210 215",
  supply: "M61 215 L210 215",
  dhw: "M210 215 L359 215",
  /** To the outdoor unit: defrost heat or the pan's electric frost protection. */
  outdoor: "M210 215 L359 390",
};

/** Underfloor heating, flow on the right and return on the left, either as two
 *  straight lines (flow down, return up) or as a loop. Temperature boxes sit
 *  beside the straight lines and on the loop's pipes. */
const CIRCUITS = {
  lines: {
    hc: "M225 215 L225 390",
    hcReturn: "M195 390 L195 215",
    tiles: { flow: { x: 235, y: 318 }, return: { x: 185, y: 318 }, beside: true },
  },
  loop: {
    hc: "M210 215 C320 215 320 390 210 390",
    hcReturn: "M210 390 C100 390 100 215 210 215",
    tiles: { flow: { x: 292, y: 302 }, return: { x: 128, y: 302 }, beside: false },
  },
};

/** Circuit off: one grey line in the middle instead of flow and return. */
const HC_IDLE_PATH = "M210 215 L210 390";

const DOTS_PER_LINK = 3;

/** Today's energy comes from the statistics: read again after this long, or
 *  sooner when the counter changes. */
const STATS_REFRESH_MS = 10 * 60 * 1000;


/** Base line width; the two feeds share BASE + SPREAD by their part of the heat. */
const LINE_W = 3;
const FEED_SPREAD = 10;
/** The pan heater draws only a few watts: hair line, one small dot. */
const PAN_LINE_W = 1;
const PAN_DOT_R = 2.5;

/** Temperature box width, wider with a caption. */
const TILE_W = 54;
const TILE_W_LABELLED = 72;

class WpLensCard extends LitElement {
  static styles = styles;
  static properties = {
    hass: { attribute: false },
    config: { state: true },
    defrostToday: { state: true },
    heatToday: { state: true },
  };

  hass?: Hass;
  config?: CardConfig;
  /** kWh since midnight, read from the statistics. */
  defrostToday?: number;
  heatToday?: number;
  private statsKey?: string;
  private lastModel?: Model;
  private statsAt = 0;

  setConfig(config: CardConfig): void {
    if (!config?.entities?.power) throw new Error("entities.power is required");
    this.config = config;
  }

  getCardSize(): number {
    return 6;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }

  updated(): void {
    const e = this.config?.entities;
    if (!this.hass || !e?.defrost_energy) return;
    // Refetch when the counter moved or the last reading is old.
    const key = this.hass.states[e.defrost_energy]?.state;
    if (key === this.statsKey && Date.now() - this.statsAt < STATS_REFRESH_MS) return;
    this.statsKey = key;
    this.statsAt = Date.now();
    void this.readToday(this.hass, e.defrost_energy, e.heat_energy);
  }

  private async readToday(hass: Hass, defrost: string, heat?: string): Promise<void> {
    try {
      this.defrostToday = await changeToday(hass, defrost);
      this.heatToday = heat ? await changeToday(hass, heat) : undefined;
    } catch {
      // No statistics (yet): the circle shows "–" and the next refresh tries again.
      this.defrostToday = undefined;
    }
  }

  render() {
    if (!this.hass || !this.config) return nothing;
    const m = buildModel(this.hass, this.config.entities);
    this.lastModel = m;
    const active = this.activeLinks(m);
    const dur = dotDuration(m.compressorSpeed, this.config.flow_speed ?? 1);
    const widths = feedWidths(m);
    return html`
      <ha-card>
        ${this.config.title && this.config.show_title !== false
          ? html`<div class="title">${this.config.title}</div>`
          : nothing}
        <div class="stage" style="aspect-ratio:${VIEW_W}/${VIEW_H}">
          <svg class="lines" viewBox="0 0 ${VIEW_W} ${VIEW_H}" preserveAspectRatio="xMidYMid meet">
            ${visibleLinks(m, this.showOutdoor(m)).map((k) => this.renderLink(k, active[k], dur, widths[k] ?? LINE_W, m.mode === "defrost" && k === "air"))}
          </svg>
          ${this.renderSupply(m)} ${this.renderAir(m)} ${this.renderHeatPump(m)} ${this.renderCop(m)}
          ${this.renderDhw(m)} ${this.renderCircuit(m)}
          ${this.renderOutdoor(m)} ${this.renderError(m)}
        </div>
      </ha-card>
    `;
  }

  private activeLinks(m: Model): Record<LinkKey, boolean> {
    return {
      supply: (m.gridPower ?? 0) >= (this.config?.min_power_w ?? 20),
      air: m.compressorOn,
      dhw: m.dhwCharging,
      hc: m.hcActive,
      hcReturn: m.hcActive,
      outdoor: m.mode === "defrost" || m.drainPanHeater || m.heatingCable,
    };
  }

  /**
   * Dots use SMIL animateMotion: Lit keeps the elements across updates, so they
   * run on instead of restarting with every state change.
   */
  /** `backwards`: dots run from the heat pump out to the outside air (defrost). */
  private renderLink(key: LinkKey, active: boolean, dur: number, width: number, backwards = false) {
    const hair = key === "outdoor";
    const color = backwards ? COLOR.defrost : hair ? this.outdoorColor() : COLOR[key];
    if (!active) {
      const d = key === "hc" ? HC_IDLE_PATH : this.path(key);
      return svg`<path class="link idle ${key}" style="stroke-width:${width}" d=${d}></path>`;
    }
    const r = hair ? PAN_DOT_R : Math.max(4.5, width / 2 + 1.5);
    const count = hair ? 1 : DOTS_PER_LINK;
    const dots = Array.from({ length: count }, (_, i) => {
      const begin = `-${((dur / count) * i).toFixed(2)}s`;
      return svg`<circle r=${r} fill=${color}>
        <animateMotion dur="${dur}s" begin=${begin} repeatCount="indefinite" path=${this.path(key)}
          keyPoints=${backwards ? "1;0" : "0;1"} keyTimes="0;1" calcMode="linear"></animateMotion>
      </circle>`;
    });
    return svg`<path class="link active ${key}" style="stroke:${color};stroke-width:${width}" d=${this.path(key)}></path>${dots}`;
  }

  private showPan(): boolean {
    return !!this.config?.entities.drain_pan_temp && this.config.show_drain_pan !== false;
  }

  /** The outdoor circle shows with a pan, with defrost_energy or while defrosting. */
  private showOutdoor(m: Model): boolean {
    return this.showPan() || !!this.config?.entities.defrost_energy || m.mode === "defrost";
  }

  /** Line colour to the outdoor unit: defrost before the pan heating. */
  private outdoorColor(): string {
    return this.lastModel?.mode === "defrost" ? COLOR.defrost : COLOR.panHeat;
  }

  private circuit() {
    return CIRCUITS[this.config?.circuit_style === "loop" ? "loop" : "lines"];
  }

  private path(key: LinkKey): string {
    return key === "hc" || key === "hcReturn" ? this.circuit()[key] : PATHS[key];
  }

  private renderSupply(m: Model) {
    const on = (m.gridPower ?? 0) > 0;
    const second = (m.auxPower ?? 0) > 0 ? this.t().gridWithAux(this.fmtPower(m.auxPower)) : this.t().gridSub;
    return html`
      ${this.node("supply", COLOR.supply, !on, this.config?.entities.power, html`
        ${icon("mdi:flash")}
        <div class="value ${m.gridPower === undefined ? "unavailable" : ""}">${this.fmtPower(m.gridPower)}</div>
      `)}
      ${label("supply", "below", this.t().grid, second)}
    `;
  }

  private renderAir(m: Model) {
    const spinning = m.compressorOn && (m.fanSpeed ?? 0) > 0;
    const spin = spinning ? `${(3.5 - (2.5 * (m.fanSpeed ?? 0)) / 100).toFixed(2)}s` : "0s";
    const second = m.fanSpeed !== undefined ? this.t().fan(this.fmt(m.fanSpeed, 0, "%")) : undefined;
    return html`
      ${this.node("air", COLOR.air, !m.compressorOn, this.config?.entities.outside_temp, html`
        ${icon("mdi:fan", spinning, spin)}
        <div class="value">${this.fmtPower(m.environment)}</div>
        <div class="sub">${this.fmt(m.outsideTemp, 1, "°C")}</div>
      `)}
      ${label("air", "above", this.t().air, second)}
    `;
  }

  private renderHeatPump(m: Model) {
    const mode: HeatPumpMode = m.mode === "defrost" ? "heating" : m.mode;
    const color = MODE_COLOR[mode];
    const e = this.config?.entities;
    const rod = m.auxOn && !!(e?.aux_power || e?.aux_heater);
    // Heating rod running: the centre splits into compressor power (left) and rod power
    // (right), both in kW; units in the last line.
    const body = rod
      ? html`
        <div class="halves hp-halves">
          <div class="half compressor active">
            ${icon("mdi:heat-pump")}
            <div class="value">${this.fmt((m.power ?? 0) / 1000, 2, "")}</div>
            <div class="sub">kW</div>
          </div>
          <div class="half rod active" style="--wl-color:${COLOR.aux}"
            @click=${(ev: Event) => { ev.stopPropagation(); this.moreInfo(e?.aux_power ?? e?.aux_heater); }}>
            ${icon("mdi:heating-coil")}
            <div class="value">${(m.auxPower ?? 0) > 0 ? this.fmt((m.auxPower ?? 0) / 1000, 2, "") : this.t().on}</div>
            ${(m.auxPower ?? 0) > 0 ? html`<div class="sub">kW</div>` : nothing}
          </div>
        </div>`
      : html`
        ${icon("mdi:heat-pump")}
        <div class="value">${this.fmt(m.compressorOn ? m.compressorSpeed : 0, 0, "%")}</div>
        <div class="sub">${this.t().compressor}</div>`;
    return html`
      ${this.node("hp", color, false, e?.compressor_speed ?? e?.activity ?? e?.power, html`
        ${heatPumpRings(m, color, rod)}
        ${body}
      `)}
      ${label("hp", "below", this.t().modes[mode], rod ? this.t().withAux : undefined)}
    `;
  }

  /** COP speedometer: the needle shows the COP right now, the daily figure
   *  sits below. Without a current figure the needle shows the daily one. */
  private renderCop(m: Model) {
    const shown = m.copNow ?? m.cop;
    if (shown === undefined) return nothing;
    const t = this.t();
    const dailyText = m.cop !== undefined ? t.copDaily(this.fmt(m.cop, 2, "")) : undefined;
    // Defrost: the needle shows the daily figure, captioned "Abtauen".
    // Compressor idle: the needle shows the daily figure, the label says so.
    const [caption, second] =
      m.mode === "defrost"
        ? [t.modes.defrost, dailyText]
        : m.copNow !== undefined
          ? [t.copNow, dailyText]
          : [t.copDay, t.compressorOff];
    return html`
      ${this.node("cop", copColor(shown), false, this.config?.entities.cop, copGauge(shown, this.fmt(shown, 2, ""), caption))}
      ${label("cop", "above", t.cop, second)}
    `;
  }



  private renderDhw(m: Model) {
    const min = this.config?.dhw_min ?? 35;
    const max = this.config?.dhw_max ?? 70;
    const level = m.dhwTemp === undefined ? 0 : clamp((m.dhwTemp - min) / (max - min), 0, 1);
    const target = m.dhwTarget !== undefined ? this.t().target(this.fmt(m.dhwTarget, 0, "°C")) : "";
    const second = m.dhwCharging ? `${target} · ${this.t().charging}` : target;
    return html`
      ${this.node("dhw", COLOR.dhw, false, this.config?.entities.dhw_temp, html`
        <div class="fill-clip"><div class="fill" style="height:${level * 100}%;background:${COLOR.dhw}"></div></div>
        ${icon("mdi:water-boiler")}
        <div class="value">${this.fmt(m.dhwTemp, 1, "°C")}</div>
      `)}
      ${label("dhw", "below", this.t().dhw, second)}
    `;
  }

  private renderCircuit(m: Model) {
    const e = this.config?.entities;
    const target = m.roomTarget !== undefined ? this.t().target(this.fmt(m.roomTarget, 0, "°C")) : undefined;
    return html`
      ${this.node("hc", COLOR.hc, !m.hcActive, e?.room_temp ?? e?.hc_flow_temp, html`
        ${icon("mdi:heat-wave")}
        <div class="value">${this.fmt(m.roomTemp, 1, "°C")}</div>
        <div class="sub">${this.t().room}</div>
      `)}
      ${label("hc", "below", this.t().floor, target)}
      ${m.hcActive ? this.tile("flow", this.t().flow, this.fmt(m.hcFlow, 1, "°C"), COLOR.hc, e?.hc_flow_temp) : nothing}
      ${m.hcActive ? this.tile("return", this.t().return, this.fmt(m.hcReturn, 1, "°C"), COLOR.hcReturn, e?.hc_return_temp) : nothing}
    `;
  }

  /** Temperature box of the circuit; the caption only with circuit_labels. */
  private tile(which: "flow" | "return", caption: string, value: string, color: string, entity?: string) {
    if (!entity) return nothing;
    const labelled = this.config?.circuit_labels === true;
    const width = labelled ? TILE_W_LABELLED : TILE_W;
    const tiles = this.circuit().tiles;
    // Beside a straight line: the box's inner edge keeps the same gap to its line.
    const shift = tiles.beside ? (which === "flow" ? width / 2 : -width / 2) : 0;
    const at = tiles[which];
    const style = `left:${pct(at.x + shift, VIEW_W)};top:${pct(at.y, VIEW_H)};width:${pct(width, VIEW_W)}`;
    return html`<div class="tile ${which}" style=${style} @click=${() => this.moreInfo(entity)}>
      ${labelled ? html`<span class="caption">${caption}</span>` : nothing}
      <span class="value" style="color:${color}">${value}</span>
    </div>`;
  }


  /**
   * One circle for the outdoor unit: left half defrost (today's energy), right
   * half condensate pan (temperature). The half that is active right now is in
   * colour, the other one grey. Units go in the last line, under the figure.
   */
  private renderOutdoor(m: Model) {
    if (!this.showOutdoor(m)) return nothing;
    const e = this.config?.entities;
    const t = this.t();
    const defrosting = m.mode === "defrost";
    const panHeating = m.drainPanHeater || m.heatingCable;
    const panColor = panHeating ? COLOR.panHeat : COLOR.pan;
    const share = defrostShare(this.defrostToday, this.heatToday);
    const second = defrosting
      ? panHeating ? t.defrostAndPan : t.defrostRunning
      : panHeating
        ? this.panState(m)
        : t.defrostToday(share !== undefined ? this.fmt(share * 100, 1, "%") : undefined);
    const half = (side: "defrost" | "pan", active: boolean, color: string, entity: string | undefined, body: TemplateResult) =>
      html`<div class="half ${side} ${active ? "active" : ""}" style="--wl-color:${color}"
        @click=${(ev: Event) => { ev.stopPropagation(); this.moreInfo(entity); }}>${body}</div>`;
    return html`
      ${this.node("outdoor", COLOR.defrost, false, undefined, html`
        ${halfRing(defrosting, panHeating, panColor)}
        <div class="halves">
          ${half("defrost", defrosting, COLOR.defrost, defrosting ? e?.activity : e?.defrost_energy, html`
            ${icon("mdi:snowflake-melt")}
            ${e?.defrost_energy ? html`<div class="value">${this.fmt(this.defrostToday, 2, "")}</div><div class="sub">kWh</div>` : nothing}
          `)}
          ${half("pan", panHeating, panColor, e?.drain_pan_temp, this.showPan() ? html`
            ${icon("mdi:water-thermometer")}
            <div class="value">${this.fmt(m.drainPanTemp, 1, "")}</div><div class="sub">°C</div>
          ` : html``)}
        </div>
      `)}
      ${label("outdoor", "below", this.showPan() ? t.outdoor : t.modes.defrost, second)}
    `;
  }

  private panState(m: Model): string {
    const t = this.t();
    if (m.drainPanHeater && m.heatingCable) return t.panAndCable;
    if (m.drainPanHeater) return t.panHeater;
    if (m.heatingCable) return t.cable;
    return t.panOff;
  }

  /** Shown only while an error is active; the first one, with a count if there are more. */
  private renderError(m: Model) {
    const [first] = m.errors;
    if (!first) return nothing;
    const second =
      m.errors.length > 1 ? this.t().faults(m.errors.length) : this.t().since(`${first.since.slice(0, 5)}.`, first.since.slice(11));
    return html`
      ${this.node("error", COLOR.error, false, first.entity, html`
        ${icon("mdi:alert-circle")}
        <div class="value">${first.code}</div>
      `)}
      ${label("error", "below", this.t().fault, second)}
    `;
  }

  private node(key: NodeKey, color: string, off: boolean, entity: string | undefined, body: TemplateResult) {
    const n = NODES[key];
    const style = `left:${pct(n.x, VIEW_W)};top:${pct(n.y, VIEW_H)};width:${pct(2 * n.r, VIEW_W)};--wl-color:${color}`;
    return html`<div class="node ${key} ${off ? "off" : ""}" style=${style} @click=${() => this.moreInfo(entity)}>
      ${body}
    </div>`;
  }

  /** The configured language, else the language of the HA profile. */
  private language(): string {
    // "de_AT" is not a valid locale for number formatting; "de-AT" is.
    return (this.config?.language ?? this.hass?.locale?.language ?? "en").replace("_", "-");
  }

  private t(): Strings {
    return stringsFor(this.language());
  }

  private moreInfo(entityId: string | undefined): void {
    if (!entityId) return;
    this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
  }

  private fmtPower(watts: number | undefined): string {
    if (watts === undefined) return "–";
    return watts >= 1000 ? this.fmt(watts / 1000, 2, "kW") : this.fmt(watts, 0, "W");
  }

  private fmt(value: number | undefined, decimals: number, unit: string): string {
    if (value === undefined) return "–";
    const text = value.toLocaleString(this.language(), {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    return unit ? `${text} ${unit}` : text;
  }
}

function icon(name: string, spinning = false, duration = "0s") {
  return html`<div class="icon"><ha-icon class=${spinning ? "spin" : ""} style="--wl-spin:${duration}" .icon=${name}></ha-icon></div>`;
}

/** Labels sit outside the circle, like EnerLens: above for the top node. */
function label(key: NodeKey, where: "above" | "below", first: string, second?: string) {
  const n = NODES[key];
  // The heat pump's outer ring reaches beyond its circle.
  const gap = key === "hp" ? 12 : 6;
  const y = where === "above" ? n.y - n.r - gap : n.y + n.r + gap;
  return html`<div class="label ${where} ${key}" style="left:${pct(n.x, VIEW_W)};top:${pct(y, VIEW_H)}">
    <span>${first}</span>${second ? html`<span class="second">${second}</span>` : nothing}
  </div>`;
}

/** Compressor speed as an arc on the heat pump's contour. */
function ring(fraction: number, color: string) {
  const length = 2 * Math.PI * 45;
  return svg`
    <circle class="ring-track" cx="50" cy="50" r="45"></circle>
    <circle class="ring-arc" cx="50" cy="50" r="45" transform="rotate(-90 50 50)"
      style="stroke:${color};stroke-dasharray:${(length * fraction).toFixed(1)} ${length.toFixed(1)}"></circle>`;
}

const SHARE_R = 56;
const SHARE_GAP = 1.5;

/** Outer ring: the heat output split into grid power (red) and environment (green). */
function shareRing(m: Model) {
  const power = m.power ?? 0;
  const environment = m.environment ?? 0;
  const total = power + environment;
  if (!m.compressorOn || total <= 0) return nothing;
  const length = 2 * Math.PI * SHARE_R;
  const red = (length * power) / total;
  // Red centred on the left, where the grid line comes in; green takes the rest.
  const turn = 180 - (180 * power) / total;
  const arc = (from: number, size: number, color: string) =>
    size > SHARE_GAP
      ? svg`<circle class="share-arc" cx="50" cy="50" r=${SHARE_R} transform="rotate(${turn.toFixed(1)} 50 50)"
          style="stroke:${color};stroke-dasharray:${(size - SHARE_GAP).toFixed(1)} ${length.toFixed(1)};stroke-dashoffset:${(-from - SHARE_GAP / 2).toFixed(1)}"></circle>`
      : nothing;
  return svg`${arc(0, red, COLOR.supply)}${arc(red, length - red, COLOR.air)}`;
}

/** Contour of the outdoor circle as two half arcs, grey unless that half is active;
 *  an active half also gets a light fill. */
function halfRing(defrosting: boolean, panHeating: boolean, panColor: string) {
  const left = "M50 1 A49 49 0 0 0 50 99";
  const right = "M50 1 A49 49 0 0 1 50 99";
  const part = (d: string, active: boolean, color: string) => svg`
    ${active ? svg`<path class="half-fill" d="${d} Z" style="fill:${color}"></path>` : nothing}
    <path class="half-arc ${active ? "active" : ""}" d=${d} style=${active ? `stroke:${color}` : ""}></path>`;
  return html`<svg class="ring" viewBox="0 0 100 100">
    ${part(left, defrosting, COLOR.defrost)}${part(right, panHeating, panColor)}
    <line class="half-divider" x1="50" y1="1" x2="50" y2="99"></line>
  </svg>`;
}

function heatPumpRings(m: Model, color: string, split: boolean) {
  const speed = m.compressorOn ? (m.compressorSpeed ?? 0) / 100 : 0;
  const divider = split ? svg`<line class="half-divider" x1="50" y1="14" x2="50" y2="86"></line>` : nothing;
  return html`<svg class="ring" viewBox="0 0 100 100">${ring(speed, color)}${shareRing(m)}${divider}</svg>`;
}

/** With the circuit off there is no flow and return, only one grey line to the
 *  underfloor heating. The pan line exists only with a configured pan. */
function visibleLinks(m: Model, hasOutdoor: boolean): LinkKey[] {
  return LINK_KEYS.filter((k) => (k !== "hcReturn" || m.hcActive) && (k !== "outdoor" || hasOutdoor));
}

/** Line widths of the two feeds in the ratio grid power : environment heat.
 *  With the compressor off only the standby draw flows: thin lines. */
function feedWidths(m: Model): Partial<Record<LinkKey, number>> {
  const power = m.power ?? 0;
  const environment = m.environment ?? 0;
  const total = power + environment;
  if (!m.compressorOn || total <= 0) return { outdoor: PAN_LINE_W };
  return {
    outdoor: PAN_LINE_W,
    supply: LINE_W + (FEED_SPREAD * power) / total,
    air: LINE_W + (FEED_SPREAD * environment) / total,
  };
}

/** Faster dots at higher compressor speed, in half-second steps so the
 *  animations do not restart on every small change. */
function dotDuration(speed: number | undefined, factor: number): number {
  const raw = (9 - (6 * (speed ?? 50)) / 100) / (factor > 0 ? factor : 1);
  return Math.max(1, Math.round(raw * 2) / 2);
}

function pct(value: number, total: number): string {
  return `${((value / total) * 100).toFixed(3)}%`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

customElements.define("wp-lens-card", WpLensCard);

declare global {
  interface Window {
    customCards?: { type: string; name: string; description: string }[];
  }
}

window.customCards = window.customCards ?? [];
window.customCards.push({
  type: "wp-lens-card",
  name: "Heat Pump Lens Card",
  description: "Heat pump flow diagram in the style of the EnerLens card",
});
