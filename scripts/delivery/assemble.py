"""Build a local review folder, never a signed release or a completed test record."""
import hashlib
import json
import subprocess
import tempfile
import zipfile
from pathlib import Path
from shutil import copyfile


ROOT = Path(__file__).resolve().parents[2]


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT).decode().strip()


def digest(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def require(condition, message):
    if not condition:
        raise ValueError(message)


def assemble():
    require(git("branch", "--show-current") == "feature/mj", "Expected feature/mj")
    require(not git("status", "--porcelain"), "Commit the release inputs before archiving")
    commit = git("rev-parse", "HEAD")
    version = json.loads((ROOT / "package.json").read_text("utf8"))["version"]
    stem = f"DeskPet-{version}"
    archive = ROOT.parent / f"{stem}-Windows-x64.zip"
    design = ROOT.parent / f"{stem}-design.zip"
    output = ROOT.parent / f"DeskPet-delivery-{version}"
    require(not output.exists(), f"Will not overwrite {output}")
    checksum = Path(str(archive) + ".sha256")
    expected = checksum.read_text("utf8").split()
    require(expected == [digest(archive), archive.name], "Windows ZIP checksum mismatch")
    manifest = ROOT / "release/DeskPet.manifest.json"
    files = json.loads(manifest.read_text("utf8"))
    with zipfile.ZipFile(archive) as package:
        require(sorted(package.namelist()) == sorted("DeskPet/" + f["file"] for f in files),
                "Unexpected contents in ZIP")
        for f in files:
            data = package.read("DeskPet/" + f["file"])
            require(hashlib.sha256(data).hexdigest() == f["sha256"], f["file"])
        for doc, file in [("windows-guide.md", "START-HERE.md"),
                          ("device-acceptance.md", "DEVICE-CHECK.md")]:
            require((ROOT / "docs" / doc).read_bytes() == package.read("DeskPet/" + file), doc)
        app = json.loads(package.read("DeskPet/resources/app/package.json"))
        require(app["version"] == version, "Windows version mismatch")
    with zipfile.ZipFile(design) as art:
        allowed = {"manifest.json", "code.js", "START-HERE.md",
                   "window.svg", "window.png", "pairing.svg", "pairing.png"}
        require(sorted(art.namelist()) == sorted(allowed) and art.testzip() is None,
                "Check the contents of the design archive")
        for key in ["window", "pairing"]:
            require(art.read(key + ".png") == (ROOT / f"docs/screenshots/{key}-design.png").read_bytes(),
                    "Design preview mismatch: " + key)

    with tempfile.TemporaryDirectory(dir=ROOT.parent) as temp:
        kit = Path(temp) / output.name
        for folder in ["app", "studio", "review", "source"]:
            (kit / folder).mkdir(parents=True)
        for source, target in [
            (archive, "app/" + archive.name),
            (checksum, "app/" + checksum.name),
            (ROOT / "docs/windows-guide.md", "app/windows-guide.md"),
            (ROOT / "docs/demo/deskpet-story.mp4", "studio/story.mp4"),
            (ROOT / "docs/screenshots/split-demo.png", "studio/cover.png"),
            (ROOT / "docs/screenshots/pairing-design.png", "studio/pairing.png"),
            (design, "studio/design.zip"),
            (ROOT / "scripts/device-check.mjs", "review/device-check.mjs"),
            (manifest, "review/windows-files.json"),
        ]:
            copyfile(source, kit / target)
            require(digest(source) == digest(kit / target), target)
        blank = (ROOT / "docs/device-acceptance.md").read_text("utf8")
        require("版本：待填" in blank and "未签核" in blank, "Expected blank review template")
        for network in ["lan", "wss"]:
            (kit / f"review/{network}-pending.md").write_text(
                blank.replace("版本：待填", f"版本：{version} · {commit[:7]}"), encoding="utf8")
        source = kit / "source/deskpet-source.zip"
        git("archive", "--format=zip", "--output=" + str(source), commit)
        with zipfile.ZipFile(source) as snapshot:
            require(snapshot.comment.decode() == commit and snapshot.testzip() is None,
                    "Invalid source snapshot")
        page = (ROOT / "scripts/delivery/index.html").read_text("utf8")
        (kit / "START-HERE.html").write_text(
            page.replace("{{version}}", version).replace("{{archive}}", archive.name)
            .replace("{{commit}}", commit[:7]), encoding="utf8")
        sums = [f"{digest(p)}  {p.relative_to(kit).as_posix()}\n"
                for p in sorted(kit.rglob("*")) if p.is_file()]
        (kit / "SHA256SUMS.txt").write_text("".join(sums), encoding="utf8", newline="\n")
        kit.rename(output)
    print(f"{len(files)} packaged files verified; {len(sums)} review files: {output}")


if __name__ == "__main__":
    assemble()
