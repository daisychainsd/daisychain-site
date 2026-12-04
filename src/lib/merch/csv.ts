import { orderLabel, type MerchOrder } from "./types";

// Quote every field, preserve Unicode, and neutralize spreadsheet formulas.
function cell(value: unknown): string {
  let text = String(value ?? "");
  if ((!/^\+?[0-9 ()-]+$/.test(text) && /^[\s]*[=+@-]/.test(text)) || /^[\t\r\n]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

// ponytail: weights are web-researched estimates matched on title keywords, not scale readings.
// Replace with real numbers once something is weighed; move to a per-product field if the catalog outgrows this list.
const ITEM_OZ: [RegExp, number][] = [
  [/hoodie/i, 20], [/vinyl/i, 14], [/\bcd\b/i, 5], [/\btee\b|shirt/i, 6],
  [/beanie|\bhat\b/i, 3], [/mini daisy chain/i, 1], [/daisy chain 2\.0/i, 2],
];
const PACKAGING_OZ = 2;

// Blank when any item is unrecognized, so a guess never hides a missing weight.
export function shipWeightOz(items: MerchOrder["items"]): number | "" {
  let total = PACKAGING_OZ;
  for (const item of items) {
    const oz = ITEM_OZ.find(([pattern]) => pattern.test(item.title))?.[1];
    if (!oz) return "";
    total += oz * item.quantity;
  }
  return total;
}

export function pirateShipCsv(orders: MerchOrder[]): string {
  const headers = ["Order Number", "Name", "Email", "Phone", "Address Line 1", "Address Line 2",
    "City", "State", "Zip", "Country", "Items", "Order Total", "Currency", "Weight (oz)"];
  const rows = orders.map((order) => {
    const a = order.shipping_address;
    return [orderLabel(order), order.customer_name, order.email, order.phone,
      a.line1, a.line2, a.city, a.state, a.postal_code, a.country,
      order.items.map((i) => `${i.quantity} x ${i.title}${i.variant_title === "Default Title" ? "" : ` / ${i.variant_title}`}${i.sku ? ` [${i.sku}]` : ""}`).join("; "),
      (order.total_cents / 100).toFixed(2), order.currency.toUpperCase(), shipWeightOz(order.items)];
  });
  // One row per shipment, including multi-item orders.
  return "\uFEFF" + [headers, ...rows].map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

export function canExport(order: MerchOrder): boolean {
  const a = order.shipping_address;
  return order.livemode && ["paid", "partially_refunded"].includes(order.payment_status) &&
    ["new", "exported"].includes(order.fulfillment_status) && !order.inventory_issue && !order.source_data?.review_needed &&
    !!(order.customer_name && a.line1 && a.city && a.postal_code && a.country &&
      (a.country !== "US" || a.state));
}
