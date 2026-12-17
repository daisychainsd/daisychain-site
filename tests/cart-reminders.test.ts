import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { cleanCart, sameCart } from "../src/lib/cart";
import { dueStage, emailItems, type CartRelease } from "../src/lib/cartReminders";
import { buildCartReminderEmail, buildPassReminderEmail } from "../src/lib/dropEmails";
import type { CatalogProduct } from "../src/lib/merch/types";

const H = 3_600_000, now = Date.parse("2026-12-17T12:00:00Z");
const at = (hours: number) => new Date(now - hours * H).toISOString();
const cart = (hours: number, first = false, second = false) =>
  ({ updated_at: at(hours), reminded_4h_at: first ? at(1) : null, reminded_48h_at: second ? at(1) : null });

test("one reminder at 4h, one at 48h, then nothing", () => {
  assert.equal(dueStage(cart(3.9), now), null);
  assert.equal(dueStage(cart(4), now), "4h");
  assert.equal(dueStage(cart(20, true), now), null);
  assert.equal(dueStage(cart(48, true), now), "48h");
  assert.equal(dueStage(cart(49, true, true), now), null);
  assert.equal(dueStage(cart(50), now), null); // never got the first: don't open with "last reminder"
  assert.equal(dueStage(cart(73, true), now), null);
});

const line = (o: object) => cleanCart([{ variantId: "m", title: "x", price: 1, quantity: 1, ...o }])![0];
const product = { active: true, title: "Tee", images: [{ url: "https://x/t.png" }], merch_variants: [{ id: "m", title: "M", active: true, stock: 1, price_cents: 4000 }] } as unknown as CatalogProduct;
const release: CartRelease = { slug: "glue", title: "GLUE", artist: "PD", price: 5, coverUrl: "https://x/c.jpg", tracks: [{ _key: "k", title: "Glue" }] };

test("items use live price and stock, and skip sold out, removed or owned", () => {
  const album = line({ variantId: "d", type: "digital", slug: "glue" }), track = line({ variantId: "t", type: "digital", slug: "glue", trackKey: "k" });
  const items = emailItems([line({ quantity: 3 }), album, track], [product], [release], [], false);
  assert.deepEqual(items.map((i) => [i.title, i.priceCents, i.quantity]), [["Tee", 4000, 1], ["GLUE", 500, 1], ["Glue", 200, 1]]);
  assert.equal(emailItems([album, track], [], [release], [], true).length, 0);
  assert.equal(emailItems([track], [], [release], [{ release_slug: "glue", track_key: "k" }], false).length, 0);
  assert.equal(emailItems([line({})], [{ ...product, merch_variants: [{ ...product.merch_variants[0], stock: 0 }] }], [], [], false).length, 0);
  assert.equal(emailItems([line({ variantId: "gone" }), track], [product], [], [], false).length, 0);
});

test("cart input is bounded, and only real changes restart the clock", () => {
  assert.equal(cleanCart("x"), null);
  assert.equal(cleanCart(Array(51).fill({ variantId: "m", quantity: 1 })), null);
  assert.equal(cleanCart([{ variantId: "m", quantity: -1 }]), null);
  assert.equal("evil" in line({ evil: 1 }), false);
  const a = line({}), b = line({ variantId: "n" });
  assert.ok(sameCart([a, b], [b, { ...a, price: 9 }]));
  assert.ok(!sameCart([a], [{ ...a, quantity: 2 }]));
});

test("reminder email escapes titles and carries opt-out and address", () => {
  const f = { unsubscribeUrl: "https://x/u?t=1", postalAddress: "1 Test St" };
  for (const stage of ["4h", "48h"] as const) {
    const e = buildCartReminderEmail([{ title: "<b>T", detail: "M", imageUrl: "https://x", priceCents: 4000, quantity: 2 }], stage, f);
    assert.ok(!e.html.includes("<b>T") && e.html.includes("$80.00") && e.html.includes(f.unsubscribeUrl) && e.text.includes(f.postalAddress));
    const pass = buildPassReminderEmail(stage, f);
    assert.ok(pass.html.includes(f.unsubscribeUrl) && pass.text.includes(f.postalAddress));
  }
});

test("migration runs twice and keeps saved carts private", async () => {
  const db = new PGlite();
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create table profiles(id uuid primary key default gen_random_uuid(), email text); insert into profiles(email) values('a'),('b');");
  const sql = readFileSync("scripts/cart-reminders-2026-12-17.sql", "utf8");
  await db.exec(sql); await db.exec(sql);
  assert.equal((await db.query("select distinct unsubscribe_token from profiles")).rows.length, 2);
  const id = (await db.query<{ id: string }>("select id from profiles limit 1")).rows[0].id;
  await db.query("insert into saved_carts(user_id, kind, items) values($1,'cart','[]'),($1,'pass','[]')", [id]);
  await assert.rejects(db.query("insert into saved_carts(user_id, kind, items) values($1,'pass','[]')", [id]), /duplicate key/);
  await db.exec("set role anon");
  await assert.rejects(db.query("select * from saved_carts"), /permission denied/);
  await db.close();
});
