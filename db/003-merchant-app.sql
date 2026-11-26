-- Vecho merchant dashboard (app.vecho.pk) — store tables.
-- Import once in phpMyAdmin AFTER schema.sql and 002-website.sql, or run `npm run db:migrate`.
-- Every table has merchant_id: one database for all stores, each store only sees its own rows.

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS store_settings (
  merchant_id INT UNSIGNED NOT NULL,
  k           VARCHAR(40) NOT NULL,
  v           MEDIUMTEXT NOT NULL,                  -- JSON
  PRIMARY KEY (merchant_id, k),
  CONSTRAINT fk_ss_m FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS categories (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  merchant_id INT UNSIGNED NOT NULL,
  name        VARCHAR(80) NOT NULL,
  slug        VARCHAR(90) NOT NULL,
  description VARCHAR(500) NOT NULL DEFAULT '',
  image_url   VARCHAR(500) NULL,
  visible     TINYINT(1) NOT NULL DEFAULT 1,
  sort        INT NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY (merchant_id, slug),
  CONSTRAINT fk_cat_m FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS products (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  merchant_id INT UNSIGNED NOT NULL,
  name        VARCHAR(150) NOT NULL,
  slug        VARCHAR(170) NOT NULL,
  description MEDIUMTEXT NULL,
  category_id INT UNSIGNED NULL,
  price       INT UNSIGNED NOT NULL DEFAULT 0,
  compare_at  INT UNSIGNED NOT NULL DEFAULT 0,
  cost        INT UNSIGNED NOT NULL DEFAULT 0,
  sku         VARCHAR(60) NOT NULL DEFAULT '',
  status      ENUM('active','draft') NOT NULL DEFAULT 'active',
  track_stock TINYINT(1) NOT NULL DEFAULT 1,
  weight      DECIMAL(6,2) NOT NULL DEFAULT 0.50,
  options     TEXT NULL,                            -- JSON [{name, values[]}]
  tags        VARCHAR(500) NOT NULL DEFAULT '',
  video_url   VARCHAR(500) NULL,                    -- YouTube / Instagram / TikTok link
  seo_title   VARCHAR(80) NOT NULL DEFAULT '',
  seo_desc    VARCHAR(170) NOT NULL DEFAULT '',
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY (merchant_id, slug), INDEX (merchant_id, status), INDEX (category_id),
  CONSTRAINT fk_prod_m FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE CASCADE,
  CONSTRAINT fk_prod_cat FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_variants (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id  INT UNSIGNED NOT NULL,
  merchant_id INT UNSIGNED NOT NULL,
  title       VARCHAR(150) NOT NULL DEFAULT 'Default',
  options     TEXT NULL,                            -- JSON {Size: "M"}
  price       INT UNSIGNED NOT NULL DEFAULT 0,
  stock       INT NOT NULL DEFAULT 0,
  sku         VARCHAR(60) NOT NULL DEFAULT '',
  sort        INT NOT NULL DEFAULT 0,
  INDEX (product_id), INDEX (merchant_id),
  CONSTRAINT fk_var_p FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_images (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id  INT UNSIGNED NOT NULL,
  merchant_id INT UNSIGNED NOT NULL,
  url         VARCHAR(500) NOT NULL,
  file_key    VARCHAR(300) NOT NULL DEFAULT '',     -- R2 object key
  sort        INT NOT NULL DEFAULT 0,
  INDEX (product_id),
  CONSTRAINT fk_img_p FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customers (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  merchant_id INT UNSIGNED NOT NULL,
  name        VARCHAR(100) NOT NULL,
  phone       VARCHAR(20) NOT NULL,                 -- 03XXXXXXXXX
  email       VARCHAR(190) NOT NULL DEFAULT '',
  city        VARCHAR(60) NOT NULL DEFAULT '',
  address     VARCHAR(300) NOT NULL DEFAULT '',
  notes       TEXT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY (merchant_id, phone),
  CONSTRAINT fk_cus_m FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  merchant_id    INT UNSIGNED NOT NULL,
  number         INT UNSIGNED NOT NULL,
  customer_id    INT UNSIGNED NULL,
  name           VARCHAR(100) NOT NULL,
  phone          VARCHAR(20) NOT NULL,
  email          VARCHAR(190) NOT NULL DEFAULT '',
  address        VARCHAR(300) NOT NULL DEFAULT '',
  city           VARCHAR(60) NOT NULL DEFAULT '',
  landmark       VARCHAR(150) NOT NULL DEFAULT '',
  customer_note  VARCHAR(500) NOT NULL DEFAULT '',
  internal_note  TEXT NULL,
  subtotal       INT UNSIGNED NOT NULL DEFAULT 0,
  shipping       INT UNSIGNED NOT NULL DEFAULT 0,
  discount       INT UNSIGNED NOT NULL DEFAULT 0,
  total          INT UNSIGNED NOT NULL DEFAULT 0,
  discount_code  VARCHAR(30) NOT NULL DEFAULT '',
  payment_method ENUM('cod','jazzcash','easypaisa','bank') NOT NULL DEFAULT 'cod',
  payment_status ENUM('unpaid','awaiting','paid','failed') NOT NULL DEFAULT 'unpaid',
  payment_tid    VARCHAR(60) NOT NULL DEFAULT '',
  payment_proof  VARCHAR(500) NULL,                 -- screenshot URL (R2)
  status         ENUM('pending','confirmed','shipped','delivered','cancelled','returned') NOT NULL DEFAULT 'pending',
  courier        VARCHAR(40) NOT NULL DEFAULT '',
  tracking       VARCHAR(60) NOT NULL DEFAULT '',
  source         VARCHAR(20) NOT NULL DEFAULT 'Store',
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY (merchant_id, number), INDEX (merchant_id, status), INDEX (merchant_id, created_at), INDEX (customer_id),
  CONSTRAINT fk_ord_m FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE CASCADE,
  CONSTRAINT fk_ord_c FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id    INT UNSIGNED NOT NULL,
  product_id  INT UNSIGNED NULL,
  variant_id  INT UNSIGNED NULL,
  name        VARCHAR(150) NOT NULL,
  variant     VARCHAR(150) NOT NULL DEFAULT 'Default',
  price       INT UNSIGNED NOT NULL,
  qty         INT UNSIGNED NOT NULL DEFAULT 1,
  image_url   VARCHAR(500) NULL,
  INDEX (order_id), INDEX (product_id),
  CONSTRAINT fk_oi_o FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_events (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id    INT UNSIGNED NOT NULL,
  status      VARCHAR(20) NOT NULL,
  note        VARCHAR(300) NOT NULL DEFAULT '',
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (order_id),
  CONSTRAINT fk_oe_o FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS discounts (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  merchant_id INT UNSIGNED NOT NULL,
  code        VARCHAR(30) NOT NULL,
  type        ENUM('percent','fixed') NOT NULL,
  value       INT UNSIGNED NOT NULL,
  min_order   INT UNSIGNED NOT NULL DEFAULT 0,
  uses        INT UNSIGNED NOT NULL DEFAULT 0,
  max_uses    INT UNSIGNED NOT NULL DEFAULT 0,
  starts_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ends_at     DATETIME NULL,
  active      TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY (merchant_id, code),
  CONSTRAINT fk_dis_m FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS delivery_zones (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  merchant_id INT UNSIGNED NOT NULL,
  name        VARCHAR(80) NOT NULL,
  cities      TEXT NOT NULL,                        -- JSON array; ["*"] = all other cities
  fee         INT UNSIGNED NOT NULL DEFAULT 0,
  days        VARCHAR(40) NOT NULL DEFAULT '',
  sort        INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_dz_m FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Store pages. kind='policy' are the 4 policy pages edited in Settings → Policies.
CREATE TABLE IF NOT EXISTS store_pages (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  merchant_id INT UNSIGNED NOT NULL,
  kind        ENUM('page','policy') NOT NULL DEFAULT 'page',
  slug        VARCHAR(90) NOT NULL,
  title       VARCHAR(120) NOT NULL,
  body        MEDIUMTEXT NULL,
  visible     TINYINT(1) NOT NULL DEFAULT 1,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY (merchant_id, slug),
  CONSTRAINT fk_pg_m FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Header and footer menus. parent_id gives one level of drop-down.
CREATE TABLE IF NOT EXISTS menu_items (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  merchant_id INT UNSIGNED NOT NULL,
  menu        ENUM('header','footer') NOT NULL,
  parent_id   INT UNSIGNED NULL,
  label       VARCHAR(60) NOT NULL,
  link_type   ENUM('home','all','category','page','product','url') NOT NULL,
  link_ref    VARCHAR(500) NOT NULL DEFAULT '',
  sort        INT NOT NULL DEFAULT 0,
  INDEX (merchant_id, menu),
  CONSTRAINT fk_mi_m FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reviews (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  merchant_id INT UNSIGNED NOT NULL,
  product_id  INT UNSIGNED NULL,
  order_id    INT UNSIGNED NULL,
  name        VARCHAR(80) NOT NULL,
  city        VARCHAR(60) NOT NULL DEFAULT '',
  rating      TINYINT UNSIGNED NOT NULL,
  body        TEXT NULL,
  status      ENUM('pending','approved','hidden') NOT NULL DEFAULT 'pending',
  reply       TEXT NULL,
  source      ENUM('store','manual') NOT NULL DEFAULT 'store',
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (merchant_id, status), INDEX (product_id),
  CONSTRAINT fk_rv_m FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE CASCADE,
  CONSTRAINT fk_rv_p FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Reels / TikToks / Shorts shown on the store ("Watch us on social").
CREATE TABLE IF NOT EXISTS social_videos (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  merchant_id INT UNSIGNED NOT NULL,
  platform    ENUM('youtube','instagram','tiktok','facebook') NOT NULL,
  url         VARCHAR(500) NOT NULL,
  title       VARCHAR(120) NOT NULL DEFAULT '',
  product_id  INT UNSIGNED NULL,
  visible     TINYINT(1) NOT NULL DEFAULT 1,
  sort        INT NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (merchant_id),
  CONSTRAINT fk_sv_m FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE CASCADE,
  CONSTRAINT fk_sv_p FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS store_activity (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  merchant_id INT UNSIGNED NOT NULL,
  text        VARCHAR(300) NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (merchant_id, created_at),
  CONSTRAINT fk_sa_m FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
