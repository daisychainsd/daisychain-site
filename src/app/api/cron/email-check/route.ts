import { NextRequest, NextResponse } from "next/server";
import { runEmailCheck } from "@/lib/emailHealth";
import { sendOpsHealthAlert } from "@/lib/email";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Weekly (Mondays, before the daily health check). See src/lib/emailHealth.ts. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await runEmailCheck().catch((e) => ({ sent: 0, problems: [e instanceof Error ? e.message : String(e)] }));
  if (result.problems.length) await sendOpsHealthAlert([{ name: "Automatic emails", detail: result.problems.join("; ") }]);
  return NextResponse.json(result, { status: result.problems.length ? 500 : 200 });
}
