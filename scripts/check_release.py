"""Check a downloaded Pages archive, then unpack it in a fresh directory for browser QA."""
import hashlib
import json
import re
import sys
import tarfile
from pathlib import Path
from urllib.parse import unquote, urlsplit


def check_version(html, expected):
    labels = re.findall(r'<p class="form-hint settings-version">([^<]+)</p>', html.replace("<!-- -->", ""))
    assert labels == ["Version " + expected], (labels, expected)


def main(archive, root):
    match = re.fullmatch(r"fitimart-v([0-9a-z.-]+)-pages.tar.gz", archive.name)
    assert match, archive
    version = match.group(1)
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    assert Path(str(archive)+".sha256").read_text().split() == [digest,archive.name]
    destination = root / "fitimart"
    assert not destination.exists(), "Use a new output directory"
    with tarfile.open(archive, "r:gz") as package:
        files = [entry for entry in package if entry.isfile()]
        assert all(entry.isfile() or entry.isdir() for entry in package)
        assert files and len({entry.name for entry in files}) == len(files)
        package.extractall(destination, filter="data")
    paths = sorted(path.relative_to(destination).as_posix() for path in destination.rglob("*") if path.is_file())
    assert len(paths) == len(files)
    refs = set()
    for name in paths:
        assert not name.endswith((".map",".pem",".key",".env")) and ".git/" not in name
        path = destination/name
        if path.suffix not in {".html",".js",".css",".txt",".json"}:
            continue
        text = path.read_text(encoding="utf8")
        assert not re.search(r"(/home/runner/work/|/Users/[^/]+/|[A-Z]:[\\/]+Users[\\/]|-----BEGIN [A-Z ]*PRIVATE KEY-----|gh[pousr]_[a-zA-Z0-9]{36})",text), name
        if path.suffix == ".html":
            for url in re.findall(r'(?:href|src)="(/[^"]+)"',text):
                asset = unquote(urlsplit(url).path)
                if "/_next/" in asset or asset.endswith((".js",".css",".svg",".png",".woff2")):
                    assert asset.startswith("/fitimart/"),asset
                    refs.add(asset.removeprefix("/fitimart/"))
    assert refs and not refs.difference(paths), refs.difference(paths)
    check_version((destination/"settings/index.html").read_text(encoding="utf8"), version)
    result = dict(version=version, sha256=digest, files=len(paths), assetReferences=len(refs),
                  bytes=sum((destination/name).stat().st_size for name in paths))
    (root/"manifest.json").write_text(json.dumps(dict(**result, paths=paths),indent=2)+"\n",encoding="utf8")
    print(json.dumps(result))


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
