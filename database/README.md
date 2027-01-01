# Abstract portal

Use Node.js 22.13 or later. Set `DATABASE_URL` only on the server and in the organiser’s private environment.

## Database files

Apply in this order, once per database, with the same database role as `DATABASE_URL`. Every file can be rerun.

1. `db/schema.sql`: registrations
2. `abstracts.sql`, then `reviewers.sql`: the first abstract tables
3. `emails.sql`: the email queue
4. `abstract-workflow.sql`: coordinators, faculty, assignment, history, account log. Also the presenter’s registration of each abstract and the list of paid registrations. Stops without changes if it finds an old “Accepted” abstract, which does not say oral or e-poster. An old “Rejected” stays rejected.
5. `abstract-emails.sql`: abstract emails and presenter reminders in the same queue

`passes.sql` (QR passes) needs `db/payments.sql`, and `emails.sql` before any pass is emailed. It can be applied before or after 4 and 5.

Files 4 and 5 have a first version from before open submission. On a database that has it, apply both again: they add what is new and keep every row.

The files give up after five seconds if a table is in use. Nothing has changed then, so run the file again.

### Deploying

Keep both abstract switches closed. Apply 4 and 5 first, then deploy the new server. The earlier server version keeps sending registration emails on the new tables, also while abstract emails are waiting. If the new server starts before the files are applied, registrations and their emails still work.

### Rolling back

1. Close `abstractPortalOpen` and `abstractSubmissionsOpen`.
2. Export `ispae_2027.abstracts`, `abstract_history`, `reviewers`, `account_events`, `paid_registrations` and `email_outbox`.
3. Deploy the earlier server version.
4. Apply `abstract-emails-rollback.sql`. It removes the abstract emails and keeps every registration email.
5. Only if the workflow itself must go: `abstract-workflow-rollback.sql`. It removes assignments, history, the account log, presenter links, later presenter dates, the list of paid registrations, and every account that was added, invited, deactivated or given a passkey since, or was ever given an abstract or changed one. Withdrawn abstracts become “Rejected”. Accepted abstracts must be decided again before a second migration; the file says how. The earlier version shows author names to every account, so these must not remain. It refuses to run before step 4.

Never use `emails-rollback.sql` for this. It deletes the registration emails too.

## Local testing

Run `npm run build` followed by `npm run preview`. Use [localhost](http://localhost:4187/abstracts) for passkeys. For another local port, set `ISPAE_ORIGIN` to the exact localhost origin for both the preview and the organiser command. The preview uses the database in your environment.

## Coordinators

```sh
npm run reviewer -- invite coordinator@example.org "Full name"
npm run reviewer -- revoke person@example.org
npm run reviewer -- list
```

The command needs `abstract-workflow.sql`. Before that it changes nothing and says so. Every command first prints the database host and name, and the website address it works for. Check both. `list` shows all accounts and flags active ones of another address.

`invite` prints a single-use code, valid for 7 days. Send it privately and check who receives it since whoever has the code can enrol. Run the command again to replace an unused code. `revoke` ends the passkey, invitation and sessions of the account and keeps the name in the history. It also revokes any unused faculty invitation last issued by that coordinator and lists the faculty to invite again. Enrolled faculty and replacement invitations from other coordinators remain active. To replace a lost device, revoke and invite again. Inviting an old email address under another name also changes the name shown in the history, so use a new address for a new person. One email address has one role.

## Faculty

Coordinators invite and deactivate faculty on the Abstracts page, under **Faculty**. The code is shown once and is never emailed. The faculty member gets one email when a coordinator invites them and another when a passkey is set up, so they notice if someone else used the code. **Account log** shows every invitation, new passkey and deactivation with time and person, including those from the command line. An invitation from the command line sends no email; its passkey does.

Nobody can be given an abstract that was sent from their own email address. An author who used a different address is not recognised.

To enrol, open the Abstracts page, choose **Reviewer sign-in**, then **Use invitation**, and create a passkey. Later choose **Sign in with passkey**. Sessions last 30 minutes. A notice five minutes before the end offers to sign in again. Unsent remarks stay in the page's memory for that person, abstract and version until the page is closed or reloaded. Sign out before leaving a shared device.

## Public deployment

Serve the Node handler at `/api/abstracts` on the same HTTPS origin as the website. Set `ISPAE_ORIGIN` on the server and on the organiser’s command line to the exact public origin such as `https://conference.example.org` without a trailing slash. Preserve the original Host header. Use separate databases for local tests and production. Issue invitations for the public origin after deployment. Local passkeys cannot be used there.

**Decide the final address before inviting anyone.** Accounts and passkeys belong to one address. After a change of `ISPAE_ORIGIN`, earlier accounts cannot sign in or get emails, and everyone must be invited again. The Faculty tab and `list` then show how many are affected. Without `ISPAE_ORIGIN`, coordinators get no email.

## Who may submit, and when

Anyone may submit, without registering or paying. The author types their email twice. A registration reference is optional; if one is entered, it must belong to a record with that email, paid or not. An unpaid one does not count as a registered presenter. The address is not verified, so someone can submit under another person's address. The receipt email reveals it, and a coordinator can withdraw the false abstract, which frees the place.

| Date, in India | Value | Setting in `src/config/event.ts` |
|---|---|---|
| Opens | 1 March 2027, 00:00 | `ABSTRACT_OPENS_ISO` |
| Closes | 15 August 2027, 23:59:59 | `ABSTRACT_DEADLINE_ISO` |
| Authors told by | 31 August 2027 | `ABSTRACT_NOTIFY_BY_ISO`: a reminder for coordinators, blocks nothing |
| Last revisions | Not decided | `ABSTRACT_REVISIONS_UNTIL_ISO`: empty, no limit |
| Presenter registered and paid by | 15 September 2027, 23:59:59 | `PRESENTER_DEADLINE_ISO`: last moment to confirm a presenter |
| Presenter reminders | 7 and 13 September 2027, suggested | `PRESENTER_REMINDER_DATES` |

The server checks the dates. A closed switch wins over them.

A rejection needs remarks and is final for the author. A coordinator can reopen it with a reason, like an acceptance. One from before the migration has no faculty member, so reopening puts it under To assign.

## Presenters

The presenter of an accepted abstract must be registered and paid by its deadline in India. Only a paid registration, or one the organisers added, can be confirmed. Under **Check status**, the submitting author can confirm their own registration when it uses the abstract contact email. For a co-author, or for a registration made under another email, the submitting author creates a private link. The presenter enters their own registration reference and email on the confirmation page. Only the presenter status is shown to the submitting author. One registration may present more than one abstract.

Each link is single-use and works only for the version of the accepted abstract that issued it, up to its effective deadline. Creating a new link replaces the earlier link. The stored values are a hash and abstract version. The link cannot open the submission or recover the tracking code. Apply the updated `abstract-workflow.sql` before using this release. The added nullable columns and index work with existing abstracts and linked registrations. The earlier release can run with the columns present. If the link schema must be withdrawn, coordinate reverting the application before running `presenter-confirmation-rollback.sql`. The rollback removes outstanding links and keeps existing presenter registrations, history and payment records. To recover, rerun the workflow upgrade and issue new links.

| Presenter status | Meaning |
|---|---|
| Not registered | No registration linked, or the linked one is not paid or was refunded in full |
| Paid | Payment timestamp is on or before the effective deadline |
| Paid after deadline | Payment timestamp is after the effective deadline |

Presenter status is computed on each read. Live Razorpay settlement updates paid_registrations and removes automated access after a full refund. Whether a presenter is paid follows the registration itself (`payment_status`), on the pages and in the emails. A manual row in `paid_registrations` only gives the day of a payment made to the organisers; alone it registers nobody. For someone the organisers confirmed by hand (`manual_payment_confirmed_at`), the earlier of that day and the day of a payment online counts. After refunding someone the organisers added, set their `payment_status` to `refunded` and `manual_payment_confirmed_at` to NULL. If they also paid online and still have that payment with us, they become registered again until it is refunded too. After giving back only part of a payment made by hand, leave the status at `paid`. To confirm someone again, set `payment_status='paid'` and `manual_payment_confirmed_at` together. An accompanying person cannot present. Only captures with a remaining balance count. A signed capture event can establish an earlier payment time than local verification. If the event is missing, check apparently late payments against the provider before withdrawal and extend the deadline for verified on-time payments.

After the deadline nothing happens by itself. Under **Presenter payment review**, coordinators can see accepted abstracts with a late, missing or unpaid presenter registration. A coordinator can give an abstract a later date before the meeting or withdraw it with a reason. An extension that covers the payment timestamp changes the presenter status to **Paid**. Withdrawing works from any status and takes the abstract off the faculty list. The author is emailed without the reason. **Restore** gives back the earlier status and faculty member, and does not email the author about it. A decision email that had not gone out before the withdrawal still goes. Restoring, and reopening while rejected abstracts do not count, need a free place within the limit of two abstracts. A coordinator who is refused can withdraw another abstract of that author first. Faculty never see registration, payment or presenter status. The version number they get leaves out steps about the presenter, so it can be lower than the one in the history.

## Limits

| Limit | Value | Setting |
|---|---|---|
| Abstracts for one email address | 2 | `ABSTRACTS_PER_AUTHOR` in `src/config/event.ts`. Consumer Gmail dot and tag variants on `gmail.com` and `googlemail.com` share a limit. Rejected ones count unless `REJECTED_ABSTRACTS_COUNT` is false. Withdrawn ones do not |
| Attempts to submit in an hour from one connection | 20 | `HOURLY_ABSTRACTS` in `api/abstracts.ts` |
| Attempts to issue a presenter link or confirm a presenter in an hour from one connection | 20 | `HOURLY_PRESENTERS` in `api/abstracts.ts` |
| Sign-in attempts in an hour from one connection | 60 | `HOURLY_SIGN_INS` in `reviewerAuth.ts` |

A hospital or conference network can count as one connection. The connection address itself is not stored.

Keep request bodies, cookies and invitation command output out of logs. Invitations and session identifiers are temporary credentials. Author tracking codes still grant access to their individual submissions.

# QR passes

Everyone who is registered (`server/registered.ts`: paid, or added by the organisers) has one pass, in live mode only. It is shown with the registration on the website. The QR holds `ISPAE27-PASS:` and a random code: no name, email, reference or link. The code is made once, at the payment or the first lookup, and never changes, so the website, the email and the printed ID carry the same QR.

The code says which registration it is. It does not say that the person may enter: **whoever scans it must look up the payment status of that moment**, because a copy still exists after a refund. On the website the pass disappears after a full refund.

Someone who was added by the organisers and never looked up their registration has no code yet. A list for the printer must first make the missing ones with `issuePass` in `server/pass.ts`.

Set up: apply `passes.sql` with the same database role as `DATABASE_URL`, then release. Without the table nobody sees a pass, and payments, receipts and lookups go on.

To go back: release the earlier version and leave the table, which that version ignores. `passes-rollback.sql` deletes every code, so passes already sent or printed stop matching for good. Use it only before the first real pass has gone out. After that, export `ispae_2027.delegate_passes` first and keep the export: restoring those rows into an empty table brings the same codes back.

## By email

`PASS_EMAILS_FROM` is the switch. Empty: no pass is emailed at all. Set to a date with time and time zone, such as `2027-01-10T09:00:00+05:30`: everyone whose first Razorpay payment came in from then on gets one email with the QR, straight after the payment. The two daily runs send what is left. A payment that was refunded in full does not count as the first.

People the organisers added, and people who paid before that moment, get nothing by itself. For them there is one combined email: "You are registered", their current reference, how to check the registration, and the QR. It states no amount. To everyone who has had no pass email:

```sh
npm run email -- catch-up             # counts them by group, changes nothing
npm run email -- catch-up confirm 17  # asks for those 17; the live server sends them
```

The number must be the one just shown, or nothing happens. Each person has one pass and one email state, so nobody gets both this email and the automatic one, and a second catch-up asks for nobody twice. It does not matter on which side of `PASS_EMAILS_FROM` someone paid. One gap is left: the notice of a payment from before that moment can arrive after the catch-up, so run `catch-up` again a day later. People whose reference cannot be looked up are counted apart and get nothing until it is replaced, because the email tells them to use it. The commands trust `payment_status`, so use them only on the live database. For named people only:

```sh
npm run --silent email -- pass person@example.org          # shows who would get it, changes nothing
npm run --silent email -- pass confirm person@example.org  # asks for it, once
npm run --silent email -- pass again person@example.org    # also after another pass email: these words, the same QR
```

Keep `--silent`: without it npm itself prints the addresses and references that were typed. Name people by email address or reference, several at once if needed. These commands use the database in `DATABASE_URL`, and their own output has registration numbers and counts only. A refund before the email goes out stops it. `npm run email -- status` counts the passes; `failed` and `check` mean the same as for other emails.

Passes count towards the 80 emails a day, and at most 20 go out in a day (`PASS_DAILY_LIMIT`). The rest continue the next day. This leaves places for receipts: one that finds none within 23 hours is never sent, while a pass can wait. Receipts that already wait keep their places too. **While the delegate page is open, a pass takes only a place that is not kept for decisions, receipts or sign-in links of paid people.** That leaves 20 a day, shared with "Finish" emails, sign-in links for unpaid people and other abstract emails. On a full day no pass goes out. It stays `waiting` and is tried again after each payment or lookup on the website and in both daily runs, where passes go first. **It never expires, and there is no longest wait:** if other emails take those places every day, it keeps waiting. Anyone who already has their reference can see the pass on the website, under **Check registration**. People added by the organisers get their reference in the same email that waits, so finish the catch-up before the delegate page is switched on. `npm run email -- status` shows how many wait. Raise the limits together with a larger Resend plan. In the daily runs passes go before the "finish" emails.

To stop: empty `PASS_EMAILS_FROM` and redeploy.

### Going live, in this order

Each step needs its own yes from the developer. Stop at the first check that fails.

Go back if a payment or a lookup fails because of passes, a wrong person gets a pass, or anyone gets two emails: first empty `PASS_EMAILS_FROM` and redeploy, then release the earlier version. Leave the table.

| Step | Check |
|---|---|
| 0. The organisers approve the wording of the pass and its two emails, and the developer the design, from the previews | The approval is written down. The website shows the pass from step 2 on |
| 1. Apply `passes.sql` to production: `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/passes.sql`, after checking the host | It ends with `COMMIT`. `npm run email -- status` names the same host and prints empty pass tables instead of "No passes in this database yet". A lookup on the website still works |
| 2. Release, with `PASS_EMAILS_FROM` empty | The deployment is Ready. The developer's own or another agreed registration shows a pass under Check registration, and its QR scans on a phone. `status` shows passes only as `waiting`, and no email went out |
| 3. `npm run --silent email -- test all <test inbox>` | Six lines say `sent`. In a real mail app on a phone and a computer: pictures and QR show, the QR scans, the attachment opens, nothing is in spam. Print one pass and scan the paper |
| 4. Set `PASS_EMAILS_FROM` to the present moment and redeploy | The deployment is Ready. After the next daily run `status` has no pass as `sent` or `sending`, unless someone paid since. The next person who pays gets one receipt and one pass |
| 5. `npm run email -- catch-up` | The groups match what the developer expects (on 2027-01-01: 15 added by the organisers, 2 paid online). Then `catch-up confirm <number>` says as many were asked for. From now on they go out with the next payment or lookup by anyone, or the next daily run, so this step cannot be taken back for long |
| 6. After the next daily run (two days above 20 people, and longer on busy days while the delegate page is open) | `status` shows them all as `sent`, none as `failed` or `check`, and `catch-up` counts nobody from step 5. `sent` means accepted by Resend. In the Resend dashboard, under Emails, compare the number delivered and bounced. For a bounce, correct the address with that person, then `pass again` |
| 7. A day later, `npm run email -- catch-up` again | "paid online" counts 0, or only people who have just paid and whose own email still waits. Someone paid online before the switch whose payment was reported late also shows here. People the organisers added since count too. Confirm again only if everyone it counts should get the email |

# Conference email

Emails go out through Resend. Who is registered is decided in one place, `server/registered.ts`: paid, or added by the organisers. Someone who saves their details and does not pay gets one "Finish your registration" email. It is queued with the details, is due after 30 minutes and goes out with the next daily run, or at once if the same email tries to register again. Just before sending, the server asks Razorpay whether the person has paid; if that cannot be settled, or payments are paused, the email waits. Someone who could not pay at that moment, for example because the next fee is not set yet, gets no email. Once the payment is confirmed the waiting email is removed, and the receipt says that the person is registered. In the table its kind is still `registration_received`, because the first version of the table allows no other name. Two daily runs (`vercel.json`, `/api/cron/emails`) send whatever is still waiting. A standalone server (`npm start`) does the same work itself: when it starts, and five minutes after each run ends.

One connection can register 20 people in a clock hour, so up to 40 around the turn of the hour. One mailbox can register 5 times. Consumer Gmail dot and tag variants on `gmail.com` and `googlemail.com` share this quota and the per-mailbox lookup quota. Other domains retain dots and plus tags. Change the limits in `server/registerHandler.ts`. While registration is closed, delegates can still look up their own registration with its exact email and reference, with 20 lookups per connection and 10 per mailbox in a clock hour. Imported registrations with short or numbered references cannot be looked up until they get a new random reference. The same applies to a reference entered for an abstract or its presenter. Lookup, new abstracts, presenter links and confirmation, and reviewer sign-in need the `form_use` table.

## Set up

1. Apply `emails.sql` once per database, after `db/schema.sql`, with the same database role as `DATABASE_URL`. It adds two tables and can be rerun.
2. Set these on the server: `RESEND_API_KEY`, `EMAIL_FROM` (such as `ISPAE 2027 <noreply@mail.ispae2027.com>`), `EMAIL_REPLY_TO` (the secretariat inbox), `CRON_SECRET` (a long random value) and, once the site has its own address, `SITE_URL`.
3. Until `RESEND_API_KEY` and `EMAIL_FROM` are set, nothing is sent and emails wait in the queue.

To go back to the release before "registered only once paid", first delete the "finish" emails that wait, or the old release sends them as "We have received your registration": `DELETE FROM ispae_2027.email_outbox WHERE kind='registration_received' AND status='queued' AND first_attempt_at IS NULL;`

To undo the database change, apply `emails-rollback.sql`. Registrations are not affected. Lookup, new abstracts, confirming a presenter and reviewer sign-in stop working until `emails.sql` is applied again. The sending history is lost, and so is every email still waiting: applying `emails.sql` again does not bring them back or email older registrations. Run `npm run email -- status` first and send what is waiting.

## Abstract emails

The same queue holds them. Each step of an abstract adds its emails in the transaction that saves the step, and the server sends them after it has answered. While `abstractPortalOpen` is false none goes out; they wait.

| Step | Email to |
|---|---|
| Submission | Author, every active coordinator |
| Assignment, reassignment, reopening | The faculty member who now has it |
| Decision | Author. An acceptance says by when the presenter must be registered and paid, or that nothing more is needed |
| Presenter reminder dates | Author of each accepted abstract whose presenter is not paid |
| Withdrawal | Author, without the reason |
| Restoring | Whoever has to act on it: the faculty member who has it, or every active coordinator if nobody has. The author only if their decision email had not gone out yet |
| Presenter confirmed, later date | Nobody |
| “Cannot review” | Every active coordinator |
| Revision | Author, and the same faculty member, or every coordinator if that person can no longer sign in |
| Faculty invited by a coordinator | That faculty member |
| Passkey set up | That faculty member |

They contain the abstract number, but no title, text, names, remarks or codes. An email that is out of date when its turn comes, such as an assignment that has moved on, becomes `dropped`.

The daily runs queue the reminders on their dates in India, once for each abstract and date. Later runs, up to the deadline, make up for any that are missing: when no run worked on the date, when the abstract was accepted late that day, or when a payment was taken back since. Abstracts accepted after a date do not get the reminder for it. The presenter's status is checked again just before sending. A reminder still waiting when the next one is queued is dropped, and none goes out after the abstract's date. One that was dropped while the abstract was withdrawn is queued again after restoring.

The present Resend plan allows 100 emails a day. The website sends at most 80 in 24 hours (`SHARED_DAILY_LIMIT` in `server/email.ts`), in these shares:

| Email | Share | What the share means |
|---|---|---|
| Decisions, withdrawals and presenter reminders | 20 | Kept for them. More may go out while other places are free |
| Payment receipts | 20 | Kept for them while the delegate page is open. Later receipts may use any free place except those of decisions |
| Sign-in links for paid people | 20 | Kept for them while the delegate page is open, and the most they get |
| Sign-in links for everyone else | 10 | The most they get |
| "Finish your registration" | 10 | The most they get. The rest wait for the next run |
| QR passes | none | They use what is free, at most 20 (`PASS_DAILY_LIMIT`). While the delegate page is open: none on a day when the two rows above are full. While it is not: every place except those of decisions and waiting receipts |
| Other abstract emails: confirmations to authors, notices to faculty and coordinators, invitations | none | They use what is free. While the delegate page is open: up to 20, shared with the three rows above, and none when those have used them. While it is not: up to 40 |

More than 20 receipts in a day can use up the places of sign-in links. They are the only email to someone who has paid, so they go first. A receipt is first tried only within 23 hours of the payment. Beyond the 20 kept places it may find none free in that time, and is then never emailed. The person can still open it under **Check registration**. Emails that wait take no place. At most 60 abstract emails go out in 23 hours, and about 40 at most while the delegate page is open, because notices of a new passkey can go a little beyond it (`ABSTRACT_DAILY_LIMIT` in `server/email.ts`; 23, because the daily runs do not start at the same minute). One submission needs about five emails. **Get a larger plan and raise the limits and shares together before the submission deadline.**

Anyone can submit, so the confirmations alone could fill a day. Twenty of the 60 places for abstract emails are therefore also kept for decisions, withdrawals and presenter reminders (`RESERVED_FOR_DECISIONS`). The notice of a new passkey may use the kept places too, because it is a warning. Submissions themselves are not limited by day.

Every run, daily or straight after a step, takes the most important waiting email first: new passkeys, decisions and withdrawals, presenter reminders, receipts, invitations, assigned faculty, coordinators, and the oldest first within each. One abstract email goes out per second at most.

Under **Emails** on the Abstracts page, coordinators see how many emails are waiting and since when, whether email is set up at all, and which emails were refused, are unclear or could not be put in the queue. They can send those again. They never see registration emails.

## Commands

```sh
npm run email -- preview
npm run email -- test you@example.org
npm run email -- status
npm run email -- retry 12
npm run email -- retry failed
npm run email -- catch-up
npm run --silent email -- pass person@example.org
```

`status`, `retry`, `catch-up` and `pass` use the database in `DATABASE_URL`, also when it comes from `.env`, and print its host first. Check that host. A registration made on a local preview that uses the live database is emailed by the next daily run.

`status` lists emails that need attention. `failed` was refused six times, at least 30 minutes apart, for example because of a wrong address or setting. With the two daily runs on Vercel that takes hours on a busy day and about three days on a quiet one; on a standalone server, which tries every few minutes, about three hours. `check` may or may not have arrived: look it up in Resend before using `retry`, which can send a second copy.

Emails tried in an earlier run are sent after all others, so bad addresses do not hold up the rest.

## Tests

Set `TEST_DATABASE_URL` to an empty throwaway database on your own computer, with `test` in its name, to run the queue and abstract tests. Use a PostgreSQL URL on localhost or 127.0.0.1 without options or a fragment. Each suite creates and removes its own database, so the test role needs permission to create databases. Running Vitest alone without this variable skips those suites.

# Delegate page and updates

`/my-conference` shows people their own registration, payment and abstract status. Those who are registered also see the posts that coordinators write under **Updates** on the Abstracts page. The switch is `delegateDashboardOpen` in `src/config/event.ts`. While it is off, the server refuses every request for it before the database is used.

People sign in with a link sent to the email address on their registration. They are registered once `payment_status` is `paid` or `partially_refunded`, also when the organisers set it by hand. Anyone else sees only their payment and abstract status. The server checks this on every request.

## Set up

1. Apply `delegates.sql` after `db/schema.sql` and `emails.sql`, with the same database role as `DATABASE_URL`. It adds four tables, changes no existing one and can be rerun. The abstract tables may come before or after it. **Check the role before go-live:** the server counts sign-in emails before it sends any email that counts towards the daily limit, also while the page is off. If another role owns these tables, that count fails and all of those emails stop: receipts, passes, "Finish" and abstract emails. Connected as the server's role, `SELECT count(*) FROM ispae_2027.delegate_links;` must answer 0. If it is refused, apply `delegates-rollback.sql` at once and start again with the right role.
2. Set `RESEND_API_KEY`, `EMAIL_FROM` and `ISPAE_ORIGIN` on the server. Links are built from `ISPAE_ORIGIN` only.
3. Keep click tracking off in Resend. It would pass every sign-in link through another address.
4. Coordinators can post only while `abstractPortalOpen` is on, because they sign in through that portal. Delegates see their abstracts only then, too.
5. Turn the page on when few emails went out in the last 24 hours. While it was off, no places were kept for sign-in links. If abstract emails and passes have used them, links can be refused for up to 24 hours after the switch. Look in the Resend dashboard, under Emails, how many were sent. The **Emails** tab shows only those that wait or failed.

## Limits

| Limit | Value | Setting in `server/` |
|---|---|---|
| Links for one mailbox | 3 in a clock hour, 5 a day | `delegateAuth.ts` |
| Link requests from one connection | 20 in a clock hour | `delegateAuth.ts` |
| Sign-in emails for registered people | 20 in 24 hours | `PAID_SIGN_IN_DAILY_LIMIT` in `email.ts` |
| Sign-in emails for people not registered yet (unpaid or refunded) | 10 in 24 hours | `UNPAID_SIGN_IN_DAILY_LIMIT` in `email.ts` |
| Signed in on one device | 30 days | `delegates.sql`, `delegateAuth.ts` |

Sign-in emails count towards the 80 a day above. The table under **Abstract emails** shows every share. **With about 400 delegates, 30 sign-ins a day is few. Get a larger Resend plan before opening the page.**

When other emails have left no place, everyone who asks is told to try again tomorrow. When sign-in emails have used up their own share, no link goes out and the answer stays the usual one. Saying more would show who is registered. The page tells everyone what to do if no email arrives. If a registered person gets no link for this reason, the server log says so, without naming them.

Someone with made-up registrations may still work out whether an address is registered or paid. No record is shown. The developer accepted this on 2027-01-01.

The limit for one connection relies on the `x-forwarded-for` header, which Vercel sets itself. On any other host, put a proxy in front that overwrites this header. Otherwise a visitor can send a new one with each request and avoid the limit. The same holds for the registration and abstract forms.

The daily run deletes links after a day and sign-ins once they have expired.

## Rolling back

1. Set `delegateDashboardOpen` to `false` and release. Registration, payments and abstracts do not depend on it. The tables can stay. If they do, run `TRUNCATE ispae_2027.delegate_links, ispae_2027.delegate_sessions;` **24 hours after the last sign-in email**: links hold that day's count, and an older version neither counts nor deletes them.
2. To go back to a version from before this page, first wait 24 hours after the last sign-in email. The older version does not count those emails, so it could pass the day's limit at Resend.
3. To remove the tables too, first wait 24 hours after the last sign-in email, because they hold that day's count. Then export `ispae_2027.updates` and `ispae_2027.update_events`, then apply `delegates-rollback.sql`. It deletes every post, file and its history for good. Delegates have to sign in again.
