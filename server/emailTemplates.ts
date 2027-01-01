import { EVENT_FACTS } from '../src/config/event.js';
import type { RegistrationSummary } from '../src/config/registration.js';
import { indianDate, presentBy, presenterDateOver, type AbstractEvent, type Status } from '../src/data/abstracts.js';

export interface EmailMessage {
  subject: string;
  html: string;
  text: string;
  /** In the provider's own field names. `content` is Base64. With a `content_id`, the HTML shows it as `cid:`. */
  attachments?: { filename: string; content: string; content_type: string; content_id?: string }[];
}

const escape = (value: string) => value.replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

/** Never the typed name: anyone can type any words and any address into the form. */
const GREETING = 'Dear delegate,';

const TEXT = 'font-family:Arial,Helvetica,sans-serif;color:#14231b;font-size:16px;line-height:1.6;';
const MUTED = 'font-family:Arial,Helvetica,sans-serif;color:#4b5d53;font-size:13px;line-height:1.6;';

const paragraph = (value: string) => `<p style="margin:0 0 16px;${TEXT}">${escape(value)}</p>`;
const button = (link: string, label: string) =>
  `<p style="margin:4px 0 18px;"><a href="${escape(link)}" style="display:inline-block;background:#1e5b3f;color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:700;line-height:1;padding:14px 22px;text-decoration:none;">${escape(label)}</a></p>`;

/** The site's heading font. Most email apps drop it, so the fixed headings are pictures. Never a serif font. */
const HEADING = 'font-family:Arima,Arial,Helvetica,sans-serif;';

const TITLE = 'font-weight:700;font-size:26px;line-height:1.25;color:#1e5b3f;';
const MEETING = 'font-weight:700;font-size:17px;line-height:1.6;color:#f0cd74;';

/** Headings drawn in Arima at twice this size (public/images/email/heading-*.png). Redraw the picture when the words change. */
const DRAWN: Record<string, { file: string; width: number; height: number; altSize: number }> = {
  'Finish your registration': { file: 'heading-finish.png', width: 300, height: 40, altSize: 22 },
  'You are registered': { file: 'heading-registered.png', width: 234, height: 40, altSize: 22 },
  'Your sign-in link': { file: 'heading-sign-in.png', width: 208, height: 40, altSize: 22 },
  'Your conference pass': { file: 'heading-pass.png', width: 276, height: 40, altSize: 22 },
  '10th ISPAE Biennial Meeting 2027': { file: 'heading-meeting.png', width: 277, height: 28, altSize: 15 },
};

/** A heading as a picture, or as text when its words vary. With pictures blocked, its words show instead, small enough for one line. */
function heading(site: string, words: string, style: string) {
  const drawn = DRAWN[words];
  return drawn
    ? `<img src="${escape(site)}/images/email/${drawn.file}" alt="${escape(words)}" width="${drawn.width}" height="${drawn.height}" style="display:inline-block;width:${drawn.width}px;max-width:100%;height:auto;border:0;vertical-align:top;${HEADING}${style}font-size:${drawn.altSize}px;">`
    : escape(words);
}

/** The label and value rows of an email. */
const details = (rows: string[][]) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;background:#fffaf0;border:1px solid #e6dcc3;border-left:4px solid #c49a43;">${rows.map(([label, value]) =>
  `<tr><td style="padding:9px 14px;border-bottom:1px solid #e6dcc3;"><span style="${MUTED}color:#7a1f1a;">${escape(label)}</span><br><strong style="${TEXT}word-break:break-word;">${escape(value)}</strong></td></tr>`).join('')}</table>`;

/** The shared design. `body` is trusted HTML: escape every value that goes into it. */
function layout(site: string, title: string, preview: string, body: string, note: string) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escape(title)}</title>
<!--[if !mso]><!-->
<style>@font-face{font-family:Arima;src:url('${escape(site)}/fonts/arima.woff2') format('woff2');font-weight:500 700;}</style>
<!--<![endif]-->
<!--[if mso]><style>h1,strong,img{font-family:Arial,sans-serif !important;}</style><![endif]-->
</head>
<body style="margin:0;padding:0;background:#fdf6e6;">
<div style="display:none;max-height:0;overflow:hidden;">${escape(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fdf6e6;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;">
<tr><td style="padding:0;background:#fdf0d0;border-bottom:4px solid #c49a43;">
<img src="${escape(site)}/images/email/header.jpg" alt="ISPAE 2027, 10th Biennial Meeting, Keralam" width="600" style="display:block;width:100%;height:auto;border:0;${HEADING}font-size:22px;line-height:2;text-align:center;color:#7a1f1a;">
</td></tr>
<tr><td style="padding:28px 28px 12px;">
<h1 style="margin:0 0 16px;${HEADING}${TITLE}">${heading(site, title, TITLE)}</h1>
${body}
</td></tr>
<tr><td style="padding:16px 28px 12px;border-top:1px solid #e6dcc3;">
<p style="margin:0;${MUTED}">${escape(note)}</p>
</td></tr>
<tr><td style="padding:0;">
<img src="${escape(site)}/images/email/footer.jpg" alt="" width="600" style="display:block;width:100%;height:auto;border:0;">
</td></tr>
<tr><td align="center" style="padding:18px 24px 20px;background:#1e5b3f;">
<p style="margin:0;${MUTED}color:#fff3d6;"><strong style="${HEADING}${MEETING}">${heading(site, '10th ISPAE Biennial Meeting 2027', MEETING)}</strong><br>${escape(EVENT_FACTS.meetingDates)}, ${escape(EVENT_FACTS.venueShort)}<br>Hosted by ${escape(EVENT_FACTS.hosts)}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

/** To someone who entered their details and did not pay. DRAFT wording, for the Organising Committee to approve or change. */
export function finishRegistration(registration: Pick<RegistrationSummary, 'referenceCode' | 'category'>, site: string, canReply: boolean): EmailMessage {
  const { referenceCode, category } = registration;
  const title = 'Finish your registration';
  const unpaid = 'You started to register for the 10th ISPAE Biennial Meeting 2027, but we have not received your payment. You are not registered yet.';
  const how = 'To finish, open the registration page, choose Check registration, and enter this email address and your reference. Then pay online.';
  const keep = 'Keep your reference private. The fee is the one in force on the day you pay.';
  const link = site + '/register#registration-form';
  const note = 'If you have just paid, you will get a separate email with your receipt. ' + (canReply
    ? 'If you did not start this, or need help, reply to this email.'
    : 'If you did not start this, you can ignore this email.');
  const rows = [
    ['Your reference', referenceCode],
    ['Category', category],
    ['Dates', EVENT_FACTS.meetingDates],
    ['Venue', EVENT_FACTS.venueFull],
  ];
  const body = `${paragraph(GREETING)}${paragraph(unpaid)}
${details(rows)}
${paragraph(how)}${paragraph(keep)}
${button(link, 'Finish your registration')}`;
  return {
    subject: 'Finish your ISPAE 2027 registration',
    html: layout(site, title, 'You are not registered yet. Pay to complete your registration.', body, note),
    text: [
      GREETING, unpaid, rows.map(([label, value]) => `${label}: ${value}`).join('\n'), how, keep,
      `Finish your registration: ${link}`, note,
    ].join('\n\n') + '\n',
  };
}

export interface ReceiptDetails {
  referenceCode: string;
  category: string;
  paymentId: string;
  currency: string;
  amountMinor: number;
  capturedAt: Date;
}

/** To someone whose payment is confirmed. The same payment always gives the same email: a retry must match the first try, so a release that changes the words or the shared design can have a waiting retry refused. DRAFT wording, for the Organising Committee to approve or change. */
export function paymentReceipt(payment: ReceiptDetails, site: string): EmailMessage {
  const amount = `${payment.currency} ${(payment.amountMinor / 100).toFixed(2)}`;
  const recorded = `${new Date(payment.capturedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`;
  const registered = 'You are registered for the 10th ISPAE Biennial Meeting 2027. Your payment is confirmed.';
  const received = `KAPE received your registration payment of ${amount}.`;
  const keep = 'Keep this reference private. To see or print your receipt, open the registration page, choose Check registration, and enter this email address and your reference.';
  const link = site + '/register#registration-form';
  const rows = [
    ['Amount paid', amount],
    ['Category', payment.category],
    ['Payment recorded', recorded],
    ['Registration reference', payment.referenceCode],
    ['Payment ID', payment.paymentId],
    ['Dates', EVENT_FACTS.meetingDates],
    ['Venue', EVENT_FACTS.venueFull],
  ];
  return {
    subject: 'You are registered for ISPAE 2027: payment receipt',
    html: layout(site, 'You are registered', received, `${paragraph(GREETING)}${paragraph(registered)}${paragraph(received)}
${details(rows)}
${button(link, 'View your receipt')}`, keep),
    text: [
      'ISPAE 2027 · 15–17 October · Kovalam',
      '',
      registered,
      '',
      received,
      `Category: ${payment.category}`,
      `Payment recorded: ${recorded}`,
      `Registration reference: ${payment.referenceCode}`,
      `Payment ID: ${payment.paymentId}`,
      `Dates: ${EVENT_FACTS.meetingDates}`,
      `Venue: ${EVENT_FACTS.venueFull}`,
      '',
      keep,
      link,
    ].join('\n'),
  };
}

/** Beside the button of someone registered, so that it does not look like a step they still have to take. */
const ALREADY = "You are already registered. You don't need to do anything else. ";

const QR = `<p align="center" style="margin:0 0 18px;text-align:center;"><img src="cid:conference-pass" alt="Your QR. If you cannot see it, open the attached picture." width="240" height="240" style="display:inline-block;width:240px;height:240px;border:0;background:#ffffff;${TEXT}"></p>`;
/** Once for the picture in the text and once as a file, because some email apps show no inline picture. */
function qrFiles(qr: Buffer) {
  const picture = { filename: 'ISPAE-2027-pass-QR.png', content: qr.toString('base64'), content_type: 'image/png' };
  return [{ ...picture, content_id: 'conference-pass' }, picture];
}

/**
 * To someone who is registered: their QR pass. Never the reference, which opens their private record, so that it is not
 * beside the QR. The same pass always gives
 * the same email: a retry must match the first try. DRAFT wording, for the Organising Committee to approve or change.
 */
export function passEmail(pass: { qr: Buffer; category: string; dates: string }, site: string, canReply: boolean): EmailMessage {
  const title = 'Your conference pass';
  const intro = 'This is your pass for the 10th ISPAE Biennial Meeting 2027. Show this QR at the conference, on your phone or on paper.';
  const keep = 'The QR is also attached to this email as a picture. It is for you only, so do not forward it.';
  const again = ALREADY + 'To see or print your pass again, press View my pass, and enter this email address and your registration reference.';
  const link = site + '/register#registration-form';
  const note = canReply ? 'If this email is not meant for you, reply to tell us.' : 'If this email is not meant for you, you can ignore it.';
  const rows = [['Category', pass.category], ['Dates', pass.dates], ['Venue', EVENT_FACTS.venueFull]];
  return {
    subject: 'Your ISPAE 2027 conference pass',
    html: layout(site, title, 'Show this QR at the conference.', `${paragraph(GREETING)}${paragraph(intro)}
${QR}
${details(rows)}
${paragraph(keep)}${paragraph(again)}
${button(link, 'View my pass')}`, note),
    text: [
      GREETING, intro, 'Your QR is the picture attached to this email. It is for you only, so do not forward it.',
      rows.map(([label, value]) => `${label}: ${value}`).join('\n'), again, `View my pass: ${link}`, note,
    ].join('\n\n') + '\n',
    attachments: qrFiles(pass.qr),
  };
}

/**
 * Only when the organisers ask for it, to someone registered who has had no pass email: the confirmation, the reference and
 * the QR in one. No amount, because people the organisers added have no online payment, and it is not a receipt. The
 * reference is well away from the QR, and not in the subject or the picture. DRAFT wording, for the Organising Committee.
 */
export function registeredEmail(person: { qr: Buffer; category: string; dates: string; referenceCode: string; added: boolean }, site: string, canReply: boolean): EmailMessage {
  const title = 'You are registered';
  const intro = 'You are registered for the 10th ISPAE Biennial Meeting 2027.';
  const keep = 'Keep your reference private. It opens your registration.' + (person.added ? ' If you were given another reference before, it no longer works. Use this one.' : '');
  const how = ALREADY + 'To see or print your pass again, press View my pass, and enter this email address and your reference.';
  const link = site + '/register#registration-form';
  const show = 'Show this QR at the conference, on your phone or on paper. Do not show your reference.';
  const own = 'The QR is also attached to this email as a picture. It is for you only, so do not forward this email.';
  const note = canReply ? 'If this email is not meant for you, or a detail is wrong, reply to tell us.' : 'If this email is not meant for you, you can ignore it.';
  const rows = [['Registration reference', person.referenceCode], ['Category', person.category], ['Dates', person.dates], ['Venue', EVENT_FACTS.venueFull]];
  return {
    subject: 'You are registered for ISPAE 2027: your conference pass',
    html: layout(site, title, 'Your registration details and your conference pass.', `${paragraph(GREETING)}${paragraph(intro)}
${details(rows)}
${paragraph(keep)}${paragraph(how)}
${button(link, 'View my pass')}
<h2 style="margin:10px 0 14px;padding-top:22px;border-top:1px solid #e6dcc3;${HEADING}${TITLE}">${heading(site, 'Your conference pass', TITLE)}</h2>
${paragraph(show)}
${QR}
${paragraph(own)}`, note),
    text: [
      GREETING, intro, rows.map(([label, value]) => `${label}: ${value}`).join('\n'), keep, how, `View my pass: ${link}`,
      'Your conference pass', 'Your QR is the picture attached to this email. Show it at the conference, on your phone or on paper. Do not show your reference.',
      'The QR is for you only, so do not forward this email.', note,
    ].join('\n\n') + '\n',
    attachments: qrFiles(person.qr),
  };
}

/** The name that scripts/email.ts still uses for its preview and test. */
export { finishRegistration as registrationReceived };

export type AbstractEmailKind = 'abstract_author' | 'abstract_reminder' | 'abstract_faculty' | 'abstract_coordinator' | 'account_invited' | 'account_enrolled';

/** All that an abstract email is made from. No title, text, names, remarks or codes can reach it. */
export interface AbstractNews {
  kind: AbstractEmailKind;
  /** The abstract number. Null, like the next two, for an email about a faculty account. */
  number: number | null;
  event: AbstractEvent | null;
  /** The status that the event led to. */
  status: Status | null;
  /** The presenter's payment was made by the deadline. */
  paid?: boolean;
  paidLate?: boolean;
  /** An abstract names a presenter, whose registration may not be paid. */
  linked?: boolean;
  /** A later date for this presenter. Null or missing: the date for everyone. */
  presentBy?: Date | string | null;
}

/** What the presenter of an accepted abstract still has to do. No amount: the fee after 31 July is not decided. */
function presenterLines({ paid, paidLate, linked, presentBy: later }: AbstractNews): string[] {
  if (paid) return ['The presenter is registered and the payment is confirmed. Nothing more is needed.'];
  const extended = later ? new Date(later).toISOString() : null;
  const date = indianDate(presentBy(extended));
  if (paidLate) return [`The presenter paid after the ${date} deadline. Please write to the conference secretariat for review.`];
  if (presenterDateOver(extended)) return [`The presenter had to be registered and paid by ${date}. That date has passed, so please write to the conference secretariat.`];
  if (linked) return [`The presenter’s registration is not paid, so they are not registered yet. The payment must be confirmed by ${date}.`, 'If someone else will present, change the presenter on the Abstracts page.'];
  return [
    `To present it, the presenting author must be registered and paid by ${date}. The presenter can be you or a co-author.`,
    'On the Abstracts page, check your submission status. Confirm your own registration or create a private link for your co-author to confirm theirs. This works once the presenter’s payment is confirmed.',
  ];
}

/** DRAFT wording, for the organisers to approve or change. */
function abstractWording(news: AbstractNews): { title: string; lines: string[] } {
  const { kind, number, event, status } = news;
  const it = `Abstract #${number}`;
  if (kind === 'abstract_reminder' && news.paidLate) return { title: `${it}: the presenter paid after the deadline`, lines: ['Your abstract has been accepted.', ...presenterLines(news)] };
  if (kind === 'abstract_reminder' && news.linked) return { title: `${it}: the presenter’s payment is not confirmed`, lines: ['Your abstract has been accepted.', ...presenterLines(news)] };
  if (kind === 'abstract_reminder') return { title: `${it} still needs a registered presenter`, lines: ['Your abstract has been accepted, but we do not have a paid registration for its presenter yet.', ...presenterLines(news)] };
  if (kind === 'account_invited') return { title: 'You are invited to review abstracts', lines: ['A conference coordinator has invited you to review abstracts. They will give you a one-time invitation code themselves. It is not in this email.', 'Please use the code yourself and do not pass it on. Whoever uses it signs in under your name.'] };
  if (kind === 'account_enrolled') return { title: 'Your reviewer sign-in is ready', lines: ['A passkey has been set up for your reviewer account. Decisions made with it are recorded under your name.', 'If you did not do this yourself, tell the conference secretariat at once.'] };
  if (kind === 'abstract_coordinator') {
    if (event === 'submitted') return { title: `${it} is waiting for a reviewer`, lines: ['A new abstract has been submitted. Please assign it to a faculty member.'] };
    if (event === 'restored') return { title: `${it} is waiting for a reviewer`, lines: ['A withdrawn abstract has been restored. Please assign it to a faculty member.'] };
    return {
      title: `${it} needs a new reviewer`,
      lines: [event === 'handed back'
        ? 'The faculty member cannot review this abstract and has handed it back. Please assign it to someone else.'
        : 'The author has sent a revision, but the earlier reviewer is no longer active. Please assign it to someone else.'],
    };
  }
  if (kind === 'abstract_faculty') {
    if (event === 'resubmitted') return { title: `${it} has been revised`, lines: ['The author has sent a revision of an abstract that you returned. Please review it again.'] };
    if (event === 'reopened') return { title: `${it} has been reopened`, lines: ['A coordinator has reopened your decision on this abstract. Please review it again.'] };
    return { title: `${it} is waiting for your review`, lines: ['An abstract has been assigned to you. Please read it and record your decision on the conference website.', 'If you cannot review it, for example because of a conflict of interest, choose “Cannot review” there.'] };
  }
  if (event === 'submitted') return { title: 'We have received your abstract', lines: [`Thank you. Your abstract has the number #${number}. We will email you when there is a decision.`] };
  if (event === 'resubmitted') return { title: 'We have received your revision', lines: [`Thank you. We have your revision of abstract #${number}. We will email you when there is a decision.`] };
  if (event === 'withdrawn') return { title: `${it} has been withdrawn`, lines: ['The conference has withdrawn your abstract. It is no longer under review and will not be presented at the meeting.', 'If you did not expect this, please write to the conference secretariat.'] };
  if (status === 'Returned') return { title: `${it} needs changes`, lines: ['The reviewer has returned your abstract with remarks. Read them on the conference website and send your revision there.'] };
  if (status === 'Rejected') return { title: `Decision on abstract #${number}`, lines: ['The review of your abstract is complete. It was not selected for presentation at the meeting.', 'The reviewer’s remarks are on the conference website. Thank you for sending your work.'] };
  return {
    title: `${it} has been accepted`,
    lines: [`Your abstract has been accepted for ${status === 'Accepted (oral)' ? 'oral' : 'e-poster'} presentation. Any remarks from the reviewer are on the conference website.`, ...presenterLines(news)],
  };
}

const SIGN_IN = 'On the Abstracts page, choose Reviewer sign-in and use your passkey.';

/** `site` holds the pictures. `origin` is where this person uses the portal: a passkey works on one address only. */
export function abstractEmail(news: AbstractNews, site: string, origin: string, canReply: boolean): EmailMessage {
  const { title, lines } = abstractWording(news);
  const author = ['Dear author,', 'On the Abstracts page, choose Check status and enter your private tracking code. For your safety, the code is not in this email.', 'Open the Abstracts page'];
  const [greeting, how, label] = {
    abstract_author: author,
    abstract_reminder: author,
    abstract_faculty: ['Dear faculty member,', `${SIGN_IN} If you have not set one up yet, choose Use invitation and enter the code from your coordinator.`, 'Open the Abstracts page'],
    abstract_coordinator: ['Dear coordinator,', SIGN_IN, 'Open the Abstracts page'],
    account_invited: ['Dear faculty member,', 'Once you have the code, open the Abstracts page, choose Reviewer sign-in, then Use invitation.', 'Open the Abstracts page'],
    account_enrolled: ['Dear faculty member,', SIGN_IN, 'Open the Abstracts page'],
  }[news.kind];
  const link = origin + '/abstracts';
  const note = canReply ? 'If this email is not meant for you, reply to tell us.' : 'If this email is not meant for you, you can ignore it.';
  const paragraphs = [greeting, ...lines, how];
  return {
    subject: 'ISPAE 2027: ' + title,
    html: layout(site, title, lines[0], paragraphs.map(paragraph).join('') + '\n' + button(link, label), note),
    text: [...paragraphs, `${label}: ${link}`, note].join('\n\n') + '\n',
  };
}

/** DRAFT wording, for the organisers to approve or change. Says nothing about the registration: anyone can ask for a link. */
export function signInLink(link: string, site: string, canReply: boolean): EmailMessage {
  const title = 'Your sign-in link';
  const lines = [
    GREETING,
    'Use this link to open My Conference on the ISPAE 2027 website. There you can see your registration, payment and abstract status.',
    'The link works once, for 15 minutes. On the page that opens, press Sign in.',
    'Do not forward this email. Whoever uses the link sees your details.',
  ];
  const label = 'Open My Conference';
  const note = canReply
    ? 'If you did not ask for this link, you can ignore this email. Nobody can sign in without it. If it keeps happening, reply to tell us.'
    : 'If you did not ask for this link, you can ignore this email. Nobody can sign in without it.';
  return {
    subject: 'ISPAE 2027: your sign-in link',
    html: layout(site, title, 'It works once, for 15 minutes.', lines.map(paragraph).join('') + '\n' + button(link, label), note),
    text: [...lines, `${label}: ${link}`, note].join('\n\n') + '\n',
  };
}
