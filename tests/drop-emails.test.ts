import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMerchEmail, buildPassHolderReleaseEmail, buildPassOfferReleaseEmail } from "../src/lib/dropEmails";

const footer = { unsubscribeUrl: "https://example.com/u?t=1", postalAddress: "1 Test St" };
const release = { title: "A <b>", artist: "X & Y", coverUrl: "https://example.com/a.jpg", releaseDate: "2026-12-25", isOut: false };
const tee = { title: "Tee", handle: "tee", imageUrl: "https://example.com/t.jpg", priceCents: 3500 };

test("drop emails escape CMS text and always carry opt-out, address and support", () => {
  for (const e of [buildPassHolderReleaseEmail(release, footer), buildPassOfferReleaseEmail(release, footer), buildMerchEmail([tee, { ...tee, title: "A <b>" }], footer)]) {
    assert.ok(!e.html.includes("A <b>"));
    for (const part of [e.html, e.text]) for (const s of [footer.unsubscribeUrl, footer.postalAddress, "niko@daisychainsd.com"]) assert.ok(part.includes(s));
  }
});

test("release date shows its own calendar day, and only while the release is early", () => {
  assert.ok(buildPassHolderReleaseEmail(release, footer).text.includes("Friday, December 25"));
  assert.ok(!buildPassOfferReleaseEmail({ ...release, isOut: true }, footer).text.includes("December 25"));
});
