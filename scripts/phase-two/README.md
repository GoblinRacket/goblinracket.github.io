# Phase 2 research · December 31, 2026

Frozen baseline [v1.17.1](https://github.com/GoblinRacket/goblinracket.github.io/commit/c3820d77c8c33e778edfde0ec0bc5a891b285243). Research only. Nothing here is imported by the website.

## Reproduce

Use Node 20+, Python 3 and NumPy 1.25+ from this directory. ARCHIVE must contain the 16 hourly us-2-113 partitions (0.gz through 15.gz) at the same end hour. The Dec 31 archive ended at 22:00 UTC. Hourly market files rotate. The results below refer to that snapshot.

```sh
node test.cjs
for part in dev check; do
  node replay.cjs "$ARCHIVE" "$part" > "$part.ndjson"
  node candidate.cjs < "$part.ndjson" > "$part.results"
  python3 report.py "$part.results"
done
# Exploratory weight search only. Never tune against check.
python3 score.py dev.ndjson
```

Thursday, January 7, use a fresh archive ending at or after 22:00 UTC for a full non-overlapping evaluation week. For the 11 AM Central review, flag any overlap and wait for the complete week before treating results as independent. Replay the frozen candidate before trying new weights.

## Comparison results

These are retrospective price comparisons from US PvP Horde. Phase 1 had already examined this week. Candidate selection used the dev item group. The check group uses different item IDs during the same week. The 95% intervals below resample paired items 4,000 times. They cannot capture common market shocks or variation between weeks.

| Measure | v1.17.1 | Candidate | Change in points | 95% interval |
|---|---:|---:|---:|---:|
| Buy signals | 189/659 | 380/899 | +13.59 | +10.74 to +16.33 |
| Buy timing | 1551/3291 | 1522/3291 | -0.88 | -2.49 to +0.58 |
| Sell timing | 887/1865 | 888/1865 | +0.05 | -0.91 to +1.07 |

Buy hit means the ask three hours later exceeded the entry after a 5% fee and the final hour had positive estimated sales. Of 130,025 eligible decisions, 4,895 met that test (3.76%). The candidate kept 544 existing signals, removed 115 and added 355. Distinct items fell from 466 to 418. Median hypothetical change after fees rose from 4.50% to 7.96% (6.55 to 10.65 copper per unit). This is based on posted asks regardless of whether a sale occurred. Historical listing counts and executable depth are unavailable. Inventory removals may include cancellations.

A heatmap wins if its three picks have a median ask strictly better than the next week's median. We require at least 120 qualifying historical slots and 120 observations in the evaluation week. Each evaluation uses the same items for both algorithms with all three prices available. Buy ties numbered 410 then 421. Sell ties numbered 202 then 206. Across both timing tests, median advantage in copper was zero. For Black Lotus the Buy advantage fell from 46.94 to 45.30 silver per unit. Sell advantage after fees rose from 21.76 to 33.62 silver. Keep both production rankings.

## Frozen scoring

Buy first requires active sales, forecast demand, adequate history, at least 3% upside after fees against both medians, no crash beyond 45% and no supply growth above 35% in three hours. Existing Sell calls are protected. Candidate points are capped per component.

| Factor | Points |
|---|---:|
| Fraction of active sales hours over seven days | 25 |
| Prior rebounds near this price with estimated sales, smoothed | 25 |
| Discount against the 24-hour median | 15 |
| Share of daily observations clearing the fee | 10 |
| Forecast demand relative to current stock | 10 |
| Demand acceleration | 5 |
| Supply reduction | 5 |
| Price stability | 5 |

The candidate requires 75 points for a new Buy or 45 to retain a baseline Buy. The points are a ranking score, not calibrated probabilities. Do not deploy before checking another week and the effect on less liquid items.

Buy timing tests 60% price, 10% stock, 20% hour of day across days, and 10% adjacent-hour pricing. Sell timing tests 60% price, 30% sales, and 10% consistency above the day's median. The unavailable or sparse slot rules stay in place. Fewer than three qualifying picks falls back to the baseline. Buy Materials is excluded.
