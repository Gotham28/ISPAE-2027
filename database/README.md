# Abstract portal

Use Node.js 22.13 or later. Set `DATABASE_URL` only on the server and in the organiser’s private environment.

## Database files

Apply in this order, once per database, with the same database role as `DATABASE_URL`. Every file can be rerun.

1. `db/schema.sql`: registrations
2. `abstracts.sql`, then `reviewers.sql`: the first abstract tables
3. `emails.sql`: the email queue
4. `abstract-workflow.sql`: coordinators, faculty, assignment, history, account log. Also the list of paid registrations. Stops without changes if it finds an old “Accepted” abstract, which does not say oral or e-poster. An old “Rejected” stays rejected.
5. `abstract-emails.sql`: abstract emails in the same queue

The files give up after five seconds if a table is in use. Nothing has changed then, so run the file again.

### Deploying

Keep both abstract switches closed. Apply 4 and 5 first, then deploy the new server. The earlier server version keeps sending registration emails on the new tables, also while abstract emails are waiting. If the new server starts before the files are applied, registrations and their emails still work.

### Rolling back

1. Close `abstractPortalOpen` and `abstractSubmissionsOpen`.
2. Export `ispae_2027.abstracts`, `abstract_history`, `reviewers`, `account_events`, `paid_registrations` and `email_outbox`.
3. Deploy the earlier server version.
4. Apply `abstract-emails-rollback.sql`. It removes the abstract emails and keeps every registration email.
5. Only if the workflow itself must go: `abstract-workflow-rollback.sql`. It removes assignments, history, the account log, the list of paid registrations, and every account that was added, invited, deactivated or given a passkey since, or was ever given an abstract or changed one. Accepted abstracts must be decided again before a second migration; the file says how. The earlier version shows author names to every account, so these must not remain. It refuses to run before step 4.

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

Nobody can be given an abstract that was sent from their own email address. An author who registered with a different address is not recognised.

To enrol, open the Abstracts page, choose **Reviewer sign-in**, then **Use invitation**, and create a passkey. Later choose **Sign in with passkey**. Sessions last 30 minutes. A notice five minutes before the end offers to sign in again. Unsent remarks stay in the page's memory for that person, abstract and version until the page is closed or reloaded. Sign out before leaving a shared device.

## Public deployment

Serve the Node handler at `/api/abstracts` on the same HTTPS origin as the website. Set `ISPAE_ORIGIN` on the server and on the organiser’s command line to the exact public origin such as `https://conference.example.org` without a trailing slash. Preserve the original Host header. Use separate databases for local tests and production. Issue invitations for the public origin after deployment. Local passkeys cannot be used there.

**Decide the final address before inviting anyone.** Accounts and passkeys belong to one address. After a change of `ISPAE_ORIGIN`, earlier accounts cannot sign in or get emails, and everyone must be invited again. The Faculty tab and `list` then show how many are affected. Without `ISPAE_ORIGIN`, coordinators get no email.

## Who may submit, and when

Only a registration listed in `ispae_2027.paid_registrations` (registration, time, source) may send a new abstract. A verified live capture adds a Razorpay confirmation. A full refund removes that confirmation. A partial refund retains existing access. Test Mode payments never grant access. Status checks and revisions do not need it.

| Date, in India | Value | Setting in `src/config/event.ts` |
|---|---|---|
| Opens | 1 March 2027, 00:00 | `ABSTRACT_OPENS_ISO` |
| Closes | 15 August 2027, 23:59:59 | `ABSTRACT_DEADLINE_ISO` |
| Authors told by | 31 August 2027 | `ABSTRACT_NOTIFY_BY_ISO`: a reminder for coordinators, blocks nothing |
| Last revisions | Not decided | `ABSTRACT_REVISIONS_UNTIL_ISO`: empty, no limit |

The server checks the dates. A closed switch wins over them.

A rejection needs remarks and is final for the author. A coordinator can reopen it with a reason, like an acceptance. One from before the migration has no faculty member, so reopening puts it under To assign.

## Limits

| Limit | Value | Setting |
|---|---|---|
| Abstracts for one registration | 2 | `ABSTRACTS_PER_REGISTRATION` in `src/config/event.ts`. Rejected ones count; `REJECTED_ABSTRACTS_COUNT` changes that |
| Attempts to submit in an hour from one connection | 20 | `HOURLY_ABSTRACTS` in `api/abstracts.ts` |
| Sign-in attempts in an hour from one connection | 60 | `HOURLY_SIGN_INS` in `reviewerAuth.ts` |

A hospital or conference network can count as one connection. The connection address itself is not stored.

Keep request bodies, cookies and invitation command output out of logs. Invitations and session identifiers are temporary credentials. Author tracking codes still grant access to their individual submissions.

# Conference email

Emails go out through Resend. A registration adds its "registration received" email to a queue in the same transaction, then the server tries to send it. Two daily runs (`vercel.json`, `/api/cron/emails`) send whatever is still waiting.

One connection can register 20 people in a clock hour, so up to 40 around the turn of the hour. One mailbox can register 5 times. Only consumer Gmail and Googlemail aliases share that limit across dots and plus tags. Dots and tags remain significant on institutional domains. Change both limits in `server/registerHandler.ts`. While registration is closed, delegates can still look up their own registration: 20 lookups per connection and 10 per mailbox in a clock hour. Lookup requires the actual registered email and reference. Imported registrations with short or numbered references cannot be looked up until they get a new random reference. The same applies to submitting an abstract. Lookup, new abstracts and reviewer sign-in need the `form_use` table.

## Set up

1. Apply `emails.sql` once per database, after `db/schema.sql`, with the same database role as `DATABASE_URL`. It adds two tables and can be rerun.
2. Set these on the server: `RESEND_API_KEY`, `EMAIL_FROM` (such as `ISPAE 2027 <noreply@mail.ispae2027.com>`), `EMAIL_REPLY_TO` (the secretariat inbox), `CRON_SECRET` (a long random value) and, once the site has its own address, `SITE_URL`.
3. Until `RESEND_API_KEY` and `EMAIL_FROM` are set, nothing is sent and emails wait in the queue.

To undo the database change, apply `emails-rollback.sql`. Registrations are not affected. Lookup, new abstracts and reviewer sign-in stop working until `emails.sql` is applied again. The sending history is lost, and so is every email still waiting: applying `emails.sql` again does not bring them back or email older registrations. Run `npm run email -- status` first and send what is waiting.

## Abstract emails

The same queue holds them. Each step of an abstract adds its emails in the transaction that saves the step, and the server sends them after it has answered. While `abstractPortalOpen` is false none goes out; they wait.

| Step | Email to |
|---|---|
| Submission | Author, every active coordinator |
| Assignment, reassignment, reopening | The faculty member who now has it |
| Decision | Author |
| “Cannot review” | Every active coordinator |
| Revision | Author, and the same faculty member, or every coordinator if that person can no longer sign in |
| Faculty invited by a coordinator | That faculty member |
| Passkey set up | That faculty member |

They contain the abstract number, but no title, text, names, remarks or codes. An email that is out of date when its turn comes, such as an assignment that has moved on, becomes `dropped`.

The present Resend plan allows 100 emails a day. Registrations always go first. At most 60 abstract emails go out in 23 hours (`ABSTRACT_DAILY_LIMIT` in `server/email.ts`; 23, because the daily runs do not start at the same minute), and none once 80 emails of any kind have gone out or registrations are waiting for those places (`SHARED_DAILY_LIMIT`). One submission needs about five emails. **Get a larger plan and raise both limits before the submission deadline.**

Every run, daily or straight after a step, takes the most important waiting email first: new passkeys, authors, invitations, assigned faculty, coordinators, and the oldest first within each. One abstract email goes out per second at most.

Under **Emails** on the Abstracts page, coordinators see how many emails are waiting and since when, whether email is set up at all, and which emails were refused, are unclear or could not be put in the queue. They can send those again. They never see registration emails.

## Commands

```sh
npm run email -- preview
npm run email -- test you@example.org
npm run email -- status
npm run email -- retry 12
npm run email -- retry failed
```

`status` and `retry` use the database in `DATABASE_URL`, also when it comes from `.env`, and print its host first. Check that host. A registration made on a local preview that uses the live database is emailed by the next daily run.

`status` lists emails that need attention. `failed` was refused six times, at least 30 minutes apart, for example because of a wrong address or setting. On a busy day that takes hours, on a quiet one about three days. `check` may or may not have arrived: look it up in Resend before using `retry`, which can send a second copy.

Emails tried in an earlier run are sent after all others, so bad addresses do not hold up the rest.

## Tests

Set `TEST_DATABASE_URL` to an empty throwaway database on your own computer, with `test` in its name, to run the queue and abstract tests. Use a PostgreSQL URL on localhost or 127.0.0.1 without options or a fragment. Each suite creates and removes its own database, so the test role needs permission to create databases. Running Vitest alone without this variable skips those suites.
