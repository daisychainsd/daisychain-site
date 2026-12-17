/** Welcome email for Unlimited Pass buyers. Pure builder; email.ts does the sending. */
import { SITE, SUPPORT_EMAIL, button, emailShell, esc } from "./emailShell";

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

  const html = emailShell({
    title: "The whole catalog is yours",
    preheader: "Every release, in any format, plus new music a week early.",
    image: { src: `${SITE}/email/unlimited-pass-hero.jpg`, alt: "The whole catalog is yours.", href: `${SITE}/account` },
    body: `<p style="margin: 0 0 16px;">${esc(greeting)}</p>
<p style="margin: 0 0 28px;">${intro}</p>
${button("Open your downloads", `${SITE}/account`)}
<div style="height: 36px; line-height: 36px;">&nbsp;</div>
${perks.map(([title, body]) => `<p style="margin: 0 0 18px; color: #A9B6C3;"><strong style="color: #E8ECF0;">${title}</strong><br>${body}</p>`).join("\n")}
<p style="margin: 32px 0 16px;">${thanks}</p>
<p style="margin: 0;">Player Dave<br>Daisy Chain Recordings</p>`,
    footer: `Receipt: Unlimited Pass, ${total}, one-time payment.`,
  });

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
