-- SQLite 3 — Offline In-Memory SQL
CREATE TABLE langs (id INTEGER PRIMARY KEY, name TEXT, kind TEXT);
INSERT INTO langs (name, kind) VALUES
  ('Python', 'Interpreted'),
  ('Java', 'JVM Compiled'),
  ('C', 'Native Compiled'),
  ('C++', 'Native Compiled'),
  ('PHP', 'Scripting'),
  ('Ruby', 'Scripting');

SELECT * FROM langs;
