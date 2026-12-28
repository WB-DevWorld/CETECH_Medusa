# Customers who sign in to a shop (CM-036)

A signed-in customer of one of our own shops sees their orders and keeps addresses. People sign in with AccessLobby, on the shop's side. Medusa only has to know who the shop says is there. **Off until a shop's key is set.** Guests order as before, with it on or off.

The first version was written by the Complicated Storefront team (their `docs/plan/MEDUSA-CUSTOMER-SIGN-IN.md`). What we changed is at the end.

## How it works

1. The shop's server knows who is signed in, from AccessLobby. It signs a note good for one minute.
2. `POST /auth/customer/shop` with `{"note":"..."}` checks the note with that shop's public key and answers `{"token":"..."}`, Medusa's usual customer token. The token stays on the shop's server.
3. The first time, the token has no customer. The shop calls `POST /store/customers` with the email AccessLobby has confirmed, then signs in again.
4. After that, Medusa's own addresses work with the token: `/store/customers/me`, `/store/customers/me/addresses`, `/store/orders`, and `POST /store/carts/:id/customer`.

The note is a JWT signed with ES256. Header: `alg` `ES256`, `kid` the shop's id. Body: `iss` the shop's id, `aud` `medusa-customer`, `sub` the person's AccessLobby ID, `iat` and `exp` in whole seconds, at most 60 apart.

## What the shop must do

- **Send a confirmed email only.** Medusa can't check it.
- **Put the customer on the basket before saving the address.** Afterwards, Medusa replaces the email typed at checkout with the account's.
- **Show only its own orders.** `/store/orders` lists the customer's orders from the calling shop only (CM-065).
- **Keep the token and the private key on its server**, never in the browser.

## Answers a shop can get

| Answer | When |
|---|---|
| 200 with a token | The note is good. A token without `actor_id` means there is no customer yet |
| 401 on `/auth/customer/shop` | The note is wrong, old, or signed with a key Medusa doesn't have |
| 400 on `/auth/customer/shop` | No shop key is set, so customer sign-in is off |
| 422 on `/store/customers` | Another customer already has this email. The shop asks the person to get in touch |

## Finding a guest's order again (issue 76)

A guest who lost the link to an order types its number and the phone number given at checkout. The shop's server asks:

```
POST /store/orders/lookup     with the shop's publishable key
{ "note": "...", "display_id": 1234, "phone": "024 000 0000" }
```

The note is the one above with two differences: `aud` is `medusa-order-lookup`, and `sub` is not needed. Neither note works in the other's place. **Without the note, anyone could ask from a browser** and then read the whole order with its id, because the publishable key is public.

| Answer | When |
|---|---|
| 200 with `order_id`, nothing else | The order is in a sales channel of the publishable key, and the phone is the one of the delivery address. `024 000 0000`, `+233 24 000 0000` and `233240000000` are the same; otherwise the whole number must match |
| 404 | A wrong phone, a number that doesn't exist, or another shop's order: always the same words |
| 429 | Five wrong tries for that order number in an hour, or 100 for the key. The right phone waits too |
| 400 | The number or the phone is missing |
| 401 | The note is missing, wrong or old |
| 503 | No shop key is set |

The tries are counted in Redis, so all copies of Medusa share the count. The shop limits each visitor itself, because Medusa sees only the shop's server. A shop's private key opens this for every sales channel whose publishable key it uses, so it stays as secret as for sign-in.

## Putting a guest's order into the account they make later (CM-058)

A guest orders, then makes an account and wants that order in it. The shop's server asks, once for each order:

```
POST /store/order-claims     with the shop's publishable key
{ "note": "..." }
```

The note is the sign-in note with these differences: `aud` is `medusa-order-claim`, `order` is the order's id, and `email` is optional. `sub` is the person's AccessLobby ID, as for sign-in. No kind of note works in another's place, and a customer's own token is not looked at.

**The shop proves whose order it is before it signs.** Medusa can't see the browser or the person. It holds the shop to one of two ways:

| What the shop knows | The note | What Medusa checks itself |
|---|---|---|
| This browser made the order a moment ago | no `email` | The order is at most 60 minutes old |
| The person opened the order's private link and is signed in | `email`: their address as AccessLobby has confirmed it now | It is the order's email. Capitals don't matter |

The link alone is never enough: people pass it on, and an account shows the address and phone number. Never send an email the person only typed.

| Answer | When |
|---|---|
| 200 with `order_id` | The order is in the account now, or was already. Asking again is safe |
| 404 | Everything else about the order, always in the same words: it doesn't exist, belongs to another shop, to somebody's account, is too old, or has another email |
| 409 `no_customer` | The person has no customer record yet. Make it first (`POST /store/customers`). Said before the order is looked at |
| 401 | The note is missing, wrong or old |
| 503 | No shop key is set, or this shop has no `channels` in the setting |

- **Only the order's customer changes**, with a line in its history that names both customers and the shop. Email, prices, payment, addresses, delivery and stock stay. No message goes to the shop or the Commerce Bridge. The Bridge sees a newer `updated_at` in its hourly read.
- **It works in any state**, also for an unpaid or a cancelled order. Mobile Money goes on as before: the waiting screen asks for the order's email, and the limit of one unpaid order goes by email and phone (CM-045), so an account doesn't get round it.
- **One order at a time.** Other orders of the same guest stay where they are.
- **Taken once.** If two people ask, the first has it. There is no button to give it back; the history holds what is needed to put it right by hand.
- **Known limit:** a guest who types somebody else's address at checkout sends that person the order's messages. If they get the private link too and have confirmed that address, they can take the order. They could read it already.

## Setting

`SHOP_SIGN_IN_KEYS`: each shop server's **public** key, by shop id, on one line. In Dokploy, keep the single quotes:

```
SHOP_SIGN_IN_KEYS='{"<shop id>":{"kty":"EC","crv":"P-256","x":"...","y":"..."}}'
```

To let a shop put orders into accounts, add its sales channels' ids beside the key: `"channels":["sc_..."]`. The publishable key can't say which shop is asking, because everyone can read it. Without `channels`, sign-in works and this call answers 503.

Then deploy. On the three production servers it must be the same on each. Medusa refuses to start with a wrong value, and with a private key.

- **One pair for each shop and environment.** Whoever holds a shop's private key can sign in as any customer who uses this way in. Staging's key must never be on production.
- **Changing a key:** replace the value and deploy, together with the shop's new private key. Between the two, signing in fails and guests can still order.
- **Switching it off:** empty the value and deploy. No new sign-ins; a token already given out works for up to a day. Customers, addresses and orders stay.

## Not covered

Orders made as a guest are not added to an account by themselves, even with the same email; the shop asks for each one (above). Trade prices for a customer's group are in [STOREFRONT-GUIDE.md](STOREFRONT-GUIDE.md#trade-prices). There are no business limits, and no "delete my account". A person whose AccessLobby email changes keeps the old one in Medusa.

## What we changed from the first version

1. Two first visits at the same moment make one record, and both work.
2. A customer account can only be made by someone a shop signed in (`src/workflows/hooks/shop-customers-only.ts`).
3. Asking for an order to be moved to another customer (`POST /store/orders/:id/transfer/request`) is closed. Medusa 2.24.0 showed the order to whoever asked (CVE-2026-154363). We run 2.24.3, which fixes that; the address stays closed because no shop uses it.
4. The keys are checked when Medusa starts, with the other settings, and a private key is refused.

The address, the note, the setting's name and its form are as they wrote them, so the shop's side needs no change.

## Tests

`test/shop-sign-in.test.ts` covers notes and keys, `test/order-lookup.test.ts` phone numbers and tries, `test/order-claim.test.ts` who may take an order. `scripts/smoke-order-claim.mjs` puts orders into accounts, also two people at once. `scripts/smoke-sign-in.mjs` plays the shop against a running Medusa, in CI: refused notes, first visits, two people, addresses, orders, a guest order and finding it again. A real AccessLobby sign-in is not part of either.
