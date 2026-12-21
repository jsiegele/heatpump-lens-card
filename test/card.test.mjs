// Renders dist/wp-lens-card.js in Chromium and checks what is drawn.
// Run `npm run build` first. CHROMIUM=<path> picks a browser other than Playwright's.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { chromium } from "playwright";

const card = readFileSync(new URL("../dist/wp-lens-card.js", import.meta.url), "utf8");
const sample = JSON.parse(readFileSync(new URL("../scripts/sample-states.json", import.meta.url), "utf8"));
const { _config: config, _titles, _stats: sampleStats, ...sampleStates } = sample;

let browser;
before(async () => {
  browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
});
after(() => browser?.close());

/** Renders the card with the sample states, changed by `overrides`, and reads the result. */
async function render(overrides, cardConfig = config, language = "de", stats = sampleStats) {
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
    async ([cardConfig, states, language, stats]) => {
      await customElements.whenDefined("wp-lens-card");
      const el = document.createElement("wp-lens-card");
      el.setConfig(cardConfig);
      // Answers the statistics query like Home Assistant: the change since midnight.
      // Like HA it rejects a message whose period is not a top-level calendar (v0.9.0 bug).
      const callWS = async (msg) => {
        if (msg.type !== "recorder/statistic_during_period" || msg.fixed_period || msg.calendar?.period !== "day") {
          throw new Error(`invalid statistics query: ${JSON.stringify(msg)}`);
        }
        return { change: stats?.[msg.statistic_id] ?? null };
      };
      el.hass = { states, locale: { language }, callWS };
      document.getElementById("host").appendChild(el);
      await el.updateComplete;
      // The statistics arrive after the first render.
      await new Promise((resolve) => setTimeout(resolve, 50));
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
        outdoorLink: link("outdoor"),
        outdoorDots: dots("outdoor"),
        hcDots: dots("hc"),
        tiles: [...root.querySelectorAll(".tile")].map((t) => t.textContent.trim().replace(/\s+/g, " ")),
        outdoorNode: !!root.querySelector(".node.outdoor"),
        activeHalves: [...root.querySelectorAll(".half.active")].map((h) => (h.classList.contains("defrost") ? "defrost" : "pan")),
        defrostValue: root.querySelector(".half.defrost .value")?.textContent.trim() ?? null,
        panValue: root.querySelector(".half.pan .value")?.textContent.trim() ?? null,
        outdoorLabel: [...root.querySelectorAll(".label.outdoor span")].map((x) => x.textContent.trim()).join(" ") || null,
        titles: [...root.querySelectorAll(".label > span:first-child")].map((x) => x.textContent.trim()),
        tileValue: root.querySelector(".tile .value")?.textContent.trim() ?? null,
        centres: Object.fromEntries(["stage", "node.supply", "node.hp", "node.dhw"].map((k) => {
          const b = root.querySelector(`.${k}`).getBoundingClientRect();
          return [k, b.left + b.width / 2];
        })),
        errorNode: root.querySelector(".node.error")?.textContent.trim() ?? null,
        errorLabel: [...root.querySelectorAll(".label.error span")].map((x) => x.textContent.trim()).join(" ") || null,
        captions: root.querySelectorAll(".tile .caption").length,
        hcOff: root.querySelector(".node.hc").classList.contains("off"),
        supply: link("supply"),
        supplyValue: root.querySelector(".node.supply .value")?.textContent.trim() ?? null,
        supplyLabel: [...root.querySelectorAll(".label.supply span")].map((x) => x.textContent.trim()).join(" "),
        auxNode: !!root.querySelector(".node.aux"),
        hpHalves: [...root.querySelectorAll(".node.hp .half")].map((h) => h.textContent.trim().replace(/\s+/g, " ")),
        hpCentre: root.querySelector(".node.hp > .value")?.textContent.trim() ?? null,
        hpSecond: root.querySelector(".label.hp .second")?.textContent.trim() ?? null,
        supplyDots: dots("supply"),
        air: link("air"),
        airDots: [...root.querySelectorAll("svg.lines circle")]
          .filter((c) => c.querySelector("animateMotion").getAttribute("path") === root.querySelector("path.link.air")?.getAttribute("d"))
          .map((c) => ({ fill: c.getAttribute("fill"), keyPoints: c.querySelector("animateMotion").getAttribute("keyPoints") })),
        airIcon: root.querySelector(".node.air ha-icon")?.icon ?? null,
        hpLabel: root.querySelector(".label.hp span")?.textContent.trim() ?? null,
        copCaption: root.querySelector(".node.cop .sub")?.textContent.trim() ?? null,
        copValue: root.querySelector(".node.cop .value")?.textContent.trim() ?? null,
        copLabel: [...root.querySelectorAll(".label.cop span")].map((x) => x.textContent.trim()).join(" "),
        hcLabelTop: top(".label.hc"),
        outdoorLabelTop: top(".label.outdoor"),
      };
    },
    [cardConfig, states, language, stats],
  );
  await page.close();
  return result;
}

const pumpOn = { "binary_sensor.boiler_heating_pump": "on" };

test("heating: flow and return as two straight lines with their temperatures", async () => {
  const r = await render({ ...pumpOn, "sensor.boiler_compressor_activity": "heating" });
  assert.equal(r.hc.active, true);
  assert.equal(r.hc.d, "M225 215 L225 390");
  assert.equal(r.hcReturn.active, true);
  assert.equal(r.hcReturn.d, "M195 390 L195 215");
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
    assert.equal(r.hc.d, "M210 215 L210 390");
    assert.equal(r.hcReturn, null);
    assert.equal(r.tiles.length, 0);
    assert.equal(r.hcOff, true);
  });
}

test("pan heater on: pan half in colour, one dot on the hair line", async () => {
  const r = await render({ "binary_sensor.boiler_condensate_reservoir_heating_ea0": "on", ...noError });
  assert.deepEqual(r.activeHalves, ["pan"]);
  assert.equal(r.outdoorLink.active, true);
  assert.equal(r.outdoorLink.width, "1px");
  assert.equal(r.outdoorDots, 1, "one dot only");
  assert.equal(r.outdoorLabel, "Abtauen · Wanne Wannenheizung an");
});

test("heating cable on: the pan half is active", async () => {
  const r = await render({ "switch.boiler_heating_cable": "on" });
  assert.deepEqual(r.activeHalves, ["pan"]);
  assert.equal(r.outdoorLink.active, true);
});

test("nothing running: both halves grey, grey hair line, both values", async () => {
  const r = await render({ ...noError });
  assert.deepEqual(r.activeHalves, []);
  assert.deepEqual(r.outdoorLink, { active: false, d: "M210 215 L359 390", width: "1px" });
  assert.equal(r.defrostValue, "0,42");
  assert.equal(r.panValue, "0,8");
  assert.equal(r.outdoorLabel, "Abtauen · Wanne Abtauen heute 2,0 %");
});

test("no pan and no defrost_energy: no outdoor circle, no line", async () => {
  const { drain_pan_temp, defrost_energy, heat_energy, ...entities } = config.entities;
  const r = await render({ "sensor.boiler_compressor_activity": "heating" }, { ...config, entities });
  assert.equal(r.outdoorNode, false);
  assert.equal(r.outdoorLink, null);
});

test("underfloor heating and outdoor labels sit at the same height", async () => {
  const r = await render({});
  assert.ok(Math.abs(r.hcLabelTop - r.outdoorLabelTop) < 0.5, `${r.hcLabelTop} vs ${r.outdoorLabelTop}`);
});

const heating = { ...pumpOn, "sensor.boiler_compressor_activity": "heating" };

test("circuit_style loop: flow and return as a loop", async () => {
  const r = await render(heating, { ...config, circuit_style: "loop" });
  assert.equal(r.hc.d, "M210 215 C320 215 320 390 210 390");
  assert.equal(r.hcReturn.d, "M210 390 C100 390 100 215 210 215");
  assert.equal(r.tiles.length, 2);
});

test("circuit_style loop, circuit off: still one straight grey line", async () => {
  const r = await render({ "binary_sensor.boiler_heating_pump": "off" }, { ...config, circuit_style: "loop" });
  assert.equal(r.hc.d, "M210 215 L210 390");
  assert.equal(r.hcReturn, null);
});

test("circuit_labels: captions Vorlauf and Rücklauf", async () => {
  const r = await render(heating, { ...config, circuit_labels: true });
  assert.equal(r.captions, 2);
  assert.ok(r.tiles[0].startsWith("Vorlauf"), r.tiles[0]);
  assert.ok(r.tiles[1].startsWith("Rücklauf"), r.tiles[1]);
});

test("show_drain_pan false: the circle keeps only the defrost half", async () => {
  const r = await render({ ...noError }, { ...config, show_drain_pan: false });
  assert.equal(r.outdoorNode, true);
  assert.equal(r.panValue, null);
  assert.equal(r.defrostValue, "0,42");
  assert.equal(r.outdoorLabel, "Abtauen Abtauen heute 2,0 %");
});

test("active error: red circle bottom left with code and start", async () => {
  const r = await render({
    "sensor.boiler_last_error_code": "A11(3221) 20.12.2026 07:32 - now",
    "sensor.thermostat_last_error_code": "A11(3221) 04.12.2026 07:32-04.12.2026 07:43",
  });
  assert.equal(r.errorNode, "A11");
  assert.equal(r.errorLabel, "Störung seit 20.12. 07:32");
});

test("two active errors: the first one, with the count below", async () => {
  const r = await render({
    "sensor.boiler_last_error_code": "--(5135) 20.12.2026 06:10 - now",
    "sensor.thermostat_last_error_code": "A11(3221) 20.12.2026 07:32",
  });
  assert.equal(r.errorNode, "5135");
  assert.equal(r.errorLabel, "Störung 2 Störungen");
});

test("error over: no error circle", async () => {
  const r = await render({ "sensor.thermostat_last_error_code": "A11(3221) 04.12.2026 07:32-04.12.2026 07:43" });
  assert.equal(r.errorNode, null);
});

test("grid is centred: middle column in the card's middle, outer columns equally far", async () => {
  const { centres: c } = await render({});
  assert.ok(Math.abs(c["node.hp"] - c.stage) < 0.5, `hp ${c["node.hp"]} vs card ${c.stage}`);
  const left = c["node.hp"] - c["node.supply"];
  const right = c["node.dhw"] - c["node.hp"];
  assert.ok(Math.abs(left - right) < 0.5, `left ${left} vs right ${right}`);
});

test("English HA profile: English texts and number format", async () => {
  const r = await render(heating, { ...config, circuit_labels: true }, "en");
  for (const text of ["Power", "Outside air", "Hot water", "Floor heating", "Defrost · Pan", "Fault", "Heating"]) {
    assert.ok(r.titles.includes(text), `${text} missing in ${r.titles}`);
  }
  assert.ok(r.tiles[0].startsWith("Flow"), r.tiles[0]);
  assert.equal(r.tileValue, "27.0 °C");
});

test("language in the config wins over the HA profile", async () => {
  const r = await render({}, { ...config, language: "de" }, "en");
  assert.ok(r.titles.includes("Fußbodenheizung"), String(r.titles));
});

test("unknown HA language falls back to English", async () => {
  const r = await render({}, config, "fr");
  assert.ok(r.titles.includes("Floor heating"), String(r.titles));
});

test("regional German with underscore: German texts, German number format", async () => {
  const r = await render(heating, config, "de_AT");
  assert.ok(r.titles.includes("Fußbodenheizung"), String(r.titles));
  assert.equal(r.tileValue, "27,0 °C");
});

const noError = { "sensor.thermostat_last_error_code": "A11(3221) 20.12.2026 07:32-20.12.2026 07:43" };

const defrost = {
  ...pumpOn,
  "sensor.boiler_compressor_activity": "defrost",
  "sensor.boiler_compressor_power_output": ["0", "kW"],
  "sensor.boiler_compressor_current_power": "1200",
  "sensor.boiler_fan_speed": "0",
};

test("defrost: heat pump stays Heizen, ice-blue dots run back to the outside air", async () => {
  const r = await render(defrost);
  assert.equal(r.hpLabel, "Heizen");
  assert.equal(r.air.active, true);
  assert.equal(r.airDots.length, 3);
  for (const dot of r.airDots) assert.deepEqual(dot, { fill: "#7abbe0", keyPoints: "1;0" });
  assert.equal(r.airIcon, "mdi:fan");
});

test("defrost: COP gauge shows the daily figure, captioned Abtauen", async () => {
  const r = await render(defrost);
  assert.equal(r.copValue, "2,47");
  assert.equal(r.copCaption, "Abtauen");
  assert.equal(r.copLabel, "COP Ø Tag 2,47");
});

test("defrost: the floor circuit keeps flowing", async () => {
  const r = await render(defrost);
  assert.equal(r.hc.active, true);
  assert.equal(r.hcReturn.active, true);
});

test("heating: green dots run from the outside air to the heat pump, fan icon", async () => {
  const r = await render({ "sensor.boiler_compressor_activity": "heating" });
  for (const dot of r.airDots) assert.deepEqual(dot, { fill: "#54a05a", keyPoints: "0;1" });
  assert.equal(r.airIcon, "mdi:fan");
  assert.equal(r.copCaption, "jetzt");
});

test("defrosting: defrost half in colour, ice-blue dot to the outdoor unit", async () => {
  const r = await render({ ...defrost, ...noError });
  assert.deepEqual(r.activeHalves, ["defrost"]);
  assert.equal(r.outdoorLink.active, true);
  assert.equal(r.outdoorDots, 1);
  assert.equal(r.defrostValue, "0,42");
  assert.equal(r.outdoorLabel, "Abtauen · Wanne Abtauen läuft");
});

test("defrosting with the pan heater on: both halves in colour", async () => {
  const r = await render({ ...defrost, ...noError, "binary_sensor.boiler_condensate_reservoir_heating_ea0": "on" });
  assert.deepEqual(r.activeHalves, ["defrost", "pan"]);
  assert.equal(r.outdoorLabel, "Abtauen · Wanne Abtauen + Wanne an");
});

test("English: defrost reads Defrost", async () => {
  const r = await render({ ...defrost, ...noError }, config, "en");
  assert.equal(r.outdoorLabel, "Defrost · Pan Defrosting");
  assert.equal(r.copCaption, "Defrost");
});

test("defrost_energy without heat_energy: no share", async () => {
  const { heat_energy, ...entities } = config.entities;
  const r = await render({ "sensor.boiler_compressor_activity": "heating", ...noError }, { ...config, entities });
  assert.equal(r.outdoorLabel, "Abtauen · Wanne Abtauen heute");
});

test("no statistics yet: the defrost half shows a dash", async () => {
  const r = await render({ "sensor.boiler_compressor_activity": "heating", ...noError }, config, "de", {});
  assert.equal(r.defrostValue, "–");
});

test("English: today's defrost energy and share", async () => {
  const r = await render({ "sensor.boiler_compressor_activity": "heating", ...noError }, config, "en");
  assert.equal(r.defrostValue, "0.42");
  assert.equal(r.outdoorLabel, "Defrost · Pan Defrost today 2.0 %");
});

test("active error bottom left, outdoor circle stays", async () => {
  const r = await render(defrost);
  assert.ok(r.errorNode);
  assert.equal(r.outdoorNode, true);
});

test("compressor off, standby draw: thin grid line with travelling dots", async () => {
  const r = await render({
    "binary_sensor.boiler_hp_compressor": "off",
    "sensor.boiler_compressor_activity": "off",
    "sensor.boiler_compressor_current_power": "63",
    "sensor.boiler_compressor_power_output": ["0", "kW"],
  });
  assert.equal(r.supply.active, true);
  assert.equal(r.supply.width, "3px");
  assert.equal(r.supplyDots, 3);
});

test("compressor on: grid line as thick as its share", async () => {
  const r = await render({ "sensor.boiler_compressor_activity": "heating" });
  assert.notEqual(r.supply.width, "3px");
});

const rodOn = {
  "sensor.boiler_compressor_activity": "hot water",
  "sensor.boiler_compressor_current_power": "2345",
  "sensor.boiler_compressor_power_output": ["6.8", "kW"],
  "switch.boiler_el_heater_step_1": "on",
  "sensor.boiler_heizstab_leistung": ["2970", "W"],
};

test("heating rod on: grid shows compressor plus rod", async () => {
  const r = await render(rodOn);
  assert.equal(r.supplyValue, "5,32 kW");
  assert.equal(r.supplyLabel, "Strom inkl. Heizstab 2,97 kW");
});

test("heating rod on: heat pump splits into compressor and rod power, units last", async () => {
  const r = await render(rodOn);
  assert.deepEqual(r.hpHalves, ["2,35 kW", "2,97 kW"]);
  assert.equal(r.hpSecond, "mit Heizstab");
  assert.equal(r.auxNode, false);
});

test("heating rod on: COP right now counts the rod on both sides", async () => {
  const r = await render(rodOn);
  // (6800 + 2970) / (2345 + 2970) = 1.84
  assert.equal(r.copValue, "1,84");
});

test("heating rod off: whole heat pump circle, grid shows the compressor alone", async () => {
  const r = await render({});
  assert.deepEqual(r.hpHalves, []);
  assert.equal(r.hpCentre, "24 %");
  assert.equal(r.hpSecond, null);
  assert.equal(r.supplyValue, "439 W");
  assert.equal(r.supplyLabel, "Strom Netz");
  assert.equal(r.auxNode, false);
});

test("without aux_power: the rod half shows Ein", async () => {
  const { aux_power, ...entities } = config.entities;
  const r = await render({ "switch.boiler_el_heater_step_1": "on" }, { ...config, entities });
  assert.deepEqual(r.hpHalves, ["0,44 kW", "Ein"]);
  assert.equal(r.supplyValue, "439 W");
});

test("English: grid line names the heating rod", async () => {
  const r = await render(rodOn, config, "en");
  assert.equal(r.supplyLabel, "Power incl. heating rod 2.97 kW");
});
