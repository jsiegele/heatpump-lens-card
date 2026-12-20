import assert from "node:assert/strict";
import { test } from "node:test";
import { stringsFor } from "../src/i18n.ts";

test("German for de and its regional variants", () => {
  for (const language of ["de", "de-AT", "de-CH", "DE"]) {
    assert.equal(stringsFor(language).fault, "Störung", language);
  }
});

test("English for en", () => {
  assert.equal(stringsFor("en").fault, "Fault");
});

test("English for unknown or missing languages", () => {
  for (const language of ["fr", "xx", "", undefined]) {
    assert.equal(stringsFor(language).fault, "Fault", String(language));
  }
});

test("both languages have every text", () => {
  const en = stringsFor("en");
  const de = stringsFor("de");
  assert.deepEqual(Object.keys(de).sort(), Object.keys(en).sort());
  assert.deepEqual(Object.keys(de.modes).sort(), Object.keys(en.modes).sort());
});
