# 0071: Card payments with Polar

Date: 2026-12-16 · Status: accepted (founder)

## Context
Paddle (ADR 0068) refused the domain. Polar approved the account after ADR 0070. The founder: "connect Polar".

## Decision
- Starter ($19) and Pro ($27) are paid on Polar's hosted checkout. The server creates each checkout, so the
  restaurant comes from the signed-in member, and carries a seal (`POLAR_SEAL_SECRET`, never changed).
- `POST /api/webhooks/polar` checks the signature, then calls `polar_set_subscription` (service role only,
  idempotent, audited as `subscription.polar`). The subscription's own status decides: a cancellation at the
  period end stays on until Polar ends it.
- When Polar is set up the Billing page shows only Polar. The Paddle code stays, unused while Polar is set.
- Managing or cancelling opens Polar's customer portal. Nothing about payment shows inside the Play app.
- The refund page names Polar.

## Limits
As with Paddle, messages are applied in the order they arrive; a late retry of an old message could show an
older state until the next one. Changing between Starter and Pro happens in Polar's portal. Partner is not
sold by card.
