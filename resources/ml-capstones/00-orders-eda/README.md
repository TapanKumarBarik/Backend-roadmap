# Orders EDA: clean records and report quality

Implement `clean_orders(rows)`. Each row contains `order_id`, `customer_id`, `amount`, and `ordered_at`. Keep the first row for each order ID. Drop rows with a missing customer, a negative amount, or a missing date. Return `(clean_rows, report)` with rows in input order and a report containing `duplicates`, `invalid`, `kept`, and `total_amount`. Count a duplicate before checking its other fields.

Run `python check.py`. For the full EDA assignment, explain the chosen cleaning rules, inspect distributions and missingness, and write a short findings report. This fixture is constructed.
