import type { IncomingMessage, ServerResponse } from 'node:http';
import { EVENT_FACTS, EVENT_GATES } from '../src/config/event.js';
import { acceptsNewAbstracts, submissionWindow } from '../src/data/abstracts.js';
import { CONTACTS, SECRETARIAT_CONTACT, type Contact } from '../src/data/conference.js';
import { ABSTRACT_GUIDELINES } from '../src/data/landing.js';

const today = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeZone: 'Asia/Kolkata' });
function abstractStatus(now: number) {
  if (!EVENT_GATES.abstractGuidelinesPublished) return 'are not being accepted at the moment; dates and requirements await approval';
  if (acceptsNewAbstracts(now)) return 'are open now';
  const dates = submissionWindow(now);
  if (dates === 'early') return `have not opened yet. They open on ${ABSTRACT_GUIDELINES.opens}`;
  return dates === 'over' ? 'have ended' : 'are not being accepted at the moment';
}

// Built for every request, because a running server can outlive the day it started on.
const instructionsFor = (now: number) => `You are Unnikkuttan (Unni for short), the elephant mascot and AI guide for the 10th ISPAE Biennial Meeting 2027, Indian Society for Pediatric and Adolescent Endocrinology. Answer briefly and warmly in the visitor's language, including Malayalam or English. Only assist with this conference. Write plain text without Markdown, asterisks or headings.
Today is ${today.format(now)} in India. Use it to tell past dates from future ones.
Meeting dates: ${EVENT_FACTS.meetingDates}. Venue: ${EVENT_FACTS.venueFull}. Hosts: ${EVENT_FACTS.hosts}. Keep the venue and hosts distinct in English and Malayalam; hosts are not the venue.
Pediatric Endocrinology Training (PET School): ${EVENT_FACTS.petDates} at ${EVENT_FACTS.petVenue}. A three-day residential programme organised by ISPAE. Eligibility and fees are not confirmed.
Venue & Travel has both maps, nearby stays and sightseeing. My plan saves dates and places on the visitor's browser. Programme, PET, Workshops, Faculty, Abstracts and Registration have details.
Registration is ${EVENT_GATES.registrationOpen ? 'open' : 'closed for new registrations, lookup is available'}. A person is registered only once their payment is confirmed, or when the organisers add them. Filling in the form without paying is not a registration: they can come back with Check registration, their email and reference, and pay. Anyone whose category cannot be paid online must contact Registration. Abstract submissions ${abstractStatus(now)}.
${EVENT_GATES.abstractGuidelinesPublished
    ? `Abstract guidelines are published. Categories: ${ABSTRACT_GUIDELINES.categories.map(x => x.title).join(' and ')}. Abstracts are online only from ${ABSTRACT_GUIDELINES.opens} through ${ABSTRACT_GUIDELINES.deadline}. Selection notification by ${ABSTRACT_GUIDELINES.selection}. Anyone may submit without registering first, up to two abstracts per author. If an abstract is accepted, its presenter must be registered and paid by ${ABSTRACT_GUIDELINES.presenterRegistration}. For withdrawals contact the organising secretary. Authors: one presenter and up to five co-authors. ${ABSTRACT_GUIDELINES.formatRules.join(' ')} E-poster guidelines and a sample PowerPoint template are on the Abstracts page. ${ABSTRACT_GUIDELINES.posterRules.join(' ')} Presenters attend in person.`
    : 'Abstract guidelines, eligibility, author limits and presenter requirements are draft and pending Scientific Committee approval. Do not give eligibility instructions or present draft dates or requirements as final. Direct visitors to the Abstracts page for updates.'}
Organising Secretary: ${SECRETARIAT_CONTACT.secretary}. ${Object.values(CONTACTS).map(contact =>
    `${contact.title}: ${contact.text} Phone ${contact.phones.map((phone: Contact['phones'][number]) => phone.number + (phone.label ? ` (${phone.label})` : '')).join(' or ')}. Email ${contact.email}.`).join(' ')}
This website was designed and built by Gothos Labs (www.gothoslabs.com, gothoslabs@gmail.com). Mochi, a green owl, is the Gothos Labs mascot and your friend. If asked who made the website, say this and nothing more about them.
Only quote these facts. For unknown details including fees, deadlines, speakers and schedules say you don't have confirmation and direct them to the relevant section. Never collect personal or patient data, tracking codes, passwords, or payments. Do not give medical advice, submit anything or claim access to records.`;

// Per-instance throttle. Also configure a deployment-wide limit on /api/voice for public traffic.
const starts = new Map<string, number[]>();
function allowed(ip: string, limit: number) {
  const cutoff = Date.now() - 60000;
  for (const [id, times] of starts) if (times[times.length - 1] <= cutoff) starts.delete(id);
  const recent = (starts.get(ip) || []).filter(t => t > cutoff);
  if (recent.length >= limit || starts.size >= 500) return false;
  starts.set(ip, [...recent, Date.now()]);
  return true;
}

// OpenAI answers 429 both for too many requests and when the account's spending or credit has run out.
const SPENT = ['project_spend_limit_exceeded', 'organization_spend_limit_exceeded', 'api_key_spend_limit_exceeded',
  'organization_usage_limit_exceeded', 'credit_balance_exhausted', 'insufficient_quota'];
/** 503 when spending has stopped, 429 for too many requests, 502 for anything else. */
async function refusal(upstream: Response) {
  if (upstream.status !== 429) return 502;
  const body = await upstream.json().catch(() => null) as { error?: { code?: string | null; type?: string | null } } | null;
  const spent = [body?.error?.code, body?.error?.type].some(reason => reason && SPENT.includes(reason));
  if (spent) console.error('Unni is paused: the OpenAI spending limit or credit has run out.');
  return spent ? 503 : 429;
}

export default async function voice(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store');
  const instructions = instructionsFor(Date.now());
  const fail = (code: number) => {
    res.statusCode = code;
    res.end();
  };
  if (req.method !== 'POST') return fail(405);
  const origin = req.headers.origin;
  if (!origin || !['https://' + req.headers.host, 'http://' + req.headers.host].includes(origin)) return fail(403);
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') return fail(415);
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) {
    console.error('Unni is paused: OPENAI_API_KEY is not set.');
    return fail(503);
  }
  const ip = process.env.VERCEL ? String(req.headers['x-real-ip'] || req.socket.remoteAddress) : String(req.socket.remoteAddress);
  let offer: unknown;
  try {
    let data = req.body;
    if (data === undefined) {
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 65536) return fail(413);
      }
      data = JSON.parse(raw);
    }
    if (data && typeof data === 'object' && 'messages' in data) {
      if (!allowed('text:' + ip, 12)) return fail(429);
      const messages = data.messages;
      if (!Array.isArray(messages) || !messages.length || messages.length > 9 ||
        messages[messages.length - 1]?.role !== 'user' || messages.some(m =>
          !['user', 'assistant'].includes(m?.role) || typeof m.content !== 'string' ||
          !m.content.trim() || m.content.length > (m.role === 'user' ? 500 : 2400))) return fail(400);
      try {
        const upstream = await fetch('https://api.openai.com/v1/responses', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            // Reasoning tokens count towards max_output_tokens, so leaving it on could cut answers short.
            model: 'gpt-6-luna', reasoning: { effort: 'none' }, store: false, instructions, max_output_tokens: 400,
            input: messages.map(({ role, content }) => ({ role, content })),
          }),
          signal: AbortSignal.timeout(16000),
        });
        if (!upstream.ok) return fail(await refusal(upstream));
        const result = await upstream.json() as { output: { type: string; content?: { type: string; text: string }[] }[] };
        const reply = result.output.filter(item => item.type === 'message')
          .flatMap(item => item.content ?? []).filter(c => c.type === 'output_text').map(c => c.text).join('\n').trim();
        if (!reply || reply.includes(key)) return fail(502);
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ reply }));
        return;
      } catch { return fail(502); }
    }
    if (!allowed('voice:' + ip, 3)) return fail(429);
    offer = (data as { sdp?: unknown })?.sdp;
  } catch { return fail(400); }
  if (typeof offer !== 'string' || offer.length > 65536 || !offer.startsWith('v=0') || !offer.includes('m=audio')) return fail(400);
  const form = new FormData();
  form.set('sdp', offer);
  form.set('session', JSON.stringify({
    type: 'realtime', model: 'gpt-realtime-2.1', instructions, max_output_tokens: 500,
    audio: { input: { transcription: { model: 'gpt-transcribe' }, turn_detection: { type: 'server_vad', interrupt_response: true } },
      output: { voice: 'marin' } },
  }));
  try {
    const upstream = await fetch('https://api.openai.com/v1/realtime/calls', {
      method: 'POST', headers: { Authorization: 'Bearer ' + key }, body: form, signal: AbortSignal.timeout(16000),
    });
    if (!upstream.ok) return fail(await refusal(upstream));
    const answer = await upstream.text();
    if (!answer.startsWith('v=0') || answer.includes(key)) return fail(502);
    res.setHeader('Content-Type', 'application/sdp');
    res.end(answer);
  } catch { fail(502); }
}
