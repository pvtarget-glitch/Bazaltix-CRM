"""One-way Bazaltix CMS transport. Run on the CMS host with Python 3.10+."""
import argparse
import getpass
import json
import os
from pathlib import Path
import re
import sqlite3
import sys
import tempfile
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, ProxyHandler, Request

DEFAULT = Path.home() / ".config" / "bazaltix-crm" / "bridge.json"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def validate(cfg):
    origin = urlsplit(cfg["url"])
    local = origin.scheme == "http" and origin.hostname in ("127.0.0.1", "::1", "localhost")
    if (not (local or origin.scheme == "https") or not origin.hostname or
            origin.username is not None or origin.query or origin.fragment or origin.path):
        raise ValueError("Ожидается HTTPS или локальный HTTP без пути")
    if not re.fullmatch(r"bzc_[a-f0-9]{64}", cfg["token"]):
        raise ValueError("Некорректный ключ")
    if not Path(cfg["database"]).is_file():
        raise ValueError("База CMS не найдена")


def setup(path):
    cfg = {
        "database": str(Path(input("Путь к storage/site.sqlite: ").strip()).expanduser().resolve()),
        "url": (input("URL CRM [http://127.0.0.1:8080]: ").strip() or "http://127.0.0.1:8080").rstrip("/"),
        "token": getpass.getpass("Ключ подключения CRM: ").strip(),
    }
    validate(cfg)
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, delete=False) as f:
        json.dump(cfg, f)
    os.replace(f.name, path)
    print("Настройки сохранены. Для проверки запустите с --check.")


def send(cfg, endpoint, data):
    opener = build_opener(ProxyHandler({}), NoRedirect())
    req = Request(cfg["url"] + "/api/cms/" + endpoint, data=json.dumps(data).encode(),
                  headers={"Authorization": "Bearer " + cfg["token"], "Content-Type": "application/json"})
    with opener.open(req, timeout=10) as res:
        if res.status != 200:
            raise ValueError("CRM did not confirm")
        return json.load(res)


def sync(cfg, check=False):
    validate(cfg)
    # Never hold a SQLite cursor or transaction across an HTTP call.
    db = sqlite3.connect(Path(cfg["database"]).resolve().as_uri() + "?mode=ro", uri=True, timeout=5)
    try:
        table = db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='form_requests'").fetchone()
        if not table:
            raise ValueError("Missing form_requests")
        ids = [row[0] for row in db.execute(
            "SELECT id FROM form_requests WHERE expires>? ORDER BY created,id", (int(time.time()),)
        ).fetchall() if re.fullmatch(r"[a-f0-9]{16}", row[0])]
        info = send(cfg, "pending", {"ids": ids})
        pending = set(info["pending"])
        counts = {"eligible": 0, "created": 0, "failed": 0}
        for key in ids:
            if key not in pending:
                continue
            row = db.execute("SELECT created,expires,payload FROM form_requests WHERE id=? AND created>=? AND expires>?",
                             (key, info["since"], int(time.time()))).fetchone()
            if not row:
                continue
            try:
                payload = json.loads(row[2])
                if payload.get("status", "new") != "new":
                    continue
                lead = {k: payload.get(k, "") for k in ("name", "phone", "message", "form", "path")}
                lead.update(id=key, created=row[0], expires=row[1])
                counts["eligible"] += 1
                if not check:
                    result = send(cfg, "requests", lead)
                    if result.get("created") is True:
                        counts["created"] += 1
                    elif result.get("created") is not False:
                        counts["failed"] += 1
            except HTTPError as exc:
                if exc.code != 400:
                    raise
                counts["failed"] += 1
            except (ValueError, TypeError, AttributeError):
                counts["failed"] += 1
        return counts
    finally:
        db.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, default=DEFAULT)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--setup", action="store_true")
    group.add_argument("--check", action="store_true", help="Check eligible count without sending contacts")
    args = parser.parse_args()
    try:
        if args.setup:
            setup(args.config)
            return 0
        if args.config.stat().st_mode & 0o077:
            print("Закройте доступ к файлу настроек для других пользователей (chmod 600).", file=sys.stderr)
            return 1
        counts = sync(json.loads(args.config.read_text()), args.check)
        print(json.dumps(counts))
        return int(counts["failed"] > 0)
    except HTTPError as exc:
        print("CRM HTTP", exc.code, file=sys.stderr)
    except (OSError, sqlite3.Error, URLError, ValueError, TypeError, KeyError):
        print("Проверьте конфигурацию, наличие form_requests в базе CMS и доступность CRM.", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
