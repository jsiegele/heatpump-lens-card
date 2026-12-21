import assert from "node:assert/strict";
import { test } from "node:test";
import { type Entities, type Hass, buildModel, defrostShare, parseActiveError } from "../src/model.ts";

const entities: Entities = {
  power: "sensor.power",
  compressor_on: "binary_sensor.compressor",
  activity: "sensor.activity",
  hc_pump: "binary_sensor.pump",
};

function model(activity: string, pump: string, compressor = "on") {
  const hass: Hass = {
    states: {
      "sensor.power": { state: compressor === "on" ? "400" : "0", attributes: {} },
      "binary_sensor.compressor": { state: compressor, attributes: {} },
      "sensor.activity": { state: activity, attributes: {} },
      "binary_sensor.pump": { state: pump, attributes: {} },
    },
  };
  return buildModel(hass, entities);
}

test("circuit is active while the pump runs and the heat pump heats", () => {
  assert.equal(model("heating", "on").hcActive, true);
});

test("circuit is active while the heat pump cools", () => {
  assert.equal(model("cooling", "on").hcActive, true);
});

// EMS-ESP keeps the heating pump on while the heat pump is off: that is not heating.
test("circuit is off while the heat pump is off, even with the pump running", () => {
  const m = model("off", "on", "off");
  assert.equal(m.hcPump, true);
  assert.equal(m.hcActive, false);
});

test("circuit is off while hot water charges", () => {
  assert.equal(model("hot water", "on").hcActive, false);
});

test("circuit is off with the pump off", () => {
  assert.equal(model("heating", "off").hcActive, false);
});

// During defrost the heat pump takes heat from the floor: water keeps flowing.
test("defrost: own mode, circuit stays active", () => {
  const m = model("defrost", "on");
  assert.equal(m.mode, "defrost");
  assert.equal(m.hcActive, true);
});

test("defrost: no COP right now, the heat output is 0 then", () => {
  const hass: Hass = {
    states: {
      "sensor.power": { state: "1200", attributes: {} },
      "sensor.heat": { state: "0", attributes: {} },
      "binary_sensor.compressor": { state: "on", attributes: {} },
      "sensor.activity": { state: "defrost", attributes: {} },
    },
  };
  const e = { ...entities, heat_output: "sensor.heat" };
  assert.equal(buildModel(hass, e).copNow, undefined);
  hass.states["sensor.activity"] = { state: "heating", attributes: {} };
  assert.equal(buildModel(hass, e).copNow, 0);
});

// Error strings as EMS-ESP writes them (boiler.cpp / thermostat.cpp).
test("heat pump error with an end is over", () => {
  assert.equal(parseActiveError("--(5135) 03.09.2026 12:31 - 03.09.2026 12:32"), undefined);
});

test("thermostat error with an end is over", () => {
  assert.equal(parseActiveError("A11(3221) 04.12.2026 07:32-04.12.2026 07:43"), undefined);
});

test("heat pump error ending in '- now' is active", () => {
  assert.deepEqual(parseActiveError("A11(3221) 04.12.2026 07:32 - now"), { code: "A11", since: "04.12.2026 07:32" });
});

test("thermostat error without an end is active", () => {
  assert.deepEqual(parseActiveError("A11(3221) 04.12.2026 07:32"), { code: "A11", since: "04.12.2026 07:32" });
});

test("display code '--' shows the error number", () => {
  assert.equal(parseActiveError("--(5135) 03.09.2026 12:31 - now")?.code, "5135");
});

test("no clock, unknown or empty: no error", () => {
  for (const state of ["A11(3221) @uptime 10 - 20 min", "A11(3221) 120 min", "unknown", "unavailable", "", undefined]) {
    assert.equal(parseActiveError(state), undefined, String(state));
  }
});

test("model lists only the active errors, in config order", () => {
  const hass: Hass = {
    states: {
      "sensor.power": { state: "0", attributes: {} },
      "sensor.hp_error": { state: "--(5135) 03.09.2026 12:31 - 03.09.2026 12:32", attributes: {} },
      "sensor.rc_error": { state: "A11(3221) 20.12.2026 07:32", attributes: {} },
    },
  };
  const m = buildModel(hass, { power: "sensor.power", error: ["sensor.hp_error", "sensor.rc_error"] });
  assert.deepEqual(m.errors, [{ entity: "sensor.rc_error", code: "A11", since: "20.12.2026 07:32" }]);
});

test("defrost share: defrost energy over the heat supplied today", () => {
  assert.equal(defrostShare(0.42, 21), 0.02);
});

test("defrost share: no share without heat yet or without figures", () => {
  assert.equal(defrostShare(0.42, 0), undefined);
  assert.equal(defrostShare(undefined, 21), undefined);
  assert.equal(defrostShare(0.42, undefined), undefined);
});

test("heating rod: added to the grid power and to both sides of the COP", () => {
  const hass: Hass = {
    states: {
      "sensor.power": { state: "2000", attributes: {} },
      "sensor.heat": { state: "6", attributes: { unit_of_measurement: "kW" } },
      "sensor.rod": { state: "3", attributes: { unit_of_measurement: "kW" } },
      "binary_sensor.compressor": { state: "on", attributes: {} },
      "sensor.activity": { state: "hot water", attributes: {} },
    },
  };
  const m = buildModel(hass, { ...entities, heat_output: "sensor.heat", aux_power: "sensor.rod" });
  assert.equal(m.power, 2000);
  assert.equal(m.auxPower, 3000);
  assert.equal(m.gridPower, 5000);
  assert.equal(m.copNow, 9000 / 5000);
  assert.equal(m.auxOn, true);
  assert.equal(m.environment, 4000);
});

test("no aux_power: grid power is the compressor power", () => {
  const m = model("heating", "on");
  assert.equal(m.auxPower, undefined);
  assert.equal(m.gridPower, 400);
});
