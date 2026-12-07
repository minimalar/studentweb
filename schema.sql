-- Run this once in the Neon SQL Editor.
create table if not exists teachers(
  username text primary key, name text not null, email text not null unique, pw_hash text not null,
  created_at timestamptz default now());
create table if not exists students(
  id char(8) primary key, name text not null, class text, email text, phone text, pw_hash text not null,
  created_by text references teachers(username));
alter table students add column if not exists created_by text references teachers(username);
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
