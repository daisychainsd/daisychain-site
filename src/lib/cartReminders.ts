import type { CartItem } from "@/components/CartProvider";
import type { CatalogProduct } from "@/lib/merch/types";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCatalog } from "@/lib/merch/catalog";
import { client as sanity } from "@/sanity/client";
import { buildCartReminderEmail, buildPassReminderEmail, type CartEmailItem } from "./dropEmails";
import { sendMarketingEmail } from "./email";
import { SITE } from "./emailShell";

const HOUR = 3_600_000;
const TRACK_PRICE_CENTS = 200; // same fixed price as /api/checkout
const BEEHIIV_PUB_ID = "pub_c63c3433-d698-4e9b-b9cc-de4a2af0b2ed";

interface SavedCart {
  user_id: string;
  kind: "cart" | "pass";
  items: CartItem[];
  updated_at: string;
  reminded_4h_at: string | null;
  reminded_48h_at: string | null;
  profiles: { email: string; has_unlimited_pass: boolean; marketing_opt_out_at: string | null; unsubscribe_token: string };
}

export interface CartRelease {
  slug: string;
  title: string;
  artist: string;
  price: number | null;
  coverUrl: string | null;
  tracks: { _key: string; title: string }[] | null;
}

/** 4h first, 48h second, then nothing. Past 72h it's dropped even if a run was missed. */
export function dueStage(
  cart: Pick<SavedCart, "updated_at" | "reminded_4h_at" | "reminded_48h_at">,
  now = Date.now(),
): "4h" | "48h" | null {
  const age = now - Date.parse(cart.updated_at);
  if (age >= 4 * HOUR && age < 48 * HOUR) return cart.reminded_4h_at ? null : "4h";
  if (age >= 48 * HOUR && age < 72 * HOUR) return cart.reminded_4h_at && !cart.reminded_48h_at ? "48h" : null;
  return null;
}

/** Originals run to several MB. Supabase resizes its own uploads; other hosts pass through. */
const emailPhoto = (url: string) =>
  url.includes("/storage/v1/object/public/")
    ? `${url.replace("/object/public/", "/render/image/public/")}?width=640&resize=contain&quality=75`
    : url;

/** Reprice from the live catalog, leaving out anything sold out, removed or already owned. */
export function emailItems(
  cart: CartItem[],
  products: CatalogProduct[],
  releases: CartRelease[],
  owned: { release_slug: string; track_key: string | null }[],
  hasPass: boolean,
): CartEmailItem[] {
  return cart.flatMap((i): CartEmailItem[] => {
    if (i.type === "digital") {
      const r = releases.find((x) => x.slug === i.slug);
      const hasIt = owned.some((o) => o.release_slug === i.slug && (!o.track_key || o.track_key === i.trackKey));
      if (!r?.coverUrl || hasPass || hasIt) return [];
      const track = i.trackKey ? r.tracks?.find((t) => t._key === i.trackKey) : null;
      const priceCents = i.trackKey ? TRACK_PRICE_CENTS : Math.round((r.price ?? 0) * 100);
      if ((i.trackKey && !track) || priceCents <= 0) return [];
      return [{ title: track?.title ?? r.title, detail: `${r.artist}, digital download`, imageUrl: `${r.coverUrl}?w=1200&h=1200&fit=crop&fm=jpg&q=80`, priceCents, quantity: 1 }];
    }
    const p = products.find((x) => x.active && x.merch_variants.some((v) => v.id === i.variantId && v.active));
    const v = p?.merch_variants.find((x) => x.id === i.variantId);
    if (!p?.images[0] || !v || v.stock < 1) return [];
    return [{
      title: p.title,
      detail: v.title === "Default Title" ? "" : v.title,
      imageUrl: emailPhoto(p.images[0].url),
      priceCents: v.price_cents,
      quantity: Math.min(i.quantity, v.stock),
    }];
  });
}

/** Someone who left Chain Mail shouldn't get marketing from us here either. Throws if unsure. */
async function unsubscribedFromChainMail(email: string) {
  const res = await fetch(
    `https://api.beehiiv.com/v2/publications/${BEEHIIV_PUB_ID}/subscriptions/by_email/${encodeURIComponent(email)}`,
    { headers: { Authorization: `Bearer ${process.env.BEEHIIV_API_KEY}` } },
  );
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(`Beehiiv lookup failed: ${res.status}`);
  return (await res.json()).data?.status === "inactive";
}

export async function sendCartReminders() {
  const postalAddress = process.env.MARKETING_POSTAL_ADDRESS?.trim();
  if (process.env.CART_REMINDERS_LIVE !== "true" || !postalAddress) return { live: false, sent: 0, errors: [] as string[] };

  const db = createAdminClient();
  const now = Date.now();
  const { data, error } = await db.from("saved_carts")
    .select("*, profiles!inner(email, has_unlimited_pass, marketing_opt_out_at, unsubscribe_token)")
    .lt("updated_at", new Date(now - 4 * HOUR).toISOString())
    .gt("updated_at", new Date(now - 72 * HOUR).toISOString())
    .is("profiles.marketing_opt_out_at", null);
  if (error) throw new Error(`Saved carts unavailable: ${error.message}`);
  const due = (data as SavedCart[]).flatMap((cart) => {
    const stage = dueStage(cart, now);
    return stage ? [{ cart, stage }] : [];
  });
  if (!due.length) return { live: true, sent: 0, errors: [] as string[] };

  const slugs = [...new Set(due.flatMap(({ cart }) => cart.items.map((i) => i.slug).filter(Boolean)))];
  const [products, releases] = await Promise.all([
    getCatalog(),
    slugs.length && sanity
      ? sanity.fetch<CartRelease[]>(
          `*[_type == "release" && slug.current in $slugs && hidden != true && status != "upcoming"] {
            "slug": slug.current, title, price, "artist": coalesce(artists[0]->name, displayArtist, artist->name),
            "coverUrl": coverArt.asset->url, tracks[] { _key, title }
          }`, { slugs })
      : [],
  ]);

  let sent = 0;
  const errors: string[] = [];
  for (const { cart, stage } of due) {
    try {
      const { email, has_unlimited_pass, unsubscribe_token } = cart.profiles;
      if (cart.kind === "pass" && has_unlimited_pass) continue;
      const exactEmail = email.replace(/[\\%_]/g, "\\$&");
      const [owned, merch, guest] = await Promise.all([
        db.from("purchases").select("release_slug, track_key, purchased_at").eq("user_id", cart.user_id),
        db.from("merch_orders").select("id").ilike("email", exactEmail).gt("created_at", cart.updated_at).limit(1),
        db.from("guest_purchases").select("id").ilike("email", exactEmail).gt("purchased_at", cart.updated_at).limit(1),
      ]);
      const failed = owned.error ?? merch.error ?? guest.error;
      if (failed) throw new Error(failed.message);
      // Bought anything since? The cart may just not have cleared, so leave them alone.
      const boughtSince = merch.data!.length || guest.data!.length ||
        owned.data!.some((o) => Date.parse(o.purchased_at) > Date.parse(cart.updated_at));
      if (cart.kind === "cart" && boughtSince) continue;
      const items = emailItems(cart.items, products, releases, owned.data!, has_unlimited_pass);
      if ((cart.kind === "cart" && !items.length) || (await unsubscribedFromChainMail(email))) continue;

      // Claim before sending so an overlapping run can't email the same cart twice.
      const column = stage === "4h" ? "reminded_4h_at" : "reminded_48h_at";
      const claim = await db.from("saved_carts").update({ [column]: new Date().toISOString() })
        .eq("user_id", cart.user_id).eq("kind", cart.kind).eq("updated_at", cart.updated_at).is(column, null).select("user_id");
      if (claim.error) throw new Error(claim.error.message);
      if (!claim.data.length) continue;

      const unsubscribeUrl = `${SITE}/api/unsubscribe?t=${unsubscribe_token}`;
      const footer = { unsubscribeUrl, postalAddress };
      try {
        await sendMarketingEmail({
          to: email, unsubscribeUrl,
          idempotencyKey: `${cart.kind}-${stage}-${cart.user_id}-${Date.parse(cart.updated_at)}`,
          ...(cart.kind === "pass"
            ? buildPassReminderEmail(stage, footer)
            : buildCartReminderEmail(items as [CartEmailItem, ...CartEmailItem[]], stage, footer)),
        });
        sent++;
      } catch (err) {
        await db.from("saved_carts").update({ [column]: null }).eq("user_id", cart.user_id).eq("kind", cart.kind).eq("updated_at", cart.updated_at);
        throw err;
      }
    } catch (err) {
      errors.push(`${cart.kind} ${cart.user_id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return { live: true, sent, errors };
}
