import test from "node:test";
import assert from "node:assert/strict";
import { AREA_CODES, areaCode, canCall, canText } from "./index.js";

test("dataset covers the in-service US geographic codes", () => {
  assert.equal(AREA_CODES.length, 378);
  assert.equal(areaCode("305")?.state, "FL");
  assert.ok(areaCode("305")?.cities.includes("Miami"));
});

test("a new overlay inherits the overlay complex's cities and zones", () => {
  const newer = areaCode("645");
  assert.equal(newer?.state, "FL");
  assert.ok(newer?.overlayComplex.includes("305"));
  assert.ok(newer?.cities.includes("Miami"));
});

test("calls are open inside 9am-8pm Monday-Saturday", () => {
  const answer = canCall("3055550100", new Date("2026-06-02T18:00:00Z")); // Tuesday 2pm in Miami
  assert.equal(answer.open, true);
  assert.equal(answer.endHour, 20);
});

test("calls close on Sunday", () => {
  assert.equal(canCall("3055550100", new Date("2026-06-07T18:00:00Z")).open, false);
});

test("texting closes at 8pm in an early-close state and 9pm otherwise", () => {
  const at = new Date("2026-06-03T00:30:00Z"); // Tuesday 8:30pm Eastern
  assert.equal(canText("8505550100", at).open, false); // Florida
  assert.equal(canText("4045550100", at).open, true); // Georgia
});

test("a split-zone code is not open unless every zone is inside the window", () => {
  const at = new Date("2026-06-03T00:30:00Z"); // 8:30pm Eastern, 7:30pm Central
  const answer = canText("8505550100", at);
  assert.equal(answer.open, false);
  assert.deepEqual(answer.timeZones, ["America/New_York", "America/Chicago"]);
});

test("number and state together use the earlier close", () => {
  const at = new Date("2026-06-03T00:30:00Z");
  assert.equal(canText({ number: "8505550100", state: "GA" }, at).open, false);
});

test("unknown input assumes Eastern and says so", () => {
  const answer = canCall("9995550100", new Date("2026-06-02T18:00:00Z"));
  assert.equal(answer.assumedEastern, true);
  assert.equal(answer.timeZone, "America/New_York");
});
