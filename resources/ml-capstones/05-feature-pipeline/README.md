# Feature pipeline: point-in-time lookup

For each prediction request, return the most recent feature value whose event and availability times are both no later than the request's `as_of` time. Return `None` when none qualifies. If two records have the same event time, use the later availability time. Times are integer minutes in this constructed fixture.

Implement `point_in_time(events, requests)` in `starter.py`. Each event has `entity`, `event_time`, `available_at`, and `value`; each request has `entity` and `as_of`. Return a list in request order. Do not read a target label. The checker includes a feature that occurred early but arrived late and an event from the future.

Run `python check.py`. Then use the capstone rubric to inspect joins, transformations fitted per fold, feature freshness, and serving consistency on a larger dataset.
