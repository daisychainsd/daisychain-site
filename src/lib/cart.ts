import type { CartItem } from "@/components/CartProvider";

const str = (v: unknown, max = 500) => (typeof v === "string" ? v.slice(0, max) : "");

/** Browser carts are untrusted: keep known fields only, with bounded sizes. */
export function cleanCart(input: unknown): CartItem[] | null {
  if (!Array.isArray(input) || input.length > 50) return null;
  const items: CartItem[] = [];
  for (const i of input) {
    const quantity = Number(i?.quantity);
    const price = Number(i?.price);
    if (!str(i?.variantId, 200) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) return null;
    items.push({
      variantId: str(i.variantId, 200),
      productId: str(i.productId, 200),
      handle: str(i.handle, 200),
      title: str(i.title),
      variantTitle: str(i.variantTitle),
      price: Number.isFinite(price) && price >= 0 ? price : 0,
      currency: "USD",
      imageUrl: str(i.imageUrl, 1000),
      quantity,
      type: i.type === "digital" ? "digital" : "physical",
      ...(i.slug ? { slug: str(i.slug, 200) } : {}),
      ...(i.trackKey ? { trackKey: str(i.trackKey, 200) } : {}),
      ...(i.releaseTitle ? { releaseTitle: str(i.releaseTitle) } : {}),
    });
  }
  return items;
}

export const sameCart = (a: CartItem[], b: CartItem[]) => {
  const key = (items: CartItem[]) => items.map((i) => `${i.variantId}\u0000${i.quantity}`).sort().join("\u0001");
  return key(a) === key(b);
};
