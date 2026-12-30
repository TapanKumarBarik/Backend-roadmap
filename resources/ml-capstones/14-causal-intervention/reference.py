from collections import defaultdict


def difference_in_differences(rows):
    cells = defaultdict(list)
    for row in rows:
        key = (row["group"], row["period"])
        if key not in {("treated", "pre"), ("treated", "post"),
                       ("control", "pre"), ("control", "post")}:
            raise ValueError("Unexpected group or period")
        cells[key].append(row["outcome"])
    required = (("treated", "pre"), ("treated", "post"),
                ("control", "pre"), ("control", "post"))
    if any(not cells[key] for key in required):
        raise ValueError("Every group-period cell needs an observation")
    means = {key: sum(cells[key]) / len(cells[key]) for key in required}
    effect = ((means[("treated", "post")] - means[("treated", "pre")])
              - (means[("control", "post")] - means[("control", "pre")]))
    return effect, means
