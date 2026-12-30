# Machine learning capstone starter packs

Each folder is an independent, standard-library Python exercise. Download the zip linked from its capstone lesson, extract it, fill in `starter.py`, and run `python check.py`. The checker uses small constructed fixtures so it runs without a dataset download or a paid service. It checks the core invariant, not every item in the capstone rubric. The longer reference implementation and production architecture remain in the lesson.

To rebuild the public downloads, run `C:\msys64\mingw64\bin\python.exe scripts/dev/build-ml-capstone-downloads.py` from the repository root. The builder archives only `README.md`, `starter.py`, and `check.py`. `reference.py` is for checking the bundle during maintenance and is deliberately excluded from the download.
