// Renders dist/wp-lens-card.js in Chromium and checks what is drawn.
// Run `npm run build` first. CHROMIUM=<path> picks a browser other than Playwright's.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { chromium } from "playwright";

const card = readFileSync(new URL("../dist/wp-lens-card.js", import.meta.url), "utf8");
const sample = JSON.parse(readFileSync(new URL("../scripts/sample-states.json", import.meta.url), "utf8"));
const { _config: config, ...sampleStates } = sample;

let browser;
before(async () => {
  browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
});
after(() => browser?.close());

/** Renders the card with the sample states, changed by `overrides`, and reads the result. */
async function render(overrides, cardConfig = config) {
  const states = Object.fromEntries(
    Object.entries({ ...sampleStates, ...overrides }).map(([id, v]) => [
      id,
      Array.isArray(v) ? { state: v[0], attributes: { unit_of_measurement: v[1] } } : { state: v, attributes: {} },
    ]),
  );
  const page = await browser.newPage({ viewport: { width: 520, height: 640 } });
  await page.setContent('<div id="host" style="width:480px"></div>');
  await page.addScriptTag({ content: 'customElements.define("ha-icon", class extends HTMLElement {});' });
  await page.addScriptTag({ type: "module", content: card });
  const result = await page.evaluate(
    async ([cardConfig, states]) => {
      await customElements.whenDefined("wp-lens-card");
      const el = document.createElement("wp-lens-card");
      el.setConfig(cardConfig);
      el.hass = { states, locale: { language: "de" } };
      document.getElementById("host").appendChild(el);
      await el.updateComplete;
      const root = el.shadowRoot;
      const link = (key) => {
        const path = root.querySelector(`path.link.${key}`);
        return path ? { active: path.classList.contains("active"), d: path.getAttribute("d"), width: getComputedStyle(path).strokeWidth } : null;
      };
      const dots = (key) => [...root.querySelectorAll("svg.lines circle")].filter((c) =>
        c.querySelector("animateMotion").getAttribute("path") === root.querySelector(`path.link.${key}`)?.getAttribute("d")).length;
      const top = (sel) => root.querySelector(sel)?.getBoundingClientRect().top;
      return {
        hc: link("hc"),
        hcReturn: link("hcReturn"),
        pan: link("pan"),
        panDots: dots("pan"),
        hcDots: dots("hc"),
        tiles: [...root.querySelectorAll(".tile")].map((t) => t.textContent.trim()),
        captions: root.querySelectorAll(".tile .caption").length,
        hcOff: root.querySelector(".node.hc").classList.contains("off"),
        hcLabelTop: top(".label.hc"),
        panLabelTop: top(".label.pan"),
      };
    },
    [cardConfig, states],
  );
  await page.close();
  return result;
}

const pumpOn = { "binary_sensor.boiler_heating_pump": "on" };

test("heating: flow and return as two straight lines with their temperatures", async () => {
  const r = await render({ ...pumpOn, "sensor.boiler_compressor_activity": "heating" });
  assert.equal(r.hc.active, true);
  assert.equal(r.hc.d, "M220 215 L220 390");
  assert.equal(r.hcReturn.active, true);
  assert.equal(r.hcReturn.d, "M190 390 L190 215");
  assert.equal(r.tiles.length, 2);
  assert.equal(r.captions, 0, "no Vorlauf/Rücklauf captions");
  assert.equal(r.hcDots, 3);
  assert.equal(r.hcOff, false);
});

for (const [name, overrides] of [
  ["heat pump off, pump still running", { ...pumpOn, "sensor.boiler_compressor_activity": "off", "binary_sensor.boiler_hp_compressor": "off" }],
  ["hot water charging, pump still running", { ...pumpOn, "sensor.boiler_compressor_activity": "hot water" }],
  ["pump off", { "binary_sensor.boiler_heating_pump": "off" }],
]) {
  test(`${name}: one grey line, no circuit, no temperatures`, async () => {
    const r = await render(overrides);
    assert.equal(r.hc.active, false);
    assert.equal(r.hc.d, "M205 215 L205 390");
    assert.equal(r.hcReturn, null);
    assert.equal(r.tiles.length, 0);
    assert.equal(r.hcOff, true);
  });
}

test("pan heater on: the pan line carries a flow on a hair line", async () => {
  const r = await render({ "binary_sensor.boiler_condensate_reservoir_heating_ea0": "on" });
  assert.equal(r.pan.active, true);
  assert.equal(r.pan.width, "1px");
  assert.equal(r.panDots, 1, "one dot only");
});

test("heating cable on: the pan line carries a flow", async () => {
  const r = await render({ "switch.boiler_heating_cable": "on" });
  assert.equal(r.pan.active, true);
});

test("pan heating off: grey hair line", async () => {
  const r = await render({});
  assert.equal(r.pan.active, false);
  assert.equal(r.pan.width, "1px");
});

test("no pan configured: no pan line", async () => {
  const { drain_pan_temp, ...entities } = config.entities;
  const r = await render({}, { ...config, entities });
  assert.equal(r.pan, null);
});

test("underfloor heating and pan labels sit at the same height", async () => {
  const r = await render({});
  assert.ok(Math.abs(r.hcLabelTop - r.panLabelTop) < 0.5, `${r.hcLabelTop} vs ${r.panLabelTop}`);
});
