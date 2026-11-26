-- Vecho action plan update: short/long descriptions, SEO meta tags, page sections, courier accounts,
-- contact messages, social video thumbnails, testimonials. Import once after 003-merchant-app.sql.
-- Run once in phpMyAdmin, or `npm run db:migrate` (safe to run again).

SET NAMES utf8mb4;

ALTER TABLE products ADD COLUMN short_description TEXT NULL AFTER description;
ALTER TABLE products ADD COLUMN seo_tags VARCHAR(500) NOT NULL DEFAULT '' AFTER seo_desc;

ALTER TABLE store_pages ADD COLUMN sections MEDIUMTEXT NULL AFTER body;    -- JSON page-builder sections

ALTER TABLE social_videos ADD COLUMN thumbnail_url VARCHAR(500) NULL AFTER title;
ALTER TABLE social_videos ADD COLUMN author VARCHAR(120) NOT NULL DEFAULT '' AFTER thumbnail_url;

ALTER TABLE orders ADD COLUMN public_token CHAR(32) NULL AFTER number;      -- thank-you / tracking link
ALTER TABLE orders ADD COLUMN shipment_status VARCHAR(120) NOT NULL DEFAULT '' AFTER tracking;
ALTER TABLE orders ADD COLUMN shipment_label VARCHAR(500) NULL AFTER shipment_status;
ALTER TABLE orders ADD COLUMN shipment_checked_at DATETIME NULL AFTER shipment_label;
ALTER TABLE orders ADD INDEX idx_orders_token (public_token);

-- Courier accounts linked by each merchant (credentials encrypted with APP_SECRET)
CREATE TABLE IF NOT EXISTS courier_accounts (
  merchant_id INT UNSIGNED NOT NULL,
  courier     ENUM('leopards','tcs') NOT NULL,
  credentials TEXT NOT NULL,                        -- encrypted JSON
  settings    TEXT NOT NULL,                        -- JSON: origin city, service code, test mode…
  active      TINYINT(1) NOT NULL DEFAULT 1,
  verified_at DATETIME NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (merchant_id, courier),
  CONSTRAINT fk_ca_m FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Messages sent from the storefront contact form
CREATE TABLE IF NOT EXISTS contact_messages (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  merchant_id INT UNSIGNED NOT NULL,
  name        VARCHAR(100) NOT NULL,
  email       VARCHAR(190) NOT NULL DEFAULT '',
  phone       VARCHAR(20) NOT NULL DEFAULT '',
  subject     VARCHAR(150) NOT NULL DEFAULT '',
  message     TEXT NOT NULL,
  is_read     TINYINT(1) NOT NULL DEFAULT 0,
  ip          VARCHAR(64) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (merchant_id, created_at),
  CONSTRAINT fk_cm_m FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Testimonials for vecho.pk, managed in the admin (only real merchant quotes)
CREATE TABLE IF NOT EXISTS testimonials (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(100) NOT NULL,
  business    VARCHAR(120) NOT NULL DEFAULT '',
  city        VARCHAR(60) NOT NULL DEFAULT '',
  store_url   VARCHAR(300) NOT NULL DEFAULT '',
  quote       TEXT NOT NULL,
  rating      TINYINT UNSIGNED NOT NULL DEFAULT 5,
  published   TINYINT(1) NOT NULL DEFAULT 0,
  sort        INT NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
