-- ==============================================================================
-- Codeva Tech — Unified Modular Monolith Schema Migration
-- Migration: 006_unified_codeva_modular_schema.sql
-- ==============================================================================

-- 1. Tabel Products (Inventaris, Suku Cadang, & Jasa Toko)
CREATE TABLE IF NOT EXISTS products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    sku TEXT,
    category TEXT NOT NULL,
    price NUMERIC NOT NULL DEFAULT 0,
    stock INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);

-- 2. Tabel Members (Pelanggan Toko & Kartu Loyalitas Poin)
CREATE TABLE IF NOT EXISTS members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    phone TEXT NOT NULL UNIQUE,
    points INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_members_phone ON members(phone);

-- 3. Tabel Service Tickets (Master Tiket Servis - Kasir Walk-in & Online Booking)
CREATE TABLE IF NOT EXISTS service_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number VARCHAR(30) UNIQUE,
    member_id UUID REFERENCES members(id) ON DELETE SET NULL,
    guest_name TEXT,
    guest_phone TEXT,
    device_model TEXT,
    device_accessories TEXT,
    device_condition TEXT,
    activity_name TEXT NOT NULL,
    service_type TEXT NOT NULL DEFAULT 'In-Store',
    location TEXT,
    technician_id UUID REFERENCES technicians(id) ON DELETE SET NULL,
    technician_name TEXT,
    transport_fee NUMERIC DEFAULT 0,
    estimated_total NUMERIC DEFAULT 0,
    notes TEXT,
    status TEXT DEFAULT 'Scheduled',
    scheduled_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_service_tickets_status ON service_tickets(status);
CREATE INDEX IF NOT EXISTS idx_service_tickets_number ON service_tickets(ticket_number);
CREATE INDEX IF NOT EXISTS idx_service_tickets_phone ON service_tickets(guest_phone);
CREATE INDEX IF NOT EXISTS idx_service_tickets_tech ON service_tickets(technician_name);

-- 4. Tabel Ticket Timeline / Service History (Linimasa Dinamis & Agnostik)
CREATE TABLE IF NOT EXISTS ticket_timeline (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES service_tickets(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    note TEXT,
    status_snapshot TEXT NOT NULL,
    created_by TEXT NOT NULL DEFAULT 'STAFF',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ticket_timeline_ticket ON ticket_timeline(ticket_id);

-- 5. Tabel Transactions (Transaksi Kasir POS & Pembayaran Servis)
CREATE TABLE IF NOT EXISTS transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    total NUMERIC NOT NULL DEFAULT 0,
    total_amount NUMERIC NOT NULL DEFAULT 0,
    member_id UUID REFERENCES members(id) ON DELETE SET NULL,
    guest_name TEXT,
    guest_phone TEXT,
    payment_method TEXT DEFAULT 'cash',
    type TEXT DEFAULT 'pos',
    status TEXT DEFAULT 'completed',
    technician_fee NUMERIC DEFAULT 0,
    service_ticket_id UUID REFERENCES service_tickets(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON transactions(created_at);
CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(type);

-- 6. Tabel Transaction Items (Rincian Item Pembelian & Sparepart Terpakai)
CREATE TABLE IF NOT EXISTS transaction_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    product_id UUID REFERENCES products(id) ON DELETE SET NULL,
    product_name TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    price NUMERIC NOT NULL DEFAULT 0,
    price_at_sale NUMERIC NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_transaction_items_tx ON transaction_items(transaction_id);
CREATE INDEX IF NOT EXISTS idx_transaction_items_product ON transaction_items(product_id);

-- 7. Tabel Expenses (Biaya Operasional & Belanja Suku Cadang - Role Founder)
CREATE TABLE IF NOT EXISTS expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    description TEXT NOT NULL,
    amount NUMERIC NOT NULL DEFAULT 0,
    category TEXT NOT NULL DEFAULT 'operasional',
    date TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    product_id UUID REFERENCES products(id) ON DELETE SET NULL,
    quantity INTEGER,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date);


