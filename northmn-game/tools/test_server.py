"""Exercise the deployed HTTP contract using a temporary database and real sockets."""
import concurrent.futures
import datetime
import importlib.util
import json
import tempfile
import sys
import threading
import unittest
from http.client import HTTPConnection
from pathlib import Path

module_path = Path(__file__).resolve().parents[1] / "server.py"
sys.path.insert(0, str(module_path.parent))
spec = importlib.util.spec_from_file_location("northdesk_server", module_path)
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)


class MultiplayerHTTP(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.db = Path(self.temp.name) / "career.db"
        self.start_server()

    def start_server(self):
        self.app = server.GameServer(("127.0.0.1", 0), self.db, [])
        self.thread = threading.Thread(target=self.app.serve_forever, daemon=True)
        self.thread.start()
        self.addCleanup(self.stop_server, self.app, self.thread)

    @staticmethod
    def stop_server(app, thread):
        if thread.is_alive():
            app.shutdown()
            thread.join()
            app.server_close()

    def api(self, method, path, key=None, body=None):
        conn = HTTPConnection(*self.app.server_address, timeout=3)
        headers = {"Content-Type": "application/json"}
        if key:
            headers["Authorization"] = "Bearer " + key
        try:
            conn.request(method, "/api/" + path, json.dumps(body) if body is not None else None, headers)
            result = conn.getresponse()
            return result.status, json.load(result)
        finally:
            conn.close()

    def test_cross_browser_and_restart(self):
        owner = self.api("POST", "profile", body={})[1]["key"]
        other = self.api("POST", "profile", body={})[1]["key"]
        save = {"career": {"version": 1, "files": {}, "cash": 4704}}
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(lambda _: self.api("PUT", "save", owner, {"revision": 0, "save": save}), range(2)))
        self.assertEqual(sorted(status for status, _ in responses), [200, 409])
        self.stop_server(self.app, self.thread)
        self.start_server()
        self.assertEqual(self.api("GET", "save", owner), (200, {"revision": 1, "save": save}))
        self.assertIsNone(self.api("GET", "save", other)[1]["save"])
        self.assertEqual(self.api("GET", "save")[0], 401)

    def test_viewer_permissions_and_revocation(self):
        owner = self.api("POST", "profile", body={})[1]["key"]
        viewer = self.api("POST", "viewer", owner, {})[1]["viewer"]
        scene = dict(x=1, z=2, yaw=0, minute=485, trust=56, closings=1, volume=245000, agent="Malcolm", private="secret")
        self.assertEqual(self.api("PUT", "live", owner, scene)[0], 200)
        published = self.api("GET", "watch", viewer)[1]["scene"]
        self.assertEqual(published["trust"], 56)
        self.assertNotIn("private", published)
        self.assertEqual(self.api("PUT", "live", viewer, scene)[0], 403)
        self.assertEqual(self.api("GET", "save", viewer)[0], 403)
        self.assertEqual(self.api("PUT", "save", viewer, {})[0], 403)
        self.assertEqual(self.api("DELETE", "viewer", owner)[0], 200)
        self.assertEqual(self.api("GET", "watch", viewer)[0], 404)

    def test_daily_scores(self):
        today = datetime.datetime.now(datetime.timezone.utc).date().isoformat()
        owner = self.api("POST", "profile", body={})[1]["key"]
        score = dict(day=today, name="Iron Range", closings=2, volume=640750, trust=91)
        self.assertEqual(self.api("POST", "score", owner, score)[0], 200)
        self.api("POST", "score", owner, dict(score, closings=1))
        self.assertEqual(self.api("GET", "rankings?day=" + today)[1]["scores"][0]["closings"], 2)
        self.assertEqual(self.api("POST", "score", owner, dict(score, day="1970-01-01"))[0], 400)


if __name__ == "__main__":
    unittest.main()
