from pathlib import Path
from zipfile import ZIP_STORED, ZipFile, ZipInfo
import json
import re
import subprocess


ROOT = Path(__file__).resolve().parent.parent
PATHS = ("manifest.json", "index.js", "webpackModules/bomzhikhi.js")


def main():
    subprocess.run(["node", str(ROOT / "moonlight/build.cjs")], check=True)
    extension = ROOT / "dist/moonlight/bomzhikhi"
    manifest = json.loads((extension / "manifest.json").read_text(encoding="utf-8"))
    version = manifest["version"]
    if not re.fullmatch(r"(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)", version):
        raise ValueError("Invalid PTB version")

    output = ROOT / f"dist/Bomzhikhi-PTB-Plugin-{version}.zip"
    with ZipFile(output, "w", compression=ZIP_STORED) as archive:
        for name in PATHS:
            info = ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, (extension / name).read_bytes())
    print(output)


if __name__ == "__main__":
    main()
