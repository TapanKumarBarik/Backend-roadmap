# Machine Learning upgrade tracker

The curriculum has 162 written lessons across 15 tracks. Every lesson has a mapped quiz. The shared Python Refresher is the first entry in the sidebar and has its own lesson count.

| Track | ML lessons | Review work in place |
| --- | ---: | --- |
| 00 | 13 | Python entry point, data dictionary, SQL to pandas and the orders project |
| 01 | 11 | First model, task and model choice, costs and abstention |
| 02 | 14 | Notation, shapes, numerical stability and gradient descent pilot |
| 03 | 15 | Residual checks, GLMs, naive Bayes, KNN and model selection |
| 04 | 11 | Decision-tree pilot, churn capstone and a shared-split comparison with logistic regression |
| 05 | 14 | Pipelines pilot, high cardinality, geospatial data, label quality and feature freshness |
| 06 | 10 | Stability, anomaly threshold exercise and segmentation assignment |
| 07 | 10 | Forecasting arithmetic fix, sparse demand exercise and forecasting assignment |
| 08 | 10 | Candidate recall exercise and ranking assignment |
| 09 | 9 | Actual logging probabilities, overlap exercise and bandit assignment |
| 10 | 10 | Simulation clearly identified, rollback exercise and deployment assignment |
| 11 | 9 | Six-gate experiment capstone and paired comparison exercise |
| 12 | 9 | Strong-convexity correction, gradient check and optimiser capstone |
| 13 | 8 | Fairness verdict aligned with its gates, subgroup exercise and audit assignment |
| 14 | 9 | Privacy and causal study routes, sensitivity exercise and intervention capstone |

The [curriculum overview](../content/ml/README.md) links three study routes. The [practice workbook](../content/ml/PRACTICE.md) contains checks by track, applied exercises and the lesson quiz index. The [churn project](../content/ml/PROJECT.md) connects the foundation and production assignments.

## This pass

- All 15 capstones now link downloadable standard-library Python starter and checker bundles. The [bundle sources](../resources/ml-capstones/README.md) and [deterministic builder](../scripts/dev/build-ml-capstone-downloads.py) are in the repository. Each checker was run against its reference implementation and against a clean extraction of its download. These checks cover one capstone skill each; the lesson rubric remains the full assignment. The bundles for Tracks 00–04, 12 and 14 are optional warm-ups because those capstones already contain fuller milestone checks.
- The opening lessons in Tracks 06, 07, 08, 09 and 10 now have a beginner reading route, a small constructed example and a runnable Python block with verified output. Track 06's k-means introduction also now distinguishes an expected initialization bound from a guarantee for every run and links primary and implementation sources.

## Editorial work to continue

The [ML lesson standard](ML_LESSON_STANDARD.md) is the guide for full rewrites. The five original pilots demonstrate the approach. The table records targeted work on each track. It does not certify that every older lesson meets the standard. A structural scan found 23 of 162 lessons with the complete v4 opening block before this pass. The five new entry routes above still need a full v4 section-by-section pass. Of the 162 lessons, 135 contain an interactive `play` marker, but several reuse one track-wide lab, so presence alone is not evidence of a lesson-specific exercise.

- Roll the worked-example-first structure through the remaining legacy lessons, starting with dense lessons in Tracks 04?10 and then the advanced tracks. Keep published paths stable.
- Check runnable snippets and quoted performance numbers against their stated environment. Review the primary sources for claims being kept in the lesson.
- Add lesson-specific visual or interactive exercises where the current activity does not teach the main concept. Validate each activity once at phone width and with keyboard navigation.
- Expand the eight later capstone bundles into full assignment checkers where feasible. The small bundled checks do not validate their production architecture or human-reviewed rubric.
