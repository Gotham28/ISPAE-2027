import type { PoolClient } from 'pg';
import { CERTIFICATE_FORMATS, CERTIFICATE_MAX_BYTES, CERTIFICATE_RULE, certificateFormat, type CertificateFormat } from '../src/config/certificate.js';
import { paymentReference } from './paymentPolicy.js';
import { requireOrganiser } from './paymentReport.js';
import { database } from './payments.js';
import { PaymentError } from './razorpay.js';

/** The longest base64 text of a file within the limit. */
export const CERTIFICATE_TEXT = Math.ceil(CERTIFICATE_MAX_BYTES / 3) * 4;

/** The uploaded file, or undefined when it is missing or not of an accepted kind. */
export function readCertificate(value: unknown) {
  if (typeof value !== 'string' || !value || value.length > CERTIFICATE_TEXT) return undefined;
  const document = Buffer.from(value, 'base64');
  const format = certificateFormat(document);
  return format && { document, format };
}
export const CERTIFICATE_MISSING = `Upload the certificate from your Head of Department as ${CERTIFICATE_RULE}. If you cannot see where to upload it, refresh this page.`;

/** db/payments.sql has not been applied since this was added. */
export class CertificatesUnavailable extends Error {}

/** In the same transaction as the registration, so that neither is saved without the other. */
export async function saveCertificate(client: PoolClient, registrationId: string, { document, format }: { document: Buffer; format: CertificateFormat }) {
  try {
    await client.query('INSERT INTO registration_certificates (registration_id, document, format) VALUES ($1,$2,$3)',
      [registrationId, document, format]);
  } catch (error) {
    if ((error as { code?: string }).code === '42P01') throw new CertificatesUnavailable();
    throw error;
  }
}

/** For organisers only, with the same key as the payment report. */
export async function certificateFile(authorization: string | undefined, ref: unknown) {
  requireOrganiser(authorization);
  const reference = typeof ref === 'string' ? ref.trim().toUpperCase() : '';
  if (!paymentReference(reference)) throw new PaymentError('Check the registration reference.');
  const { rows: [file] } = await database().query<{ document: Buffer; format: CertificateFormat }>(`
    SELECT c.document, c.format FROM registration_certificates c
    JOIN registrations r ON r.id=c.registration_id WHERE r.reference_code=$1`, [reference]);
  if (!file) throw new PaymentError('No certificate was uploaded with this registration.', 404);
  return new Response(new Uint8Array(file.document), { headers: {
    'Content-Type': CERTIFICATE_FORMATS[file.format],
    'Content-Disposition': `attachment; filename="${reference}.${file.format}"`,
    'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store',
  } });
}
