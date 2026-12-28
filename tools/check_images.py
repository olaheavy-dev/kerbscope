#!/usr/bin/env python3
"""Prove that a key file on a developer's computer cannot get into an image (#167).

The images will be public (#274), so a key inside one could be read by anybody. This copies the files
that are in git into a new temporary folder, writes made-up key files there with a random marker word,
builds both images from that copy and searches them for the word. The project's own untracked files are
never copied or read. The same search must find a word that is put in on purpose, or it proves nothing.
The API image must also still hold every file in git that the API reads when it runs.
"""

import io
import secrets
import shutil
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# Where a key file could be left by mistake, and the names such a file has.
FOLDERS = ["backend", "backend/src/Kerbscope.Api", "frontend", "frontend/src"]
NAMES = [".env", ".env.local", ".env.production", ".env.development.local"]
# Each image: its build folder and the folder that its build stage works in.
IMAGES = {"api": ("backend", "/src"), "web": ("frontend", "/app")}
# Untracked settings and notes next to the API's code, which its publish would copy (any JSON file there).
JSON_FILES = ["appsettings.Production.json", "notes.json"]
# Compiled into the web server's build stage, and into the API's, so the search has something to find.
CONTROL_FILES = {"api": "src/Kerbscope.Api/KerbscopeControl.cs", "web": "src/kerbscope-control.txt"}


def run(*args: str, check: bool = True) -> subprocess.CompletedProcess[str]:
    return subprocess.run(args, cwd=ROOT, check=check, capture_output=True, text=True)


def build(tag: str, folder: Path, *options: str) -> None:
    subprocess.run(["docker", "build", "--tag", tag, *options, str(folder)], check=True)


def copy_tracked_files(to: Path) -> None:
    for name in run("git", "ls-files", "-z", "--", *{folder for folder, _ in IMAGES.values()}).stdout.split("\0"):
        if name:
            (to / name).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ROOT / name, to / name, follow_symlinks=False)


def places_in_image(image: str, word: str, scratch: Path) -> list[str]:
    """Where the word is in an image: its layers, its configuration or its history."""
    saved = scratch / "image.tar"
    run("docker", "image", "save", "--output", str(saved), image)
    wanted = word.encode()
    places = []
    with tarfile.open(saved) as whole:
        for member in whole:
            if not member.isfile():
                continue
            data = whole.extractfile(member).read()
            try:
                layer = tarfile.open(fileobj=io.BytesIO(data), mode="r:*")
            except tarfile.ReadError:
                if wanted in data:
                    places.append(f"saved image: {member.name}")
                continue
            with layer:
                for inner in layer:
                    if inner.isfile() and wanted in layer.extractfile(inner).read():
                        places.append(f"layer: {inner.name}")
    saved.unlink()
    if word in run("docker", "image", "inspect", image).stdout:
        places.append("configuration")
    if word in run("docker", "image", "history", "--no-trunc", image).stdout:
        places.append("history")
    return places


def files_with(image: str, word: str, folder: str) -> list[str]:
    search = run(
        "docker", "run", "--rm", "--network", "none", "--entrypoint", "grep", image,
        "--recursive", "--files-with-matches", "--fixed-strings", word, folder,
        check=False,
    )
    # grep ends with 1 when it finds nothing, and with more when it could not search.
    if search.returncode > 1:
        raise RuntimeError(f"Could not search {image}: {search.stderr}")
    return search.stdout.split()


def missing_files(image: str) -> list[str]:
    """The files in git that the API reads when it runs, and that its image lacks."""
    tracked = run("git", "ls-files", "--", "backend/data", "backend/src/Kerbscope.Api/appsettings*.json").stdout
    needed = {
        "/app/" + name.removeprefix("backend/src/Kerbscope.Api/").removeprefix("backend/")
        for name in tracked.split()
        if not name.endswith("README.md")
    }
    held = run("docker", "run", "--rm", "--network", "none", "--entrypoint", "find", image, "/app", "-type", "f")
    return sorted(needed - set(held.stdout.splitlines()))


def control_problems(service: str, image: str, control: str, scratch: Path) -> list[str]:
    """Put the word into a layer that a later step deletes, the configuration and the history."""
    folder = scratch / f"control-{service}"
    folder.mkdir()
    (folder / "word").write_text(control)
    (folder / "Dockerfile").write_text(
        f"FROM {image}\nUSER 0\nCOPY word /tmp/word\nRUN rm /tmp/word\nENV KERBSCOPE_CONTROL={control}\n"
    )
    tag = f"{image}-control"
    try:
        build(tag, folder)
        places = places_in_image(tag, control, scratch)
    finally:
        run("docker", "image", "rm", tag, check=False)
    return [
        f"{service}: the search missed a word in the {kind}, so it proves nothing"
        for kind in ("layer", "configuration", "history")
        if not any(place.startswith(kind) for place in places)
    ]


def main() -> int:
    marker = f"KERBSCOPE-MARKER-{secrets.token_hex(12)}"
    control = f"KERBSCOPE-CONTROL-{secrets.token_hex(12)}"
    name = f"kerbscope-marker-{secrets.token_hex(6)}"
    scratch = Path(tempfile.mkdtemp(prefix="kerbscope-images-"))
    tags: list[str] = []
    problems: list[str] = []
    try:
        copy = scratch / "copy"
        copy_tracked_files(copy)
        for folder in FOLDERS:
            for file in NAMES:
                with (copy / folder / file).open("x") as made_up:
                    made_up.write(f"MARKER={marker}\n")
        for file in JSON_FILES:
            with (copy / "backend/src/Kerbscope.Api" / file).open("x") as made_up:
                made_up.write(f'{{"Marker": "{marker}"}}\n')

        for service, (folder, workdir) in IMAGES.items():
            (copy / folder / CONTROL_FILES[service]).write_text(f"// {control}\n")
            image, stage = f"{name}-{service}", f"{name}-{service}-stage"
            tags += [image, stage]
            build(image, copy / folder)
            build(stage, copy / folder, "--target", "build")

            if not files_with(stage, control, workdir):
                problems.append(f"{service}: the search of the build stage missed a word, so it proves nothing")
            problems += [f"{service}: the build stage holds {path}" for path in files_with(stage, marker, workdir)]
            problems += [f"{service}: the image holds the marker, {place}" for place in places_in_image(image, marker, scratch)]
            problems += control_problems(service, image, control, scratch)
        problems += [f"api: the image lacks {path}" for path in missing_files(f"{name}-api")]
    finally:
        for tag in tags:
            run("docker", "image", "rm", tag, check=False)
        shutil.rmtree(scratch)

    print("\n".join(problems) or "Images: no key file gets into either image, its history or its build stage")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
