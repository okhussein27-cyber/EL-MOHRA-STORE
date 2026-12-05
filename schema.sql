-- Debo Store - database schema (Cloudflare D1 / SQLite)
-- Run once on a fresh database:
--   npx wrangler d1 execute debo-db --local  --file schema.sql
--   npx wrangler d1 execute debo-db --remote --file schema.sql

CREATE TABLE IF NOT EXISTS products (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  category    TEXT NOT NULL DEFAULT 'عطور',
  price       INTEGER NOT NULL,            -- 0 means "price on request"
  old_price   INTEGER,                     -- shown struck through when higher than price
  size        TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  in_stock    INTEGER NOT NULL DEFAULT 1,  -- manual on/off switch
  active      INTEGER NOT NULL DEFAULT 1,  -- 0 hides the product from the storefront
  stock       INTEGER,                     -- units left; NULL means untracked / unlimited
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS product_images (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  position   INTEGER NOT NULL DEFAULT 0,
  mime       TEXT NOT NULL,
  data       TEXT NOT NULL                 -- base64 JPEG
);
CREATE INDEX IF NOT EXISTS idx_img_product ON product_images(product_id, position);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  phone       TEXT NOT NULL,
  governorate TEXT NOT NULL,
  address     TEXT NOT NULL,
  notes       TEXT NOT NULL DEFAULT '',
  subtotal    INTEGER NOT NULL,
  shipping    INTEGER NOT NULL,
  total       INTEGER NOT NULL,
  status      TEXT NOT NULL DEFAULT 'new', -- new | confirmed | shipped | done | cancelled
  payment     TEXT NOT NULL DEFAULT 'cod', -- cod | transfer
  delivery    TEXT NOT NULL DEFAULT 'delivery', -- delivery | pickup
  proof_token TEXT,                        -- random token that lets a guest upload a transfer receipt
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS order_items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER,
  name       TEXT NOT NULL,
  price      INTEGER NOT NULL,
  qty        INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS order_proofs (
  order_id INTEGER PRIMARY KEY,
  mime     TEXT NOT NULL,
  data     TEXT NOT NULL                   -- base64 JPEG of the transfer receipt
);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket TEXT NOT NULL,
  ip     TEXT NOT NULL,
  ts     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rl ON rate_limits(bucket, ip, ts);

-- Store defaults. Edit these from the admin panel afterwards.
INSERT OR IGNORE INTO settings(key, value) VALUES
 ('store_name', 'المهرة أوريجينال'),
 ('whatsapp', ''),
 ('shipping', '60'),
 ('free_ship_over', '1500'),
 ('tagline', 'عطور وعناية تختارها بنفسك'),
 ('about', 'المهرة أوريجينال متجر صغير للعطور والشامبوهات ومنتجات العناية. كل منتج بنختاره بنفسنا، وبنوصّله لحد باب بيتك.');
