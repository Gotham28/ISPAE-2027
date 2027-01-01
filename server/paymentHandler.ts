import type { IncomingMessage, ServerResponse } from 'node:http';
import { certificateFile } from './certificate.js';
import { checkPayments } from './paymentCheck.js';
import { feesOpen, liveTestEnabled, paymentPreview, validLiveTestCode } from './paymentPolicy.js';
import { paymentReport } from './paymentReport.js';
import { emailSettings, inBackground } from './email.js';
import { deliverPasses } from './pass.js';
import { database, paymentAction, webhook } from './payments.js';
import { LIVE_TEST } from '../src/config/registration.js';
import { checkoutEnabled, deploymentMatchesMode, PaymentError, paymentMode } from './razorpay.js';
import { registrationQuote } from './registrationQuote.js';

async function readBytes(request: Request, limit: number) {
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new PaymentError('Request too large.', 413);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** On a hosted site nothing may be missing, or a delegate could register and then not be able to pay. */
const hosted = () => paymentMode() === 'live' || Boolean(process.env.VERCEL_ENV);

/**
 * Whether new registrations are paid online. The settings answer and the registration itself both ask here.
 * Disabled: local registration without a payment mode. Unavailable: hosted settings are missing or the mode is
 * not known, paused, incomplete or fails its check, so nobody new can register.
 */
export async function paymentState(): Promise<'disabled' | 'enabled' | 'unavailable'> {
  if (!process.env.PAYMENT_MODE) return process.env.VERCEL || process.env.VERCEL_ENV ? 'unavailable' : 'disabled';
  if (!checkoutEnabled() || !feesOpen()) return 'unavailable';
  return !hosted() || await checkPayments(true, false) ? 'enabled' : 'unavailable';
}

/** After the commit: the pass of whoever has just paid goes out once the answer has. What does not go waits for the daily runs. */
function sendPasses() {
  const settings = emailSettings();
  if (!settings) return;
  inBackground(deliverPasses(database(), settings, { forMs: 8000 }).catch(() => {
    console.error('Payment saved, but a pass is still waiting to be emailed.');
  }));
}

export async function handlePayment(request: Request): Promise<Response> {
  try {
    if (request.method !== 'POST') throw new PaymentError('Use POST.', 405);
    const action = new URL(request.url).pathname.replace(/^\/api\/payments\//, '');
    const headers = request.headers;
    const enabled = checkoutEnabled() && feesOpen();
    if (action === 'config') {
      const state = await paymentState();
      const config = { state, preview: state === 'enabled' && paymentPreview(), mode: paymentMode() };
      if (state === 'enabled' && liveTestEnabled()) {
        const used = await database().query('SELECT 1 FROM registrations WHERE category=$1 LIMIT 1', [LIVE_TEST]);
        if (!used.rowCount) return json({ ...config, liveTest: true });
      }
      return json(config);
    }
    if (action === 'report') {
      if (!deploymentMatchesMode()) throw new PaymentError('Report unavailable in this environment.', 503);
      return json(await paymentReport(headers.get('authorization') ?? undefined));
    }
    if (action === 'certificate') {
      if (!deploymentMatchesMode()) throw new PaymentError('Certificates unavailable in this environment.', 503);
      const { ref } = JSON.parse((await readBytes(request, 1024)).toString()) ?? {};
      return await certificateFile(headers.get('authorization') ?? undefined, ref);
    }
    if (!['quote', 'webhook', 'create-order', 'verify', 'status'].includes(action)) {
      throw new PaymentError('Unknown endpoint.', 404);
    }
    if (action === 'create-order' && !enabled) throw new PaymentError('New payments are currently closed.', 503);
    if (action !== 'quote' && hosted() && !await checkPayments(true, false)) {
      throw new PaymentError('Payment configuration is incomplete.', 503);
    }
    if (action === 'webhook') {
      // The signature covers the exact bytes, including spaces and line breaks.
      await webhook(await readBytes(request, 512 * 1024), headers.get('x-razorpay-signature'),
        headers.get('x-razorpay-event-id') ?? undefined);
      sendPasses();
      return json({ ok: true });
    }
    if (headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
      throw new PaymentError('Expected JSON.', 415);
    }
    const fields = JSON.parse((await readBytes(request, 64 * 1024)).toString());
    if (!fields || typeof fields !== 'object' || Array.isArray(fields)) throw new PaymentError('Invalid request.');
    if (action === 'quote') {
      const category = String(fields.category ?? '').trim();
      if (category === LIVE_TEST && !validLiveTestCode(fields.testCode)) {
        throw new PaymentError('Check the organiser code or ask whether the test has closed.', 403);
      }
      const quote = registrationQuote(category);
      return json({ ...quote, mode: paymentMode(), enabled }, quote.reason === 'unknown_category' ? 400 : 200);
    }
    const result = await paymentAction(action, fields);
    sendPasses();
    return json({ ok: true, ...result });
  } catch (error) {
    const failure = error instanceof PaymentError ? error : error instanceof SyntaxError
      ? new PaymentError('Invalid JSON.') : new PaymentError('Payment service temporarily unavailable.', 503);
    return json({ ok: false, error: failure.message }, failure.status);
  }
}

export async function handleNodePayment(req: IncomingMessage, res: ServerResponse) {
  const headers = new Headers();
  for (const key of ['content-type', 'authorization', 'x-razorpay-signature', 'x-razorpay-event-id']) {
    const value = req.headers[key];
    if (typeof value === 'string') headers.set(key, value);
  }
  const request = new Request('http://localhost' + req.url, {
    method: req.method, headers,
    ...(req.method === 'POST' && { body: req as unknown as RequestInit['body'], duplex: 'half' }),
  });
  const response = await handlePayment(request);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}
