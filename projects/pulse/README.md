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

The snippet illustrates the format. Provide at least 22 rows for a score. Use plain decimal values without thousands separators. Do not fill missing days with zero unless a real observation was zero.

## Method

1. Reserve 21 history days. Before each new observation, fit on the most recent 56 available days.
2. Estimate a daily linear trend using the median difference between observations seven days apart. Fit a separate median level for each weekday after removing drift.
3. Estimate residual scale from scaled median absolute deviation. Use the upper quintile boundary of absolute weekly changes after removing drift as a floor to reduce false alarms from short, quantized histories. Small numerical floors keep constant signals stable.
4. Mark observations more than 3, 4 or 6 scale units from the forecast. The next-day forecast includes the most recent observation. The band describes a heuristic alert threshold and has no guaranteed coverage.

Run `node --test projects/pulse/engine.test.js` to check example alerts, temporal isolation, input validation and constant values.

## Limits

Persistent shifts eventually enter the baseline. The model cannot attribute causes or anticipate holidays. Replay historical incidents and seasonal events to set a sensitivity level, track alerts per week and evaluate one-day forecast errors before integrating alerts into operations. No external model receives this series.
