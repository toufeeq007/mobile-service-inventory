-- Initial schema for Mobile Service Centre Inventory & Tempered Glass Box Finder.
-- Matches the SQLAlchemy models in backend/app/models.py.
-- The FastAPI backend connects directly as the Postgres owner role, so Row Level
-- Security is enabled with no public policies and public API roles are revoked.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

CREATE TABLE users (
    id SERIAL NOT NULL,
    username VARCHAR(50) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT chk_user_role CHECK (role IN ('admin', 'technician'))
);

CREATE TABLE parts (
    id SERIAL NOT NULL,
    sku VARCHAR(50) NOT NULL,
    name VARCHAR(100) NOT NULL,
    category VARCHAR(50) NOT NULL,
    brand VARCHAR(50) NOT NULL,
    compatible_models VARCHAR(200) NOT NULL,
    quality_grade VARCHAR(20) NOT NULL,
    cost_price NUMERIC(10, 2) NOT NULL,
    sell_price NUMERIC(10, 2) NOT NULL,
    stock_qty INTEGER NOT NULL,
    min_stock INTEGER NOT NULL,
    bin_location VARCHAR(20) NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE,
    PRIMARY KEY (id)
);

CREATE TABLE suppliers (
    id SERIAL NOT NULL,
    name VARCHAR(100) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    warranty_policy VARCHAR(200) NOT NULL,
    PRIMARY KEY (id)
);

CREATE TABLE tempered_glasses (
    id SERIAL NOT NULL,
    box_no VARCHAR(20) NOT NULL,
    brand VARCHAR(100) NOT NULL,
    glass_type VARCHAR(150) NOT NULL,
    compatible_models TEXT NOT NULL,
    stock_qty INTEGER NOT NULL,
    min_stock INTEGER NOT NULL,
    sell_price FLOAT NOT NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    PRIMARY KEY (id)
);

CREATE TABLE repair_jobs (
    id SERIAL NOT NULL,
    job_code VARCHAR(30) NOT NULL,
    customer_name VARCHAR(100) NOT NULL,
    customer_phone VARCHAR(20) NOT NULL,
    device_brand VARCHAR(50) NOT NULL,
    device_model VARCHAR(50) NOT NULL,
    imei_serial VARCHAR(50) NOT NULL,
    lock_code VARCHAR(50),
    issue_description TEXT NOT NULL,
    device_condition JSON NOT NULL,
    stock_deducted BOOLEAN NOT NULL,
    status VARCHAR(30) NOT NULL,
    labor_charge NUMERIC(10, 2) NOT NULL,
    total_bill NUMERIC(10, 2) NOT NULL,
    advance_paid NUMERIC(10, 2) NOT NULL,
    payment_mode VARCHAR(20) NOT NULL,
    assigned_tech_id INTEGER,
    created_at TIMESTAMP WITHOUT TIME ZONE,
    completed_at TIMESTAMP WITHOUT TIME ZONE,
    PRIMARY KEY (id),
    CONSTRAINT chk_repair_job_status CHECK (
        status IN ('received', 'diagnosing', 'waiting_for_part', 'ready', 'delivered')
    ),
    FOREIGN KEY (assigned_tech_id) REFERENCES users (id) ON DELETE SET NULL
);

CREATE TABLE purchases (
    id SERIAL NOT NULL,
    supplier_id INTEGER NOT NULL,
    invoice_no VARCHAR(50) NOT NULL,
    total_amount NUMERIC(10, 2) NOT NULL,
    warranty_days INTEGER NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE,
    PRIMARY KEY (id),
    FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE CASCADE
);

CREATE TABLE rma_returns (
    id SERIAL NOT NULL,
    part_id INTEGER NOT NULL,
    supplier_id INTEGER NOT NULL,
    qty INTEGER NOT NULL,
    reason VARCHAR(200) NOT NULL,
    status VARCHAR(20) NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE,
    PRIMARY KEY (id),
    CONSTRAINT chk_rma_status CHECK (status IN ('pending', 'sent', 'replaced', 'refunded')),
    FOREIGN KEY (part_id) REFERENCES parts (id) ON DELETE CASCADE,
    FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE CASCADE
);

CREATE TABLE stock_logs (
    id SERIAL NOT NULL,
    part_id INTEGER NOT NULL,
    change_qty INTEGER NOT NULL,
    log_type VARCHAR(20) NOT NULL,
    reference_id INTEGER,
    note VARCHAR(200),
    user_id INTEGER NOT NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE,
    PRIMARY KEY (id),
    CONSTRAINT chk_stock_log_type CHECK (
        log_type IN ('IN', 'JOB_OUT', 'DAMAGED', 'RMA_OUT', 'RMA_IN', 'ADJUST')
    ),
    FOREIGN KEY (part_id) REFERENCES parts (id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE job_parts (
    id SERIAL NOT NULL,
    job_id INTEGER NOT NULL,
    part_id INTEGER NOT NULL,
    qty INTEGER NOT NULL,
    unit_cost_price NUMERIC(10, 2) NOT NULL,
    unit_sell_price NUMERIC(10, 2) NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY (job_id) REFERENCES repair_jobs (id) ON DELETE CASCADE,
    FOREIGN KEY (part_id) REFERENCES parts (id) ON DELETE CASCADE
);

CREATE TABLE purchase_items (
    id SERIAL NOT NULL,
    purchase_id INTEGER NOT NULL,
    part_id INTEGER NOT NULL,
    qty INTEGER NOT NULL,
    unit_cost_price NUMERIC(10, 2) NOT NULL,
    PRIMARY KEY (id),
    FOREIGN KEY (purchase_id) REFERENCES purchases (id) ON DELETE CASCADE,
    FOREIGN KEY (part_id) REFERENCES parts (id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------------------
-- Indexes (match SQLAlchemy Column(index=True) / unique=True definitions)
-- ---------------------------------------------------------------------------

CREATE INDEX ix_users_id ON users (id);
CREATE UNIQUE INDEX ix_users_username ON users (username);
CREATE INDEX ix_parts_id ON parts (id);
CREATE UNIQUE INDEX ix_parts_sku ON parts (sku);
CREATE INDEX ix_suppliers_id ON suppliers (id);
CREATE INDEX ix_tempered_glasses_id ON tempered_glasses (id);
CREATE UNIQUE INDEX ix_tempered_glasses_box_no ON tempered_glasses (box_no);
CREATE INDEX ix_repair_jobs_id ON repair_jobs (id);
CREATE UNIQUE INDEX ix_repair_jobs_job_code ON repair_jobs (job_code);
CREATE INDEX ix_purchases_id ON purchases (id);
CREATE INDEX ix_rma_returns_id ON rma_returns (id);
CREATE INDEX ix_stock_logs_id ON stock_logs (id);
CREATE INDEX ix_job_parts_id ON job_parts (id);
CREATE INDEX ix_purchase_items_id ON purchase_items (id);

-- ---------------------------------------------------------------------------
-- Security hardening: the browser/publishable key must not reach these tables.
-- The FastAPI backend uses a direct Postgres connection (owner role), which is
-- unaffected by RLS. No public policies are created.
-- ---------------------------------------------------------------------------

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE parts ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE tempered_glasses ENABLE ROW LEVEL SECURITY;
ALTER TABLE repair_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE rma_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_parts ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_items ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
    users,
    parts,
    suppliers,
    tempered_glasses,
    repair_jobs,
    purchases,
    rma_returns,
    stock_logs,
    job_parts,
    purchase_items
FROM anon, authenticated;

REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;

-- Future tables created by the migration/database owner stay private by default.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
