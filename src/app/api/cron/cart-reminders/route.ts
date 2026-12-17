import { NextRequest, NextResponse } from "next/server";
import { sendCartReminders } from "@/lib/cartReminders";
import { sendOpsHealthAlert } from "@/lib/email";
import { recordReminderRun } from "@/lib/emailHealth";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Hourly. Sends nothing unless CART_REMINDERS_LIVE=true and MARKETING_POSTAL_ADDRESS is set. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await sendCartReminders().catch((err) => ({ live: true, sent: 0, errors: [String(err?.message ?? err)] }));
  // Heartbeat for the Health panel. If this stops, the panel goes red.
  await recordReminderRun().catch((err) => console.error(err));
  if (result.errors.length) await sendOpsHealthAlert([{ name: "Cart reminders", detail: result.errors.join("; ") }]);
  return NextResponse.json(result, { status: result.errors.length ? 500 : 200 });
}
