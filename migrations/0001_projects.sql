CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  intro TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  readme_source TEXT NOT NULL DEFAULT 'none',
  repo TEXT NOT NULL DEFAULT '',
  gallery_mode TEXT NOT NULL DEFAULT 'custom',
  images TEXT NOT NULL DEFAULT '[]',
  tags TEXT NOT NULL DEFAULT '[]',
  homepage TEXT NOT NULL DEFAULT '',
  links TEXT NOT NULL DEFAULT '[]',
  language TEXT NOT NULL DEFAULT '',
  license TEXT NOT NULL DEFAULT '',
  updated_label TEXT NOT NULL DEFAULT '',
  published INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS projects_order ON projects(published, sort_order, id);
