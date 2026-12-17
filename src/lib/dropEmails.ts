import { SITE, SUPPORT_EMAIL, button, emailShell, esc, headline } from "./emailShell";

/** New-music and new-merch emails for account holders. Pure builders, no sending. */

export interface DropRelease {
  title: string;
  artist: string;
  coverUrl: string;
  /** YYYY-MM-DD */
  releaseDate: string;
  /** false while the release is still inside the pass-holder early window */
  isOut: boolean;
}

export interface DropProduct {
  title: string;
  handle: string;
  imageUrl: string;
  priceCents: number;
}

/** Marketing emails must carry an opt-out link and a postal address (CAN-SPAM). */
export interface MarketingFooter {
  unsubscribeUrl: string;
  postalAddress: string;
}

const P = `<p style="margin: 0 0 28px;">`;

const day = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long", month: "long", day: "numeric", timeZone: "UTC",
  });

const footerHtml = (f: MarketingFooter) =>
  `You're getting this because you have an account at daisychainsd.com. <a href="${esc(f.unsubscribeUrl)}" style="color: #A9B6C3;">Unsubscribe</a><br>Daisy Chain Recordings, ${esc(f.postalAddress)}`;

const plain = (f: MarketingFooter, ...lines: string[]) =>
  [
    ...lines,
    `Any issues, ever? Email Niko at ${SUPPORT_EMAIL} for support.`,
    `You're getting this because you have an account at daisychainsd.com. Unsubscribe: ${f.unsubscribeUrl}`,
    `Daisy Chain Recordings, ${f.postalAddress}`,
  ].join("\n\n");

/** To pass holders: it's already in their account. */
export function buildPassHolderReleaseEmail(r: DropRelease, f: MarketingFooter) {
  const url = `${SITE}/account`;
  const subject = `${r.title} is in your account`;
  const intro = r.isOut
    ? `${r.title} by ${r.artist} is out now, and it's in your account ready to download.`
    : `${r.title} by ${r.artist} comes out ${day(r.releaseDate)}. You have the Unlimited Pass, so it's in your account now.`;
  return {
    subject,
    html: emailShell({
      title: subject,
      preheader: intro,
      image: { src: r.coverUrl, alt: `${r.title} by ${r.artist}`, href: url },
      body: `${headline(r.isOut ? "New music" : "Early access for pass holders", r.title)}
${P}${esc(intro)}</p>
${button("Download it", url)}`,
      footer: footerHtml(f),
    }),
    text: plain(f, intro, `Download it: ${url}`),
  };
}

/** To account holders without the pass: buy it and get this release right away. */
export function buildPassOfferReleaseEmail(r: DropRelease, f: MarketingFooter) {
  const url = `${SITE}/account`;
  const subject = r.isOut ? `New music: ${r.title}` : `Get ${r.title} before it's out`;
  const intro = r.isOut
    ? `${r.title} by ${r.artist} is out now.`
    : `${r.title} by ${r.artist} comes out ${day(r.releaseDate)}. Unlimited Pass holders can download it today.`;
  const offer =
    "Get the pass and it's in your account right away, along with every release in our catalog and everything we put out from here on.";
  const price = "$99, one time. Any music you've already bought with your account comes off the price.";
  return {
    subject,
    html: emailShell({
      title: subject,
      preheader: intro,
      image: { src: r.coverUrl, alt: `${r.title} by ${r.artist}`, href: url },
      body: `${headline(r.isOut ? "New music" : "Hear it early", r.title)}
<p style="margin: 0 0 16px;">${esc(intro)}</p>
${P}${offer}</p>
${button("Get the Unlimited Pass", url)}
<p style="margin: 20px 0 0; color: #A9B6C3;">${price}</p>`,
      footer: footerHtml(f),
    }),
    text: plain(f, intro, offer, price, `Get the Unlimited Pass: ${url}`),
  };
}

/** To every account holder. First product leads; any others are stacked below it. */
export function buildMerchEmail([lead, ...rest]: [DropProduct, ...DropProduct[]], f: MarketingFooter) {
  const link = (p: DropProduct) => `${SITE}/shop/${p.handle}`;
  const price = (p: DropProduct) => `$${(p.priceCents / 100).toFixed(2).replace(/\.00$/, "")}`;
  const subject = rest.length ? "New merch is up" : `New merch: ${lead.title}`;
  const intro = `${price(lead)}, up in the shop now.`;
  return {
    subject,
    html: emailShell({
      title: subject,
      preheader: `${lead.title}. ${intro}`,
      image: { src: lead.imageUrl, alt: lead.title, href: link(lead) },
      body: `${headline("New merch", lead.title)}
${P}${intro}</p>
${button("Shop it", link(lead))}
${rest
  .map(
    (p) => `<a href="${esc(link(p))}" style="color: #E8ECF0; text-decoration: none;"><img src="${esc(p.imageUrl)}" width="528" alt="${esc(p.title)}" style="display: block; width: 100%; height: auto; border: 0; margin: 40px 0 14px;"><strong>${esc(p.title)}</strong><br><span style="color: #A9B6C3;">${price(p)}</span></a>`,
  )
  .join("\n")}`,
      footer: footerHtml(f),
    }),
    text: plain(f, ...[lead, ...rest].map((p) => `${p.title}, ${price(p)}: ${link(p)}`)),
  };
}

export interface CartEmailItem {
  title: string;
  detail: string;
  imageUrl: string;
  priceCents: number;
  quantity: number;
}

/** Cart reminders: the first after 4 hours, the second and last after 48. */
export function buildCartReminderEmail(
  items: [CartEmailItem, ...CartEmailItem[]],
  stage: "4h" | "48h",
  f: MarketingFooter,
) {
  const url = `${SITE}/shop?cart=open`;
  const last = stage === "48h";
  const subject = last ? "Last reminder about your cart" : "You left something in your cart";
  const intro = last
    ? "Your cart is still here if you want it. This is the last email we'll send about it."
    : "We saved your cart, so you can pick up where you left off.";
  const price = (i: CartEmailItem) => `$${((i.priceCents * i.quantity) / 100).toFixed(2)}`;
  const name = (i: CartEmailItem) => `${i.title}${i.quantity > 1 ? ` x${i.quantity}` : ""}`;
  return {
    subject,
    html: emailShell({
      title: subject,
      preheader: intro,
      image: { src: items[0].imageUrl, alt: items[0].title, href: url },
      body: `${headline("Your cart", last ? "Still want it?" : "You left this behind")}
${P}${intro}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 0 0 28px;">
${items
  .map(
    (i) => `<tr><td width="64" style="padding: 10px 16px 10px 0;"><img src="${esc(i.imageUrl)}" width="64" alt="" style="display: block; width: 64px; height: auto; border: 0;"></td><td style="padding: 10px 0; font-size: 16px; line-height: 1.4; color: #E8ECF0;"><strong>${esc(name(i))}</strong>${i.detail ? `<br><span style="color: #A9B6C3;">${esc(i.detail)}</span>` : ""}</td><td align="right" style="padding: 10px 0 10px 12px; font-size: 16px; color: #E8ECF0;">${price(i)}</td></tr>`,
  )
  .join("\n")}
</table>
${button("Back to your cart", url)}`,
      footer: footerHtml(f),
    }),
    text: plain(f, intro, items.map((i) => `${name(i)}${i.detail ? ` (${i.detail})` : ""}, ${price(i)}`).join("\n"), `Back to your cart: ${url}`),
  };
}

/** For someone who started buying the Unlimited Pass and didn't finish. Same 4h / 48h timing. */
export function buildPassReminderEmail(stage: "4h" | "48h", f: MarketingFooter) {
  const url = `${SITE}/account`;
  const last = stage === "48h";
  const subject = last ? "Last reminder about the Unlimited Pass" : "Still want the Unlimited Pass?";
  const intro = last
    ? "The Unlimited Pass is still here if you want it. This is the last email we'll send about it."
    : "You started getting the Unlimited Pass but didn't finish checking out.";
  const offer =
    "It gets you every release in our catalog, everything we put out from here on, and new music a week early. Download it all in any format.";
  const price = "$99, one time. Any music you've already bought with your account comes off the price.";
  return {
    subject,
    html: emailShell({
      title: subject,
      preheader: intro,
      image: { src: `${SITE}/email/catalog-covers.jpg`, alt: "Daisy Chain Recordings cover art", href: url },
      body: `${headline("Daisy Chain Unlimited Pass", last ? "Still want it?" : "The whole catalog, one price")}
<p style="margin: 0 0 16px;">${intro}</p>
${P}${offer}</p>
${button("Get the Unlimited Pass", url)}
<p style="margin: 20px 0 0; color: #A9B6C3;">${price}</p>`,
      footer: footerHtml(f),
    }),
    text: plain(f, intro, offer, price, `Get the Unlimited Pass: ${url}`),
  };
}
