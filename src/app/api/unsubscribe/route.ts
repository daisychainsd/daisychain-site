import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { uuid } from "@/lib/merch/auth";

const page = (body: string, status = 200) =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Daisy Chain emails</title></head>
<body style="margin:0;background:#0A0E14;color:#E8ECF0;font:18px/1.6 Helvetica,Arial,sans-serif"><main style="max-width:480px;margin:0 auto;padding:80px 24px">${body}</main></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } },
  );

const token = (req: NextRequest) => {
  const t = req.nextUrl.searchParams.get("t") ?? "";
  return uuid.test(t) ? t : null;
};
const BAD = `<h1>That link didn't work</h1><p>Email niko@daisychainsd.com and we'll take you off the list.</p>`;

/** Confirm first: mail scanners open links, so a GET must never unsubscribe anyone. */
export async function GET(req: NextRequest) {
  const t = token(req);
  if (!t) return page(BAD, 400);
  return page(`<h1>Unsubscribe?</h1><p>You'll stop getting music, merch and cart emails from your Daisy Chain account. Receipts and downloads still come through.</p>
<form method="post" action="/api/unsubscribe?t=${t}"><button style="padding:15px 30px;border:0;border-radius:0 24px 24px 24px;background:#7CB9E8;color:#0A0E14;font:700 16px Helvetica,Arial,sans-serif;cursor:pointer">Unsubscribe</button></form>`);
}

/** Handles the button above and one-click unsubscribe from mail apps (RFC 8058). */
export async function POST(req: NextRequest) {
  const t = token(req);
  if (!t) return page(BAD, 400);
  const { data, error } = await createAdminClient().from("profiles")
    .update({ marketing_opt_out_at: new Date().toISOString() }).eq("unsubscribe_token", t).select("id");
  if (error) console.error("Unsubscribe failed:", error);
  if (error || !data?.length) return page(BAD, error ? 500 : 400);
  return page(`<h1>You're unsubscribed</h1><p>No more music, merch or cart emails from your account.</p>`);
}
