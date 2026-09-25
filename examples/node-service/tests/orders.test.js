import { test } from "node:test";
import assert from "node:assert/strict";

test("amount validation logic", () => {
  const validate = (amount) => typeof amount === "number" && amount > 0;
  assert.equal(validate(1), true);
  assert.equal(validate(0), false);
  assert.equal(validate(-1), false);
  assert.equal(validate("10"), false);
});
