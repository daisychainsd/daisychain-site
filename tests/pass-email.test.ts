import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPassEmail } from "../src/lib/passEmail";

test("pass email: escapes the buyer name, shows amount paid and support contact", () => {
  const { html, text } = buildPassEmail({ customerName: "<b>Wil</b> Rahn", totalCents: 8150 });
  assert.ok(html.includes("Hey &lt;b&gt;Wil&lt;/b&gt;,") && !html.includes("<b>Wil"));
  for (const part of [html, text]) {
    assert.ok(part.includes("$81.50"));
    assert.ok(part.includes("niko@daisychainsd.com"));
  }
  assert.ok(buildPassEmail({ totalCents: 9900 }).text.startsWith("Hey,\n"));
});
