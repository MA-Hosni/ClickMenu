-- Explicit operator action after installing the commercial schema. No change on repeat.
INSERT INTO restaurant_settings
  (id, revision, mode, timezone, thresholds, assistance_policy, limits)
VALUES (1, 1, 'closed', 'Africa/Tunis', '{}', '{}', '{}')
ON CONFLICT (id) DO NOTHING
RETURNING id, revision, mode;
