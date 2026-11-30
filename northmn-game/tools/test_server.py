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

    def test_wishlist(self):
        user=self.api("POST","profile",body={})[1]["key"]
        for value,count in [(True,1),(True,1),(False,0)]:
            self.assertEqual(self.api("PUT","wishlist",user,{"selected":value})[1],{"selected":value,"count":count})

    def test_referrals(self):
        host=self.api("POST","profile",body={})[1]["key"]
        code=self.api("POST","invite",host,{})[1]["code"]
        for _ in range(5):
            guest=self.api("POST","profile",body={})[1]["key"]
            for _ in range(2):
                self.assertEqual(self.api("POST","invite",guest,{"accept":code})[0],200)
        result=self.api("POST","invite",host,{})[1]
        self.assertEqual(result["joined"],5)
        self.assertTrue(result["badge"])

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

    def test_parallel_office_files(self):
        def profile():
            return self.api("POST","profile",body={})[1]["key"]
        alice,bob,third = profile(),profile(),profile()
        save = {"career":{"version":1,"active":"ramble","ledger":[],"cash":1650,"minute":488,"mileage":0,"totalClosed":0,"volume":0,
                          "files":{k:{"stage":"lead","notes":[]} for k in ("ramble","cabin")}}}
        status, created = self.api("POST","office/create",alice,{"name":"A","save":save})
        self.assertEqual(status,200)
        self.assertEqual(self.api("POST","office/join",bob,{"name":"B","invite":created["invite"]})[0],200)
        self.assertEqual(self.api("POST","office/join",third,{"name":"C","invite":created["invite"]})[0],409)
        a = self.api("POST","office/take",alice,{"file":"ramble"})[1]
        self.assertEqual(self.api("POST","office/take",bob,{"file":"ramble"})[0],409)
        b = self.api("POST","office/take",bob,{"file":"cabin"})[1]
        for snapshot in (a,b):
            s = snapshot["save"]["career"]
            s["files"][s["active"]]["stage"]="schedule"
            s["cash"]-=6
        with concurrent.futures.ThreadPoolExecutor() as pool:
            calls = [pool.submit(self.api,"PUT","office/save",key,snapshot) for key,snapshot in ((alice,a),(bob,b))]
            self.assertEqual([c.result()[0] for c in calls],[200,200])
        board = self.api("GET","office/board",alice)[1]
        self.assertEqual(board["cash"],1638)
        self.assertEqual(board["files"],{"ramble":"schedule","cabin":"schedule"})
        self.assertEqual({e["who"] for e in board["events"] if "observations" in e["detail"]},{"A","B"})
        self.assertEqual(self.api("PUT","office/save",alice,a)[0],409)
        self.api("POST","office/release",alice,{})
        self.assertEqual(self.api("POST","office/take",bob,{"file":"ramble"})[0],200)
        self.assertEqual(self.api("GET","office/board",third)[1],{"joined":False})

    def test_spectator_keepalive_and_feedback(self):
        owner = self.api("POST", "profile", body={})[1]["key"]
        conn = HTTPConnection(*self.app.server_address, timeout=3)
        self.addCleanup(conn.close)
        headers = {"Content-Type": "application/json", "Authorization": "Bearer "+owner}
        conn.request("POST", "/api/viewer", "{}", headers)
        response = conn.getresponse()
        self.assertEqual(response.status, 200)
        self.assertTrue(json.load(response)["viewer"])
        conn.request("GET", "/api/save", headers=headers)
        self.assertEqual(json.load(conn.getresponse())["revision"], 0)
        self.assertEqual(self.api("POST","feedback",owner,{"build":"test","fun":"negotiation","frustrating":"traffic","change":"more cabins"})[0],201)
        self.assertEqual(self.api("POST","rating",owner,{"build":"test","stars":3})[1],{"average":3,"count":1})
        self.assertEqual(self.api("POST","rating",owner,{"build":"test","stars":4})[1],{"average":4,"count":1})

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
