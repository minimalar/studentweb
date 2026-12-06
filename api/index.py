import os, hmac, hashlib, time, re, smtplib, ssl, secrets
from email.message import EmailMessage
from flask import Flask, request, jsonify
from werkzeug.security import generate_password_hash, check_password_hash
import psycopg2

app = Flask(__name__)

# All secrets come from environment variables (Vercel settings or a local .env). Never hardcode them.
DATABASE_URL = os.environ.get("DATABASE_URL", "")
GMAIL_USER = os.environ.get("GMAIL_USER", "")
GMAIL_APP_PASSWORD = os.environ.get("GMAIL_APP_PASSWORD", "").replace(" ", "")
SECRET = os.environ.get("SECRET_KEY", "")
TTL = 600
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
USER_RE = re.compile(r"^(?=.*[a-z])[a-z0-9_]{3,16}$")


def db():
    return psycopg2.connect(DATABASE_URL)


def code_hash(email, code, exp):
    return hmac.new(SECRET.encode(), f"{email}|{code}|{exp}".encode(), hashlib.sha256).hexdigest()


def send_mail(to, name, code):
    m = EmailMessage()
    m["Subject"] = "Your Student Management verification code"
    m["From"] = f"Student Management <{GMAIL_USER}>"
    m["To"] = to
    m.set_content(f"Hi {name},\n\nYour verification code is {code}.\nIt expires in 10 minutes. If you did not ask for it, ignore this email.\n")
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, context=ssl.create_default_context()) as s:
        s.login(GMAIL_USER, GMAIL_APP_PASSWORD)
        s.send_message(m)


def username_taken(user):
    with db() as c, c.cursor() as cur:
        cur.execute("select 1 from teachers where username=%s", (user,))
        return cur.fetchone() is not None


@app.get("/api/health")
def health():
    try:
        with db() as c, c.cursor() as cur:
            cur.execute("select 1")
        return jsonify(ok=True, database="connected")
    except Exception as e:
        return jsonify(ok=False, error=str(e)[:120]), 500


@app.post("/api/send-code")
def send_code():
    if not (GMAIL_USER and GMAIL_APP_PASSWORD and SECRET and DATABASE_URL):
        return jsonify(ok=False, error="Server settings are missing."), 500
    d = request.get_json(silent=True) or {}
    email = str(d.get("email", "")).strip().lower()
    name = str(d.get("name", "Teacher")).strip()[:60] or "Teacher"
    user = str(d.get("user", "")).strip().lower()
    if not EMAIL_RE.match(email):
        return jsonify(ok=False, error="Enter a valid email address."), 400
    if not USER_RE.match(user):
        return jsonify(ok=False, error="Username must be 3 to 16 letters, numbers or underscores."), 400
    if username_taken(user):
        return jsonify(ok=False, error="That username is taken. Choose another."), 409
    code = f"{secrets.randbelow(10**6):06d}"
    exp = int(time.time()) + TTL
    try:
        send_mail(email, name, code)
    except Exception:
        return jsonify(ok=False, error="Could not send the email. Try again later."), 502
    return jsonify(ok=True, token=f"{exp}.{code_hash(email, code, exp)}")


@app.post("/api/verify-code")
def verify_code():
    d = request.get_json(silent=True) or {}
    email = str(d.get("email", "")).strip().lower()
    code = str(d.get("code", "")).strip()
    user = str(d.get("user", "")).strip().lower()
    name = str(d.get("name", "")).strip()[:60]
    pw = str(d.get("pw", ""))
    try:
        exp_s, h = str(d.get("token", "")).split(".", 1)
        exp = int(exp_s)
    except ValueError:
        return jsonify(ok=False, error="Invalid request. Ask for a new code."), 400
    if time.time() > exp:
        return jsonify(ok=False, error="This code has expired. Ask for a new one."), 400
    if not hmac.compare_digest(h, code_hash(email, code, exp)):
        return jsonify(ok=False, error="That code is not correct."), 400
    if not USER_RE.match(user) or len(pw) < 6 or not name:
        return jsonify(ok=False, error="Missing or invalid details."), 400
    try:
        with db() as c, c.cursor() as cur:
            cur.execute("insert into teachers(username,name,email,pw_hash) values(%s,%s,%s,%s)",
                        (user, name, email, generate_password_hash(pw)))
    except psycopg2.errors.UniqueViolation:
        return jsonify(ok=False, error="That username is taken."), 409
    return jsonify(ok=True)


@app.post("/api/login")
def login():
    d = request.get_json(silent=True) or {}
    user = str(d.get("id", "")).strip().lower()
    with db() as c, c.cursor() as cur:
        cur.execute("select username,name,email,pw_hash from teachers where username=%s", (user,))
        r = cur.fetchone()
    if not r or not check_password_hash(r[3], str(d.get("pw", ""))):
        return jsonify(ok=False, error="ID or password is incorrect."), 401
    return jsonify(ok=True, id=r[0], name=r[1], email=r[2])


# Vercel sends every /api/* request to this one function, so the browser calls
# POST /api/index with {"action": "send-code" | "verify-code" | "login", ...}.
@app.route("/api/index", methods=["GET", "POST"])
def dispatch():
    if request.method == "GET":
        return health()
    action = (request.get_json(silent=True) or {}).get("action", "")
    fn = {"send-code": send_code, "verify-code": verify_code, "login": login}.get(action)
    if not fn:
        return jsonify(ok=False, error="Unknown action."), 400
    return fn()