import assert from "node:assert/strict";
import { test } from "node:test";
import { type Entities, type Hass, buildModel } from "../src/model.ts";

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
