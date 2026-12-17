/** Welcome email for Unlimited Pass buyers. Pure builder; email.ts does the sending. */
const SITE = "https://www.daisychainsd.com";
const SUPPORT_EMAIL = "niko@daisychainsd.com";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function buildPassEmail({
  customerName,
  totalCents,
}: {
  customerName?: string;
  totalCents: number;
}) {
  const firstName = customerName?.trim().split(/\s+/)[0];
  const greeting = firstName ? `Hey ${firstName},` : "Hey,";
  const total = `$${(totalCents / 100).toFixed(2)}`;

  const intro =
    "Your Unlimited Pass is live. Every Daisy Chain release is in your account now, and everything we put out from here on is included.";
  const perks = [
    ["Any format", "Choose AIFF, WAV, FLAC or MP3 at the top of your account page."],
    ["New music a week early", "Upcoming releases show up in your account 7 days before they come out."],
    ["Yours for good", "Sign in with the email you used at checkout and download again whenever you want."],
  ];
  const thanks = "Thank you for backing the label and the artists on it. It means a lot.";

  // Flat bgcolors only: Gmail iOS recolors dark emails, and it has to be able to
  // flip text and background together. The headline lives in the PNG for that reason.
  const text = "font-family: Helvetica, Arial, sans-serif; font-size: 16px; line-height: 1.6;";
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>The whole catalog is yours</title></head>
<body style="margin: 0; padding: 0; background-color: #0A0E14;">
<div style="display: none; max-height: 0; overflow: hidden;">Every release, in any format, plus new music a week early.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#0A0E14"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px;">
<tr><td><a href="${SITE}/account"><img src="${SITE}/email/unlimited-pass-hero.jpg" width="600" alt="The whole catalog is yours." style="display: block; width: 100%; height: auto; border: 0; color: #FFFFFF; font-family: Helvetica, Arial, sans-serif; font-size: 32px; font-weight: 700;"></a></td></tr>
<tr><td style="padding: 0 6% 40px; ${text} color: #E8ECF0;">
<p style="margin: 0 0 16px;">${esc(greeting)}</p>
<p style="margin: 0 0 28px;">${intro}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#7CB9E8" style="border-radius: 0 24px 24px 24px;"><a href="${SITE}/account" style="display: inline-block; padding: 15px 30px; font-family: Helvetica, Arial, sans-serif; font-size: 16px; font-weight: 700; color: #0A0E14; text-decoration: none;">Open your downloads</a></td></tr></table>
<div style="height: 36px; line-height: 36px;">&nbsp;</div>
${perks.map(([title, body]) => `<p style="margin: 0 0 18px; color: #A9B6C3;"><strong style="color: #E8ECF0;">${title}</strong><br>${body}</p>`).join("\n")}
<p style="margin: 32px 0 16px;">${thanks}</p>
<p style="margin: 0 0 36px;">Player Dave<br>Daisy Chain Recordings</p>
<p style="margin: 0; padding-top: 20px; border-top: 1px solid #253244; font-size: 14px; color: #A9B6C3;">Any issues, ever? Email Niko at <a href="mailto:${SUPPORT_EMAIL}" style="color: #7CB9E8;">${SUPPORT_EMAIL}</a> for support.<br><br>Receipt: Unlimited Pass, ${total}, one-time payment.</p>
</td></tr></table>
</td></tr></table>
</body></html>`;

  const plain = [
    greeting,
    intro,
    `Open your downloads: ${SITE}/account`,
    ...perks.map(([title, body]) => `${title}: ${body}`),
    thanks,
    "Player Dave\nDaisy Chain Recordings",
    `Any issues, ever? Email Niko at ${SUPPORT_EMAIL} for support.`,
    `Receipt: Unlimited Pass, ${total}, one-time payment.`,
  ].join("\n\n");

  return { subject: "The whole catalog is yours", html, text: plain };
}
