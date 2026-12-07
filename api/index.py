import os, hmac, hashlib, time, re, smtplib, ssl, secrets, threading
from email.message import EmailMessage
from flask import Flask, request, jsonify
from werkzeug.security import generate_password_hash, check_password_hash
import psycopg2
from psycopg2.pool import ThreadedConnectionPool

app = Flask(__name__)

# Secrets come from environment variables (Vercel settings or a local .env). Never hardcode them.
DATABASE_URL = os.environ.get("DATABASE_URL", "")
GMAIL_USER = os.environ.get("GMAIL_USER", "")
GMAIL_APP_PASSWORD = os.environ.get("GMAIL_APP_PASSWORD", "").replace(" ", "")
SECRET = os.environ.get("SECRET_KEY", "")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
USER_RE = re.compile(r"^(?=.*[a-z])[a-z0-9_]{3,16}$")
PW_CHARS = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"


# ---------- helpers ----------
SCHEMA = """
-- Run this once in the Neon SQL Editor.
create table if not exists teachers(
  username text primary key, name text not null, email text not null unique, pw_hash text not null,
  created_at timestamptz default now());
create table if not exists students(
  id char(8) primary key, name text not null, class text, email text, phone text, pw_hash text not null,
  created_by text references teachers(username));
create table if not exists subjects(
  id serial primary key, name text not null, owner text not null references teachers(username));
create table if not exists subject_teachers(
  subject_id int references subjects(id) on delete cascade,
  teacher text references teachers(username), primary key(subject_id, teacher));
create table if not exists requests(
  id serial primary key, subject_id int references subjects(id) on delete cascade,
  from_teacher text references teachers(username), to_teacher text references teachers(username),
  status text not null default 'pending');
create table if not exists attendance(
  subject_id int references subjects(id) on delete cascade,
  student_id char(8) references students(id) on delete cascade,
  present int default 0, total int default 0, primary key(subject_id, student_id));
create table if not exists marks(
  id serial primary key, subject_id int references subjects(id) on delete cascade,
  student_id char(8) references students(id) on delete cascade,
  title text, score numeric, max_score numeric);
create table if not exists notes(
  id serial primary key, subject_id int references subjects(id) on delete cascade,
  title text, body text, file_name text, file_type text, file_url text,
  by_teacher text references teachers(username), created_at timestamptz default now());
create table if not exists announcements(
  id serial primary key, title text, body text, important boolean default false,
  by_teacher text references teachers(username), created_at timestamptz default now());
create table if not exists timetable(day int, slot int, subject_id int, primary key(day, slot));
create table if not exists messages(
  id serial primary key, sender text not null, receiver text not null, body text,
  file_name text, file_type text, file_url text, created_at timestamptz default now());

-- App data (students, subjects, marks, notes, news, timetable) is stored here as one document.
create table if not exists app_state(id int primary key, data jsonb not null);
"""
_ready = False
_pool = None
_pool_lock = threading.Lock()


def ensure_schema():
    """Create any missing tables automatically (runs once per server start)."""
    global _ready
    if _ready:
        return
    c = psycopg2.connect(DATABASE_URL)
    try:
        with c, c.cursor() as cur:
            cur.execute(SCHEMA)
            cur.execute("alter table students add column if not exists created_by text references teachers(username)")
            # Keep legacy student records visible by assigning them to the first teacher.
            cur.execute("update students set created_by=(select username from teachers order by created_at limit 1) where created_by is null")
    finally:
        c.close()
    _ready = True


def db():
    ensure_schema()
    global _pool
    with _pool_lock:
        if _pool is None:
            _pool = ThreadedConnectionPool(1, 8, DATABASE_URL)
    return _pool.getconn()


def release(c):
    if _pool is not None:
        if c.closed:
            _pool.putconn(c, close=True)
        else:
            _pool.putconn(c)
    else:
        c.close()


def q(sql, args=(), one=False, fetch=True):
    c = db()
    try:
        with c, c.cursor() as cur:
            cur.execute(sql, args)
            if fetch and cur.description:
                return cur.fetchone() if one else cur.fetchall()
    finally:
        release(c)


def qm(sql, rows):
    c = db()
    try:
        with c, c.cursor() as cur:
            cur.executemany(sql, rows)
    finally:
        release(c)


def ok(**k):
    return jsonify(ok=True, **k)


def err(m, code=400):
    return jsonify(ok=False, error=m), code


def clip(d, k, n=120):
    return str(d.get(k, "") or "").strip()[:n]


def to_int(x):
    try:
        return int(x)
    except (TypeError, ValueError):
        return 0


def hmac_hex(s):
    return hmac.new(SECRET.encode(), s.encode(), hashlib.sha256).hexdigest()


def mk_token(role, uid):
    p = f"{role}|{uid}|{int(time.time()) + 7 * 86400}"
    return p + "." + hmac_hex(p)


def read_token(t):
    try:
        p, sig = str(t).rsplit(".", 1)
        if not hmac.compare_digest(sig, hmac_hex(p)):
            return None
        role, uid, exp = p.split("|")
        return (role, uid) if time.time() < int(exp) else None
    except Exception:
        return None


def mine(t):
    return [r[0] for r in q("select id from subjects where owner=%s union select subject_id from subject_teachers where teacher=%s", (t, t))]


def student_owners(t):
    return [r[0] for r in q("select username from teachers where username=%s union select owner from subjects where id in (select subject_id from subject_teachers where teacher=%s)", (t, t))]


def can_edit(t, sid):
    return to_int(sid) in mine(t)


def send_mail(to, name, code):
    m = EmailMessage()
    m["Subject"] = "Your Student Management verification code"
    m["From"] = f"Student Management <{GMAIL_USER}>"
    m["To"] = to
    m.set_content(f"Hi {name},\n\nYour verification code is {code}.\nIt expires in 10 minutes. If you did not ask for it, ignore this email.\n")
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, context=ssl.create_default_context()) as s:
        s.login(GMAIL_USER, GMAIL_APP_PASSWORD)
        s.send_message(m)


# ---------- what each user may see ----------
def sig(role, uid):
    r = q("""select (select count(*) from messages where sender=%s or receiver=%s),(select count(*) from notes),
      (select count(*) from announcements),(select count(*) from students),(select count(*) from marks),
      (select count(*) from subjects),(select count(*) from subject_teachers),(select coalesce(sum(total),0) from attendance),
      (select count(*) from timetable),(select coalesce(string_agg(status,''),'') from requests where from_teacher=%s or to_teacher=%s)""",
          (uid, uid, uid, uid), one=True)
    return "|".join(map(str, r))


def ms(t):
    return int(t.timestamp() * 1000)


def state(role, uid):
    T = role == "teacher"
    S = {"teachers": [{"id": a, "name": b} for a, b in q("select username,name from teachers order by created_at")]}
    owners = student_owners(uid) if T else []
    rows = q("select id,name,class,email,phone,created_by from students where created_by = any(%s) order by name", (owners,)) if T else q("select id,name,class,email,phone,created_by from students order by name")
    S["students"] = [{"id": a.strip(), "name": b, "cls": c or "", "email": (d or "") if T and o == uid else "", "phone": (e or "") if T and o == uid else "", "canManage": T and o == uid} for a, b, c, d, e, o in rows]
    if not T:
        own = q("select id,name,class,email,phone from students where id=%s", (uid,))
        S["me_student"] = {"id": own[0][0].strip(), "name": own[0][1], "cls": own[0][2] or "", "email": own[0][3] or "", "phone": own[0][4] or ""} if own else None
    co = {}
    for s, t in q("select subject_id,teacher from subject_teachers"):
        co.setdefault(s, []).append(t)
    S["subjects"] = [{"id": str(i), "name": n, "owner": o, "co": co.get(i, [])} for i, n, o in q("select id,name,owner from subjects order by id")]
    S["reqs"] = [{"id": str(i), "sub": str(s), "from": f, "to": t, "st": st} for i, s, f, t, st in
                 q("select id,subject_id,from_teacher,to_teacher,status from requests where from_teacher=%s or to_teacher=%s order by id", (uid, uid))]
    w, a = ("", ()) if T else (" where student_id=%s", (uid,))
    S["att"] = {}
    for s, st, p, t in q("select subject_id,student_id,present,total from attendance" + w, a):
        S["att"].setdefault(str(s), {})[st.strip()] = {"p": p, "t": t}
    S["marks"] = [{"sub": str(s), "stu": st.strip(), "title": ti, "score": float(sc), "max": float(mx)} for s, st, ti, sc, mx in
                  q("select subject_id,student_id,title,score,max_score from marks" + w + " order by id", a)]
    S["notes"] = [{"id": str(i), "sub": str(s), "title": ti, "text": b or "", "file": ({"name": fn, "type": ft or "", "data": fu} if fu else None), "by": by, "ts": ms(ct)}
                  for i, s, ti, b, fn, ft, fu, by, ct in q("select id,subject_id,title,body,file_name,file_type,file_url,by_teacher,created_at from notes order by id desc")]
    S["ann"] = [{"id": str(i), "title": t, "text": b or "", "hot": h, "by": by, "ts": ms(ct)} for i, t, b, h, by, ct in
                q("select id,title,body,important,by_teacher,created_at from announcements order by id desc")]
    S["tt"] = {f"{d}-{s}": ("break" if x == -1 else str(x)) for d, s, x in q("select day,slot,subject_id from timetable")}
    S["msgs"] = [{"id": str(i), "from": f.strip(), "to": t.strip(), "text": b or "", "file": ({"name": fn, "type": ft or "", "data": fu} if fu else None), "ts": ms(ct)}
                 for i, f, t, b, fn, ft, fu, ct in
                 q("select id,sender,receiver,body,file_name,file_type,file_url,created_at from messages where sender=%s or receiver=%s order by id", (uid, uid))]
    return S


# ---------- public actions ----------
def A_send_code(d, me):
    if not (GMAIL_USER and GMAIL_APP_PASSWORD and SECRET and DATABASE_URL):
        return err("Server settings are missing.", 500)
    email, name, user = clip(d, "email").lower(), clip(d, "name", 60) or "Teacher", clip(d, "user").lower()
    if not EMAIL_RE.match(email):
        return err("Enter a valid email address.")
    if not USER_RE.match(user):
        return err("Username must be 3 to 16 letters, numbers or underscores.")
    if q("select 1 from teachers where username=%s or email=%s", (user, email), one=True):
        return err("That username or email is already registered.", 409)
    code = f"{secrets.randbelow(10**6):06d}"
    exp = int(time.time()) + 600
    try:
        send_mail(email, name, code)
    except Exception:
        return err("Could not send the email. Try again later.", 502)
    return ok(token=f"{exp}.{hmac_hex(f'{email}|{code}|{exp}')}")


def A_verify_code(d, me):
    email, code, user, name, pw = clip(d, "email").lower(), clip(d, "code"), clip(d, "user").lower(), clip(d, "name", 60), str(d.get("pw", ""))
    try:
        exp_s, h = str(d.get("token", "")).split(".", 1)
        exp = int(exp_s)
    except ValueError:
        return err("Invalid request. Ask for a new code.")
    if time.time() > exp:
        return err("This code has expired. Ask for a new one.")
    if not hmac.compare_digest(h, hmac_hex(f"{email}|{code}|{exp}")):
        return err("That code is not correct.")
    if not USER_RE.match(user) or len(pw) < 6 or not name:
        return err("Missing or invalid details.")
    try:
        q("insert into teachers(username,name,email,pw_hash) values(%s,%s,%s,%s)", (user, name, email, generate_password_hash(pw)), fetch=False)
    except psycopg2.errors.UniqueViolation:
        return err("That username or email is already registered.", 409)
    return ok(token=mk_token("teacher", user))


def A_login(d, me):
    role, pw = d.get("role"), str(d.get("pw", ""))
    if role == "teacher":
        r = q("select username,pw_hash from teachers where username=%s", (clip(d, "id").lower(),), one=True)
    elif role == "student":
        r = q("select id,pw_hash from students where id=%s", (clip(d, "id"),), one=True)
    else:
        return err("Choose student or teacher.")
    if not r or not check_password_hash(r[1], pw):
        return err("ID or password is incorrect.", 401)
    return ok(token=mk_token(role, r[0].strip()))


# ---------- logged-in actions ----------
def A_state(d, me):
    return ok(state=state(*me), me={"role": me[0], "id": me[1]}, sig=sig(*me))


def A_sig(d, me):
    return ok(sig=sig(*me))


def new_sid():
    while True:
        x = str(10**7 + secrets.randbelow(9 * 10**7))
        if not q("select 1 from students where id=%s", (x,), one=True):
            return x


def new_pw():
    return "".join(secrets.choice(PW_CHARS) for _ in range(8))


def A_add_student(d, me):
    name = clip(d, "name", 80)
    if not name:
        return err("Name is required.")
    sid, pw = new_sid(), new_pw()
    q("insert into students(id,name,class,email,phone,pw_hash,created_by) values(%s,%s,%s,%s,%s,%s,%s)",
      (sid, name, clip(d, "cls"), clip(d, "email"), clip(d, "phone", 30), generate_password_hash(pw), me[1]), fetch=False)
    return ok(cred={"id": sid, "pw": pw, "name": name})


def A_edit_student(d, me):
    q("update students set name=%s,class=%s,email=%s,phone=%s where id=%s and created_by=%s",
      (clip(d, "name", 80), clip(d, "cls"), clip(d, "email"), clip(d, "phone", 30), clip(d, "id"), me[1]), fetch=False)
    return ok()


def A_reset_pw(d, me):
    sid, pw = clip(d, "id"), new_pw()
    r = q("update students set pw_hash=%s where id=%s and created_by=%s returning name", (generate_password_hash(pw), sid, me[1]), one=True)
    return ok(cred={"id": sid, "pw": pw, "name": r[0]}) if r else err("Student not found.", 404)


def A_del_student(d, me):
    sid = clip(d, "id")
    if not q("select 1 from students where id=%s and created_by=%s", (sid, me[1]), one=True):
        return err("Student not found.", 404)
    q("delete from messages where sender=%s or receiver=%s", (sid, sid), fetch=False)
    q("delete from students where id=%s and created_by=%s", (sid, me[1]), fetch=False)
    return ok()


def A_add_subject(d, me):
    name = clip(d, "name", 60)
    if not name:
        return err("Subject name is required.")
    if len(mine(me[1])) >= 3:
        return err("You can handle up to 3 subjects.")
    q("insert into subjects(name,owner) values(%s,%s)", (name, me[1]), fetch=False)
    return ok()


def A_invite(d, me):
    sid, to = to_int(d.get("sub")), clip(d, "to").lower()
    if not q("select 1 from subjects where id=%s and owner=%s", (sid, me[1]), one=True):
        return err("Only the subject owner can invite teachers.")
    if to == me[1] or not q("select 1 from teachers where username=%s", (to,), one=True):
        return err("No other teacher has that username.")
    if q("select 1 from subject_teachers where subject_id=%s and teacher=%s", (sid, to), one=True) or \
       q("select 1 from requests where subject_id=%s and to_teacher=%s and status='pending'", (sid, to), one=True):
        return err("Already invited or teaching.")
    q("insert into requests(subject_id,from_teacher,to_teacher) values(%s,%s,%s)", (sid, me[1], to), fetch=False)
    return ok()


def A_respond(d, me):
    r = q("select subject_id from requests where id=%s and to_teacher=%s and status='pending'", (to_int(d.get("id")), me[1]), one=True)
    if not r:
        return err("Request not found.", 404)
    if d.get("accept"):
        if len(mine(me[1])) >= 3:
            return err("You already handle 3 subjects.")
        q("insert into subject_teachers(subject_id,teacher) values(%s,%s) on conflict do nothing", (r[0], me[1]), fetch=False)
    q("update requests set status=%s where id=%s", ("accepted" if d.get("accept") else "declined", to_int(d.get("id"))), fetch=False)
    return ok()


def A_save_att(d, me):
    sid = to_int(d.get("sub"))
    if not can_edit(me[1], sid):
        return err("You do not teach this subject.", 403)
    m = d.get("marks") or {}
    qm("insert into attendance(subject_id,student_id,present,total) values(%s,%s,%s,1) on conflict (subject_id,student_id) do update set total=attendance.total+1, present=attendance.present+excluded.present",
       [(sid, r[0], 0 if m.get(r[0].strip()) is False else 1) for r in q("select id from students where created_by=(select owner from subjects where id=%s)", (sid,))])
    return ok()


def A_save_marks(d, me):
    sid = to_int(d.get("sub"))
    if not can_edit(me[1], sid):
        return err("You do not teach this subject.", 403)
    title, mx, sc = clip(d, "title", 80), float(d.get("max") or 0), d.get("scores") or {}
    if not title or mx <= 0:
        return err("Enter a test name and a maximum.")
    owned = {r[0].strip() for r in q("select id from students where created_by=(select owner from subjects where id=%s)", (sid,))}
    qm("insert into marks(subject_id,student_id,title,score,max_score) values(%s,%s,%s,%s,%s)",
       [(sid, k, title, float(v), mx) for k, v in sc.items() if k in owned])
    return ok()


def file_cols(f):
    if not isinstance(f, dict) or not f.get("data"):
        return (None, None, None)
    if len(f["data"]) > 900000:
        return None
    return (str(f.get("name", "file"))[:120], str(f.get("type", ""))[:80], f["data"])


def A_add_note(d, me):
    sid = to_int(d.get("sub"))
    if not can_edit(me[1], sid):
        return err("You do not teach this subject.", 403)
    fc = file_cols(d.get("file"))
    if fc is None:
        return err("File is too large.")
    q("insert into notes(subject_id,title,body,file_name,file_type,file_url,by_teacher) values(%s,%s,%s,%s,%s,%s,%s)",
      (sid, clip(d, "title", 120), clip(d, "text", 2000)) + fc + (me[1],), fetch=False)
    return ok()


def A_del_note(d, me):
    r = q("select subject_id from notes where id=%s", (to_int(d.get("id")),), one=True)
    if r and can_edit(me[1], r[0]):
        q("delete from notes where id=%s", (to_int(d.get("id")),), fetch=False)
    return ok()


def A_add_ann(d, me):
    q("insert into announcements(title,body,important,by_teacher) values(%s,%s,%s,%s)",
      (clip(d, "title", 120), clip(d, "text", 2000), bool(d.get("hot")), me[1]), fetch=False)
    return ok()


def A_del_ann(d, me):
    q("delete from announcements where id=%s", (to_int(d.get("id")),), fetch=False)
    return ok()


def A_set_tt(d, me):
    try:
        day, slot = [int(x) for x in clip(d, "key").split("-")]
    except ValueError:
        return err("Bad slot.")
    v = clip(d, "sub")
    if not v:
        q("delete from timetable where day=%s and slot=%s", (day, slot), fetch=False)
    else:
        q("insert into timetable(day,slot,subject_id) values(%s,%s,%s) on conflict (day,slot) do update set subject_id=excluded.subject_id",
          (day, slot, -1 if v == "break" else to_int(v)), fetch=False)
    return ok()


def A_send_msg(d, me):
    to = clip(d, "to")
    if me[0] == "student":
        allowed = q("select 1 from teachers where username=%s", (to,), one=True) or \
                  (to != me[1] and q("select 1 from students where id=%s", (to,), one=True))
    else:
        allowed = q("select 1 from students where id=%s and created_by=any(%s)", (to, student_owners(me[1])), one=True)
    if not allowed:
        return err("You cannot message that person.", 403)
    fc = file_cols(d.get("file"))
    text = clip(d, "text", 2000)
    if fc is None:
        return err("File is too large.")
    if not text and not fc[2]:
        return err("Empty message.")
    q("insert into messages(sender,receiver,body,file_name,file_type,file_url) values(%s,%s,%s,%s,%s,%s)", (me[1], to, text) + fc, fetch=False)
    return ok()


PUBLIC = {"send-code": A_send_code, "verify-code": A_verify_code, "login": A_login}
ANY = {"state": A_state, "sig": A_sig, "send_msg": A_send_msg}
TEACHER = {"add_student": A_add_student, "edit_student": A_edit_student, "reset_pw": A_reset_pw, "del_student": A_del_student,
           "add_subject": A_add_subject, "invite": A_invite, "respond": A_respond, "save_att": A_save_att, "save_marks": A_save_marks,
           "add_note": A_add_note, "del_note": A_del_note, "add_ann": A_add_ann, "del_ann": A_del_ann, "set_tt": A_set_tt}


@app.route("/api/index", methods=["GET", "POST"])
def dispatch():
    if request.method == "GET":
        try:
            q("select 1")
            return ok(database="connected")
        except Exception as e:
            return err(str(e)[:120], 500)
    d = request.get_json(silent=True) or {}
    name = str(d.get("action", ""))
    try:
        if name in PUBLIC:
            return PUBLIC[name](d, None)
        me = read_token(d.get("token"))
        if not me:
            return jsonify(ok=False, auth=False, error="Please log in again."), 401
        if name in ANY:
            return ANY[name](d, me)
        if name in TEACHER:
            return TEACHER[name](d, me) if me[0] == "teacher" else err("Teachers only.", 403)
        return err("Unknown action.")
    except Exception:
        app.logger.exception("action %s failed", name)
        return err("Server error. Check the Vercel logs.", 500)
