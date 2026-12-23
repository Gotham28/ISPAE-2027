import type { IncomingMessage, ServerResponse } from 'node:http';
import { EVENT_FACTS, EVENT_GATES } from '../src/config/event.js';
import { acceptsNewAbstracts } from '../src/data/abstracts.js';
import { SECRETARIAT_CONTACT } from '../src/data/conference.js';
import { ABSTRACT_GUIDELINES } from '../src/data/landing.js';

const instructions = `You are Unni, the AI voice guide for the 10th ISPAE Biennial Meeting 2027, Indian Society for Pediatric and Adolescent Endocrinology. Answer briefly and warmly in the visitor's language, including Malayalam or English. Only assist with this conference.
Meeting: ${EVENT_FACTS.meetingDates}, ${EVENT_FACTS.venueFull}. Hosted by ${EVENT_FACTS.hosts}.
Pediatric Endocrinology Training: ${EVENT_FACTS.petDates}, Poovar Island Resort, Poovar.
Venue & Travel has both maps, nearby stays and sightseeing. My plan saves dates and places on the visitor's browser. Programme, PET, Workshops, Faculty, Abstracts and Registration have details.
Registration is ${EVENT_GATES.registrationOpen ? 'open' : 'closed for new registrations, lookup is available'}. Abstract submissions are ${acceptsNewAbstracts() ? 'open' : 'closed'}.
Abstract guidelines are ${ABSTRACT_GUIDELINES.draft ? 'draft only, pending approval' : 'published'}. Categories: ${ABSTRACT_GUIDELINES.categories.map(x => x.title).join(' and ')}. Draft structure: ${ABSTRACT_GUIDELINES.structure.map(x => x.heading).join(', ')}. Draft word limit: ${ABSTRACT_GUIDELINES.wordLimit}.
Organising Secretary: ${SECRETARIAT_CONTACT.secretary}, ${SECRETARIAT_CONTACT.address}.
Only quote these facts. For unknown details including fees, deadlines, speakers and schedules say you don't have confirmation and direct them to the relevant section. Never collect personal or patient data, tracking codes, passwords, or payments. Do not give medical advice, submit anything or claim access to records.`;

// Per-instance throttle. Also configure a deployment-wide limit on /api/voice for public traffic.
const starts = new Map<string, number[]>();
function allowed(ip: string) {
  const cutoff = Date.now() - 60000;
  for (const [id, times] of starts) if (times[times.length - 1] <= cutoff) starts.delete(id);
  const recent = (starts.get(ip) || []).filter(t => t > cutoff);
  if (recent.length >= 3 || starts.size >= 500) return false;
  starts.set(ip, [...recent, Date.now()]);
  return true;
}

export default async function voice(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store');
  const fail = (code: number) => {
    res.statusCode = code;
    res.end();
  };
  if (req.method !== 'POST') return fail(405);
  const origin = req.headers.origin;
  if (!origin || !['https://' + req.headers.host, 'http://' + req.headers.host].includes(origin)) return fail(403);
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') return fail(415);
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) return fail(503);
  const ip = process.env.VERCEL ? String(req.headers['x-real-ip'] || req.socket.remoteAddress) : String(req.socket.remoteAddress);
  if (!allowed(ip)) return fail(429);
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
    offer = (data as { sdp?: unknown })?.sdp;
  } catch { return fail(400); }
  if (typeof offer !== 'string' || offer.length > 65536 || !offer.startsWith('v=0') || !offer.includes('m=audio')) return fail(400);
  const form = new FormData();
  form.set('sdp', offer);
  form.set('session', JSON.stringify({
    type: 'realtime', model: 'gpt-realtime-2.1', instructions, max_output_tokens: 500,
    audio: { input: { transcription: { model: 'gpt-4o-mini-transcribe' }, turn_detection: { type: 'server_vad', interrupt_response: true } },
      output: { voice: 'marin' } },
  }));
  try {
    const upstream = await fetch('https://api.openai.com/v1/realtime/calls', {
      method: 'POST', headers: { Authorization: 'Bearer ' + key }, body: form, signal: AbortSignal.timeout(16000),
    });
    if (!upstream.ok) return fail(upstream.status === 429 ? 429 : 502);
    const answer = await upstream.text();
    if (!answer.startsWith('v=0') || answer.includes(key)) return fail(502);
    res.setHeader('Content-Type', 'application/sdp');
    res.end(answer);
  } catch { fail(502); }
}
