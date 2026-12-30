/** The certificate from the Head of Department (HOD) that trainees and postgraduates upload when they register. */
export const CERTIFICATE_FORMATS = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png' } as const;
export type CertificateFormat = keyof typeof CERTIFICATE_FORMATS;

export const CERTIFICATE_MAX_BYTES = 2 * 1024 * 1024; // db/payments.sql has the same limit
export const CERTIFICATE_RULE = 'a PDF, JPG or PNG file up to 2 MB';

const SIGNATURES: [CertificateFormat, number[]][] = [
  ['pdf', [0x25, 0x50, 0x44, 0x46, 0x2d]],
  ['jpg', [0xff, 0xd8, 0xff]],
  ['png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
];

/** Decided by how the file starts, not by its name. Undefined for any other kind of file, or one that is too large. */
export function certificateFormat(bytes: Uint8Array): CertificateFormat | undefined {
  if (bytes.length > CERTIFICATE_MAX_BYTES) return undefined;
  return SIGNATURES.find(([, start]) => start.every((byte, i) => bytes[i] === byte))?.[0];
}
