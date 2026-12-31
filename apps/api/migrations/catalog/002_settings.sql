-- What the admin decides for the whole platform. One row only.
CREATE TABLE settings (
  one boolean PRIMARY KEY DEFAULT true CHECK (one),
  auto_approve boolean NOT NULL DEFAULT false -- new stores are shown at once instead of waiting
);
INSERT INTO settings DEFAULT VALUES;
