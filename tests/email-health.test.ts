import { test } from "node:test";
import assert from "node:assert/strict";
import { describeEmailHealth } from "../src/lib/emailHealth";

const now = Date.parse("2026-12-17T20:00:00Z"), ago = (h: number) => new Date(now - h * 3_600_000).toISOString();
const good = { checkedAt: ago(24), sent: 5, problems: [], remindersRanAt: ago(1) };

test("healthy only when the weekly check passed recently and the reminder job is running", () => {
  assert.match(describeEmailHealth(good, now), /5 test emails delivered Dec 16/);
  assert.throws(() => describeEmailHealth(null, now), /Reminder job.*Weekly email check/);
  assert.throws(() => describeEmailHealth({ ...good, remindersRanAt: ago(4) }, now), /Reminder job/);
  assert.throws(() => describeEmailHealth({ ...good, checkedAt: ago(9 * 24) }, now), /Weekly email check/);
  assert.throws(() => describeEmailHealth({ ...good, problems: ["Pass welcome: not delivered (bounced)"] }, now), /bounced/);
});
