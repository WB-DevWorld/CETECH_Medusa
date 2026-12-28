# Staff: the second sign-in step (CM-067)

A code from the person's phone, after their password. It is Medusa's own (an authenticator app, TOTP). **Off until the owner enters `AUTH_MFA_ENCRYPTION_KEY`.** Shoppers, the shops and the Bridge's key are not touched by it.

## Switching it on (the owner)

Staging first, then production. Each has its own key.

1. In a terminal: `openssl rand -hex 32`. This is the key.
2. **Save the key in the password manager before using it.** It can't be changed later without everybody setting up their phone again, and a restored backup needs the same key.
3. In Dokploy, in the service's Environment: `AUTH_MFA_ENCRYPTION_KEY=<the key>`. On the three production servers the **same** key on each. Deploy, one server at a time.
4. Every person switches on their own step (next part).
5. See who has it: in the `medusa` container, `cd /srv/.medusa/server && /srv/node_modules/.bin/medusa exec ./src/scripts/staff-second-step.js`. It only reads.
6. When it says everybody has it: `STAFF_SECOND_STEP=required`, and deploy. From then on, somebody without it reaches only their own profile.

Medusa refuses to start with a key shorter than 32 characters, with a key that is also `JWT_SECRET` or `COOKIE_SECRET`, and with `required` but no key.

## Each staff member, about two minutes

1. Install an authenticator app (Google Authenticator, Microsoft Authenticator, 2FAS or another).
2. In Medusa Admin: Settings, Profile, "Two-factor authentication", **Enable**. Scan the picture and type the six digits.
3. **Download the ten recovery codes** and keep them away from the phone. Each works once, in place of a code.
4. Sign out and sign in again. Medusa now asks for the code.

New staff, once it is required: Admin says "Access Denied" until they have done this. The sign-in page tells them where to go.

## When something goes wrong

| What | What to do |
|---|---|
| The code is refused | The phone's clock must be on automatic. A code works once: wait for the next |
| Ten wrong codes | That person waits 15 minutes. Recovery codes wait as well |
| Phone lost | "Use a recovery code" on the sign-in page. Then, in the profile, disable and enable it with the new phone (disabling asks for another recovery code) |
| Phone and recovery codes lost | Call the person on a number you already have. Then, in the `medusa` container, the script above with `RESET=<their email>` in front of it. They sign in with the password and set up the new phone |
| The key was lost or changed | Codes from phones stop working; recovery codes still do. Put the old key back, or use `RESET` for each person |

## Staff who join and leave

- **Joining:** Settings, Users, Invite. A sign-in is made only for an address with an open invitation, with a password of at least 12 characters that is not easy to guess. The address must be typed as in the invitation.
- **Leaving:** Settings, Users, delete them. Then look at Settings, Secret API Keys, for keys they made: **a key goes on working until it is revoked.** The readiness check (`launch-readiness.js`) lists such keys.
- Everybody in Admin can do everything: roles belong to Medusa's paid edition. Keep the list short.

## For developers

Rules: [staff-access.ts](../../src/lib/staff-access.ts). Where they are applied: `staffGuard`, `staffRegisterGuard` and `staffPasswordGuard` in [middlewares.ts](../../src/api/middlewares.ts). Test of the whole journey, on a local server only: [smoke-staff-access.mjs](../../scripts/smoke-staff-access.mjs).

Medusa itself limits wrong codes (five for each sign-in, ten for each person in 15 minutes), keeps the phone's secret encrypted and the recovery codes hashed. `medusa user -e ... -p ...` in the container goes past the password rule, so choose a good one there.
