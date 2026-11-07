-- ==============================================================================
-- Codeva ServiceHub — Initial PostgreSQL Schema Migration
-- Migration: 001_initial_schema.sql
-- ==============================================================================

-- Ekstensi UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. ENUM Types
CREATE TYPE service_status_enum AS ENUM (
    'RECEIVED',
    'DIAGNOSING',
    'WAITING_PARTS',
    'IN_PROGRESS',
    'TESTING',
    'READY_FOR_PICKUP',
    'COMPLETED',
    'CANCELLED'
);

CREATE TYPE complaint_status_enum AS ENUM (
    'SUBMITTED',
    'IN_REVIEW',
    'FOLLOWED_UP',
    'RESOLVED',
    'CLOSED'
);

CREATE TYPE conversation_channel_enum AS ENUM (
    'WHATSAPP',
    'WEBCHAT'
);

CREATE TYPE conversation_state_enum AS ENUM (
    'AI_ACTIVE',
    'WAITING_AGENT',
    'AGENT_ACTIVE',
    'RESOLVED'
);

CREATE TYPE message_sender_enum AS ENUM (
    'CUSTOMER',
    'AI',
    'AGENT',
    'SYSTEM'
);

CREATE TYPE admin_role_enum AS ENUM (
    'SUPER_ADMIN',
    'SUPPORT_AGENT',
    'TECHNICIAN'
);

-- 2. Tabel Admins (Staf CS dan Teknisi)
CREATE TABLE admins (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    role admin_role_enum NOT NULL DEFAULT 'SUPPORT_AGENT',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tabel Customers
CREATE TABLE customers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    phone VARCHAR(20) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_customers_phone ON customers(phone);

-- 4. Tabel Services (Pengerjaan Servis Perangkat)
CREATE TABLE services (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    service_number VARCHAR(30) NOT NULL UNIQUE,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    device_type VARCHAR(50) NOT NULL,
    device_brand VARCHAR(50) NOT NULL,
    device_model VARCHAR(100) NOT NULL,
    reported_issue TEXT NOT NULL,
    technician_notes TEXT,
    current_status service_status_enum NOT NULL DEFAULT 'RECEIVED',
    estimated_completion TIMESTAMPTZ,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_services_number ON services(service_number);
CREATE INDEX idx_services_customer ON services(customer_id);
CREATE INDEX idx_services_status ON services(current_status);

-- 5. Tabel Service History (Log Jejak Status Servis)
CREATE TABLE service_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    service_id UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    status service_status_enum NOT NULL,
    note TEXT,
    created_by VARCHAR(100) NOT NULL DEFAULT 'SYSTEM',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_service_history_service ON service_history(service_id);

-- 6. Tabel Complaints (Tiket Keluhan Pelanggan)
CREATE TABLE complaints (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_number VARCHAR(30) NOT NULL UNIQUE,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    service_id UUID REFERENCES services(id) ON DELETE SET NULL,
    category VARCHAR(50) NOT NULL,
    description TEXT NOT NULL,
    attachment_url VARCHAR(255),
    status complaint_status_enum NOT NULL DEFAULT 'SUBMITTED',
    resolution_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_complaints_ticket ON complaints(ticket_number);
CREATE INDEX idx_complaints_customer ON complaints(customer_id);

-- 7. Tabel Conversations (Sesi Obrolan WhatsApp & Webchat)
CREATE TABLE conversations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    channel conversation_channel_enum NOT NULL DEFAULT 'WEBCHAT',
    external_user_id VARCHAR(100) NOT NULL,
    customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
    state conversation_state_enum NOT NULL DEFAULT 'AI_ACTIVE',
    assigned_admin_id UUID REFERENCES admins(id) ON DELETE SET NULL,
    last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_conversations_channel_user ON conversations(channel, external_user_id);
CREATE INDEX idx_conversations_state ON conversations(state);

-- 8. Tabel Messages (Pesan Percakapan)
CREATE TABLE messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_type message_sender_enum NOT NULL,
    content TEXT NOT NULL,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_messages_conversation ON messages(conversation_id);
CREATE INDEX idx_messages_created_at ON messages(created_at);
