import hashlib
import os
import shutil
import subprocess
from zipfile import ZipFile

from .baseline import ROOT

LAB = ROOT / "data/lab"
REV = "58b65f3faa9558a3fe092576490e70f2dbe5fbea"
FILES = {
    "Movements": "b0d42b786f5e9bb7f7ab21a7e7fdf3aa06d192e25eaaaa4cdcf40932b90c19ed",
    "Incorrect Movements": "039ffd9bf3d037e7b0971e28cf7c0410f6fed2f90e7d31f7122b2c7a9b036d95",
}


def acquire():
    for name, digest in FILES.items():
        path = LAB / (name + ".zip")
        tmp = path.with_suffix(".part")
        if not path.exists():
            if shutil.disk_usage(LAB).free < 2**31:
                raise OSError("Need 2 GiB free")
            url = (
                f"https://huggingface.co/datasets/JiaHuang01/UI-PRMD/resolve/{REV}/"
                + name.replace(" ", "%20")
                + ".zip"
            )
            print("Downloading", url)
            subprocess.run(
                ["curl", "-fL", "--retry", "3", "-C", "-", "-o", str(tmp), url],
                check=True,
            )
        src = path if path.exists() else tmp
        with src.open("rb") as f:
            if hashlib.file_digest(f, "sha256").hexdigest() != digest:
                raise ValueError(f"Checksum mismatch {src}")
        if src == tmp:
            os.replace(src, path)
        with ZipFile(path) as z:
            files = [
                k
                for k in z.namelist()
                if "vicon" in k.lower()
                and "position" in k.lower()
                and k.endswith(".txt")
            ]
            print("Verified SHA256", path, len(files), files[:3])


def zenodo():
    path = LAB / "markers.zip"
    part = path.with_suffix(".part")
    if not path.exists():
        if shutil.disk_usage(LAB).free < 2**31:
            raise OSError("Need 2 GiB free")
        print("Zenodo 18377667 • optical markers only • CC BY 4.0")
        subprocess.run(
            [
                "curl",
                "-fL",
                "--retry",
                "3",
                "-C",
                "-",
                "-o",
                str(part),
                "https://zenodo.org/api/records/18377667/files/02_marker_based_data.zip/content",
            ],
            check=True,
        )
    src = path if path.exists() else part
    with src.open("rb") as f:
        if (
            hashlib.file_digest(f, "md5").hexdigest()
            != "b86d930761d3cd85105376559f6e1880"
        ):
            raise ValueError("Zenodo digest mismatch")
    if src == part:
        os.replace(src, path)
    with ZipFile(path) as z:
        print("Verified Zenodo archive", len(z.namelist()), z.namelist()[:4])


if __name__ == "__main__":
    acquire()
    zenodo()
