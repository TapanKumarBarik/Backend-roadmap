"""Build reproducible, independently checked ML capstone download archives."""

from pathlib import Path
import os
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "resources" / "ml-capstones"
DESTINATION = ROOT / "webapp" / "public" / "downloads" / "ml"
MEMBERS = ("README.md", "starter.py", "check.py")


def main():
    DESTINATION.mkdir(parents=True, exist_ok=True)
    for project in sorted(path for path in SOURCE.iterdir() if path.is_dir()):
        environment = dict(os.environ, ML_CAPSTONE_IMPL="reference")
        subprocess.run([sys.executable, "check.py"], cwd=project, env=environment, check=True)
        archive = DESTINATION / f"{project.name}.zip"
        with ZipFile(archive, "w", compression=ZIP_DEFLATED) as bundle:
            for name in MEMBERS:
                info = ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
                info.compress_type = ZIP_DEFLATED
                info.external_attr = 0o644 << 16
                bundle.writestr(info, (project / name).read_bytes())
        with TemporaryDirectory() as extracted:
            with ZipFile(archive) as bundle:
                assert sorted(bundle.namelist()) == sorted(MEMBERS)
                bundle.extractall(extracted)
            Path(extracted, "starter.py").write_bytes((project / "reference.py").read_bytes())
            subprocess.run([sys.executable, "check.py"], cwd=extracted, check=True)
        print(f"Built {archive.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
