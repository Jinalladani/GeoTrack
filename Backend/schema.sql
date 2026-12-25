-- ============================================================================
-- GeoTrack Geotechnical Investigation & Borehole Management System
-- Complete PostgreSQL Database Schema (Phase 1 Baseline)
-- ============================================================================
-- Description:
--   Ready-to-execute SQL script to create all required tables, constraints,
--   foreign key relationships, indexes, and baseline system roles from scratch.
--
-- Usage:
--   psql -U postgres -d geotrackdata_db -f schema.sql
-- ============================================================================

BEGIN;

-- Enable UUID generation support
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Authentication & Role-Based Access Control (RBAC)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS companies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    code VARCHAR(50) UNIQUE,
    contact_person VARCHAR(150),
    email VARCHAR(255),
    phone VARCHAR(30),
    address TEXT,
    logo_url TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    owner_user_id UUID,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE IF NOT EXISTS platform_settings (
    key VARCHAR(100) PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    category VARCHAR(50) NOT NULL DEFAULT 'general',
    description TEXT,
    updated_by UUID,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    scope VARCHAR(20) NOT NULL DEFAULT 'COMPANY',
    permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES companies(id) ON DELETE RESTRICT,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    phone VARCHAR(30),
    password_hash TEXT,
    avatar_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    token_version INTEGER NOT NULL DEFAULT 1,
    last_login_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE IF NOT EXISTS user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_user_role UNIQUE (user_id, role_id)
);

-- ----------------------------------------------------------------------------
-- 2. Clients & Projects
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS clients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    code VARCHAR(50),
    name VARCHAR(255) NOT NULL,
    contact_person VARCHAR(150),
    email VARCHAR(255),
    phone VARCHAR(30),
    address TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_clients_company_code_active
    ON clients (company_id, code)
    WHERE deleted_at IS NULL AND code IS NOT NULL;

CREATE TABLE IF NOT EXISTS projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    project_code TEXT NOT NULL,
    project_name TEXT NOT NULL,
    loi_no TEXT,
    stretch TEXT,
    client_id UUID REFERENCES clients(id) ON DELETE RESTRICT,
    status VARCHAR(30) NOT NULL DEFAULT 'NOT_STARTED',
    location TEXT,
    start_date DATE,
    end_date DATE,
    target_boreholes INTEGER,
    description TEXT,
    project_manager_id UUID REFERENCES users(id) ON DELETE SET NULL,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_projects_company_code_active
    ON projects (company_id, project_code)
    WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS project_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    assigned_role VARCHAR(50),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    assigned_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_project_user UNIQUE (project_id, user_id)
);

-- ----------------------------------------------------------------------------
-- 3. Boreholes & Field Investigation
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS boreholes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    borehole_no VARCHAR(100) NOT NULL,
    chainage_text VARCHAR(50),
    chainage_value NUMERIC(12, 3),
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    rl NUMERIC(10, 3),
    location_type VARCHAR(100),
    planned_depth NUMERIC(10, 3),
    actual_depth NUMERIC(10, 3) DEFAULT 0,
    status VARCHAR(30) NOT NULL DEFAULT 'NOT_STARTED',
    drilling_contractor VARCHAR(255),
    remarks TEXT,

    -- Borelog & RFI PDF Metadata
    structure_location VARCHAR(255),
    borehole_dia VARCHAR(50),
    drilling_method VARCHAR(100),
    drilling_date VARCHAR(100),
    operator_name VARCHAR(100),
    rig_and_operator VARCHAR(150),
    water_level_depth VARCHAR(50),
    gw_initial VARCHAR(50),
    gw_during VARCHAR(50),
    gw_final VARCHAR(50),
    logged_by VARCHAR(100),
    logged_by_desig VARCHAR(100),
    logged_by_date VARCHAR(50),
    checked_by VARCHAR(100),
    checked_by_desig VARCHAR(100),
    checked_by_date VARCHAR(50),
    rfi_date VARCHAR(50),
    inspection_date_time VARCHAR(100),
    rfi_prepared_by VARCHAR(100),
    rfi_designation VARCHAR(100),
    general_remarks_1 TEXT,
    general_remarks_2 TEXT,
    general_remarks_3 TEXT,
    general_remarks_4 TEXT,

    start_date DATE,
    end_date DATE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT uq_project_borehole_no UNIQUE (project_id, borehole_no)
);

CREATE TABLE IF NOT EXISTS drilling_layers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    borehole_id UUID NOT NULL REFERENCES boreholes(id) ON DELETE CASCADE,
    from_depth NUMERIC(10, 3) NOT NULL,
    to_depth NUMERIC(10, 3) NOT NULL,
    description TEXT,
    colour VARCHAR(100),
    consistency_density VARCHAR(150),
    remarks TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS groundwater_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    borehole_id UUID NOT NULL REFERENCES boreholes(id) ON DELETE CASCADE,
    measurement_date DATE NOT NULL,
    water_level NUMERIC(10, 3),
    measurement_method VARCHAR(100),
    remarks TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS soil_rock_stratifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    borehole_id UUID NOT NULL REFERENCES boreholes(id) ON DELETE CASCADE,
    from_depth NUMERIC(10, 3) NOT NULL,
    to_depth NUMERIC(10, 3) NOT NULL,
    stratum_title VARCHAR(255),
    description TEXT,
    remarks TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 4. Samples, SPT, UDS, Rock Core & Field Permeability
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS samples (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sample_code VARCHAR(100) NOT NULL,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    borehole_id UUID NOT NULL REFERENCES boreholes(id) ON DELETE CASCADE,
    sample_type VARCHAR(50) NOT NULL,
    depth_from NUMERIC(10, 3),
    depth_to NUMERIC(10, 3),
    collected_date DATE,
    collected_by UUID REFERENCES users(id) ON DELETE SET NULL,
    received_date DATE,
    received_by UUID REFERENCES users(id) ON DELETE SET NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'COLLECTED',
    remarks TEXT,

    -- Geotechnical Borehole Log Fields
    n1 VARCHAR(50),
    n2 VARCHAR(50),
    n3 VARCHAR(50),
    n_value VARCHAR(50),
    tcr VARCHAR(50),
    scr VARCHAR(50),
    rqd VARCHAR(50),
    soil_description TEXT,

    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE IF NOT EXISTS uds_samples (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sample_id UUID NOT NULL UNIQUE REFERENCES samples(id) ON DELETE CASCADE,
    length_mm NUMERIC(10, 3),
    diameter_mm NUMERIC(10, 3),
    recovery_percent NUMERIC(5, 2),
    sample_condition VARCHAR(100),
    remarks TEXT
);

CREATE TABLE IF NOT EXISTS rock_core_samples (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sample_id UUID NOT NULL UNIQUE REFERENCES samples(id) ON DELETE CASCADE,
    core_length NUMERIC(10, 3),
    recovery_percent NUMERIC(5, 2),
    rqd_percent NUMERIC(5, 2),
    rock_type VARCHAR(150),
    weathering VARCHAR(150),
    fracture_description TEXT,
    remarks TEXT
);

CREATE TABLE IF NOT EXISTS spt_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    borehole_id UUID NOT NULL REFERENCES boreholes(id) ON DELETE CASCADE,
    test_date DATE NOT NULL,
    depth NUMERIC(10, 3) NOT NULL,
    seating_blow INTEGER,
    blow_1 INTEGER,
    blow_2 INTEGER,
    blow_3 INTEGER,
    n_value INTEGER,
    correction_factor NUMERIC(10, 4),
    n60 NUMERIC(10, 3),
    remarks TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS field_permeability_tests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    borehole_id UUID NOT NULL REFERENCES boreholes(id) ON DELETE CASCADE,
    depth_of_borehole VARCHAR(50),
    depth_of_casing_pipe VARCHAR(50),
    test_section_length VARCHAR(50),
    borehole_diameter VARCHAR(50),
    temperature VARCHAR(50),
    groundwater_level VARCHAR(50),
    remarks TEXT,
    tested_by VARCHAR(150),
    checked_by VARCHAR(150),
    observations JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 5. Photos, Documents, Notifications & Audit Logs
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS photos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    borehole_id UUID REFERENCES boreholes(id) ON DELETE SET NULL,
    sample_id UUID REFERENCES samples(id) ON DELETE SET NULL,
    category VARCHAR(50),
    file_name VARCHAR(255),
    file_url TEXT,
    thumbnail_url TEXT,
    captured_at TIMESTAMP WITH TIME ZONE,
    uploaded_by UUID REFERENCES users(id) ON DELETE SET NULL,
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    depth NUMERIC(10, 3),
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    borehole_id UUID REFERENCES boreholes(id) ON DELETE SET NULL,
    sample_id UUID REFERENCES samples(id) ON DELETE SET NULL,
    document_type VARCHAR(100),
    file_name VARCHAR(255),
    file_url TEXT,
    uploaded_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(100),
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    entity_type VARCHAR(100),
    entity_id UUID,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    entity_type VARCHAR(100) NOT NULL,
    entity_id UUID,
    action VARCHAR(50) NOT NULL,
    old_values JSONB,
    new_values JSONB,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 7. Schema Migration Tracking
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS schema_migrations (
    version VARCHAR(100) PRIMARY KEY,
    applied_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 8. Performance Indexes
-- ----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_companies_status ON companies (status);
CREATE INDEX IF NOT EXISTS idx_users_company_id ON users (company_id);
CREATE INDEX IF NOT EXISTS idx_clients_company_id ON clients (company_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON user_roles (user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role_id ON user_roles (role_id);

CREATE INDEX IF NOT EXISTS idx_projects_company_id ON projects (company_id);
CREATE INDEX IF NOT EXISTS idx_projects_client_id ON projects (client_id);
CREATE INDEX IF NOT EXISTS idx_projects_status ON projects (status);
CREATE INDEX IF NOT EXISTS idx_projects_deleted_at ON projects (deleted_at);

CREATE INDEX IF NOT EXISTS idx_project_users_project_id ON project_users (project_id);
CREATE INDEX IF NOT EXISTS idx_project_users_user_id ON project_users (user_id);

CREATE INDEX IF NOT EXISTS idx_boreholes_project_id ON boreholes (project_id);
CREATE INDEX IF NOT EXISTS idx_boreholes_deleted_at ON boreholes (deleted_at);

CREATE INDEX IF NOT EXISTS idx_drilling_layers_borehole_id ON drilling_layers (borehole_id);
CREATE INDEX IF NOT EXISTS idx_groundwater_records_borehole_id ON groundwater_records (borehole_id);

CREATE INDEX IF NOT EXISTS idx_strat_borehole_id ON soil_rock_stratifications (borehole_id);
CREATE INDEX IF NOT EXISTS idx_strat_project_id ON soil_rock_stratifications (project_id);

CREATE INDEX IF NOT EXISTS idx_samples_project_id ON samples (project_id);
CREATE INDEX IF NOT EXISTS idx_samples_borehole_id ON samples (borehole_id);
CREATE INDEX IF NOT EXISTS idx_samples_deleted_at ON samples (deleted_at);
CREATE UNIQUE INDEX IF NOT EXISTS uq_samples_project_code_active
    ON samples (project_id, sample_code)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_spt_records_borehole_id ON spt_records (borehole_id);
CREATE INDEX IF NOT EXISTS idx_spt_records_project_id ON spt_records (project_id);

CREATE INDEX IF NOT EXISTS idx_fpt_borehole_id ON field_permeability_tests (borehole_id);
CREATE INDEX IF NOT EXISTS idx_fpt_project_id ON field_permeability_tests (project_id);

CREATE INDEX IF NOT EXISTS idx_photos_project_id ON photos (project_id);
CREATE INDEX IF NOT EXISTS idx_photos_borehole_id ON photos (borehole_id);

CREATE INDEX IF NOT EXISTS idx_documents_project_id ON documents (project_id);
CREATE INDEX IF NOT EXISTS idx_documents_borehole_id ON documents (borehole_id);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications (user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications (is_read);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_company_id ON audit_logs (company_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_project_id ON audit_logs (project_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at);

-- ----------------------------------------------------------------------------
-- 9. Seed Required System Roles & Baseline Migration Versions
-- ----------------------------------------------------------------------------

INSERT INTO roles (id, code, name, scope, description, permissions)
VALUES
    (gen_random_uuid(), 'SUPER_ADMIN', 'Super Admin', 'PLATFORM', 'Platform owner with access exclusively to SaaS management console', '["platform.dashboard","platform.companies.manage","platform.admins.manage","platform.subscriptions.view","platform.roles.manage","platform.settings.manage"]'::jsonb),
    (gen_random_uuid(), 'ADMIN', 'Admin', 'COMPANY', 'Company Admin with full operational and employee management access for their company', '["company.dashboard","company.projects.manage","company.clients.manage","company.boreholes.manage","company.samples.manage","company.media.manage","company.users.manage"]'::jsonb),
    (gen_random_uuid(), 'MANAGER', 'Manager', 'COMPANY', 'Company Manager with full operational and team management access for their company', '["company.dashboard","company.projects.manage","company.clients.manage","company.boreholes.manage","company.samples.manage","company.media.manage","company.users.manage"]'::jsonb),
    (gen_random_uuid(), 'ENGINEER', 'Engineer', 'COMPANY', 'Company Engineer with access across operational modules without user management', '["company.dashboard","company.projects.manage","company.clients.manage","company.boreholes.manage","company.samples.manage","company.media.manage"]'::jsonb),
    (gen_random_uuid(), 'SITE_MANAGER', 'Site Manager', 'COMPANY', 'Assigned project access: Dashboard, assigned Projects, Borehole creation, and Borehole Log data entry', '["company.dashboard","company.projects.assigned","company.boreholes.assigned","company.samples.assigned","company.media.assigned"]'::jsonb)
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    scope = EXCLUDED.scope,
    description = EXCLUDED.description,
    permissions = EXCLUDED.permissions;

INSERT INTO platform_settings (key, value, category, description)
VALUES
    ('app_name', '"GeoTrack SaaS"', 'general', 'Public platform display name'),
    ('support_email', '"support@geotrack.com"', 'general', 'Platform owner support email'),
    ('maintenance_mode', 'false', 'general', 'Maintenance banner toggle'),
    ('enforce_strong_passwords', 'true', 'security', 'Require 8+ chars with upper, lower, and numeric characters'),
    ('session_timeout_hours', '24', 'security', 'JWT access token lifetime in hours')
ON CONFLICT (key) DO NOTHING;

INSERT INTO schema_migrations (version)
VALUES
    ('001_initial_schema'),
    ('002_add_missing_columns'),
    ('003_add_project_alignment_data'),
    ('004_add_borehole_start_end_date'),
    ('005_remove_machines_module'),
    ('006_update_roles_and_remove_reports_billing'),
    ('007_add_site_manager_role'),
    ('008_partial_unique_project_code'),
    ('009_unlimited_project_text_fields'),
    ('010_add_field_permeability_tests'),
    ('011_security_and_super_admin'),
    ('012_saas_companies_and_platform_separation'),
    ('013_remove_kmz_alignment_data')
ON CONFLICT (version) DO NOTHING;

COMMIT;
