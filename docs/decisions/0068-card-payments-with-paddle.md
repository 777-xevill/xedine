# 0068 — Card payments with Paddle (the plan switches on by itself)

Status: built, not yet live (2026-12-16). The founder: "automatic in a few seconds, like TradeZella or Claude's own
billing, no DM to approve". Zero budget: Paddle costs nothing until a sale, then a share of each payment.

## Decision

1. **Paddle is the card checkout** (a merchant of record: it charges the card, handles tax, renews every month and
   pays the founder out). Starter ($19) and Pro ($27) are bought on the Billing page; the checkout opens on top of
   the page (Paddle.js overlay, so no hosted-checkout approval is needed).
2. **Paddle tells the site, the site switches the plan.** `POST /api/webhooks/paddle` checks Paddle's signature
   (HMAC-SHA256 of `timestamp:body`, five-minute window, no replays), reads the `subscription.*` message and calls
   `public.paddle_set_subscription` with the service role. Active → plan on; past due → payment due; cancelled or
   paused → off. Nobody signed in can call that function (tested), it does nothing when the same news arrives twice,
   and every change is written to `audit_log` with Paddle's reference.
3. **A seal per restaurant.** The page seals the restaurant's id with HMAC and sends both as `custom_data`; the
   webhook accepts a payment only when the seal matches. Without it, anyone could open a checkout with another
   restaurant's id, pay, then cancel, and switch that restaurant's plan off.
4. **Names customers see match the home page**: the database's `growth` is shown as **Pro** (the code already treated
   it as Pro: ADR 0067, and the trial default). Internal codes are unchanged (`starter`, `growth`, `chain`) so no
   migration touches existing rows. **Partner is never sold by card**: it includes the founder's team, so it stays a
   hand-made sale (`admin_set_subscription`); `chain` also needs six branches.
5. **Refund policy page** at `/refund` (Paddle asks for one): the first payment is refunded in full within 14 days;
   a used renewal is not, unless something we built did not work; cancel any time. **The founder must confirm these
   terms** (the 14 days is the usual minimum for a merchant of record).
6. **Not inside the Play Store app** (ADR 0065): the checkout is hidden when the `xedine_app` cookie is set.
7. **Apple Pay / Google Pay** inside Paddle's window needs `payment=(self "https://buy.paddle.com"
   "https://sandbox-buy.paddle.com")` in the Permissions-Policy header (it was `payment=()`).

## Settings (all in `.env.example`)

`PADDLE_CLIENT_TOKEN`, `PADDLE_WEBHOOK_SECRET`, `PADDLE_PRICE_STARTER`, `PADDLE_PRICE_PRO` (all four needed before
"Pay by card" appears); optional `PADDLE_PRICES` (yearly prices), `PADDLE_ENV=sandbox`, `PADDLE_PORTAL_URL`.

## What this does not do (yet)

- **Yearly (25% off) and plan changes**: only monthly prices are wired. A paid plan is changed or cancelled in
  Paddle's customer portal (the page links to it); changing plan from inside Xedine needs Paddle's API.
- **Ordering**: messages are applied in the order they arrive; Paddle sends them in order and retries are safe, but
  an out-of-order retry of an older message could briefly show an older state until the next message.
- **The money**: Paddle pays the founder out by the method set in Paddle → Payouts, which the founder fills in.
  Whether that can be Payoneer is for Paddle's payout page to say. Local restaurants can still pay by bKash by hand.

## Checked

`pnpm typecheck`, `pnpm lint` (0 errors), `pnpm unit` 615/615 (11 new for signatures, the seal, prices and events),
`pnpm db:test:embedded` all pass including the new Paddle function test (service role only, twice is safe, audited).
Not checked: a real checkout (needs the live Paddle account to be verified and prices created).
