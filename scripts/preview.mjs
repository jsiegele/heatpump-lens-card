// Renders dist/wp-lens-card.js with sample states to a PNG, light and dark.
//   node scripts/preview.mjs states.json out-prefix [chromium-path] [language]
// states.json: { "sensor.x": "12.3", ... } plus "_config" with the card config and
// optionally "_titles" with the card title per language and "_stats" with today's
// change per statistic (what the statistics query answers). language defaults to "en".
import { readFileSync } from "node:fs";
import * as mdi from "@mdi/js";
import { chromium } from "playwright";

const [, , statesFile, outPrefix, executablePath, language = "en"] = process.argv;
const input = JSON.parse(readFileSync(statesFile, "utf8"));
const config = { ...input._config, title: input._titles?.[language] ?? input._config.title };
delete input._config;
delete input._titles;
const stats = input._stats ?? {};
delete input._stats;
const states = Object.fromEntries(
  // A value is a state string, or [state, unit] for sensors that need a unit.
  Object.entries(input).map(([id, v]) => [
    id,
    Array.isArray(v)
      ? { state: v[0], attributes: { unit_of_measurement: v[1] } }
      : { state: v, attributes: {} },
  ]),
);
const card = readFileSync(new URL("../dist/wp-lens-card.js", import.meta.url), "utf8");

const icons = {};
for (const name of ["flash", "fan", "heatPump", "waterBoiler", "heatWave", "heatingCoil", "waterThermometer", "alertCircle", "snowflakeMelt"]) {
  const mdiName = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  icons[`mdi:${mdiName}`] = mdi[`mdi${name[0].toUpperCase()}${name.slice(1)}`];
}

// Stand-ins for HA: <ha-icon> and <ha-card>.
const stubs = `
  const icons = ${JSON.stringify(icons)};
  customElements.define("ha-icon", class extends HTMLElement {
    set icon(v) { this.innerHTML = '<svg viewBox="0 0 24 24" style="width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px);display:block;fill:currentColor"><path d="' + (icons[v] || '') + '"/></svg>'; }
  });
  customElements.define("ha-card", class extends HTMLElement {
    connectedCallback() { this.style.display = "block"; this.style.background = "var(--ha-card-background)"; this.style.borderRadius = "12px"; this.style.border = "1px solid var(--ha-card-border-color)"; }
  });
`;

const themes = {
  light: "--ha-card-background:#f4f4f4;--secondary-background-color:#e5e5e5;--primary-text-color:#212121;--secondary-text-color:#727272;--divider-color:rgba(0,0,0,.12);--ha-card-border-color:rgba(0,0,0,.12);background:#f3f3f3",
  dark: "--ha-card-background:#1d1e21;--secondary-background-color:#282a2d;--primary-text-color:#e1e1e1;--secondary-text-color:#9b9b9b;--divider-color:rgba(225,225,225,.12);--ha-card-border-color:rgba(225,225,225,.12);background:#111",
};

const browser = await chromium.launch(executablePath ? { executablePath } : {});
for (const [name, vars] of Object.entries(themes)) {
  const page = await browser.newPage({ viewport: { width: 520, height: 640 }, deviceScaleFactor: 2 });
  await page.setContent(
    `<body style="margin:0;padding:16px;font-family:Roboto,Helvetica,Arial,sans-serif;${vars}"><div id="host" style="width:480px"></div></body>`,
  );
  await page.addScriptTag({ content: stubs });
  await page.addScriptTag({ type: "module", content: card });
  await page.evaluate(
    async ([config, states, language, stats]) => {
      await customElements.whenDefined("wp-lens-card");
      const el = document.createElement("wp-lens-card");
      el.setConfig(config);
      const callWS = async (msg) => ({ change: stats[msg.statistic_id] ?? null });
      el.hass = { states, locale: { language }, callWS };
      document.getElementById("host").appendChild(el);
    },
    [config, states, language, stats],
  );
  await page.waitForTimeout(1200);
  await page.locator("#host").screenshot({ path: `${outPrefix}-${name}.png` });
  await page.close();
}
await browser.close();
