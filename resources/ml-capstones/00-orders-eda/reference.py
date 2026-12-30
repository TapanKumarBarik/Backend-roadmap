def clean_orders(rows):
    seen = set()
    clean = []
    duplicates = invalid = 0
    for row in rows:
        if row["order_id"] in seen:
            duplicates += 1
            continue
        seen.add(row["order_id"])
        if not row["customer_id"] or row["amount"] is None or row["amount"] < 0 or row["ordered_at"] is None:
            invalid += 1
            continue
        clean.append(dict(row))
    return clean, {"duplicates": duplicates, "invalid": invalid, "kept": len(clean),
                   "total_amount": sum(row["amount"] for row in clean)}
