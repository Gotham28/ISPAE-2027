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
