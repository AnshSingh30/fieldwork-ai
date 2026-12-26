# Pulse

Check daily order volumes, request counts or other metrics for unexpected shifts. Pulse scores each observation with only the data available before that day. The example includes two spikes and a drop.

## Run

Start Fieldwork with `npm start` from the repository root and choose Pulse. Replace the example with a two-column UTF-8 CSV. Include 22–2,000 consecutive UTC dates in ascending order. A header starting with `date,` is optional.

```csv
date,orders
2026-08-01,312
2026-08-02,417
2026-08-03,410
```

The snippet illustrates the format. Provide at least 22 rows for a score. To score known incidents, add a third column named `anomaly` and use 1 for incidents and 0 for normal days. Labels do not enter the fitted model. The first 21 rows are never scored. Use plain decimal values without thousands separators. Do not fill missing days with zero unless a real observation was zero.

## Method

1. Reserve 21 history days. Before each new observation, fit on the most recent 56 available days.
2. Estimate a daily linear trend using the median daily slope across all pairs of observations falling on the same weekday. Fit a separate median level for each weekday after removing drift.
3. Estimate residual scale from scaled median absolute deviation. Take the larger of the scaled residual deviation and the scaled median absolute weekly change after removing drift. If the latter median is near zero, apply an 80th-percentile floor to handle ties in rounded series. Small numerical floors keep constant signals stable.
4. Mark observations more than 3, 4 or 6 scale units from the forecast. The next-day forecast includes the most recent observation. The band describes a heuristic alert threshold and has no guaranteed coverage.

Run `node --test projects/pulse/engine.test.js` to check example alerts, temporal isolation, input validation and constant values.

## Backtesting

The backtest reports mean absolute error (MAE) and root mean square error across all scored days including incidents. Compare MAE with a forecast equal to the value seven days earlier. The reported skill is one minus the ratio of the model and weekly baseline MAEs. If the weekly baseline is exact, the ratio is undefined and returned as null.

For labeled data, see precision, recall, F1, and alert counts at all three sensitivities. A zero denominator yields null. The JSON export includes confusion counts and daily bounds. Thresholds are heuristic. Avoid choosing a sensitivity on the same data used for final reporting.

The [evaluation](eval.js) uses 20 deterministic 126-day replays plus eight input validation checks. Detection requires at least eight of nine injected events on each passing incident series. Normal-day MAE must be at most 6.2 units for each passing forecast case. This specific error tolerance applies only to these fixtures.

## Limits

Persistent shifts eventually enter the baseline. The model cannot attribute causes or anticipate holidays. Replay historical incidents and seasonal events to set a sensitivity level, track alerts per week and evaluate one-day forecast errors before integrating alerts into operations. No external model receives this series.
