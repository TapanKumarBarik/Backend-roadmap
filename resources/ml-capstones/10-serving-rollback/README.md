# Serving: shadow failure and rollback

Implement `ModelRouter(models, active_version)` in `starter.py`. `models` maps version names to callable scorers accepting one input dictionary. `predict(features, shadow_version=None)` returns `{"version": active_version, "score": score}`. It may call a shadow model, but the caller must still receive the primary result if shadow scoring fails. `activate(version)` changes the active version, retaining the previous one. `rollback()` restores that previous version. Reject an unknown version. Keep a version with every prediction so a rollback can be checked against a known input.

Run `python check.py`. The full capstone also asks for telemetry checks, drift diagnosis, a release checklist and an honest service benchmark.
