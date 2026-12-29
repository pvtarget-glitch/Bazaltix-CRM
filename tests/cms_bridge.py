"""Run from repository root with python3 -m unittest discover -s tests -p cms_bridge.py."""
import json
from pathlib import Path
import sqlite3
import tempfile
import time
import unittest
from unittest.mock import patch
from integrations import bazaltix_cms as bridge


def fixture(db_path):
    now = int(time.time())
    db = sqlite3.connect(db_path)
    db.execute("CREATE TABLE form_requests (id TEXT PRIMARY KEY, nonce TEXT NOT NULL UNIQUE, "
               "created INTEGER NOT NULL, expires INTEGER NOT NULL, payload TEXT NOT NULL)")
    for i, status in enumerate([None, "active", "new", "new", "done"]):
        payload = dict(name="Мария", phone="+7 (999) 000-00-01", message="Проверить насос",
                       path="/service", form="Заявка на ремонт", consent="private", timeline=["private"])
        if status:
            payload["status"] = status
        db.execute("INSERT INTO form_requests VALUES(?,?,?,?,?)",
                   (f"{i:016x}", str(i), now - (86400 if i == 2 else 0),
                    now + (-5 if i == 3 else 3600), json.dumps(payload)))
    db.commit()
    db.close()


class BridgeTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "site.sqlite"
        fixture(self.path)
        self.cfg = dict(database=str(self.path), url="http://127.0.0.1:8080", token="bzc_" + "a"*64)

    def test_selective_export(self):
        before = self.path.read_bytes()
        sent = []

        def send(_cfg, endpoint, data):
            if endpoint == "pending":
                self.assertEqual(len(data["ids"]), 4)
                return {"since": int(time.time()) - 100, "pending": data["ids"]}
            sent.append(data)
            return {"created": True}

        with patch.object(bridge, "send", send):
            self.assertEqual(bridge.sync(self.cfg, True)["eligible"], 1)
            self.assertEqual(sent, [])
            self.assertEqual(bridge.sync(self.cfg)["created"], 1)
        self.assertEqual(set(sent[0]), {"id","name","phone","message","path","form","created","expires"})
        self.assertEqual(sent[0]["id"], "0"*16)
        self.assertEqual(before, self.path.read_bytes())

    def test_remote_plain_http_rejected(self):
        with self.assertRaises(ValueError):
            bridge.validate({**self.cfg, "url": "http://example.org"})
