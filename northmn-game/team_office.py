"""Small cooperative offices. Each member owns one file at a time."""
import hashlib
import json
import math
import secrets


def initialize_offices(db):
    db.executescript("""
        CREATE TABLE IF NOT EXISTS offices (
            id INTEGER PRIMARY KEY, invite TEXT UNIQUE NOT NULL, state TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS partners (
            owner TEXT PRIMARY KEY, office INTEGER NOT NULL, name TEXT NOT NULL,
            file TEXT, revision INTEGER NOT NULL DEFAULT 0, snapshot TEXT,
            UNIQUE(office,file)
        );
        CREATE TABLE IF NOT EXISTS office_events (
            seq INTEGER PRIMARY KEY, office INTEGER NOT NULL, who TEXT NOT NULL, detail TEXT NOT NULL
        );
    """)


def code_hash(value):
    return hashlib.sha256(value.encode()).hexdigest()


def valid_snapshot(save):
    if not isinstance(save, dict):
        return False
    s = save.get("career")
    if not isinstance(s, dict) or s.get("version") != 1 or not isinstance(s.get("files"), dict):
        return False
    if not all(isinstance(k,str) and isinstance(v,dict) and isinstance(v.get("notes"),list) and isinstance(v.get("stage"),str) for k,v in s["files"].items()):
        return False
    return (isinstance(s.get("ledger"), list) and isinstance(s.get("active"),str) and s["active"] in s["files"] and
            all(type(s.get(k)) in (int,float) and math.isfinite(s[k]) for k in ("cash","minute","mileage","totalClosed","volume")))


def record_event(db, office, name, detail):
    db.execute("INSERT INTO office_events(office,who,detail) VALUES(?,?,?)", (office,name,detail))


def team_request(handler, db, owner, action, method, error):
    def fail(status, message):
        raise error(status, message)
    def success(payload):
        db.commit()
        return handler.respond(200,payload)
    body = handler.payload() if method in ("PUT","POST") else {}
    if method != "GET":
        db.execute("BEGIN IMMEDIATE")
    member = db.execute("SELECT office,name,file,revision,snapshot FROM partners WHERE owner=?", (owner,)).fetchone()
    if action in ("create","join") and method == "POST":
        if member:
            fail(409,"This profile already belongs to an office.")
        name = body.get("name")
        if not isinstance(name,str) or not 1 <= len(name.strip()) <= 32:
            fail(400,"Enter a player name up to 32 characters.")
        name = name.strip()
        invite = None
        if action == "create":
            save = body.get("save")
            if not valid_snapshot(save):
                fail(400,"A saved career is required.")
            invite = secrets.token_urlsafe(24)
            office = db.execute("INSERT INTO offices(invite,state) VALUES(?,?)",(code_hash(invite),json.dumps(save))).lastrowid
        else:
            supplied = body.get("invite")
            found = db.execute("SELECT id FROM offices WHERE invite=?", (code_hash(supplied) if isinstance(supplied,str) else "",)).fetchone()
            if not found:
                fail(404,"Office invitation was not found.")
            office = found[0]
            if db.execute("SELECT count(*) FROM partners WHERE office=?", (office,)).fetchone()[0] >= 2:
                fail(409,"Both partner seats are occupied.")
        db.execute("INSERT INTO partners(owner,office,name) VALUES(?,?,?)", (owner,office,name))
        record_event(db,office,name,"Joined the office")
        return success({"invite":invite})
    if not member:
        if action == "board" and method == "GET":
            return success({"joined":False})
        fail(403,"Join an office first.")
    office,name,assigned,revision,previous = member
    state = json.loads(db.execute("SELECT state FROM offices WHERE id=?", (office,)).fetchone()[0])
    career = state["career"]
    if action == "board" and method == "GET":
        people = db.execute("SELECT name,file FROM partners WHERE office=? ORDER BY rowid",(office,)).fetchall()
        events = db.execute("SELECT who,detail FROM office_events WHERE office=? ORDER BY seq DESC LIMIT 100",(office,)).fetchall()
        return success(dict(joined=True, assigned=assigned, cash=career["cash"], closings=career["totalClosed"], volume=career["volume"],
            files={k:v["stage"] for k,v in career["files"].items()}, people=[dict(name=n,file=f) for n,f in people],
            events=[dict(who=n,detail=e) for n,e in events]))
    if action == "take" and method == "POST":
        file = body.get("file")
        if not isinstance(file,str) or file not in career["files"]:
            fail(400,"Choose a file on the board.")
        if db.execute("SELECT 1 FROM partners WHERE office=? AND file=? AND owner!=?",(office,file,owner)).fetchone():
            fail(409,"Your partner is already working on this file.")
        if previous:
            personal = json.loads(previous)
            for k in ("player","car","driving","destination"):
                if k in personal:
                    state[k] = personal[k]
        career["active"] = file
        db.execute("UPDATE partners SET file=?,revision=revision+1,snapshot=? WHERE owner=?", (file,json.dumps(state),owner))
        if assigned != file:
            record_event(db,office,name,"Took file "+file)
        return success({"save":state,"revision":revision+1})
    if action == "save" and method == "PUT":
        save = body.get("save")
        if not previous or not assigned or type(body.get("revision")) is not int or body["revision"] != revision:
            fail(409,"This file is open in another tab. Reopen it from the office board.")
        if not valid_snapshot(save) or save["career"]["active"] != assigned:
            fail(400,"Only your assigned file can be updated.")
        before, after = json.loads(previous)["career"], save["career"]
        record = after["files"].get(assigned)
        if not isinstance(record,dict) or not isinstance(record.get("notes"),list) or not isinstance(record.get("stage"),str):
            fail(400,"Invalid file.")
        cash = career["cash"] + after["cash"] - before["cash"]
        if cash < 0:
            fail(409,"Shared funds changed. Reopen the assignment to see the current balance.")
        career["cash"] = cash
        for k in ("mileage","totalClosed","volume"):
            career[k] += after[k]-before[k]
        career["minute"] = max(career["minute"],after["minute"])
        career["files"][assigned] = record
        if assigned in after.get("deals",{}):
            career.setdefault("deals",{})[assigned] = after["deals"][assigned]
        for line in after["ledger"][len(before["ledger"]):]:
            if isinstance(line,dict):
                career["ledger"].append(dict(line,partner=name))
        old = before["files"][assigned]
        if old.get("stage") != record["stage"] or old.get("notes") != record["notes"]:
            record_event(db,office,name,assigned+" · "+record["stage"]+" · "+str(len(record["notes"]))+" observations")
        db.execute("UPDATE offices SET state=? WHERE id=?", (json.dumps(state),office))
        db.execute("UPDATE partners SET revision=revision+1,snapshot=? WHERE owner=?", (json.dumps(save),owner))
        return success({"revision":revision+1})
    if action == "release" and method == "POST":
        db.execute("UPDATE partners SET file=NULL,revision=revision+1 WHERE owner=?", (owner,))
        if assigned:
            record_event(db,office,name,"Handed back "+assigned)
        return success({})
    fail(404,"Unknown office action.")
