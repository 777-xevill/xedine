# 0074: Card payments with Creem, paid out in USDC

Date: 2026-12-22 · Status: accepted (founder)

## Context
The founder wants to be paid in crypto and says their lawyer has agreed. Customers should still pay the
ordinary way. Checked on 2026-12-22 (provider docs):
- **Creem**: merchant of record (taxes covered); customers pay by card, Apple Pay or Google Pay; payout by bank
  or **USDC on Polygon (2% of the payout)**; Bangladesh is a supported country. No PayPal at checkout. The
  Xedine store already exists and was submitted for review on 2026-12-16.
- **Polar** (ADR 0071): live, pays to a bank only. Stripe's USDC payout for Express accounts does not list
  Bangladesh.
- **Whop**: crypto payouts happen only when the customer paid in crypto; card money goes to a bank.
- **NOWPayments**: customers pay in crypto; card payments only through an on-ramp with its own business check.
- No provider found takes PayPal from customers and pays a Bangladesh seller in crypto.

## Decision
- Starter and Pro (monthly and yearly) can be sold on Creem's hosted checkout. The server creates each checkout,
  so the restaurant comes from the signed-in member, and carries a seal (`CREEM_SEAL_SECRET`, never changed).
- `POST /api/webhooks/creem` checks `creem-signature` (hex HMAC-SHA256 of the raw body), reads
  `checkout.completed` and `subscription.*`, then calls `creem_set_subscription` (service role only,
  idempotent, audited as `subscription.creem` with the Creem customer id). The subscription's own status
  decides; `scheduled_cancel` stays on until the period ends.
- When Creem's five settings exist, the Billing page sells through Creem instead of Polar. Until then nothing
  changes. "Manage my payment" opens the portal of whichever partner took the latest payment.
- The founder picks USDC payout and enters the Polygon wallet address in Creem themselves. The wrong network
  loses the money. No seed phrase is ever shared.
- The refund page names Polar and Creem.

## Limits
Messages are applied in the order they arrive, as with Polar. Creem asks for its moderation step on features
that make or edit pictures: poster cut-outs are told to Creem, as with every provider (ADR 0069, 0070).
Partner is not sold by card.
