import test from "node:test";
import assert from "node:assert/strict";
import { oppositeTheme, routeFrom, themeFrom } from "../src/settings.ts";

test("the stored theme overrides the system, but invalid values don't", () => {
  assert.equal(themeFrom("light", true), "light");
  assert.equal(themeFrom("dark", false), "dark");
  assert.equal(themeFrom("unsupported", true), "dark");
  assert.equal(themeFrom(null, false), "light");
  assert.equal(oppositeTheme("dark"), "light");
  assert.equal(oppositeTheme("light"), "dark");
});

test("known hashes pick their page; anything else opens the status page", () => {
  assert.equal(routeFrom("#/dashboard"), "dashboard");
  assert.equal(routeFrom("#/sign-in"), "sign-in");
  for (const value of ["", "#/", "#/missing"]) {
    assert.equal(routeFrom(value), "status");
  }
});
