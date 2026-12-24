import { waitUntil } from '@vercel/functions';
import { handlePayment } from '../../server/paymentHandler.js';
import { deliverReceipt } from '../../server/paymentJobs.js';

export default {
  async fetch(request: Request) {
    const response = await handlePayment(request);
    if (response.ok && /\/(verify|status|webhook)$/.test(new URL(request.url).pathname)) {
      waitUntil(deliverReceipt().catch(() => console.error('Payment receipt delivery deferred.')));
    }
    return response;
  },
};
