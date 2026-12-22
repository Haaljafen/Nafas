-- Nafas database schema (MySQL 8.0 / RDS for MySQL). v1.0, checked against contract/api-examples (#8).
-- Loaded automatically by docker compose on first start (empty volume), and run once on RDS.
--
-- Conventions
--   * Times are stored in UTC (DATETIME). The API shows them with the device's offset (devices.timezone).
--   * Primary keys are numbers. The API shows them as prefixed strings (evt-123, ct-7, usr-1, sos-9).
--   * Every table that holds readings or events carries `simulated`, which is never dropped.
--   * Words that are reserved in MySQL 8 are avoided (`sensitive`, `for`); `condition` is quoted.

CREATE TABLE IF NOT EXISTS users (
  id            BIGINT AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  language      ENUM('en','ar') NOT NULL DEFAULT 'en',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- me.json: `condition` is NULL until the profile step is done; the optional details are all NULL until given
-- ("profile": null in the API = every detail column NULL).
CREATE TABLE IF NOT EXISTS profiles (
  user_id      BIGINT PRIMARY KEY,
  `condition`  ENUM('asthma','allergy','copd','child','none') NULL,
  is_sensitive BOOLEAN NOT NULL DEFAULT FALSE,                    -- sensitive conditions get earlier warnings
  for_whom     ENUM('self','child','other') NULL,                 -- API field `for`
  severity     ENUM('mild','moderate','severe') NULL,
  triggers     SET('dust','smoke','perfume','cooking','cold_air','other') NULL,
  has_reliever BOOLEAN NULL,                                      -- has a reliever inhaler
  notes        VARCHAR(200) NULL,                                 -- short free text, no medication names
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- settings.json (GET / PUT /me/settings). `language` lives on users.
CREATE TABLE IF NOT EXISTS user_settings (
  user_id            BIGINT PRIMARY KEY,
  night_mode         BOOLEAN NOT NULL DEFAULT TRUE,
  night_start        TIME NOT NULL DEFAULT '22:00:00',
  night_end          TIME NOT NULL DEFAULT '06:00:00',
  dim_device_light   BOOLEAN NOT NULL DEFAULT TRUE,
  night_serious_only BOOLEAN NOT NULL DEFAULT TRUE,
  morning_summary    BOOLEAN NOT NULL DEFAULT TRUE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS devices (
  id           VARCHAR(64) PRIMARY KEY,          -- IoTDA device id
  user_id      BIGINT NULL,
  name         VARCHAR(100) NOT NULL DEFAULT 'Nafas',
  mode         ENUM('room','on_the_go') NOT NULL DEFAULT 'room',
  timezone     VARCHAR(64) NOT NULL DEFAULT 'Asia/Bahrain',   -- "dates are the device's local day"
  simulated    BOOLEAN NOT NULL DEFAULT FALSE,
  last_seen_at DATETIME NULL,                    -- `online` in the API is derived from this
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- One row per 60-second summary (contract/payload.schema.json).
CREATE TABLE IF NOT EXISTS readings (
  id        BIGINT AUTO_INCREMENT PRIMARY KEY,
  device_id VARCHAR(64) NOT NULL,
  ts        DATETIME NOT NULL,
  pm25 FLOAT, pm10 FLOAT, pm25_rise FLOAT,
  voc FLOAT, voc_rise FLOAT, nox FLOAT,
  co2 FLOAT, rh FLOAT, temp FLOAT,
  event     ENUM('none','sos') NOT NULL DEFAULT 'none',
  simulated BOOLEAN NOT NULL,
  INDEX idx_readings_device_ts (device_id, ts),
  FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
);

-- One row per stretch of one decision (Stay, Careful or Leave), including Stay: history-summary.json
-- counts every decision and adds up the hours spent in each (ended_at - ts; NULL while it is still going).
CREATE TABLE IF NOT EXISTS events (
  id               BIGINT AUTO_INCREMENT PRIMARY KEY,
  device_id        VARCHAR(64) NOT NULL,
  reading_id       BIGINT NULL,                  -- the reading behind the decision (event.json `readings`)
  ts               DATETIME NOT NULL,            -- API `started_at`
  ended_at         DATETIME NULL,
  type             ENUM('clean','dust','smoke','smell','stuffy') NOT NULL,
  confidence       FLOAT NOT NULL,               -- 0-1
  decision         ENUM('Stay','Careful','Leave') NOT NULL,
  reason           VARCHAR(255),                 -- English fallback
  reason_code      VARCHAR(64),                  -- app translates (contract/api-examples/README.md)
  advice           VARCHAR(255),                 -- English fallback
  advice_code      VARCHAR(64),
  likely_source    ENUM('bakhoor','vape','cooking','perfume') NULL,
  model_version    VARCHAR(64) NOT NULL,
  simulated        BOOLEAN NOT NULL,
  acknowledged_at  DATETIME NULL,                -- "I'm OK" (event-ok.json)
  contacts_notified BOOLEAN NOT NULL DEFAULT FALSE,
  user_confirmed   BOOLEAN NULL,                 -- "Was this right?" (feedback.json `correct`); NULL = not asked
  feedback_label   ENUM('clean','dust','smoke','smell','stuffy') NULL,   -- feedback.json `label`; NULL when correct
  feedback_at      DATETIME NULL,
  INDEX idx_events_device_ts (device_id, ts),
  FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE,
  FOREIGN KEY (reading_id) REFERENCES readings(id) ON DELETE SET NULL
);

-- "What do you see or smell?" (answer.json). 'Nothing' is stored as clean; 'unsure' is never used for training.
CREATE TABLE IF NOT EXISTS labels (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  event_id    BIGINT NOT NULL,
  user_id     BIGINT NULL,
  user_answer ENUM('clean','dust','smoke','smell','stuffy','unsure') NOT NULL,
  note        VARCHAR(255) NULL,
  ts          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,   -- API `answered_at`
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- contacts.json: `status` is `confirmed` when opted_in, else `pending`. `phone` is E.164.
CREATE TABLE IF NOT EXISTS contacts (
  id             BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id        BIGINT NOT NULL,
  name           VARCHAR(100) NOT NULL,
  relation       ENUM('mum','dad','sibling','partner','friend','teacher','doctor','other') NULL,
  relation_label VARCHAR(100) NULL,              -- the user's own word for `other`
  phone          VARCHAR(32),
  email          VARCHAR(255),
  opted_in       BOOLEAN NOT NULL DEFAULT FALSE,
  optin_ts       DATETIME NULL,
  opted_out_at   DATETIME NULL,                  -- the contact said stop or no thanks; NULL once they agree again; Resend is refused while set
  optin_token    VARCHAR(64) NULL UNIQUE,        -- in the confirmation SMS link (POST /contacts/optin)
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- The secret link in an alert text (GET /live/{token}, no sign-in, valid 24 h). One row per escalation or SOS:
-- every contact told about the same thing gets the same link, and `id` is the SOS id (sos-{id}, sos.json).
CREATE TABLE IF NOT EXISTS live_links (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  token      VARCHAR(64) NOT NULL UNIQUE,
  device_id  VARCHAR(64) NOT NULL,
  event_id   BIGINT NULL,                        -- the Leave event behind an escalation; NULL for an SOS
  kind       ENUM('escalation','sos') NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL
);

-- One row per alert sent, one per contact. `live_link_id` ties the rows of one SOS (or one escalation) together.
CREATE TABLE IF NOT EXISTS alerts (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  event_id   BIGINT NULL,
  device_id  VARCHAR(64) NOT NULL,
  contact_id BIGINT NULL,
  live_link_id BIGINT NULL,
  level      ENUM('1','2','3','sos') NOT NULL,
  channel    ENUM('device','push','sms','email','console') NOT NULL,
  target     VARCHAR(255),
  status     ENUM('sent','failed','cancelled') NOT NULL,
  ts         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL,
  FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE,
  FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL,
  FOREIGN KEY (live_link_id) REFERENCES live_links(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS model_versions (
  version      VARCHAR(64) PRIMARY KEY,
  obs_path     VARCHAR(255) NOT NULL,
  accuracy     FLOAT,
  f1_per_class JSON,
  trained_on   ENUM('synthetic','real','mixed') NOT NULL,
  is_live      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
