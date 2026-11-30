"""Run with Python 3.9+; only the standard library is required."""
import argparse
import hashlib
import json
import math
from datetime import datetime, timezone, timedelta
import secrets
import sqlite3
import time
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock
from urllib.parse import urlsplit, parse_qs
import mimetypes
from team_office import initialize_offices, team_request

ROOT = Path(__file__).resolve().parent
MAX_BODY = 2 * 1024 * 1024


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def initialize(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path)) as db:
        db.executescript("""
        PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS careers (
            owner TEXT PRIMARY KEY, rev INTEGER NOT NULL DEFAULT 0, save TEXT,
            viewer TEXT UNIQUE, live TEXT, updated INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS wishlist (owner TEXT PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS invites (owner TEXT PRIMARY KEY, public_code TEXT UNIQUE NOT NULL);
        CREATE TABLE IF NOT EXISTS joins (guest TEXT PRIMARY KEY, inviter TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS ratings (
            player TEXT NOT NULL, build TEXT NOT NULL, stars INTEGER NOT NULL, PRIMARY KEY(player,build)
        );
        CREATE TABLE IF NOT EXISTS feedback (
            id INTEGER PRIMARY KEY, player TEXT NOT NULL, build TEXT NOT NULL,
            fun TEXT NOT NULL, frustrating TEXT NOT NULL, change TEXT NOT NULL, created INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS scores (
            day TEXT NOT NULL, owner TEXT NOT NULL, name TEXT NOT NULL,
            closings INTEGER NOT NULL, volume INTEGER NOT NULL, trust INTEGER NOT NULL,
            PRIMARY KEY(day,owner)
        );
        """)
        initialize_offices(db)
        db.commit()


class RequestError(Exception):
    def __init__(self, code, message):
        self.code = code
        super().__init__(message)


class GameServer(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 128
    def __init__(self, host, path, origins):
        self.database = path
        self.origins = set(origins)
        self.registrations = {}
        self.guard = Lock()
        initialize(path)
        super().__init__(host, Handler)


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def setup(self):
        super().setup()
        self.connection.settimeout(12)

    def respond(self, code, data=b'', media='application/json; charset=utf-8'):
        if not isinstance(data, bytes):
            data = json.dumps(data, allow_nan=False, separators=(',', ':')).encode()
        self.send_response(code)
        origin = self.headers.get('Origin')
        if origin in self.server.origins:
            self.send_header('Access-Control-Allow-Origin', origin)
            self.send_header('Vary', 'Origin')
            self.send_header('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS')
            self.send_header('Access-Control-Allow-Headers','Authorization, Content-Type')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Cache-Control','no-store' if self.path.startswith('/api/') else 'no-cache')
        self.send_header('Content-Type',media)
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        if self.command!='HEAD':
            self.wfile.write(data)

    def payload(self):
        if self.headers.get_content_type()!='application/json':
            raise RequestError(415,'Expected JSON.')
        try:
            length = int(self.headers.get('Content-Length','0'))
            if not 0 < length <= MAX_BODY:
                raise RequestError(413,'Save exceeds the size limit or is empty.')
            def invalid(value):
                raise ValueError(value)
            data = json.loads(self.rfile.read(length),parse_constant=invalid)
            if isinstance(data,dict):
                return data
        except (ValueError,RecursionError):
            pass
        raise RequestError(400,'Invalid JSON object.')

    def bearer(self):
        prefix, _, key = self.headers.get('Authorization','').partition(' ')
        if prefix!='Bearer' or not 30<=len(key)<=100:
            raise RequestError(401,'A recovery or viewer code is required.')
        return digest(key)

    def dispatch(self, db):
        url=urlsplit(self.path)
        route, method=url.path,self.command
        if method=='OPTIONS':
            return self.respond(204)
        if not route.startswith('/api/'):
            if method not in ('HEAD','GET'):
                raise RequestError(405,'Use GET for game files.')
            name=route.lstrip('/') or 'index.html'
            file=(ROOT/name).resolve()
            public = file in (ROOT/'index.html', ROOT/'watch.html') or any(folder in file.parents for folder in (ROOT/'src', ROOT/'assets'))
            if not public or not file.is_file():
                raise RequestError(404,'File not found.')
            return self.respond(200,file.read_bytes(),mimetypes.guess_type(str(file))[0] or 'application/octet-stream')
        if (method,route)==('GET','/api/status'):
            return self.respond(200,{'game':'North Desk','version':1})
        if (method,route)==('POST','/api/profile'):
            self.payload()
            now=time.monotonic()
            with self.server.guard:
                book=self.server.registrations
                for addr,stamp in list(book.items()):
                    if now-stamp[0]>3600:del book[addr]
                addr=self.client_address[0]
                start,count=book.get(addr,(now,0))
                if count>=32:raise RequestError(429,'Profile creation limit reached for this hour.')
                book[addr]=(start,count+1)
            key=secrets.token_urlsafe(32)
            db.execute('INSERT INTO careers(owner) VALUES (?)',(digest(key),))
            db.commit()
            return self.respond(201,{'key':key,'revision':0})
        if route=='/api/rankings' and method=='GET':
            day=parse_qs(url.query).get('day',[''])[0]
            scores=db.execute('SELECT name,closings,volume,trust FROM scores WHERE day=? ORDER BY closings DESC,volume DESC,trust DESC,name LIMIT 50',(day,)).fetchall()
            return self.respond(200,{'scores':[dict(zip(('name','closings','volume','trust'),s)) for s in scores]})
        if (method,route)==('GET','/api/ratings'):
            build=parse_qs(url.query).get('build',[''])[0]
            avg,count=db.execute('SELECT round(avg(stars),1),count(*) FROM ratings WHERE build=?',(build,)).fetchone()
            return self.respond(200,{'build':build,'average':avg,'count':count})
        key=self.bearer()
        if route=='/api/watch' and method=='GET':
            row=db.execute('SELECT live,updated FROM careers WHERE viewer=?',(key,)).fetchone()
            if not row:raise RequestError(404,'This spectator link is inactive.')
            return self.respond(200,{'scene':json.loads(row[0]) if row[0] else None,'updated':row[1]})
        row=db.execute('SELECT rev,save FROM careers WHERE owner=?',(key,)).fetchone()
        if not row:raise RequestError(403,'Unknown recovery code.')
        if route=='/api/wishlist' and method in ('GET','PUT'):
            if method=='PUT':
                value=self.payload().get('selected')
                if type(value) is not bool:raise RequestError(400,'Select true or false.')
                if value:db.execute('INSERT OR IGNORE INTO wishlist(owner) VALUES(?)',(key,))
                else:db.execute('DELETE FROM wishlist WHERE owner=?',(key,))
                db.commit()
            count=db.execute('SELECT count(*) FROM wishlist').fetchone()[0]
            selected=bool(db.execute('SELECT 1 FROM wishlist WHERE owner=?',(key,)).fetchone())
            return self.respond(200,{'count':count,'selected':selected})
        if route=='/api/invite' and method=='POST':
            body=self.payload()
            code=secrets.token_hex(12)
            db.execute('INSERT OR IGNORE INTO invites(owner,public_code) VALUES(?,?)',(key,code))
            if 'accept' in body:
                candidate=body['accept']
                if not isinstance(candidate,str) or len(candidate)!=24:raise RequestError(400,'Invalid invitation.')
                inviter=db.execute('SELECT owner FROM invites WHERE public_code=?',(candidate,)).fetchone()
                if not inviter or inviter[0]==key:raise RequestError(400,'Use an invitation from another player on this host.')
                db.execute('INSERT OR IGNORE INTO joins(guest,inviter) VALUES(?,?)',(key,inviter[0]))
            db.commit()
            code=db.execute('SELECT public_code FROM invites WHERE owner=?',(key,)).fetchone()[0]
            count=db.execute('SELECT count(*) FROM joins WHERE inviter=?',(key,)).fetchone()[0]
            return self.respond(200,{'code':code,'joined':count,'badge':count>=5})
        if route=='/api/rating' and method=='POST':
            body=self.payload();build=body.get('build','');stars=body.get('stars')
            if not isinstance(build,str) or not 1<=len(build)<=64 or type(stars) is not int or not 1<=stars<=5:
                raise RequestError(400,'Choose a build and 1 to 5 stars.')
            anonymous=digest('rating:'+key+':'+build)
            db.execute('INSERT INTO ratings VALUES(?,?,?) ON CONFLICT(player,build) DO UPDATE SET stars=excluded.stars',(anonymous,build,stars))
            db.commit()
            average,count=db.execute('SELECT avg(stars),count(*) FROM ratings WHERE build=?',(build,)).fetchone()
            return self.respond(200,{'average':round(average,1),'count':count})
        if (method,route)==('POST','/api/feedback'):
            body=self.payload()
            answers=[body.get(field,'') for field in ('fun','frustrating','change')]
            if not all(isinstance(value,str) and len(value)<=2000 for value in answers) or not any(value.strip() for value in answers):
                raise RequestError(400,'Enter at least one answer, up to 2,000 characters each.')
            if db.execute('SELECT count(*) FROM feedback WHERE player=? AND created>?',(key,int(time.time())-86400)).fetchone()[0]>=5:
                raise RequestError(429,'Feedback limit reached for today.')
            db.execute('INSERT INTO feedback(player,build,fun,frustrating,change,created) VALUES(?,?,?,?,?,?)',
                       (key,str(body.get('build',''))[:64],*answers,int(time.time())))
            db.commit()
            return self.respond(201,{'received':True})
        if route.startswith('/api/office/'):
            return team_request(self,db,key,route.rsplit('/',1)[-1],method,RequestError)
        if (method,route)==('GET','/api/save'):
            return self.respond(200,{'revision':row[0],'save':json.loads(row[1]) if row[1] else None})
        if (method,route)==('PUT','/api/save'):
            body=self.payload();save=body.get('save');rev=body.get('revision')
            career=save.get('career') if isinstance(save,dict) else None
            if not isinstance(career,dict) or career.get('version')!=1 or not isinstance(career.get('files'),dict) or type(rev) is not int:
                raise RequestError(400,'Expected a North Desk career and its revision.')
            change=db.execute('UPDATE careers SET save=?,rev=rev+1 WHERE owner=? AND rev=?',(json.dumps(save,allow_nan=False),key,rev))
            if change.rowcount!=1:raise RequestError(409,'A newer save exists on the server. Load it or disconnect before continuing.')
            db.commit()
            return self.respond(200,{'revision':rev+1})
        if route=='/api/viewer' and method in ('POST','DELETE'):
            if method=='POST':
                self.payload()
            token=secrets.token_urlsafe(32) if method=='POST' else None
            db.execute('UPDATE careers SET viewer=?,live=NULL,updated=0 WHERE owner=?',(digest(token) if token else None,key));db.commit()
            return self.respond(200,{'viewer':token})
        if route=='/api/live' and method=='PUT':
            body=self.payload()
            numeric=('x','z','yaw','minute','trust','closings','volume')
            if not all(type(body.get(k)) in (int,float) and math.isfinite(body[k]) for k in numeric):raise RequestError(400,'Invalid scene.')
            scene={k:body[k] for k in numeric}
            scene.update({k:str(body.get(k,''))[:90] for k in ('agent','town','client','stage','file')})
            image=body.get('frame','')
            if isinstance(image,str) and image.startswith('data:image/jpeg;base64,') and len(image)<150000:
                scene['frame']=image
            db.execute('UPDATE careers SET live=?,updated=? WHERE owner=? AND viewer IS NOT NULL',(json.dumps(scene),int(time.time()),key));db.commit()
            return self.respond(200,{})
        if route=='/api/score' and method=='POST':
            body=self.payload();day=body.get('day','');name=body.get('name','')
            today=datetime.now(timezone.utc).date()
            if day not in (today.isoformat(), (today-timedelta(days=1)).isoformat()) or not isinstance(name,str) or not 1<=len(name.strip())<=32:raise RequestError(400,'Choose a name and today’s challenge.')
            values=[body.get(k) for k in ('closings','volume','trust')]
            if not all(type(n) is int and 0<=n<=limit for n,limit in zip(values,(500,1_000_000_000,100))):raise RequestError(400,'Invalid score.')
            db.execute("""INSERT INTO scores VALUES(?,?,?,?,?,?) ON CONFLICT(day,owner) DO UPDATE SET
                name=excluded.name,closings=excluded.closings,volume=excluded.volume,trust=excluded.trust
                WHERE (excluded.closings,excluded.volume,excluded.trust)>(scores.closings,scores.volume,scores.trust)""",(day,key,name.strip(),*values));db.commit()
            return self.respond(200,{})
        raise RequestError(404,'Unknown endpoint.')

    def handle_request(self):
        try:
            if not urlsplit(self.path).path.startswith("/api/"):
                return self.dispatch(None)
            with closing(sqlite3.connect(self.server.database,timeout=5)) as db:
                self.dispatch(db)
        except RequestError as error:
            self.close_connection = True
            self.respond(error.code,{'error':str(error)})
        except (BrokenPipeError,ConnectionResetError,TimeoutError):
            return
        except sqlite3.Error:
            self.respond(503,{'error':'Storage is temporarily unavailable.'})

    do_GET=do_HEAD=do_POST=do_OPTIONS=do_PUT=do_DELETE=handle_request


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--bind',default='127.0.0.1')
    parser.add_argument('--port',type=int,default=8787)
    parser.add_argument('--database',type=Path,default=Path.home()/'.north-desk'/'careers.sqlite3')
    parser.add_argument('--allow-origin',action='append',default=[],help='Additional allowed browser origin, including scheme.')
    args=parser.parse_args()
    if ROOT in args.database.resolve().parents:
        parser.error('Keep the database outside the game directory.')
    with GameServer((args.bind,args.port),args.database,args.allow_origin) as app:
        print('North Desk on http://'+args.bind+':'+str(args.port),flush=True)
        app.serve_forever()
