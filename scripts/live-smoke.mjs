import assert from "node:assert/strict";
import { getReceipt, plan, revision } from "../src/chain.js";
import { CONTRACT, SAMPLE_TX, weekdayOnly } from "../src/domain.js";

const regions = ["england-and-wales", "scotland"];
const [boxing, januarySingle, januaryShared, rev, receipt] = await Promise.all([
  plan("2026-12-28", regions, 3),
  plan("2026-01-02", [regions[0]], 4),
  plan("2026-01-02", regions, 4),
  revision(2026),
  getReceipt(SAMPLE_TX),
]);
assert.equal(weekdayOnly("2026-12-28", 3), "2026-12-28");
assert.equal(boxing.date, "2026-12-29");
assert.deepEqual(boxing.skipped[0].holidays.scotland, ["Boxing Day"]);
assert.equal(januarySingle.date, "2026-01-02");
assert.equal(januaryShared.date, "2026-01-05");
assert.ok(rev >= 1n);
assert.ok(receipt.success && receipt.finalized);
assert.equal(receipt.recipient.toLowerCase(), CONTRACT.toLowerCase());
console.log("Verified December substitution, regional January difference, calendar revision and receipt.");
