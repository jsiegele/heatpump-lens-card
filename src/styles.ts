import { css } from "lit";

/**
 * Look taken from the EnerLens card: round nodes with a coloured contour,
 * icon and figure inside, label outside, dimmed lines with travelling dots.
 * Sizes are in cqw so the drawing scales with the card width.
 */
export const styles = css`
  :host {
    --wl-line: var(--divider-color, rgba(127, 127, 127, 0.3));
    --wl-value-size: clamp(11px, 3.4cqw, 15px);
    --wl-label-size: clamp(10px, 2.9cqw, 12px);
  }

  ha-card {
    padding: 12px 8px 8px;
    overflow: hidden;
  }

  .title {
    font-size: 20px;
    font-weight: 400;
    padding: 4px 8px 0;
    color: var(--ha-card-header-color, var(--primary-text-color));
  }

  .stage {
    position: relative;
    width: 100%;
    container-type: inline-size;
  }

  svg.lines {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .link {
    fill: none;
    stroke: var(--wl-line);
    stroke-width: 3;
    stroke-linecap: round;
  }

  .link.idle {
    opacity: 0.6;
  }

  .link.active {
    opacity: 0.8;
  }

  .node {
    position: absolute;
    transform: translate(-50%, -50%);
    aspect-ratio: 1;
    border-radius: 50%;
    background: var(--ha-card-background, var(--card-background-color, #fff));
    border: 2px solid var(--wl-color, var(--wl-line));
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1px;
    cursor: pointer;
  }

  .node.error {
    background: color-mix(in srgb, var(--wl-color) 22%, var(--ha-card-background, #fff));
  }

  .node.error .icon {
    color: var(--wl-color);
  }

  .node.off {
    border-color: var(--wl-line);
  }

  /* The compressor ring stands in for the heat pump's contour, the half arcs
     for the outdoor unit's. */
  .node.hp,
  .node.outdoor {
    border-color: transparent;
  }

  .halves {
    position: absolute !important;
    inset: 0;
    display: flex;
  }

  .half {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1px;
  }

  .half .icon {
    width: 52%;
  }

  /** Inside the compressor ring. */
  .hp-halves {
    inset: 14%;
  }

  .hp-halves .icon {
    width: 64%;
  }

  .half:not(.active) .icon {
    color: var(--secondary-text-color);
    opacity: 0.6;
  }

  .half-arc {
    fill: none;
    stroke: var(--wl-line);
    stroke-width: 2.2;
  }

  .half-fill {
    opacity: 0.18;
  }

  .half-divider {
    stroke: var(--wl-line);
    stroke-width: 1;
  }

  .node > * {
    position: relative;
    z-index: 1;
  }

  .node .icon {
    width: 32%;
    display: flex;
    justify-content: center;
    color: var(--wl-color);
  }

  .node .icon ha-icon {
    --mdc-icon-size: 100%;
    width: 100%;
  }

  .node.off .icon {
    color: var(--secondary-text-color);
    opacity: 0.6;
  }

  .spin {
    animation: spin var(--wl-spin, 2s) linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .value {
    font-size: var(--wl-value-size);
    font-weight: 500;
    line-height: 1.1;
    color: var(--primary-text-color);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .sub {
    font-size: calc(var(--wl-value-size) * 0.78);
    line-height: 1.1;
    color: var(--secondary-text-color);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .fill-clip {
    position: absolute !important;
    inset: 0;
    z-index: 0 !important;
    border-radius: 50%;
    overflow: hidden;
    pointer-events: none;
  }

  .fill {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    opacity: 0.22;
    transition: height 0.6s cubic-bezier(0.4, 0, 0.2, 1);
  }

  svg.ring {
    position: absolute !important;
    inset: -2px;
    width: calc(100% + 4px);
    height: calc(100% + 4px);
    z-index: 0 !important;
    pointer-events: none;
    overflow: visible;
  }

  .ring-track {
    fill: none;
    stroke: var(--wl-line);
    stroke-width: 10;
  }

  .ring-arc {
    fill: none;
    stroke-width: 10;
    stroke-linecap: butt;
    transition: stroke-dasharray 0.8s ease-out;
  }

  .share-arc {
    fill: none;
    stroke-width: 4;
    stroke-linecap: butt;
    transition: stroke-dasharray 0.8s ease-out, stroke-dashoffset 0.8s ease-out;
  }

  .gauge-svg {
    width: 64%;
    overflow: visible;
    margin-top: 6%;
  }

  .gauge-band {
    fill: none;
    stroke-width: 9;
    opacity: 0.85;
  }

  .gauge-needle {
    transform-origin: 50px 55px;
    transition: transform 0.8s ease-out;
  }

  .gauge-needle line {
    stroke: var(--primary-text-color);
    stroke-width: 3;
    stroke-linecap: round;
  }

  .gauge-hub {
    fill: var(--primary-text-color);
  }

  .label {
    position: absolute;
    transform: translate(-50%, 0);
    display: flex;
    flex-direction: column;
    align-items: center;
    font-size: var(--wl-label-size);
    line-height: 1.25;
    color: var(--primary-text-color);
    white-space: nowrap;
    text-align: center;
    pointer-events: none;
  }

  /* The idle circuit line runs straight through the heat pump's label. */
  .label.hp {
    background: var(--ha-card-background, var(--card-background-color, #fff));
    padding: 0 6px;
  }

  .label.above {
    transform: translate(-50%, -100%);
  }

  .label .second {
    color: var(--secondary-text-color);
  }

  .tile {
    position: absolute;
    transform: translate(-50%, -50%);
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 4px 6px;
    border-radius: 10px;
    background: var(--secondary-background-color, rgba(127, 127, 127, 0.08));
    cursor: pointer;
  }

  .tile .caption {
    font-size: calc(var(--wl-label-size) * 0.9);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--secondary-text-color);
    white-space: nowrap;
  }

  .unavailable {
    color: var(--secondary-text-color);
  }

  @media (prefers-reduced-motion: reduce) {
    .spin {
      animation: none;
    }
  }
`;
