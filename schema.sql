-- =============================================================================
--  AMAAN INSURANCE MANAGEMENT SYSTEM – DATABASE SCHEMA
--  Version : 4.1 (2026-12-05)
--  Database: PostgreSQL 14+
--  Usage   : psql -U postgres -d amaan_insurance -f schema.sql
-- =============================================================================

-- =====================================================================
-- TABLE: users  (Admin + Staff accounts — created first for FK references)
-- =====================================================================
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  full_name     VARCHAR(120) NOT NULL,
  email         VARCHAR(160) NOT NULL UNIQUE,
  password_hash TEXT        NOT NULL,
  role          VARCHAR(20) NOT NULL DEFAULT 'staff',   -- super_admin | staff
  policy_type   VARCHAR(30),                            -- Caafimaad | Business | Gawaarida | Bajaajta | Gaas | NULL=Maamule Guud
  is_active     BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMP   DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active  BOOLEAN   NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

-- =====================================================================
-- TABLE: customers  (Central customer registry – one record per real person)
-- =====================================================================
CREATE TABLE IF NOT EXISTS customers (
  id                SERIAL PRIMARY KEY,
  customer_number   VARCHAR(20) UNIQUE,          -- e.g. CUS-00001 (auto-generated)
  full_name         VARCHAR(160) NOT NULL,
  gender            VARCHAR(20),                 -- Lab | Dheddig | Kale
  date_of_birth     DATE,
  nationality       VARCHAR(80),
  primary_phone     VARCHAR(40),
  whatsapp_number   VARCHAR(40),
  email             VARCHAR(160),
  alt_phone         VARCHAR(40),
  address           TEXT,
  city              VARCHAR(80),
  id_type           VARCHAR(40),                 -- Aqoonsi | Passport | Driving Licence | Kale
  id_number         VARCHAR(80),
  passport_number   VARCHAR(80),
  status            VARCHAR(20) NOT NULL DEFAULT 'Active',  -- Active | Inactive | Suspended
  category          VARCHAR(40) DEFAULT 'Individual',       -- Individual | Business | VIP
  profile_photo_url TEXT,
  admin_notes       TEXT,
  created_by        INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_number ON customers (customer_number) WHERE customer_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_customers_email  ON customers (LOWER(email))         WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_customers_phone  ON customers (primary_phone)        WHERE primary_phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_customers_status ON customers (status, created_at DESC);

-- =====================================================================
-- TABLE: customer_documents  (Uploaded files per customer)
-- =====================================================================
CREATE TABLE IF NOT EXISTS customer_documents (
  id            SERIAL PRIMARY KEY,
  customer_id   INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  doc_name      VARCHAR(200) NOT NULL,
  doc_type      VARCHAR(60),              -- ID | Passport | Contract | Other
  file_url      TEXT,
  uploaded_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_cust_docs_customer ON customer_documents (customer_id);

-- =====================================================================
-- TABLE: customer_custom_fields  (Dynamic extra fields per customer)
-- =====================================================================
CREATE TABLE IF NOT EXISTS customer_custom_fields (
  id            SERIAL PRIMARY KEY,
  customer_id   INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  field_name    VARCHAR(100) NOT NULL,
  field_type    VARCHAR(30) NOT NULL DEFAULT 'text',  -- text | number | date | boolean | textarea
  field_value   TEXT,
  created_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_cust_fields_customer ON customer_custom_fields (customer_id);

-- =====================================================================
-- TABLE: policies  (Customer insurance policies)
-- =====================================================================
CREATE TABLE IF NOT EXISTS policies (
  id              SERIAL PRIMARY KEY,
  name            VARCHAR(160) NOT NULL,
  email           VARCHAR(160) NOT NULL,
  phone           VARCHAR(40),
  policy_type     VARCHAR(30)  NOT NULL,              -- Caafimaad | Business | Gawaarida | Bajaajta | Gaas
  premium_amount  NUMERIC(12,2) DEFAULT 0,
  coverage_amount NUMERIC(14,2) DEFAULT 0,
  status          VARCHAR(20)  DEFAULT 'Pending',     -- Pending | Active | Rejected | Cancelled
  details         JSONB        NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE policies ADD COLUMN IF NOT EXISTS details         JSONB       NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE policies ADD COLUMN IF NOT EXISTS created_at      TIMESTAMP   DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE policies ADD COLUMN IF NOT EXISTS cancelled_at    TIMESTAMP;
ALTER TABLE policies ADD COLUMN IF NOT EXISTS cancel_reason   TEXT;
ALTER TABLE policies ADD COLUMN IF NOT EXISTS previous_status VARCHAR(20);
ALTER TABLE policies ADD COLUMN IF NOT EXISTS cancelled_by    INTEGER     REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE policies ADD COLUMN IF NOT EXISTS customer_id     INTEGER     REFERENCES customers(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_policies_customer ON policies (customer_id) WHERE customer_id IS NOT NULL;

-- =====================================================================
-- TABLE: payments  (Customer payment transactions + SoomarPay gateway)
-- =====================================================================
CREATE TABLE IF NOT EXISTS payments (
  id                   SERIAL PRIMARY KEY,
  sender_name          VARCHAR(160) NOT NULL,
  email                VARCHAR(160),
  phone_or_card        VARCHAR(80),
  payment_method       VARCHAR(40)  NOT NULL,         -- EVC Plus | Sahal | Zaad | eDahab | Premier Wallet | Visa | Mastercard
  policy_type          VARCHAR(30),
  amount               NUMERIC(12,2) DEFAULT 0,
  transaction_ref      VARCHAR(80),
  status               VARCHAR(20)  DEFAULT 'Pending',-- Pending | Processing | Completed | Failed | Cancelled | Expired
  created_at           TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS status                 VARCHAR(20)  DEFAULT 'Pending';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS created_at             TIMESTAMP    DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS policy_id              INTEGER      REFERENCES policies(id) ON DELETE SET NULL;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS customer_id            INTEGER      REFERENCES customers(id) ON DELETE SET NULL;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS invoice_number         VARCHAR(60);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS currency               VARCHAR(10)  DEFAULT 'USD';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS gateway_provider       VARCHAR(40)  DEFAULT 'soomarpay';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS gateway_transaction_id VARCHAR(160);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS gateway_status         VARCHAR(40);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS gateway_raw_response   JSONB        NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS receipt_number         VARCHAR(60);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS paid_at                TIMESTAMP;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS is_sandbox             BOOLEAN      DEFAULT TRUE;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS updated_at             TIMESTAMP    DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS verified_at            TIMESTAMP;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS failure_reason         TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS override_reason        TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS verified_by            INTEGER      REFERENCES users(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_gateway_txid ON payments (gateway_transaction_id) WHERE gateway_transaction_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_invoice_no   ON payments (invoice_number)         WHERE invoice_number IS NOT NULL;
CREATE INDEX        IF NOT EXISTS idx_payments_policy_id    ON payments (policy_id)              WHERE policy_id IS NOT NULL;
CREATE INDEX        IF NOT EXISTS idx_payments_customer     ON payments (customer_id)            WHERE customer_id IS NOT NULL;
CREATE INDEX        IF NOT EXISTS idx_payments_status       ON payments (status, created_at DESC);

-- =====================================================================
-- TABLE: support_conversations  (Unified conversation threads per customer)
-- =====================================================================
CREATE TABLE IF NOT EXISTS support_conversations (
  id                   SERIAL PRIMARY KEY,
  customer_name        VARCHAR(160) NOT NULL DEFAULT 'Macmiil',
  customer_email       VARCHAR(160),
  customer_phone       VARCHAR(40),
  subject              VARCHAR(240) NOT NULL DEFAULT 'Su''aal Guud',
  channel              VARCHAR(20)  NOT NULL DEFAULT 'website', -- website | whatsapp | email
  policy_type          VARCHAR(30)  DEFAULT 'Guud',
  status               VARCHAR(20)  NOT NULL DEFAULT 'Open',    -- Open | Pending | Replied | Resolved
  priority             VARCHAR(15)  NOT NULL DEFAULT 'Medium',  -- Low | Medium | High
  assigned_to          INTEGER,
  is_read              BOOLEAN      NOT NULL DEFAULT FALSE,
  last_message_preview TEXT,
  last_message_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  resolved_at          TIMESTAMP,
  resolved_by          INTEGER,
  created_at           TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at           TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE support_conversations ADD COLUMN IF NOT EXISTS subject              VARCHAR(240) NOT NULL DEFAULT 'Su''aal Guud';
ALTER TABLE support_conversations ADD COLUMN IF NOT EXISTS is_read              BOOLEAN      NOT NULL DEFAULT FALSE;
ALTER TABLE support_conversations ADD COLUMN IF NOT EXISTS last_message_preview TEXT;
ALTER TABLE support_conversations ADD COLUMN IF NOT EXISTS resolved_at          TIMESTAMP;
ALTER TABLE support_conversations ADD COLUMN IF NOT EXISTS resolved_by          INTEGER;
ALTER TABLE support_conversations ADD COLUMN IF NOT EXISTS updated_at           TIMESTAMP    DEFAULT CURRENT_TIMESTAMP;

-- =====================================================================
-- TABLE: messages  (Customer contact / support messages from website & webhooks)
-- =====================================================================
CREATE TABLE IF NOT EXISTS messages (
  id              SERIAL PRIMARY KEY,
  name            VARCHAR(160) NOT NULL,
  email           VARCHAR(160),
  phone           VARCHAR(40),
  policy_type     VARCHAR(30)  DEFAULT 'Guud',
  message         TEXT         NOT NULL,
  is_read         BOOLEAN      DEFAULT FALSE,
  channel         VARCHAR(20)  NOT NULL DEFAULT 'website',
  subject         VARCHAR(240),
  direction       VARCHAR(15)  NOT NULL DEFAULT 'inbound',
  external_id     VARCHAR(200),
  conversation_id INTEGER,
  dedup_hash      VARCHAR(64),
  is_archived     BOOLEAN      NOT NULL DEFAULT FALSE,
  archived_at     TIMESTAMP,
  archived_by     INTEGER      REFERENCES users(id) ON DELETE SET NULL,
  customer_id     INTEGER      REFERENCES customers(id) ON DELETE SET NULL,
  created_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE messages ALTER COLUMN email DROP NOT NULL;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS is_read         BOOLEAN   DEFAULT FALSE;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS channel         VARCHAR(20) NOT NULL DEFAULT 'website';
ALTER TABLE messages ADD COLUMN IF NOT EXISTS subject         VARCHAR(240);
ALTER TABLE messages ADD COLUMN IF NOT EXISTS direction       VARCHAR(15) NOT NULL DEFAULT 'inbound';
ALTER TABLE messages ADD COLUMN IF NOT EXISTS external_id     VARCHAR(200);
ALTER TABLE messages ADD COLUMN IF NOT EXISTS conversation_id INTEGER;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS dedup_hash      VARCHAR(64);
ALTER TABLE messages ADD COLUMN IF NOT EXISTS is_archived     BOOLEAN   NOT NULL DEFAULT FALSE;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS archived_at     TIMESTAMP;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS archived_by     INTEGER   REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS customer_id     INTEGER   REFERENCES customers(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_messages_archived ON messages (is_archived, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_customer ON messages (customer_id) WHERE customer_id IS NOT NULL;

-- =====================================================================
-- TABLE: message_replies  (Admin/system/customer replies in conversations)
-- =====================================================================
CREATE TABLE IF NOT EXISTS message_replies (
  id              SERIAL PRIMARY KEY,
  message_id      INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  conversation_id INTEGER,
  user_id         INTEGER REFERENCES users(id) ON DELETE SET NULL,
  user_name       VARCHAR(120),
  sender_type     VARCHAR(15) NOT NULL DEFAULT 'admin',
  reply_type      VARCHAR(20) NOT NULL DEFAULT 'reply',
  subject         VARCHAR(240),
  body            TEXT        NOT NULL DEFAULT '',
  channel         VARCHAR(20) NOT NULL DEFAULT 'note',
  recipient_email VARCHAR(160),
  email_status    VARCHAR(20),
  email_error     TEXT,
  wa_phone        VARCHAR(30),
  wa_status       VARCHAR(20),
  wa_error        TEXT,
  wa_message_id   VARCHAR(160),
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE message_replies ADD COLUMN IF NOT EXISTS conversation_id INTEGER;
ALTER TABLE message_replies ADD COLUMN IF NOT EXISTS user_id         INTEGER;
ALTER TABLE message_replies ADD COLUMN IF NOT EXISTS user_name       VARCHAR(120);
ALTER TABLE message_replies ADD COLUMN IF NOT EXISTS sender_type     VARCHAR(15) NOT NULL DEFAULT 'admin';
ALTER TABLE message_replies ADD COLUMN IF NOT EXISTS reply_type      VARCHAR(20) NOT NULL DEFAULT 'reply';
ALTER TABLE message_replies ADD COLUMN IF NOT EXISTS subject         VARCHAR(240);
ALTER TABLE message_replies ADD COLUMN IF NOT EXISTS body            TEXT        NOT NULL DEFAULT '';
ALTER TABLE message_replies ADD COLUMN IF NOT EXISTS channel         VARCHAR(20) NOT NULL DEFAULT 'note';
ALTER TABLE message_replies ADD COLUMN IF NOT EXISTS recipient_email VARCHAR(160);
ALTER TABLE message_replies ADD COLUMN IF NOT EXISTS email_status    VARCHAR(20);
ALTER TABLE message_replies ADD COLUMN IF NOT EXISTS email_error     TEXT;
ALTER TABLE message_replies ADD COLUMN IF NOT EXISTS wa_phone        VARCHAR(30);
ALTER TABLE message_replies ADD COLUMN IF NOT EXISTS wa_status       VARCHAR(20);
ALTER TABLE message_replies ADD COLUMN IF NOT EXISTS wa_error        TEXT;
ALTER TABLE message_replies ADD COLUMN IF NOT EXISTS wa_message_id   VARCHAR(160);

-- =====================================================================
-- TABLE: claims  (Insurance claims submitted by customers)
-- =====================================================================
CREATE TABLE IF NOT EXISTS claims (
  id              SERIAL PRIMARY KEY,
  policy_id       INTEGER,
  claimant_name   VARCHAR(160) NOT NULL,
  email           VARCHAR(160),
  phone           VARCHAR(40),
  policy_type     VARCHAR(30)  NOT NULL,
  claim_amount    NUMERIC(14,2) DEFAULT 0,
  approved_amount NUMERIC(14,2) DEFAULT 0,
  incident_date   DATE,
  description     TEXT,
  status          VARCHAR(20)  DEFAULT 'Submitted',   -- Submitted | Review | Approved | Rejected | Paid
  created_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================================
-- TABLE: activity_log  (Admin action audit trail)
-- =====================================================================
CREATE TABLE IF NOT EXISTS activity_log (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER,
  user_name   VARCHAR(120),
  policy_type VARCHAR(30),
  action      VARCHAR(60) NOT NULL,
  details     TEXT,
  created_at  TIMESTAMP   DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================================
-- TABLE: site_settings  (Website CMS settings – single row id=1)
-- =====================================================================
CREATE TABLE IF NOT EXISTS site_settings (
  id                  INTEGER PRIMARY KEY,
  hero_badge          TEXT, hero_title TEXT, hero_highlight TEXT, hero_description TEXT,
  contact_phone       TEXT, contact_email TEXT, contact_address TEXT,
  whatsapp_number     TEXT,
  evc_merchant        TEXT, sahal_merchant TEXT, zaad_merchant TEXT,
  edahab_merchant     TEXT, premier_merchant TEXT,
  updated_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS plan1_price       TEXT;
ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS plan2_price       TEXT;
ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS plan3_price       TEXT;
ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS stat_customers    TEXT;
ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS stat_satisfaction TEXT;
ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS whatsapp_number   TEXT;
ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS cms_data          JSONB NOT NULL DEFAULT '{}'::jsonb;

-- =====================================================================
-- TABLE: email_logs  (Outbound/inbound email audit)
-- =====================================================================
CREATE TABLE IF NOT EXISTS email_logs (
  id                  SERIAL PRIMARY KEY,
  conversation_id     INTEGER REFERENCES support_conversations(id) ON DELETE SET NULL,
  message_id          INTEGER REFERENCES messages(id) ON DELETE SET NULL,
  reply_id            INTEGER REFERENCES message_replies(id) ON DELETE SET NULL,
  user_id             INTEGER REFERENCES users(id) ON DELETE SET NULL,
  direction           VARCHAR(15) NOT NULL DEFAULT 'outbound',
  action_type         VARCHAR(20) NOT NULL DEFAULT 'reply',
  from_email          VARCHAR(160),
  to_email            VARCHAR(160) NOT NULL,
  subject             VARCHAR(240),
  body                TEXT NOT NULL,
  provider            VARCHAR(40)  DEFAULT 'smtp',
  provider_message_id VARCHAR(200),
  status              VARCHAR(20)  NOT NULL DEFAULT 'Sent',
  error_message       TEXT,
  created_at          TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at          TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================================
-- TABLE: whatsapp_logs  (WhatsApp message audit)
-- =====================================================================
CREATE TABLE IF NOT EXISTS whatsapp_logs (
  id              SERIAL PRIMARY KEY,
  conversation_id INTEGER REFERENCES support_conversations(id) ON DELETE SET NULL,
  message_id      INTEGER REFERENCES messages(id) ON DELETE SET NULL,
  reply_id        INTEGER REFERENCES message_replies(id) ON DELETE SET NULL,
  user_id         INTEGER REFERENCES users(id) ON DELETE SET NULL,
  direction       VARCHAR(15) NOT NULL DEFAULT 'outbound',
  wa_phone        VARCHAR(30) NOT NULL,
  customer_name   VARCHAR(160),
  message_body    TEXT NOT NULL,
  wa_message_id   VARCHAR(160),
  status          VARCHAR(20)  NOT NULL DEFAULT 'sent',
  error_message   TEXT,
  raw_payload     JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================================
-- TABLE: support_quick_replies  (Saved quick-reply templates)
-- =====================================================================
CREATE TABLE IF NOT EXISTS support_quick_replies (
  id         SERIAL PRIMARY KEY,
  title      VARCHAR(100) NOT NULL,
  body       TEXT NOT NULL,
  channel    VARCHAR(20)  NOT NULL DEFAULT 'all',      -- all | whatsapp | email
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================================
-- INDEXES
-- =====================================================================
CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_external_id  ON messages         (external_id)          WHERE external_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_wa_logs_wamid         ON whatsapp_logs    (wa_message_id)        WHERE wa_message_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_email_logs_msgid      ON email_logs       (provider_message_id)  WHERE provider_message_id IS NOT NULL AND direction = 'inbound';
CREATE INDEX        IF NOT EXISTS idx_messages_dedup        ON messages         (dedup_hash, created_at DESC) WHERE dedup_hash IS NOT NULL;
CREATE INDEX        IF NOT EXISTS idx_messages_conv         ON messages         (conversation_id);
CREATE INDEX        IF NOT EXISTS idx_support_conv_filter   ON support_conversations (status, channel, priority, last_message_at DESC);
CREATE INDEX        IF NOT EXISTS idx_support_conv_email    ON support_conversations (LOWER(customer_email));
CREATE INDEX        IF NOT EXISTS idx_support_conv_phone    ON support_conversations (customer_phone);
CREATE INDEX        IF NOT EXISTS idx_replies_conv          ON message_replies  (conversation_id, created_at);
CREATE INDEX        IF NOT EXISTS idx_replies_wamid         ON message_replies  (wa_message_id)        WHERE wa_message_id IS NOT NULL;
CREATE INDEX        IF NOT EXISTS idx_email_logs_conv       ON email_logs       (conversation_id, created_at DESC);
CREATE INDEX        IF NOT EXISTS idx_email_logs_status     ON email_logs       (status, created_at DESC);
CREATE INDEX        IF NOT EXISTS idx_wa_logs_conv          ON whatsapp_logs    (conversation_id, created_at DESC);
CREATE INDEX        IF NOT EXISTS idx_wa_logs_status        ON whatsapp_logs    (status, created_at DESC);

-- =====================================================================
-- SEED DATA: Default site settings (id=1)
-- =====================================================================
INSERT INTO site_settings (id, hero_badge, hero_title, hero_highlight, hero_description,
  contact_phone, whatsapp_number, contact_email, contact_address,
  evc_merchant, sahal_merchant, zaad_merchant, edahab_merchant, premier_merchant,
  plan1_price, plan2_price, plan3_price)
VALUES (1,
  'Caymis Kalsooni & Nabadgalyo',
  'Ilaalinta Mustaqbalkaaga',
  'Amaan Insurance',
  'Nidaamka caymiska ee ugu horreeya Soomaaliya, kaas oo kuu ilaaliya adiga iyo qoyskaaga marka ugu muhiimsan.',
  '+252 61 429 9319',
  '+252 61 429 9319',
  'azmamohamed47@gmail.com',
  'Mogadishu, Soomaaliya',
  'MERCHANT-EVC',
  'MERCHANT-SAHAL',
  'MERCHANT-ZAAD',
  'MERCHANT-EDAHAB',
  'MERCHANT-PREMIER',
  '$25/bil', '$45/bil', '$80/bil'
)
ON CONFLICT (id) DO UPDATE SET
  contact_phone    = COALESCE(NULLIF(site_settings.contact_phone, ''),    EXCLUDED.contact_phone),
  whatsapp_number  = COALESCE(NULLIF(site_settings.whatsapp_number, ''),  EXCLUDED.whatsapp_number),
  contact_email    = COALESCE(NULLIF(site_settings.contact_email, ''),    EXCLUDED.contact_email),
  contact_address  = COALESCE(NULLIF(site_settings.contact_address, ''),  EXCLUDED.contact_address);

-- =====================================================================
-- SEED DATA: Sample test policies (only if policies table is empty)
-- =====================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM policies LIMIT 1) THEN
    INSERT INTO policies (name, email, phone, policy_type, premium_amount, coverage_amount, status) VALUES
      ('Ahmed Sample',   'ahmed.sample@test.so',   '0614000001', 'Caafimaad', 50.00,  10000.00, 'Active'),
      ('Fatima Sample',  'fatima.sample@test.so',  '0614000002', 'Business',  120.00, 50000.00, 'Active'),
      ('Omar Sample',    'omar.sample@test.so',    '0614000003', 'Gawaarida', 80.00,  25000.00, 'Pending'),
      ('Hodan Sample',   'hodan.sample@test.so',   '0614000004', 'Bajaajta',  35.00,  5000.00,  'Active'),
      ('Yusuf Sample',   'yusuf.sample@test.so',   '0614000005', 'Gaas',      60.00,  15000.00, 'Active');
  END IF;
END $$;

-- =====================================================================
-- SEED DATA: Sample test messages (only if messages table is empty)
-- =====================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM messages LIMIT 1) THEN
    INSERT INTO messages (name, email, phone, policy_type, message, is_read, channel) VALUES
      ('Ahmed Sample',  'ahmed.sample@test.so',  '0614000001', 'Caafimaad', 'Waxaan rabaa macluumaad dheeraad ah oo ku saabsan caymiska caafimaadka.', FALSE, 'website'),
      ('Fatima Sample', 'fatima.sample@test.so', '0614000002', 'Business',  'Boliisiga ganacsiga ma diiwaangaliyaa iyo sida bixinta loo sameeyo?',      FALSE, 'website'),
      ('Omar Sample',   'omar.sample@test.so',   '0614000003', 'Gawaarida', 'Baabuurkayga waa la xaday. Codsiga sheegashada sideen u gudbinaynaa?',     FALSE, 'whatsapp');
  END IF;
END $$;

-- =====================================================================
-- SEED DATA: Quick reply templates (only if empty)
-- =====================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM support_quick_replies LIMIT 1) THEN
    INSERT INTO support_quick_replies (title, body, channel) VALUES
      ('Soo dhawow',          'Assalamu Calaykum, waad ku soo dhawaaday Amaan Insurance. Sideen kuu caawin karnaa?',  'whatsapp'),
      ('Waxaan haynaa',       'Waad mahadsantahay. Codsigaaga waan hellay waxaana la xiriiri doona 24 saac gudahood.', 'all'),
      ('Boliis Firfircoon',   'Boliisigaaga hadda waa firfircoon yahay. Su''aalo haddaad qabtid noo soo dir.',         'all'),
      ('Bixinta Lacagta',     'Lacag-bixinta aad rabtid waxaad ka samayn kartaa website-ka halkan: /#pay', 'whatsapp'),
      ('Sheegashada',         'Si aad sheegasho u gudubto, fadlan noo soo dir: magacaaga, lambarka boliisiga, iyo sharraxaadda dhacday.', 'all');
  END IF;
END $$;

-- =====================================================================
-- PHASE 1 FOUNDATION: RBAC (Roles, Permissions, Role-Permissions)
-- =====================================================================
CREATE TABLE IF NOT EXISTS roles (
  id          SERIAL PRIMARY KEY,
  code        VARCHAR(40)  NOT NULL UNIQUE,
  name        VARCHAR(100) NOT NULL,
  description TEXT,
  is_system   BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS permissions (
  id          SERIAL PRIMARY KEY,
  code        VARCHAR(60) NOT NULL UNIQUE,
  module      VARCHAR(40) NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id       INTEGER NOT NULL REFERENCES roles(id)       ON DELETE CASCADE,
  permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS role_id INTEGER REFERENCES roles(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_users_role_id ON users (role_id) WHERE role_id IS NOT NULL;
