import { html, svg } from "lit";

/** Scale of the COP gauge. */
const COP_MIN = 1;
const COP_MAX = 6;

/** Coloured bands along the arc, in percent of its length (pathLength 100). */
const BANDS = [
  { from: 0, to: 30, color: "#d22d2d" }, // COP 1 - 2.5
  { from: 30, to: 50, color: "#e6b422" }, // COP 2.5 - 3.5
  { from: 50, to: 100, color: "#54a05a" }, // COP 3.5 - 6
];

const ARC = "M10 55 A40 40 0 0 1 90 55";

function fractionOf(cop: number): number {
  return Math.min(1, Math.max(0, (cop - COP_MIN) / (COP_MAX - COP_MIN)));
}

/** Colour of the band the value falls in, for the circle's contour. */
export function copColor(cop: number | undefined): string {
  if (cop === undefined) return "";
  const at = fractionOf(cop) * 100;
  return (BANDS.find((b) => at <= b.to) ?? BANDS[BANDS.length - 1]).color;
}

/** Half-circle speedometer with the figure below it, sized to sit inside a node. */
export function copGauge(cop: number, text: string, caption: string) {
  const angle = fractionOf(cop) * 180 - 90;
  return html`
    <svg class="gauge-svg" viewBox="0 0 100 60">
      ${BANDS.map(
        (b) => svg`<path class="gauge-band" d=${ARC} pathLength="100" stroke=${b.color}
          stroke-dasharray="${b.to - b.from - 1} 100" stroke-dashoffset=${-b.from - 0.5}></path>`,
      )}
      <g class="gauge-needle" style="transform:rotate(${angle.toFixed(1)}deg)">
        <line x1="50" y1="55" x2="50" y2="22"></line>
      </g>
      <circle class="gauge-hub" cx="50" cy="55" r="5"></circle>
    </svg>
    <div class="value">${text}</div>
    <div class="sub">${caption}</div>
  `;
}
