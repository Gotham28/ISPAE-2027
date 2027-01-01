// The two files that staff can download. A file outlives the access checks of the page it came from, so it holds only
// the columns listed here (AGENTS.md §5.6). Rows are built from these lists, never from a whole record.
// Do not add a person, a contact, an institution or free text without a written purpose, field list, roles and retention.
import { indianDate, isAccepted, presentBy, type CoordinatorRow } from './abstracts.js';

/** One payment attempt, or a person without one. Exactly what server/paymentReport.ts answers. */
export interface PaymentEntry {
  reference: string;
  category: string;
  /** When the details were saved. Says nothing about being registered. */
  registeredAt: string;
  /** Paid, or added by the organisers (server/registered.ts). */
  registered: boolean;
  status: string;
  orderId: string | null;
  paymentId: string | null;
  capturedAt: string | null;
  currency: string | null;
  method: string | null;
  attempt: string | null;
  errorCode: string | null;
  orderAmount: number | null;
  captured: number;
  refunded: number;
  refundState: string | null;
  receiptStatus: string | null;
  extraCapture: boolean | null;
}

type Column<Row> = readonly [header: string, value: (row: Row) => string | number | null];

export const paymentColumns: readonly Column<PaymentEntry>[] = [
  ['Reference', row => row.reference],
  ['Category', row => row.category],
  ['Registered', row => row.registered ? 'Yes' : 'No'],
  ['Details saved (UTC)', row => row.registeredAt],
  ['Status', row => row.status],
  ['Order', row => row.orderId],
  ['Payment', row => row.paymentId],
  ['Method', row => row.method],
  ['Attempt', row => row.attempt],
  ['Error', row => row.errorCode],
  ['Capture recorded (UTC)', row => row.capturedAt],
  ['Currency', row => row.currency],
  ['Order amount', row => row.orderAmount === null ? null : row.orderAmount / 100],
  ['Captured', row => row.captured / 100],
  ['Processed refunds', row => row.refunded / 100],
  ['Refund states', row => row.refundState],
  ['Receipt email', row => row.receiptStatus],
  ['Extra capture', row => row.extraCapture ? 'Yes' : null],
];

export const abstractColumns: readonly Column<CoordinatorRow>[] = [
  ['ID', row => row.id],
  ['Category', row => row.category],
  ['Preferred', row => row.preferred_format],
  ['Status', row => row.status],
  ['Assigned', row => row.assigned_at],
  ['Updated', row => row.updated_at],
  ['Presenter status', row => row.presenter_status],
  ['Presenter deadline', row => isAccepted(row.status) ? indianDate(presentBy(row.present_by)) : null],
];

function cell(value: string | number | null) {
  const text = String(value ?? '').replaceAll('"', '""');
  // A spreadsheet would run these as formulas.
  return '"' + (/^\s*[=+@-]/.test(text) ? "'" : '') + text + '"';
}

/** Starts with a byte-order mark, so that spreadsheets read it as UTF-8. */
export function toCsv<Row>(columns: readonly Column<Row>[], rows: readonly Row[]) {
  const lines = [columns.map(([header]) => header), ...rows.map(row => columns.map(([, value]) => value(row)))];
  return '\uFEFF' + lines.map(line => line.map(cell).join(',')).join('\r\n');
}
