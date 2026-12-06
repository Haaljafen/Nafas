-- Nafas database schema (MySQL 8.0 / RDS for MySQL). DRAFT v0.1 - refine in the "RDS schema" issue.
-- Loaded automatically by docker compose on first start (empty volume).

CREATE TABLE IF NOT EXISTS users (
  id            BIGINT AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  language      ENUM('en','ar') NOT NULL DEFAULT 'en',
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS profiles (
  user_id    BIGINT PRIMARY KEY,
  `condition` ENUM('asthma','allergy','copd','child','none') NOT NULL DEFAULT 'none',
  sensitive  BOOLEAN NOT NULL DEFAULT FALSE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS devices (
  id         VARCHAR(64) PRIMARY KEY,          -- IoTDA device id
  user_id    BIGINT NULL,
  name       VARCHAR(100) NOT NULL DEFAULT 'Nafas',
  mode       ENUM('room','portable') NOT NULL DEFAULT 'room',
  simulated  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS readings (
  id        BIGINT AUTO_INCREMENT PRIMARY KEY,
  device_id VARCHAR(64) NOT NULL,
  ts        DATETIME NOT NULL,
  pm25 FLOAT, pm10 FLOAT, pm25_rise FLOAT,
  voc FLOAT, voc_rise FLOAT, nox FLOAT,
  co2 FLOAT, rh FLOAT, temp FLOAT,
  simulated BOOLEAN NOT NULL,
  INDEX idx_readings_device_ts (device_id, ts),
  FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS events (
  id            BIGINT AUTO_INCREMENT PRIMARY KEY,
  device_id     VARCHAR(64) NOT NULL,
  reading_id    BIGINT NULL,
  ts            DATETIME NOT NULL,
  type          ENUM('clean','dust','smoke','smell','stuffy') NOT NULL,
  confidence    FLOAT NOT NULL,
  decision      ENUM('Stay','Careful','Leave') NOT NULL,
  reason        VARCHAR(255),               -- English fallback
  reason_code   VARCHAR(64),                -- app translates (contract/api-examples/README.md)
  advice_code   VARCHAR(64),
  likely_source ENUM('bakhoor','vape','cooking','perfume') NULL,
  model_version VARCHAR(64) NOT NULL,
  simulated     BOOLEAN NOT NULL,
  INDEX idx_events_device_ts (device_id, ts),
  FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE,
  FOREIGN KEY (reading_id) REFERENCES readings(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS labels (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  event_id    BIGINT NOT NULL,
  user_id     BIGINT NULL,
  user_answer ENUM('clean','dust','smoke','smell','stuffy','nothing') NOT NULL,
  ts          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS contacts (
  id        BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id   BIGINT NOT NULL,
  name      VARCHAR(100) NOT NULL,
  phone     VARCHAR(32),
  email     VARCHAR(255),
  opted_in  BOOLEAN NOT NULL DEFAULT FALSE,
  optin_ts  DATETIME NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS alerts (
  id        BIGINT AUTO_INCREMENT PRIMARY KEY,
  event_id  BIGINT NULL,
  device_id VARCHAR(64) NOT NULL,
  level     ENUM('1','2','3','sos') NOT NULL,
  channel   ENUM('device','push','sms','email','console') NOT NULL,
  target    VARCHAR(255),
  status    ENUM('sent','failed','cancelled') NOT NULL,
  ts        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS model_versions (
  version     VARCHAR(64) PRIMARY KEY,
  obs_path    VARCHAR(255) NOT NULL,
  accuracy    FLOAT,
  f1_per_class JSON,
  trained_on  ENUM('synthetic','real','mixed') NOT NULL,
  is_live     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
