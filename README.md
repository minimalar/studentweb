# Student Management Website (Vercel + Neon)

## Files
- public/index.html, styles.css, app.js: the website
- api/index.py: Flask backend (email codes, teacher accounts in Neon)
- schema.sql: all database tables
- .env.example: names of the secrets (copy to .env for local use; never commit .env)

## Where the secrets go
In Vercel: Project > Settings > Environment Variables. Add these four, then redeploy:
| Name | Value |
|---|---|
| DATABASE_URL | your Neon connection string |
| GMAIL_USER | the Gmail address that sends codes |
| GMAIL_APP_PASSWORD | the 16-character Gmail app password |
| SECRET_KEY | a long random string |
They are never written in the code.

## Setup
1. Neon: open the SQL Editor, paste schema.sql, run it.
2. Push this folder to GitHub and import it in Vercel (or run `npx vercel`).
3. Add the four variables above and redeploy.
4. Open /api/health. It should say database: connected.
5. Open the site, choose Teacher sign up, and test with your own email.

## Status
Done on the server: email codes, teacher accounts, teacher login (hashed passwords).
Still saved in the browser: students, subjects, marks, attendance, notes, news, timetable, chat.
schema.sql already has tables for all of them; the next step moves each feature to the API.
