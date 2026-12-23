import { EVENT_FACTS } from '../src/config/event.js';
import type { RegistrationSummary } from '../src/config/registration.js';

export interface EmailMessage {
  subject: string;
  html: string;
  text: string;
}

const escape = (value: string) => value.replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

/** Never the typed name: anyone can type any words and any address into the form. */
const GREETING = 'Dear delegate,';

const TEXT = 'font-family:Arial,Helvetica,sans-serif;color:#14231b;font-size:16px;line-height:1.6;';
const MUTED = 'font-family:Arial,Helvetica,sans-serif;color:#4b5d53;font-size:13px;line-height:1.6;';

/** The shared design. `body` is trusted HTML: escape every value that goes into it. */
function layout(site: string, title: string, preview: string, body: string, note: string) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escape(title)}</title>
</head>
<body style="margin:0;padding:0;background:#fdf6e6;">
<div style="display:none;max-height:0;overflow:hidden;">${escape(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fdf6e6;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;">
<tr><td style="padding:0;background:#fdf0d0;border-bottom:4px solid #c49a43;">
<img src="${escape(site)}/images/email/header.jpg" alt="ISPAE 2027, 10th Biennial Meeting, Keralam" width="600" style="display:block;width:100%;height:auto;border:0;font-family:Georgia,'Times New Roman',serif;font-size:22px;line-height:2;text-align:center;color:#7a1f1a;">
</td></tr>
<tr><td style="padding:28px 28px 12px;">
<h1 style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-weight:700;font-size:26px;line-height:1.25;color:#1e5b3f;">${escape(title)}</h1>
${body}
</td></tr>
<tr><td style="padding:16px 28px 12px;border-top:1px solid #e6dcc3;">
<p style="margin:0;${MUTED}">${escape(note)}</p>
</td></tr>
<tr><td style="padding:0;">
<img src="${escape(site)}/images/email/footer.jpg" alt="" width="600" style="display:block;width:100%;height:auto;border:0;">
</td></tr>
<tr><td align="center" style="padding:18px 24px 20px;background:#1e5b3f;">
<p style="margin:0;${MUTED}color:#fff3d6;"><strong style="font-family:Georgia,'Times New Roman',serif;font-size:17px;color:#f0cd74;">10th ISPAE Biennial Meeting 2027</strong><br>${escape(EVENT_FACTS.meetingDates)}, ${escape(EVENT_FACTS.venueShort)}<br>Hosted by ${escape(EVENT_FACTS.hosts)}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

/** DRAFT wording, for the Organising Committee to approve or change. */
export function registrationReceived(registration: RegistrationSummary, site: string, canReply: boolean): EmailMessage {
  const { referenceCode, category } = registration;
  const title = 'We have received your registration';
  const thanks = 'Thank you for registering for the 10th ISPAE Biennial Meeting 2027. We have your details.';
  const separate = 'This is not a payment receipt. Payment and confirmation of attendance are separate.';
  const keep = 'Keep your reference private. You need it, with this email address, to check your registration.';
  const link = site + '/register';
  const note = canReply
    ? 'If you did not register, or a detail is wrong, reply to this email.'
    : 'If you did not register, you can ignore this email.';
  const rows = [
    ['Your reference', referenceCode],
    ['Category', category],
    ['Dates', EVENT_FACTS.meetingDates],
    ['Venue', EVENT_FACTS.venueFull],
  ];
  const paragraph = (value: string) => `<p style="margin:0 0 16px;${TEXT}">${escape(value)}</p>`;
  const table = rows.map(([label, value]) =>
    `<tr><td style="padding:9px 14px;border-bottom:1px solid #e6dcc3;"><span style="${MUTED}color:#7a1f1a;">${escape(label)}</span><br><strong style="${TEXT}word-break:break-word;">${escape(value)}</strong></td></tr>`).join('');
  const body = `${paragraph(GREETING)}${paragraph(thanks)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;background:#fffaf0;border:1px solid #e6dcc3;border-left:4px solid #c49a43;">${table}</table>
${paragraph(separate)}${paragraph(keep)}
<p style="margin:4px 0 18px;"><a href="${escape(link)}" style="display:inline-block;background:#1e5b3f;color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:700;line-height:1;padding:14px 22px;text-decoration:none;">Check your registration</a></p>`;
  return {
    subject: 'We have received your ISPAE 2027 registration',
    html: layout(site, title, `Your reference is ${referenceCode}.`, body, note),
    text: [
      GREETING, thanks, rows.map(([label, value]) => `${label}: ${value}`).join('\n'), separate, keep,
      `Check your registration: ${link}`, note,
    ].join('\n\n') + '\n',
  };
}
