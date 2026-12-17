# Proposal (not deployed): save closing quotes for CBB (and MLB next spring)

Lab measurement, not a bet. Waiting on Jack ("ship it" in a Claude chat).

**Finding (17 Dec 2026, read-only):** `betting_quote_snapshots` holds 0 rows for
`cbb` and `mlb` (NFL ~154k, CFB ~184k, NBA ~5k). So CLV cannot be measured for
CBB at all, in season now.

**Smallest change:** in `supabase/functions/sports-hub-ai/signals.ts`, the NBA
path already quotes within 3 h of tip (`NBA_QUOTE_WINDOW_MS`, v352). Add `cbb`
to the same quote-only branch (no decision rows, no research sides), with the
same 3 h window and the existing idempotent upsert. Needs the sport check on
`betting_quote_snapshots` widened to include `cbb` (one migration), then the
shim repinned. Egress: ~1 small row per market per CBB game per run inside 3 h.

**Measure after:** share of settled CBB official picks with a DraftKings quote
≤60 min before tip (target ≥ 70%, same rate NBA reaches: 275 of 393).
