# Margin Strategy Lab | Foundation v0.1

Premium **standalone** module, initially Tradier. This package is designed to
share dataset services with Probability Station without altering that station.

## Status
- Contract interfaces: added.
- Tradier **response normalizers**: added and ready for trusted backend inputs.
- Read-only disconnected adapter: added.
- Live API connection: **not implemented**. No account or token required.
- Margin formulas, live IV feed, live chain, order routing: **not implemented**.
- A zero dividend, missing IV or zero margin requirement must never be invented.

## Data path (planned)
1. Backend service authenticates to Tradier and loads /markets/quotes,
   /markets/options/expirations, /markets/options/chains?greeks=true.
2. Backend optionally loads /accounts/{id}/balances with user's permission.
3. Runtime validator normalizes raw payloads using tradierAdapter.ts.
4. Broker-independent risk engine consumes typed records.
5. Strategy UI displays observed IV, provenance/time and delayed/stale status.
6. Broker-specific margin adapter is separate from probabilities and payoff.

Use a server-side integration for secrets; do not commit keys or expose bearer
tokens in browser JS or GitHub Pages. Production OAuth/multi-user access and
redistribution rights need independent approval.

## Important boundaries
- Contract multiplier, settlement and exercise style remain unknown unless
  validated for the precise contract; do not assume SPX equals SPY.
- Broker buying power is NOT margin approval for a particular short option.
- Tradier Greeks/IV can be delayed; source time must be displayed.
- Historical seasonal strike probabilities are not implied probabilities.
- Allocation default of 1/3 is a configurable risk budget, not broker policy.
- No orders or auto trading in this package.

Docs:
- https://docs.tradier.com/brokerage-api/markets/get-options-chains
- https://docs.tradier.com/account-details/get-account-balance

## Dedicated preview deployment
- Workflow: .github/workflows/build-margin-lab-preview.yml
- Intended isolated URL after a successful GitHub Actions build:
  https://piergiorgiorocchini-maker.github.io/optioncrafted-tools-demo/margin-preview/#/margin-lab
- The existing platform-preview is not replaced; the branch remains separate.
- Link is **not confirmed live** until compiled margin-preview/index.html appears on main.
