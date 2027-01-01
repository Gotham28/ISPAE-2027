import { describe, expect, it } from 'vitest';
import type { CoordinatorRow } from './abstracts';
import { abstractColumns, paymentColumns, toCsv, type PaymentEntry } from './exports';

/** Every cell of a file, as a spreadsheet reads it. */
function parse(csv: string) {
  expect(csv.startsWith('\uFEFF')).toBe(true);
  return csv.slice(1).split('\r\n').map(line => [...line.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g)].map(match => match[1].replaceAll('""', '"')));
}

// Values that must never leave in a file. The rows carry them on purpose, as an older server would send them.
const people = {
  name: 'SENTINEL-DELEGATE', email: 'sentinel@example.org', title: 'SENTINEL-TITLE', authors: 'SENTINEL-AUTHOR',
  institution: 'SENTINEL-HOSPITAL', presenter_name: 'SENTINEL-PRESENTER', presenter_category: 'SENTINEL-CATEGORY',
  assignee_name: 'SENTINEL-FACULTY', assignee_id: 77123, note: 'SENTINEL-NOTE', feedback: 'SENTINEL-REMARK', body: 'SENTINEL-BODY',
};

const payment: PaymentEntry = {
  reference: 'ISPAE27-AAAA', category: 'ISPAE Member', registeredAt: '2027-01-01T00:00:00.000Z', registered: true, status: 'partially_refunded',
  orderId: 'order_1', paymentId: 'pay_1', capturedAt: '2027-01-02T00:00:00.000Z', currency: 'INR', method: 'upi',
  attempt: 'captured', errorCode: null, orderAmount: 950000, captured: 950000, refunded: 10050, refundState: 'processed',
  receiptStatus: 'accepted', extraCapture: true,
};
const abstract: CoordinatorRow = {
  ...people, id: 12, category: 'B. Pediatric Diabetes', preferred_format: 'Oral', status: 'Accepted (oral)', format: 'pdf', version: 4,
  updated_at: '2027-08-20T00:00:00.000Z', assigned_at: '2027-08-01T00:00:00.000Z', assignee_active: true,
  presenter_status: 'Paid', present_by: '2027-09-20T18:29:59.999Z',
};

describe('files for staff', () => {
  it('payments: exactly the allowed columns, and no person even if a row carries one', () => {
    const cells = parse(toCsv(paymentColumns, [{ ...payment, ...people }]));
    expect(cells).toEqual([
      ['Reference', 'Category', 'Registered', 'Details saved (UTC)', 'Status', 'Order', 'Payment', 'Method', 'Attempt', 'Error', 'Capture recorded (UTC)',
        'Currency', 'Order amount', 'Captured', 'Processed refunds', 'Refund states', 'Receipt email', 'Extra capture'],
      ['ISPAE27-AAAA', 'ISPAE Member', 'Yes', '2027-01-01T00:00:00.000Z', 'partially_refunded', 'order_1', 'pay_1', 'upi', 'captured', '',
        '2027-01-02T00:00:00.000Z', 'INR', '9500', '9500', '100.5', 'processed', 'accepted', 'Yes'],
    ]);
    expect(JSON.stringify(cells)).not.toMatch(/sentinel|77123/i);
    expect(parse(toCsv(paymentColumns, [{ ...payment, registered: false, status: 'pending' }]))[1][2]).toBe('No');
  });

  it('abstracts: exactly the allowed columns, and no person or free text', () => {
    const cells = parse(toCsv(abstractColumns, [abstract, { ...abstract, id: 13, status: 'Submitted', assigned_at: null }]));
    expect(cells).toEqual([
      ['ID', 'Category', 'Preferred', 'Status', 'Assigned', 'Updated', 'Presenter status', 'Presenter deadline'],
      ['12', 'B. Pediatric Diabetes', 'Oral', 'Accepted (oral)', '2027-08-01T00:00:00.000Z', '2027-08-20T00:00:00.000Z', 'Paid', '20 September 2027'],
      ['13', 'B. Pediatric Diabetes', 'Oral', 'Submitted', '', '2027-08-20T00:00:00.000Z', 'Paid', ''],
    ]);
    expect(JSON.stringify(cells)).not.toMatch(/sentinel|77123/i);
  });

  it('keeps a value from running as a formula, and quotes inside one cell', () => {
    for (const text of ['=1+1', ' +1', '\t@SUM(A1)', '-1']) {
      expect(parse(toCsv([['X', () => text]], [{}]))[1]).toEqual(["'" + text]);
    }
    expect(parse(toCsv([['X', () => 'a "b", c']], [{}]))[1]).toEqual(['a "b", c']);
  });
});
