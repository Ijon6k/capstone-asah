-- ==============================================================================
-- Codeva ServiceHub — Migration 005: Analytics, Forecast Results & Audit Schema
-- File: 005_analytics_forecast_and_audit_schema.sql
-- ==============================================================================

-- 1. Tabel Model Metadata (Tata Kelola Status Model Machine Learning)
CREATE TABLE IF NOT EXISTS model_metadata (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    model_name VARCHAR(100) NOT NULL UNIQUE,
    display_name VARCHAR(150) NOT NULL,
    version VARCHAR(50) NOT NULL DEFAULT 'v0.1.0',
    artifact_filename VARCHAR(100) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'UNCONFIGURED', -- 'READY', 'TRAINED', 'UNCONFIGURED', 'DEPRECATED'
    dataset_source TEXT,
    feature_schema JSONB DEFAULT '{}',
    target_definition JSONB DEFAULT '{}',
    metrics JSONB DEFAULT '{}',
    limitations TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_model_metadata_status ON model_metadata(status);

-- 2. Tabel Hasil Peramalan (Forecast Results & Projections)
CREATE TABLE IF NOT EXISTS forecast_results (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    model_name VARCHAR(100) NOT NULL REFERENCES model_metadata(model_name) ON UPDATE CASCADE ON DELETE CASCADE,
    forecast_type VARCHAR(50) NOT NULL, -- 'SERVICE_DEMAND', 'SPAREPART_DEMAND', 'SERVICE_DURATION'
    target_entity VARCHAR(100) NOT NULL, -- e.g. 'ALL_SERVICES', 'LCD_PANEL', 'BATTERY'
    forecast_period_start DATE NOT NULL,
    forecast_period_end DATE NOT NULL,
    predicted_value NUMERIC(10,2) NOT NULL,
    confidence_lower NUMERIC(10,2),
    confidence_upper NUMERIC(10,2),
    actual_value NUMERIC(10,2),
    is_synthetic BOOLEAN NOT NULL DEFAULT FALSE,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_forecast_type_period ON forecast_results(forecast_type, forecast_period_start, forecast_period_end);
CREATE INDEX IF NOT EXISTS idx_forecast_model ON forecast_results(model_name);

-- 3. Tabel Log Audit Keamanan & Operasional (Audit Logs)
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    action VARCHAR(100) NOT NULL, -- e.g. 'BOOKING_CREATED', 'BOOKING_STATUS_MUTATED', 'ADMIN_TAKEOVER', 'TRACKING_LOOKUP'
    entity_type VARCHAR(50) NOT NULL, -- 'BOOKINGS', 'CONVERSATIONS', 'TECHNICIANS', 'SERVICES'
    entity_id VARCHAR(100),
    actor_type VARCHAR(50) NOT NULL, -- 'CUSTOMER', 'ADMIN', 'SYSTEM', 'AI'
    actor_id VARCHAR(100),
    details JSONB DEFAULT '{}',
    ip_address VARCHAR(50),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);

-- 4. Inisialisasi Metadata Kontrak untuk 4 Model Resmi Codeva ServiceHub
INSERT INTO model_metadata (model_name, display_name, version, artifact_filename, status, dataset_source, limitations)
VALUES 
    (
        'intent_classifier',
        'Customer Intent Classifier (NLP)',
        'v1.0.0-baseline',
        'intent_classifier.joblib',
        'UNCONFIGURED',
        'curated_intent_benchmark_dataset.csv (60 annotated dialogs, Zero-PII)',
        'Model baseline TF-IDF terbatas pada 6 kelas dialog servis. Memerlukan evaluasi akurasi berkelanjutan.'
    ),
    (
        'service_duration_model',
        'Service Duration Regression Model',
        'v0.1.0-contract',
        'service_duration_model.joblib',
        'UNCONFIGURED',
        'Pending historical service log provisioning by owner',
        'Estimasi berbasis durasi standar kategori layanan karena data historis pengerjaan nyata belum dihubungkan.'
    ),
    (
        'service_demand_model',
        'Service Demand Forecasting (Time-Series)',
        'v0.1.0-contract',
        'service_demand_model.joblib',
        'UNCONFIGURED',
        'Pending multi-month transactional service order data from owner',
        'Peramalan deret waktu belum aktif. Tidak menampilkan angka estimasi fiktif sebelum pelatihan valid.'
    ),
    (
        'sparepart_demand_model',
        'Sparepart & Inventory Demand Forecasting',
        'v0.1.0-contract',
        'sparepart_demand_model.joblib',
        'UNCONFIGURED',
        'Pending sparepart inventory & replacement logs from owner',
        'Peramalan kebutuhan suku cadang memerlukan data inventori historis minimum 3 kuartal.'
    )
ON CONFLICT (model_name) DO UPDATE 
SET updated_at = NOW();
