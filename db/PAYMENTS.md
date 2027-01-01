# ISPAE 2027 payments

## One live ₹10 gateway check

Keep the normal live settings. In Vercel Production only, set `PAYMENT_LIVE_TEST_CODE` to a new random 32-character lowercase hex value and deploy. Generate it in PowerShell with `node -e "process.stdout.write(require('node:crypto').randomBytes(16).toString('hex'))" | Set-Clipboard`. Keep the code out of Git, logs and URLs.

Open the normal `/register` page. Select **Test** under **Registration category** and paste the organiser code in the form. Anyone can see the option while enabled, but only the code holder can reserve it. Use a separate mailbox. Save the reference immediately; until the payment is made, a second attempt with the same email does not show it again. The option disappears once saved. Use **Check registration** with the same email and reference to resume. This is a real ₹10 payment. It grants no admission or presenter access and sends no conference emails.

Check the payment ID, amount and captured status in the live dashboard and match the site receipt. Remove the variable and redeploy to close new test checkouts. Existing orders can still settle. Keep the labelled registration with its linked financial records. There is no database migration or automatic refund.

## Local checkout

Use Node 22.13 or later. Install dependencies with `npm ci`. Keep credentials in the ignored project-root `.env` or the host's secret settings. The template is `.env.example`. Keep `PAYMENT_MODE=test` on a separate development database.

1. Set `DATABASE_URL` to the development connection. For a new development database run `npm run payments:setup -- <endpoint-id>` using the endpoint ID from Neon without the pooler suffix. The command checks the target and runs registration, email queue, form limit and payment migrations in one transaction. It can be repeated.
2. Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` to a matching Axis Razorpay test pair. Restart after editing the environment. To preview while registration is closed, set `$env:PAYMENT_TEST_PREVIEW='true'` in your local PowerShell session before starting Vite. Leave live credentials out of the local environment.
3. Run `npm run dev -- --port 4187 --strictPort` and open [registration](http://localhost:4187/register#registration-form). Use sample delegate details. The ISPAE member rate requires a membership number. Review the amount, save the reference, then open Checkout. Saving the details does not register anyone. Until the payment is confirmed the page says "Not registered yet", and a cancelled payment can be resumed with the reference and the same email. A category that cannot be paid online is refused before anything is saved.
4. Check the captured amount and payment ID against the merchant's test dashboard. Test a failed payment, a retry, and a closed tab. Refresh the status after returning. Only verified captures produce a paid receipt. The browser print dialog can save a PDF.
5. Set a unique random `PAYMENT_ADMIN_TOKEN` of at least 32 characters to enable the organiser report. Keep the token private and separate from provider secrets. This read-only report uses one shared key, held in page memory until sign-out or timeout. Filter and export include the selected attempts, the processed refund total per attempt and a flag on captures after the original. The report holds no name or email address. To find the person behind a payment, look its payment ID up in the merchant dashboard. Use the merchant dashboard for settlement and refund initiation. [Open the local organiser report](http://localhost:4187/payments-admin)

## Before switching environments

Run the following from the project root in PowerShell after changing code. For credentials-only changes, restart the Node process. A new build is unnecessary.

```powershell
npm.cmd run build
npm.cmd run payments:check
npm.cmd start
```

Use `sslmode=verify-full` for Neon and retain the remaining connection parameters. Do not copy the local environment file to another environment. Use separate credentials for test and live databases, API keys, webhook signatures and report access. A local test webhook secret alone cannot receive events from Razorpay.

The check reads the configured database and tests settings without sending requests to Razorpay or Resend. It shows today's payable categories, last signed event, and old open orders. It cannot verify provider credentials, public DNS, delivery or settlement. Use `npm.cmd run payments:check -- --hosted` on staging and production to additionally require a public HTTPS origin and webhook secret. Resolve any failures before launch. The built server checks live configuration before listening and rejects databases containing test orders or test events. Use Vite only in Test Mode.

Before opening public registration, get KAPE's decision on the transaction fee language, post-March rates, online payment in USD for international delegates, allied healthcare fees, eligibility checks, cancellation policy and 2027 support contact. The five current early-bird INR prices include GST. Never add a second GST charge to these prices.

## Trainee certificates

Trainees and postgraduates upload a certificate from their Head of Department (HOD) when they register: PDF, JPG or PNG up to 2 MB. `db/payments.sql` adds the `registration_certificates` table for it.

- **Apply `db/payments.sql` before deploying this version.** Until then a trainee cannot register: the form says so, nothing is saved and nothing is charged. Every other category keeps working.
- Purpose: confirm that the trainee fee applies. The table holds the file, its format, the date and the registration it belongs to.
- Access: open the payment report with the organiser access key and select **Certificate** beside the registration. The file is not in the report, the CSV or any email. Anyone with the key can open every certificate, so share it only with the people who check them.
- The website does not check what the certificate says. An organiser has to. Registrations made before this version have none.
- Retention: not decided. KAPE has to say when to delete them. `DELETE FROM public.registration_certificates;` removes the files and keeps the registrations.

## Vercel deployment

Keep production and preview secrets separate. Scope Preview credentials to a trusted payment branch. Do not share a production database, keys, or organiser tokens with a preview or an untrusted pull request. Use server-side variables only, without a VITE_ prefix. Redeploy after changing settings.

| Setting | Dedicated Vercel Preview | Production after approval |
| --- | --- | --- |
| PAYMENT_MODE | test | live |
| PAYMENT_TEST_PREVIEW | true | false |
| PAYMENT_ORDERS_PAUSED | false | false when opening |
| ISPAE_ORIGIN | Stable HTTPS branch origin | Exact approved HTTPS origin |
| DATABASE_URL | Isolated development database | Production database without test orders or test events |
| RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET | Matching test pair | Matching live pair |
| RAZORPAY_WEBHOOK_SECRET | Unique Test Mode webhook secret | Different Live Mode webhook secret |
| PAYMENT_ADMIN_TOKEN | Optional independent random secret, 32+ characters | Separate production value if using reports |
| PAYMENT_EMAILS_ENABLED | false | false until receipt sender is configured |

1. The early bird fees are already public (tariffsPublished). Keep registrationOpen and termsPublished closed in src/config/event.ts until KAPE signs off. Use a non-production branch for the preview. Run npm run check before publishing. Confirm Preview and Production have the correct VERCEL_ENV and remove any inherited production secrets from the preview.
2. Use a stable preview URL without a trailing slash. Configure its Test Mode webhook at /api/payments/webhook using the events below. Razorpay must be able to POST to that path without a Vercel sign-in. Retain signature checks. Do not expose production data to test requests.
3. POST /api/payments/config should report test mode with state "enabled" and preview true. Visit /register, use synthetic details and verify both a capture and a failed attempt followed by retry. Check event delivery in the dashboard and the corresponding payment_webhook_events row in that database. Seeing the receipt alone does not prove webhook delivery.
4. Before production, verify the exact payment website in the Axis Razorpay dashboard, confirm automatic capture and approve fees, terms, refund rules and eligibility with KAPE. The current early-bird checkout supports only the INR rates inclusive of GST: member, non-member, trainee, one day and accompanying person. Resolve the draft GST and fee language and the missing refund schedule before publishing. The public tariff table also shows the USD rate for international delegates, so review all visible rows.
5. Back up production and check which migrations are already installed. Follow database/README.md for the registration, email, and abstract workflow tables. Apply db/payments.sql to the production database. Never run payments:setup against production. Check that ispae_2027.form_use, email_outbox and paid_registrations exist. Do not import simulated payments. Keep the abstract portal switches independent.
6. Set the Production values, configure the separate live webhook and redeploy. Keep public registration closed until approved. After approval publish the agreed content and switches, redeploy, then check that /api/payments/config reports live mode, preview false and state "enabled". Verify one authorised real payment, receipt, webhook delivery and settlement with KAPE.
7. Vercel returns "unavailable" when PAYMENT_MODE is missing. Local development without a mode retains the "disabled" flow. A paused, unknown, incomplete or failing configuration blocks new registration while allowing lookup. The server asks for another fee review when the submitted fee is missing or old.
8. To pause new paid registrations and orders, set PAYMENT_ORDERS_PAUSED=true and redeploy. Leave live keys and the webhook active for verification, status and refunds. The twice-daily email cron also reconciles due orders, retries deferred abstract access updates and sends eligible payment receipts. Keep its CRON_SECRET configured. Successful status, verification and webhook requests also attempt receipt delivery.

### First production installation with the 15 reconciled registrations

For step 5 above, use this one-time procedure while orders are closed. It includes the current payments.sql. Never paste the generated script into the backup or a test project.

1. Verify that the backup branch contains the original records. Expect 15 registrations, 135000 recorded rupees and 14 nonblank transaction IDs.
2. Run the following from the repository root in PowerShell. It generates SQL offline and only replaces the clipboard.

   ```powershell
   node .\db\prepareProductionPayments.mjs | Set-Clipboard
   ```

3. In Neon SQL Editor verify the project, production branch, database name and endpoint against Vercel Production. A backup can have exactly the same records. Paste and run the entire transaction together. If a check fails, investigate the difference before proceeding.
4. Expect 15 manually paid registrations and zero gateway orders. The original amounts, dates and transaction IDs are preserved. The manual timestamp records confirmation entry. The gateway capture timestamp remains empty. Manual confirmations also populate the presenter eligibility table without opening abstracts.
5. Check lookup_ready. Any legacy reference outside the current format requires private assistance from the Secretariat. Keep the existing reference checks in place. Future upgrades use payments.sql alone.

## Standalone Node hosting

Run `npm run build`, then `npm start` from the repository root with production dependencies installed. Ship both `dist` and `dist-server`. Bind `HOST=0.0.0.0` on a managed host and set `PORT` as required. Configure `ISPAE_ORIGIN` to the exact public HTTPS origin without a trailing slash. Preserve the host header. Keep the admin report behind HTTPS. Use an always-on server for background payment checks.

For an empty database, apply `db/schema.sql` and then `db/payments.sql`. For an existing registration database apply only `db/payments.sql`. The latter includes optional email delivery columns and is repeatable. The abstract portal uses the separate scripts in `database/README.md`.

- In each dashboard environment configure the public HTTPS path `/api/payments/webhook` with a distinct `RAZORPAY_WEBHOOK_SECRET`. Subscribe to `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.created`, `refund.processed`, and `refund.failed`. Preserve the raw body, signature and event ID headers. Confirm successful deliveries on staging.
- The server checks due orders each minute. It reconciles open orders up to three days old and revisits paid orders to recover missed refunds. A successful paid-order check schedules its next check after ten hours. Delegates can reconcile an open order or a due paid order through status lookup. Review older unresolved orders and legacy registrations with the Secretariat.
- With `RESEND_API_KEY` and `EMAIL_FROM` set, the server also works through the email queue: when it starts, and again five minutes after each run ends. That covers registration and abstract emails, presenter reminders and old form counts, as the daily runs do on Vercel. Set `EMAIL_REPLY_TO` and `SITE_URL` too. Without the first two nothing is queued or sent by this work, so leave them out on staging. `npm start` also reads a local `.env`: never keep the production database and a sending key together there, or your computer sends the emails that are waiting. Emails to staff are left for the server whose `ISPAE_ORIGIN` is the address that their account belongs to; if no server has that address, they wait. `CRON_SECRET` is only for Vercel.
- On SIGTERM or SIGINT the server takes no new requests, lets the current email and payment work finish, also emails started just after an answer, closes the database and stops, after 40 seconds at the latest. An unfinished download, such as a film, can hold it that long. Give it that long before the host kills it. An email that was cut off is tried again with the same key, so the provider does not send it twice.
- For optional automatic live receipt email, apply the latest payment and email migrations and set `RESEND_API_KEY`, `PAYMENT_RECEIPTS_FROM` (verified sender), and `PAYMENT_EMAILS_ENABLED=true`. Receipt and abstract email claims share an allowance of 80, counting "Finish your registration" emails that were sent and reservations that may already have used a slot. The receipt also tells the person that they are registered, so keep `PAYMENT_EMAILS_ENABLED=true` in production: without it a paid person gets no email at all. Receipts can retry within 23 hours of capture, up to six attempts. Review provider delivery logs for failures.
- Before launch, confirm the approved domain, auto-capture settings, policy pages, eligibility rules and fee schedule with KAPE. Only GST-inclusive INR categories with published dates are currently payable. Other rates need approved rules in `server/registrationQuote.ts` and corresponding tests. Review the branch expiry in Neon before extended testing.
- Deploy with the separate production database, live key pair, live webhook secret, HTTPS origin and `PAYMENT_MODE=live` only after approval. Verify a controlled authorised payment, webhook, receipt and settlement before public registration. Keep test and production databases separate.

## Staging verification

1. Deploy with test keys and an isolated database. Keep email off. Copy the webhook URL printed by the hosted check into the merchant's Test Mode dashboard and configure the matching test webhook secret. Keep all secrets out of URLs, chat, screenshots and source control.
2. Register two synthetic delegates. Simulate success for one, then a declined payment and retry for the other. Confirm one capture per registration. Use the organiser report to compare payment IDs and amounts to the provider dashboard.
3. Verify a successful webhook response in the merchant dashboard. Run the hosted check again and confirm the signed event timestamp advanced. A paid registration alone does not prove webhook delivery because the browser callback and background checks can also update it.
4. In Test Mode check the processed refund amounts on both the registration receipt and the report. Refund initiation stays with the merchant. Investigate discrepancies before reconciling settlement.
5. For live email, the report shows queued, retry pending, accepted or needs review. Accepted means the email provider acknowledged the request. Inspect delivery events and bounces separately. If delivery fails, the registration remains paid and the delegate can retrieve the printable receipt.

If a live incident occurs, suspend new checkout at the host by blocking `POST /api/payments/create-order` while keeping verification, status and webhook routes available. Check outstanding orders against the merchant dashboard before reopening. Never switch a live database to test mode for debugging.

## Settlement data migration and recovery

Apply the updated `db/payments.sql` before deploying the matching server. It adds the per-payment refund total, reconciliation and receipt reservation timestamps, and a queue for abstract access updates. It initializes refund totals from recorded processed refunds and fully refunded transactions. Reconciliation recovers provider totals that were never written locally. Both signed refunds and provider totals update the same cumulative value, with the larger confirmed amount retained.

Compare a registration with multiple captures against the individual transactions in the report. A registration is fully refunded after every recorded capture is fully refunded. Partial refunds keep live abstract eligibility, even when the first evidence of the capture arrives with the refund. After a full refund the person is not registered and cannot present, also when a manual row in `paid_registrations` is left. The exception is someone the organisers confirmed by hand (`paid` with `manual_payment_confirmed_at`): a second payment online, or its refund, never changes that while the status is `paid`. To end it, see Presenters in `database/README.md`.

On a disposable copy, apply the migration twice and verify the refund totals, the signed event record and the receipt amounts survive. Simulate a missing abstract access table, settle a synthetic payment, restore the table and confirm the pending access update applies using the registration's existing payment date. The payment checks and webhook must work while the abstract access update waits.

If migration fails, resolve the database or compatibility issue before deploying. If the new server must be rolled back, pause new checkout, keep all added columns and queued records, and restore the previous application version for the shortest necessary interval. Compare recent captures and refunds with the merchant dashboard and review abstract access while the earlier server is running. Reapply the migration before restoring the updated server and verify that scheduled reconciliation and pending access updates run. This preserves payment attempts, signed events, refund details and queued access updates.

## Automated tests

Set `ISPAE_TEST_DATABASE_URL` in the shell to a disposable PostgreSQL database on `localhost` or `127.0.0.1` with permission to create and drop databases. Use a PostgreSQL URL with no query options. The fixtures install the tables they need. Never use a production database for these checks. `npm run check` also requires `TEST_DATABASE_URL` for Vitest; it must name a loopback PostgreSQL database whose name contains `test`, and each variable may point to its own disposable database.

- `npm run test:payments` runs the Vite APIs and simulates Checkout and provider responses. It follows people from saved details to registered, confirmed by the browser, by the webhook alone and by the daily run alone, and checks the "Finish your registration" email. It tests live-mode entitlement creation and revocation, refund order, extra captures, missed refunds, deferred access updates and scheduled receipt retries using synthetic records. The mixed-mode rejection and failed email attempts are intentional.
- After building, `npm run test:payments:hosted` runs the built server on a temporary loopback port. It checks configuration, repeatable database setup, protected reports, a signed test webhook without a browser callback, tampering, duplicate delivery and refusal to start live on a test database. No public service is created.

The suites drop their temporary databases or schemas at completion.
