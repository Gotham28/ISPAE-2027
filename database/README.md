# Reviewer access

Use Node.js 22.13 or later. Apply `abstracts.sql` followed by `reviewers.sql` once per database. Both scripts can be rerun. Set `DATABASE_URL` only on the server and in the organiser’s private environment. The former `ISPAE_REVIEW_KEY` has no effect.

## Local testing

Run `npm run build` followed by `npm run preview`. Use [localhost](http://localhost:4187/abstracts) for passkeys. For another local port, set `ISPAE_ORIGIN` to the exact localhost origin for both the preview and the organiser command. The preview uses the database in your environment.

## Invite a reviewer

From the project directory, run the following command with the reviewer’s actual address.

```sh
npm run reviewer -- invite reviewer@example.org
```

The command displays a single-use invitation. Send it privately to the intended reviewer. It expires in 24 hours. Rerun the command to replace an unused invitation. The address labels the account. Whoever receives the invitation can enrol, so verify the recipient before sharing it.

On the Abstracts page, choose **Reviewer sign-in**, then **Use invitation**. Enter the code and create a passkey on your device. For subsequent visits choose **Sign in with passkey**. Sessions expire after 30 minutes. Sign out before leaving a shared device.

## Revoke or replace a passkey

```sh
npm run reviewer -- revoke reviewer@example.org
```

This removes the account, unused invitation and active sessions on the configured origin. To replace a lost device, revoke access and issue a new invitation.

## Public deployment

Serve the Node handler at `/api/abstracts` on the same HTTPS origin as the website. Set `ISPAE_ORIGIN` on the server and on the organiser’s command line to the exact public origin such as `https://conference.example.org` without a trailing slash. Preserve the original Host header. Use separate databases for local tests and production. Issue invitations for the public origin after deployment. Local passkeys cannot be used there.

Keep request bodies, cookies and invitation command output out of logs. Invitations and session identifiers are temporary credentials. Author tracking codes still grant access to their individual submissions.

# Conference email

Emails go out through Resend. A registration adds its "registration received" email to a queue in the same transaction, then the server tries to send it. Two daily runs (`vercel.json`, `/api/cron/emails`) send whatever is still waiting.

One connection can register 20 people in a clock hour, so up to 40 around the turn of the hour. One mailbox can register 5 times: `name+1@` and `na.me@` count as `name@`. Change both limits in `server/registerHandler.ts`. While registration is closed, delegates can still look up their own registration: 20 lookups per connection and 10 per email address in a clock hour. Imported registrations with short or numbered references cannot be looked up until they get a new random reference. Lookup needs the `form_use` table.

## Set up

1. Apply `emails.sql` once per database, after `db/schema.sql`, with the same database role as `DATABASE_URL`. It adds two tables and can be rerun.
2. Set these on the server: `RESEND_API_KEY`, `EMAIL_FROM` (such as `ISPAE 2027 <noreply@mail.ispae2027.com>`), `EMAIL_REPLY_TO` (the secretariat inbox), `CRON_SECRET` (a long random value) and, once the site has its own address, `SITE_URL`.
3. Until `RESEND_API_KEY` and `EMAIL_FROM` are set, nothing is sent and emails wait in the queue.

To undo the database change, apply `emails-rollback.sql`. Registrations are not affected. Lookup stops working until `emails.sql` is applied again. The sending history is lost, and so is every email still waiting: applying `emails.sql` again does not bring them back or email older registrations. Run `npm run email -- status` first and send what is waiting.

## Commands

```sh
npm run email -- preview
npm run email -- test you@example.org
npm run email -- status
npm run email -- retry 12
npm run email -- retry failed
```

`status` and `retry` use the database in `DATABASE_URL`, also when it comes from `.env`, and print its host first. Check that host. A registration made on a local preview that uses the live database is emailed by the next daily run.

`status` lists emails that need attention. `failed` was refused in six runs, for example because of a wrong address or setting. `check` may or may not have arrived: look it up in Resend before using `retry`, which can send a second copy.

Emails tried in an earlier run are sent after all others, so bad addresses do not hold up the rest.

## Tests

Set `TEST_DATABASE_URL` to an empty throwaway database on your own computer, with `test` in its name, to run the queue tests. They empty its tables. Without it they are skipped.
