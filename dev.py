"""Run the site and API on your own computer without the Vercel CLI.
Usage:  pip install flask psycopg2-binary   then   python dev.py
Open http://localhost:3000
"""
import os, sys
from pathlib import Path

root = Path(__file__).parent
env = root / ".env"
if env.exists():
    for line in env.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))

sys.path.insert(0, str(root / "api"))
from index import app
from flask import send_from_directory


@app.get("/")
def home():
    return send_from_directory(root / "public", "index.html")


@app.get("/<path:p>")
def static_files(p):
    return send_from_directory(root / "public", p)


if __name__ == "__main__":
    app.run(port=3000, debug=True)