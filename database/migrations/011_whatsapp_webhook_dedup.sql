-- ==============================================================================
-- Migration 011: Deduplikasi Event Webhook WhatsApp (Meta, WAHA, Fonnte)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS processed_webhook_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    event_id VARCHAR(255) NOT NULL,
    provider VARCHAR(40) NOT NULL,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_processed_webhook_provider_event UNIQUE (provider, event_id)
);

CREATE INDEX IF NOT EXISTS idx_processed_webhook_time
    ON processed_webhook_events (processed_at);

