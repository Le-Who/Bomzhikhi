"""Read-only PTB release check. Requires no setup binary and never creates or edits releases."""
import argparse
import hashlib
from io import BytesIO
import json
import os
from pathlib import Path
import re
import sys
import urllib.error
import urllib.request
from zipfile import BadZipFile, ZipFile

REPO = "Le-Who/Bomzhikhi"
BASE = f"https://github.com/{REPO}/releases"
SOURCE_TAG = "ptb-v1.11.1"
SOURCE_COMMIT = "133e864ab82a9f13d38be1b6ce0f1f7aab4a4b10"
SOURCE_ID, SETUP_ID = 471755114, 843608253
SETUP = "Bomzhikhi-PTB-1.11.1-r3-Windows-Setup.exe"
SETUP_SIZE = 5341184
SETUP_SHA = "sha256:82b9897ba7b56f114a7a26b0389daf26877fbd0bcf2e250951a01d29f7116691"
RELEASE_112_BODY = "c8c16af3342440e81c01a736adf89f67aa72742634a4f654385b142ea8ed8d77"
TAG = re.compile(r"ptb-v(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)")
SHA = re.compile(r"[0-9a-f]{40}")


def need(truth, message):
    if not truth:
        raise ValueError(message)


def zip_name(tag):
    return "Bomzhikhi-PTB-Plugin-" + tag[5:] + ".zip"


def note(tag):
    need(TAG.fullmatch(tag), "Use a canonical ptb-vX.Y.Z tag.")
    return (f"Первая установка на Windows: нужен обычный Discord PTB, который уже запускался. "
            f"Полностью закройте PTB, включая значок в трее. Файл для первой установки: {SETUP}. "
            f"Это прежний комплект 1.11.1-r3, а не новый установщик {tag[5:]}.\n\n"
            f"Обновление установленного расширения: {zip_name(tag)}. ZIP не является установщиком. "
            "Если автообновление включено, штатный ярлык проверяет доступные обновления при следующем "
            "подходящем запуске с закрытым PTB. Если Windows блокирует сценарии или GitHub недоступен, "
            "обновление может не начаться. Наличие файлов само по себе не подтверждает успешную установку.")


class ReadError(Exception):
    def __init__(self, status, path):
        self.status = status
        super().__init__(f"GitHub metadata read failed ({status or 'network error'}): {path}")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def github(path):
    # All callers supply pinned repository-relative metadata paths, never binary download links.
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "PTB-release-check",
               "X-GitHub-Api-Version": "2022-11-28"}
    if token := os.getenv("GH_TOKEN"):
        headers["Authorization"] = "Bearer " + token
    request = urllib.request.Request("https://api.github.com/repos/" + REPO + path,
                                     headers=headers, method="GET")
    try:
        with urllib.request.build_opener(NoRedirect).open(request, timeout=20) as response:
            data = response.read(2_000_001)
    except urllib.error.HTTPError as e:
        raise ReadError(e.code, path) from e
    except (OSError, urllib.error.URLError) as e:
        raise ReadError(0, path) from e
    need(len(data) <= 2_000_000, "GitHub release metadata exceeds the review limit.")
    return json.loads(data)


def check_tag(get, tag, commit):
    ref = get("/git/ref/tags/" + tag)
    need(ref["ref"] == "refs/tags/" + tag, "Incorrect tag reference: " + tag)
    obj, seen = ref["object"], set()
    while obj["type"] == "tag":
        oid = obj["sha"]
        need(SHA.fullmatch(oid) and oid not in seen and len(seen) < 8, "Invalid annotated tag: " + tag)
        seen.add(oid)
        tagobj = get("/git/tags/" + oid)
        need(tagobj["sha"] == oid, "Wrong annotated tag object: " + tag)
        obj = tagobj["object"]
    need(obj["type"] == "commit" and obj["sha"] == commit, "Tag does not resolve to the expected commit: " + tag)


def positive(n):
    return type(n) is int and n > 0


def release(row, tag, commit, draft):
    need(positive(row["id"]) and row["tag_name"] == tag and row["prerelease"] is True
         and row["draft"] is draft, "Unexpected release ID, tag, draft state or channel.")
    if not draft:
        need(row["html_url"] == BASE + "/tag/" + tag, "Unexpected public release URL.")
    hint = row.get("target_commitish", "")
    if isinstance(hint, str) and re.fullmatch(r"[0-9A-Fa-f]{40}", hint):
        need(hint.lower() == commit, "Explicit release commit conflicts with the tested tag.")
    rows = row["assets"]
    need(isinstance(rows, list), "Missing asset list.")
    need(all(positive(a["id"]) and isinstance(a["name"], str) and a["name"] for a in rows),
         "Invalid asset metadata.")
    need(len({a["id"] for a in rows}) == len(rows) == len({a["name"].casefold() for a in rows}),
         "Ambiguous duplicate asset ID or name.")
    return {a["name"]: a for a in rows}


def artifact(a, name, size, digest, kind, tag, draft=False):
    need(a is not None, "Missing required file: " + name)
    need(a["name"] == name and a["state"] == "uploaded" and a["label"] in ("", None)
         and a["content_type"] == kind and type(a["size"]) is int
         and a["size"] == size and a["digest"] == digest,
         "Unexpected name, label, upload state, type, length or SHA-256: " + name)
    url = a.get("browser_download_url")
    exact = BASE + "/download/" + tag + "/" + name
    # A draft can use GitHub's temporary untagged name or have no downloadable link yet.
    staged = draft and (url is None or url == "" or isinstance(url, str) and
                        re.fullmatch(re.escape(BASE) + r"/download/untagged-[A-Za-z0-9_-]+/" + re.escape(name), url))
    need(url == exact or staged, "Unexpected download location: " + name)


def target(get, tag, draft_id):
    try:
        row = get("/releases/tags/" + tag)
    except ReadError as e:
        if e.status != 404:
            raise
        if not draft_id:
            raise ValueError("No accessible published release or prepared draft: stage both required files "
                             "and the notes, then run with its draft ID and authorized read access.") from e
        row = get("/releases/" + str(draft_id))
    if draft_id:
        need(row["id"] == draft_id, "The selected draft/release ID does not match the tag.")
    return row


def verify(get, tag, commit, archive, draft_id=None):
    need(TAG.fullmatch(tag) and SHA.fullmatch(commit), "Invalid PTB tag or tested commit.")
    need(tuple(map(int, tag[5:].split("."))) > (1, 11, 1), "This rule is for releases newer than the original installer.")
    name = zip_name(tag)
    need(archive.name == name and archive.is_file() and 0 < archive.stat().st_size <= 4 * 1024**2,
         "Missing, empty, misnamed or oversized local tested ZIP.")
    blob = archive.read_bytes()
    with ZipFile(BytesIO(blob)) as package:
        need(sorted(package.namelist()) == ["index.js", "manifest.json", "webpackModules/bomzhikhi.js"],
             "Unexpected local extension ZIP contents; the previous packaging step must succeed.")
    check_tag(get, SOURCE_TAG, SOURCE_COMMIT)
    origin = get("/releases/" + str(SOURCE_ID))
    need(origin["id"] == SOURCE_ID, "Wrong original release identity.")
    first = release(origin, SOURCE_TAG, SOURCE_COMMIT, False).get(SETUP)
    artifact(first, SETUP, SETUP_SIZE, SETUP_SHA, "application/x-msdownload", SOURCE_TAG)
    need(first["id"] == SETUP_ID, "Wrong original installer asset identity.")

    check_tag(get, tag, commit)
    row = target(get, tag, draft_id)
    draft = row["draft"]
    need(type(draft) is bool and row["id"] != SOURCE_ID, "Invalid release identity.")
    assets = release(row, tag, commit, draft)
    need(set(assets) == {SETUP, name}, "Expected exactly the first-install EXE and the current extension ZIP; "
         "missing or unexpected assets require review. No files were changed.")
    artifact(assets[SETUP], SETUP, SETUP_SIZE, SETUP_SHA, "application/x-msdownload", tag, draft)
    artifact(assets[name], name, len(blob), "sha256:" + hashlib.sha256(blob).hexdigest(), "application/zip", tag, draft)
    need(SETUP_ID not in [a["id"] for a in assets.values()], "A destination asset cannot reuse the original asset ID.")

    body = row["body"].replace("\r\n", "\n")
    historical = tag == "ptb-v1.12.0" and row["id"] == 475372407 and commit == "4a57c6b9ad1ee46c387a38efbbe811259fa1c5e8" \
        and hashlib.sha256(body.encode("utf-8")).hexdigest() == RELEASE_112_BODY
    disclosure = note(tag)
    changelog = disclosure + "\n\n### Что изменилось\n"
    need(historical or body.rstrip("\n") == disclosure or
         (body.startswith(changelog) and body[len(changelog):].strip()), "Unreviewed release explanation: use --print-notes TAG. "
         "Release information must distinguish the original installer from the current extension.")
    check_tag(get, tag, commit)
    return draft


def main(argv=None, get=github):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag"); parser.add_argument("--commit"); parser.add_argument("--zip", type=Path)
    parser.add_argument("--draft-id", type=int); parser.add_argument("--print-notes", metavar="TAG")
    arg = parser.parse_args(argv)
    try:
        if arg.print_notes:
            need(not any((arg.tag, arg.commit, arg.zip, arg.draft_id)), "Use --print-notes alone.")
            print(note(arg.print_notes))
            return 0
        need(arg.tag and arg.commit and arg.zip and (arg.draft_id is None or positive(arg.draft_id)), "Missing tag, commit or ZIP, or invalid draft ID.")
        if verify(get, arg.tag, arg.commit, arg.zip, arg.draft_id):
            print("READY_NOT_PUBLISHED: complete draft verified. Publishing is a separate operator action.", file=sys.stderr)
            return 2
        print("ALREADY_PUBLISHED_VERIFIED: release metadata and tested ZIP agree; no release or assets changed.")
        return 0
    except (ReadError, OSError, ValueError, KeyError, TypeError, AttributeError, BadZipFile) as e:
        print("NOT_VERIFIED:", e, file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
