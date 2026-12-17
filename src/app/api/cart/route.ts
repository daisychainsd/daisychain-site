import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanCart, sameCart } from "@/lib/cart";

async function userId() {
  const supabase = await createClient();
  return (await supabase?.auth.getUser())?.data.user?.id;
}

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** The signed-in shopper's saved cart, so a reminder opened on another device still works. */
export async function GET() {
  const id = await userId();
  if (!id) return fail("Not authenticated", 401);
  const { data, error } = await createAdminClient().from("saved_carts").select("items").eq("user_id", id).eq("kind", "cart").maybeSingle();
  if (error) return fail("Cart unavailable", 500);
  return NextResponse.json({ items: data?.items ?? [] }, { headers: { "Cache-Control": "no-store" } });
}

/** Mirror the browser cart. The reminder clock restarts only when the contents change. */
export async function POST(req: NextRequest) {
  const id = await userId();
  if (!id) return fail("Not authenticated", 401);
  const items = cleanCart((await req.json().catch(() => null))?.items);
  if (!items) return fail("Invalid cart", 400);

  const carts = createAdminClient().from("saved_carts");
  if (items.length === 0) {
    const { error } = await carts.delete().eq("user_id", id).eq("kind", "cart");
    return error ? fail("Cart not saved", 500) : NextResponse.json({ ok: true });
  }
  const { data: saved, error: readError } = await carts.select("items").eq("user_id", id).eq("kind", "cart").maybeSingle();
  if (readError) return fail("Cart not saved", 500);
  if (saved && sameCart(saved.items, items)) return NextResponse.json({ ok: true });
  const { error } = await createAdminClient().from("saved_carts").upsert({
    user_id: id, kind: "cart", items, updated_at: new Date().toISOString(), reminded_4h_at: null, reminded_48h_at: null,
  }, { onConflict: "user_id,kind" });
  return error ? fail("Cart not saved", 500) : NextResponse.json({ ok: true });
}
