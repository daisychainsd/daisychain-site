export const SITE = "https://www.daisychainsd.com";
export const SUPPORT_EMAIL = "niko@daisychainsd.com";

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const FONT = "font-family: Helvetica, Arial, sans-serif;";

export const button = (label: string, href: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#7CB9E8" style="border-radius: 0 24px 24px 24px;"><a href="${esc(href)}" style="display: inline-block; padding: 15px 30px; ${FONT} font-size: 16px; font-weight: 700; color: #0A0E14; text-decoration: none;">${esc(label)}</a></td></tr></table>`;

export const headline = (eyebrow: string, text: string) =>
  `<p style="margin: 34px 0 10px; font-size: 14px; font-weight: 700; color: #7CB9E8;">${esc(eyebrow)}</p>
<h1 style="margin: 0 0 24px; font-family: 'Archivo Black', 'Arial Black', Helvetica, Arial, sans-serif; font-weight: 900; font-size: 46px; line-height: 1; letter-spacing: -1.5px; color: #FFFFFF;">${esc(text)}</h1>`;

/**
 * Shared frame for the dark Daisy Chain emails. `body` and `footer` are trusted
 * HTML: escape anything that came from a user or the CMS before passing it in.
 * Flat bgcolors only: Gmail iOS recolors dark emails and has to be able to flip
 * text and background together.
 */
export function emailShell({
  title,
  preheader,
  image,
  body,
  footer,
}: {
  title: string;
  preheader: string;
  image: { src: string; alt: string; href: string };
  body: string;
  footer: string;
}) {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title>
<style>@import url('https://fonts.googleapis.com/css2?family=Archivo+Black&display=swap');</style></head>
<body style="margin: 0; padding: 0; background-color: #0A0E14;">
<div style="display: none; max-height: 0; overflow: hidden;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#0A0E14"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px;">
<tr><td><a href="${esc(image.href)}"><img src="${esc(image.src)}" width="600" alt="${esc(image.alt)}" style="display: block; width: 100%; height: auto; border: 0; color: #FFFFFF; ${FONT} font-size: 32px; font-weight: 700;"></a></td></tr>
<tr><td style="padding: 0 6% 40px; ${FONT} font-size: 16px; line-height: 1.6; color: #E8ECF0;">
${body}
<p style="margin: 36px 0 0; padding-top: 20px; border-top: 1px solid #253244; font-size: 14px; color: #A9B6C3;">Any issues, ever? Email Niko at <a href="mailto:${SUPPORT_EMAIL}" style="color: #7CB9E8;">${SUPPORT_EMAIL}</a> for support.<br><br>${footer}</p>
</td></tr></table>
</td></tr></table>
</body></html>`;
}
