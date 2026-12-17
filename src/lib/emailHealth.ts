import { client as sanity } from "@/sanity/client";
import { SITE } from "./emailShell";
import { buildCartReminderEmail, buildPassReminderEmail } from "./dropEmails";
import { buildPassEmail } from "./passEmail";
import { getEmailStatus, sendEmailCheck } from "./email";

/**
 * Weekly proof that the automatic emails still work, plus an hourly heartbeat from
 * the reminder job. Stored in Sanity like the catalog audit; read by the /ops Health panel.
 */
const DOC_ID = "emailCheckResult";
const HOUR = 3_600_000;

export interface EmailCheckState {
  checkedAt?: string | null;
  sent?: number | null;
  problems?: string[] | null;
  remindersRanAt?: string | null;
}

async function save(set: EmailCheckState) {
  const project = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || "02wrtovm";
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET || "production";
  const res = await fetch(`https://${project}.api.sanity.io/v2024-01-01/data/mutate/${dataset}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.SANITY_API_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ mutations: [{ createIfNotExists: { _id: DOC_ID, _type: DOC_ID } }, { patch: { id: DOC_ID, set } }] }),
  });
  if (!res.ok) throw new Error(`Could not save email check: ${res.status}`);
}

export const recordReminderRun = () => save({ remindersRanAt: new Date().toISOString() });

/** Throws with the reason when something is wrong; otherwise returns the panel text. */
export function describeEmailHealth(s: EmailCheckState | null, now = Date.now()): string {
  const age = (t?: string | null) => (t ? (now - Date.parse(t)) / HOUR : Infinity);
  const wrong: string[] = [];
  if (age(s?.remindersRanAt) > 3) wrong.push("Reminder job hasn't run in over 3 hours");
  if (age(s?.checkedAt) > 8 * 24) wrong.push("Weekly email check hasn't run in over 8 days");
  wrong.push(...(s?.problems ?? []));
  if (wrong.length) throw new Error(wrong.join("; "));
  const day = new Date(s!.checkedAt!).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Los_Angeles" });
  return `${s!.sent} test emails delivered ${day}; reminder job running`;
}

export async function checkEmailHealth(): Promise<string> {
  if (process.env.CART_REMINDERS_LIVE !== "true" || !process.env.MARKETING_POSTAL_ADDRESS) throw new Error("Reminders are switched off");
  if (!sanity) throw new Error("Sanity not configured");
  return describeEmailHealth(await sanity.fetch<EmailCheckState | null>(
    `*[_id == $id][0]{ checkedAt, sent, problems, remindersRanAt }`, { id: DOC_ID },
    { signal: AbortSignal.timeout(5000), cache: "no-store" },
  ));
}

/** Sends one of every automatic email to Resend's test inbox and confirms each was delivered. */
export async function runEmailCheck() {
  const footer = {
    unsubscribeUrl: `${SITE}/api/unsubscribe?t=00000000-0000-4000-8000-000000000000`,
    postalAddress: process.env.MARKETING_POSTAL_ADDRESS ?? "",
  };
  const item = { title: "Weekly check", detail: "", imageUrl: `${SITE}/email/catalog-covers.jpg`, priceCents: 100, quantity: 1 };
  const emails = {
    "Pass welcome": buildPassEmail({ totalCents: 9900 }),
    "Cart reminder (4h)": buildCartReminderEmail([item], "4h", footer),
    "Cart reminder (48h)": buildCartReminderEmail([item], "48h", footer),
    "Pass reminder (4h)": buildPassReminderEmail("4h", footer),
    "Pass reminder (48h)": buildPassReminderEmail("48h", footer),
  };
  const problems: string[] = [];
  const attempt = async (name: string, fn: () => Promise<string | null>) => {
    const problem = await fn().catch((e) => (e instanceof Error ? e.message : String(e)));
    if (problem) problems.push(`${name}: ${problem}`);
  };

  // One at a time: Resend rate-limits bursts.
  for (const [name, email] of Object.entries(emails)) {
    await attempt(name, async () => {
      const id = await sendEmailCheck(email);
      let status = "";
      for (let i = 0; i < 10; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        status = await getEmailStatus(id);
        if (status === "delivered") return null;
        if (["bounced", "failed", "suppressed", "canceled"].includes(status)) break;
      }
      return `not delivered (${status})`;
    });
  }
  const html = Object.values(emails).map((e) => e.html).join("");
  const assets = new Set([...html.matchAll(/<img src="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&")));
  for (const url of [...assets, footer.unsubscribeUrl]) {
    await attempt(url.replace(SITE, "").split("?")[0], async () => {
      const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
      return res.ok ? null : `HTTP ${res.status}`;
    });
  }

  await save({ checkedAt: new Date().toISOString(), sent: Object.keys(emails).length, problems });
  return { sent: Object.keys(emails).length, problems };
}
