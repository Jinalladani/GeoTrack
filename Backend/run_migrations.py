"""
GeoTrack Database Migration Runner
Runs Alembic migrations or tracked versioned schema updates in sequence.
Usage:
    python run_migrations.py
"""
import os
import sys
import uuid
from datetime import datetime, timezone

# Ensure project root is in sys.path
backend_dir = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, backend_dir)

from dotenv import load_dotenv
load_dotenv(os.path.join(backend_dir, '.env'))

from sqlalchemy import create_engine, text
from app.config import Config

MIGRATIONS = [
    (
        "001_initial_schema",
        """
        -- Baseline migration
        SELECT 1;
        """
    ),
    (
        "002_add_missing_columns",
        """
        ALTER TABLE samples ADD COLUMN IF NOT EXISTS n1 VARCHAR(50);
        ALTER TABLE samples ADD COLUMN IF NOT EXISTS n2 VARCHAR(50);
        ALTER TABLE samples ADD COLUMN IF NOT EXISTS n3 VARCHAR(50);
        ALTER TABLE samples ADD COLUMN IF NOT EXISTS n_value VARCHAR(50);
        ALTER TABLE samples ADD COLUMN IF NOT EXISTS tcr VARCHAR(50);
        ALTER TABLE samples ADD COLUMN IF NOT EXISTS scr VARCHAR(50);
        ALTER TABLE samples ADD COLUMN IF NOT EXISTS rqd VARCHAR(50);
        ALTER TABLE samples ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP WITH TIME ZONE;

        ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP WITH TIME ZONE;
        ALTER TABLE clients ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP WITH TIME ZONE;
        ALTER TABLE projects ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP WITH TIME ZONE;
        ALTER TABLE projects ADD COLUMN IF NOT EXISTS loi_no VARCHAR(100);
        ALTER TABLE projects ADD COLUMN IF NOT EXISTS stretch VARCHAR(255);

        ALTER TABLE drilling_entries ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP WITH TIME ZONE;

        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS structure_location VARCHAR(255);
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS borehole_dia VARCHAR(50);
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS drilling_method VARCHAR(100);
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS drilling_date VARCHAR(100);
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS operator_name VARCHAR(100);
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS rig_and_operator VARCHAR(150);
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS water_level_depth VARCHAR(50);
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS gw_initial VARCHAR(50);
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS gw_during VARCHAR(50);
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS gw_final VARCHAR(50);
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS logged_by VARCHAR(100);
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS logged_by_desig VARCHAR(100);
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS logged_by_date VARCHAR(50);
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS checked_by VARCHAR(100);
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS checked_by_desig VARCHAR(100);
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS checked_by_date VARCHAR(50);
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS rfi_date VARCHAR(50);
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS inspection_date_time VARCHAR(100);
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS rfi_prepared_by VARCHAR(100);
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS rfi_designation VARCHAR(100);
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS general_remarks_1 TEXT;
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS general_remarks_2 TEXT;
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS general_remarks_3 TEXT;
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP WITH TIME ZONE;
        """
    ),
    (
        "003_add_project_alignment_data",
        """
        ALTER TABLE projects ADD COLUMN IF NOT EXISTS alignment_data TEXT;
        """
    ),
    (
        "004_add_borehole_start_end_date",
        """
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS start_date DATE;
        ALTER TABLE boreholes ADD COLUMN IF NOT EXISTS end_date DATE;
        """
    ),
    (
        "005_remove_machines_module",
        """
        ALTER TABLE boreholes DROP COLUMN IF EXISTS machine_id;
        ALTER TABLE boreholes DROP COLUMN IF EXISTS rig_no;
        ALTER TABLE drilling_entries DROP COLUMN IF EXISTS machine_id;
        DROP TABLE IF EXISTS project_machines CASCADE;
        DROP TABLE IF EXISTS machines CASCADE;
        """
    ),
    (
        "006_update_roles_and_remove_reports_billing",
        """
        UPDATE roles
        SET code = 'ENGINEER',
            name = 'Engineer',
            description = 'All access across all operational modules without user management'
        WHERE code = 'SITE_MANAGER'
          AND NOT EXISTS (SELECT 1 FROM roles WHERE code = 'ENGINEER');

        INSERT INTO roles (id, code, name, description)
        VALUES
            (gen_random_uuid(), 'ADMIN', 'Admin', 'All access across the entire system including user management'),
            (gen_random_uuid(), 'MANAGER', 'Manager', 'All access across the entire system including user management'),
            (gen_random_uuid(), 'ENGINEER', 'Engineer', 'All access across all operational modules without user management')
        ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description;

        INSERT INTO user_roles (user_id, role_id)
        SELECT ur.user_id, eng.id
        FROM user_roles ur
        JOIN roles old_r ON ur.role_id = old_r.id
        JOIN roles eng ON eng.code = 'ENGINEER'
        WHERE old_r.code IN ('SITE_MANAGER', 'LAB_TECH', 'CLIENT_VIEWER')
        ON CONFLICT (user_id, role_id) DO NOTHING;

        DELETE FROM user_roles
        WHERE role_id IN (
            SELECT id FROM roles WHERE code IN ('SITE_MANAGER', 'LAB_TECH', 'CLIENT_VIEWER')
        );

        DELETE FROM roles WHERE code IN ('SITE_MANAGER', 'LAB_TECH', 'CLIENT_VIEWER');

        DROP TABLE IF EXISTS ra_bill_items CASCADE;
        DROP TABLE IF EXISTS ra_bills CASCADE;
        DROP TABLE IF EXISTS measurements CASCADE;
        DROP TABLE IF EXISTS boq_items CASCADE;
        """
    ),
    (
        "007_add_site_manager_role",
        """
        INSERT INTO roles (id, code, name, description)
        VALUES (
            gen_random_uuid(),
            'SITE_MANAGER',
            'Site Manager',
            'Assigned project access: Dashboard, assigned Projects, Borehole creation, and Borehole Log data entry'
        )
        ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description;
        """
    ),
    (
        "008_partial_unique_project_code",
        """
        DO $$
        DECLARE
            obj_name TEXT;
        BEGIN
            -- Drop any full-table unique constraint on projects(project_code)
            FOR obj_name IN
                SELECT c.conname
                FROM pg_constraint c
                JOIN pg_class t ON c.conrelid = t.oid
                JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
                WHERE t.relname = 'projects'
                  AND c.contype = 'u'
                  AND array_length(c.conkey, 1) = 1
                  AND a.attname = 'project_code'
            LOOP
                EXECUTE format('ALTER TABLE projects DROP CONSTRAINT IF EXISTS %I', obj_name);
            END LOOP;

            -- Drop any non-partial standalone unique index on projects(project_code)
            FOR obj_name IN
                SELECT idx.relname
                FROM pg_index i
                JOIN pg_class t ON i.indrelid = t.oid
                JOIN pg_class idx ON i.indexrelid = idx.oid
                JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = i.indkey[0]
                WHERE t.relname = 'projects'
                  AND i.indisunique = TRUE
                  AND i.indisprimary = FALSE
                  AND i.indnatts = 1
                  AND i.indpred IS NULL
                  AND a.attname = 'project_code'
            LOOP
                EXECUTE format('DROP INDEX IF EXISTS %I', obj_name);
            END LOOP;
        END $$;

        CREATE UNIQUE INDEX IF NOT EXISTS uq_projects_project_code_active
        ON projects (project_code)
        WHERE deleted_at IS NULL;
        """
    ),
    (
        "009_unlimited_project_text_fields",
        """
        ALTER TABLE projects
            ALTER COLUMN project_code TYPE TEXT,
            ALTER COLUMN project_name TYPE TEXT,
            ALTER COLUMN location TYPE TEXT;

        ALTER TABLE projects ADD COLUMN IF NOT EXISTS loi_no TEXT;
        ALTER TABLE projects ADD COLUMN IF NOT EXISTS stretch TEXT;

        ALTER TABLE projects
            ALTER COLUMN loi_no TYPE TEXT,
            ALTER COLUMN stretch TYPE TEXT;
        """
    ),
    (
        "010_add_field_permeability_tests",
        """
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
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_fpt_borehole_id ON field_permeability_tests (borehole_id);
        """
    ),
    (
        "011_security_and_super_admin",
        """
        ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1;
        INSERT INTO roles (code, name, description)
        VALUES ('SUPER_ADMIN', 'Super Admin', 'Platform-wide super administrator with full system inspection access')
        ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description;
        """
    ),
    (
        "012_saas_companies_and_platform_separation",
        [
            """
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
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                deleted_at TIMESTAMPTZ
            )
            """,
            "ALTER TABLE companies ADD COLUMN IF NOT EXISTS code VARCHAR(50)",
            "ALTER TABLE companies ADD COLUMN IF NOT EXISTS contact_person VARCHAR(150)",
            "ALTER TABLE companies ADD COLUMN IF NOT EXISTS email VARCHAR(255)",
            "ALTER TABLE companies ADD COLUMN IF NOT EXISTS phone VARCHAR(30)",
            "ALTER TABLE companies ADD COLUMN IF NOT EXISTS address TEXT",
            "ALTER TABLE companies ADD COLUMN IF NOT EXISTS logo_url TEXT",
            "ALTER TABLE companies ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE'",
            "ALTER TABLE companies ADD COLUMN IF NOT EXISTS owner_user_id UUID",
            "ALTER TABLE companies ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()",
            "ALTER TABLE companies ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()",
            "ALTER TABLE companies ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ",
            "ALTER TABLE companies ALTER COLUMN id SET DEFAULT gen_random_uuid()",
            "ALTER TABLE companies ALTER COLUMN created_at SET DEFAULT NOW()",
            "ALTER TABLE companies ALTER COLUMN updated_at SET DEFAULT NOW()",
            """
            CREATE TABLE IF NOT EXISTS platform_settings (
                key VARCHAR(100) PRIMARY KEY,
                value JSONB NOT NULL DEFAULT '{}'::jsonb,
                category VARCHAR(50) NOT NULL DEFAULT 'general',
                description TEXT,
                updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
            """,
            "ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS category VARCHAR(50) NOT NULL DEFAULT 'general'",
            "ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS description TEXT",
            "ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES users(id) ON DELETE SET NULL",
            "ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()",
            "ALTER TABLE platform_settings ALTER COLUMN updated_at SET DEFAULT NOW()",
            "ALTER TABLE roles ADD COLUMN IF NOT EXISTS scope VARCHAR(20) NOT NULL DEFAULT 'COMPANY'",
            "ALTER TABLE roles ADD COLUMN IF NOT EXISTS permissions JSONB NOT NULL DEFAULT '[]'::jsonb",
            """
            UPDATE roles SET scope = 'PLATFORM',
                permissions = '["platform.dashboard","platform.companies.manage","platform.admins.manage","platform.subscriptions.view","platform.roles.manage","platform.settings.manage"]'::jsonb
            WHERE code = 'SUPER_ADMIN'
            """,
            """
            UPDATE roles SET scope = 'COMPANY',
                permissions = '["company.dashboard","company.projects.manage","company.clients.manage","company.boreholes.manage","company.drilling.manage","company.samples.manage","company.laboratory.manage","company.media.manage","company.users.manage"]'::jsonb
            WHERE code IN ('ADMIN', 'MANAGER')
            """,
            """
            UPDATE roles SET scope = 'COMPANY',
                permissions = '["company.dashboard","company.projects.manage","company.clients.manage","company.boreholes.manage","company.drilling.manage","company.samples.manage","company.laboratory.manage","company.media.manage"]'::jsonb
            WHERE code = 'ENGINEER'
            """,
            """
            UPDATE roles SET scope = 'COMPANY',
                permissions = '["company.dashboard","company.projects.assigned","company.boreholes.assigned","company.drilling.entry","company.samples.assigned","company.media.assigned"]'::jsonb
            WHERE code = 'SITE_MANAGER'
            """,
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE RESTRICT",
            "ALTER TABLE clients ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE CASCADE",
            "ALTER TABLE projects ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE CASCADE",
            "ALTER TABLE test_catalog ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE CASCADE",
            "ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE SET NULL",
            "ALTER TABLE clients DROP CONSTRAINT IF EXISTS clients_code_key",
            "DROP INDEX IF EXISTS clients_code_key",
            "CREATE UNIQUE INDEX IF NOT EXISTS uq_clients_company_code_active ON clients (company_id, code) WHERE deleted_at IS NULL AND code IS NOT NULL",
            "DROP INDEX IF EXISTS uq_projects_project_code_active",
            "CREATE UNIQUE INDEX IF NOT EXISTS uq_projects_company_code_active ON projects (company_id, project_code) WHERE deleted_at IS NULL",
            "ALTER TABLE samples DROP CONSTRAINT IF EXISTS samples_sample_code_key",
            "DROP INDEX IF EXISTS samples_sample_code_key",
            "CREATE UNIQUE INDEX IF NOT EXISTS uq_samples_project_code_active ON samples (project_id, sample_code) WHERE deleted_at IS NULL",
            "CREATE INDEX IF NOT EXISTS idx_companies_status ON companies (status)",
            "CREATE INDEX IF NOT EXISTS idx_users_company_id ON users (company_id)",
            "CREATE INDEX IF NOT EXISTS idx_clients_company_id ON clients (company_id)",
            "CREATE INDEX IF NOT EXISTS idx_projects_company_id ON projects (company_id)",
            "CREATE INDEX IF NOT EXISTS idx_audit_logs_company_id ON audit_logs (company_id)",
            """
            INSERT INTO platform_settings (key, value, category, description, updated_at)
            VALUES
                ('app_name', '"GeoTrack SaaS"', 'general', 'Public platform display name', NOW()),
                ('support_email', '"support@geotrack.com"', 'general', 'Platform owner support email', NOW()),
                ('maintenance_mode', 'false', 'general', 'Maintenance banner toggle', NOW()),
                ('enforce_strong_passwords', 'true', 'security', 'Require 8+ chars with upper, lower, and numeric characters', NOW()),
                ('session_timeout_hours', '24', 'security', 'JWT access token lifetime in hours', NOW())
            ON CONFLICT (key) DO NOTHING
            """,
        ]
    ),
    (
        "013_remove_kmz_alignment_data",
        [
            "ALTER TABLE projects DROP COLUMN IF EXISTS alignment_data",
        ]
    ),
    (
        "014_remove_daily_drilling_and_laboratory",
        [
            "ALTER TABLE drilling_layers DROP COLUMN IF EXISTS drilling_entry_id",
            "ALTER TABLE groundwater_records DROP COLUMN IF EXISTS drilling_entry_id",
            "ALTER TABLE samples DROP COLUMN IF EXISTS drilling_entry_id",
            "ALTER TABLE spt_records DROP COLUMN IF EXISTS drilling_entry_id",
            "ALTER TABLE photos DROP COLUMN IF EXISTS drilling_entry_id",
            "DROP TABLE IF EXISTS test_results CASCADE",
            "DROP TABLE IF EXISTS sample_tests CASCADE",
            "DROP TABLE IF EXISTS test_catalog CASCADE",
            "DROP TABLE IF EXISTS drilling_entries CASCADE",
            """
            UPDATE roles SET
                permissions = '["company.dashboard","company.projects.manage","company.clients.manage","company.boreholes.manage","company.samples.manage","company.media.manage","company.users.manage"]'::jsonb
            WHERE code IN ('ADMIN', 'MANAGER')
            """,
            """
            UPDATE roles SET
                permissions = '["company.dashboard","company.projects.manage","company.clients.manage","company.boreholes.manage","company.samples.manage","company.media.manage"]'::jsonb
            WHERE code = 'ENGINEER'
            """,
            """
            UPDATE roles SET
                permissions = '["company.dashboard","company.projects.assigned","company.boreholes.assigned","company.samples.assigned","company.media.assigned"]'::jsonb
            WHERE code = 'SITE_MANAGER'
            """,
        ]
    )
]


def _backfill_default_company(conn):
    """Ensure pre-existing tenant records belong to a default company after migration 012."""
    existing_co = conn.execute(
        text("SELECT id FROM companies WHERE deleted_at IS NULL ORDER BY created_at ASC LIMIT 1")
    ).scalar()

    if not existing_co:
        needs_default = conn.execute(text("""
            SELECT (
                EXISTS (SELECT 1 FROM projects WHERE company_id IS NULL)
                OR EXISTS (SELECT 1 FROM clients WHERE company_id IS NULL)
                OR EXISTS (
                    SELECT 1 FROM users u
                    WHERE u.company_id IS NULL
                      AND NOT EXISTS (
                          SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
                          WHERE ur.user_id = u.id AND r.code = 'SUPER_ADMIN'
                      )
                )
            )
        """)).scalar()
        if needs_default:
            new_cid = str(uuid.uuid4())
            existing_co = conn.execute(text("""
                INSERT INTO companies (id, name, code, contact_person, email, status, created_at, updated_at)
                VALUES (:id, 'GeoTrack Demo Engineering Pvt. Ltd.', 'DEMO-GEO', 'Demo Admin', 'admin@geotrack.com', 'ACTIVE', NOW(), NOW())
                RETURNING id
            """), {"id": new_cid}).scalar()

    if existing_co:
        conn.execute(text("UPDATE clients SET company_id = :cid WHERE company_id IS NULL"), {"cid": existing_co})
        conn.execute(text("UPDATE projects SET company_id = :cid WHERE company_id IS NULL"), {"cid": existing_co})
        conn.execute(text("""
            UPDATE users u SET company_id = :cid
            WHERE u.company_id IS NULL
              AND NOT EXISTS (
                  SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
                  WHERE ur.user_id = u.id AND r.code = 'SUPER_ADMIN'
              )
        """), {"cid": existing_co})


def run_migrations():
    db_uri = Config.SQLALCHEMY_DATABASE_URI
    if not db_uri:
        print("[ERROR] DATABASE_URL is not set.")
        sys.exit(1)

    print(f"[*] Connecting to database for migrations...")
    engine = create_engine(db_uri)

    with engine.begin() as conn:
        # Create schema_migrations tracking table
        conn.exec_driver_sql("""
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version VARCHAR(100) PRIMARY KEY,
                applied_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
        """)

        # Fetch applied migrations
        result = conn.execute(text("SELECT version FROM schema_migrations"))
        applied_versions = {row[0] for row in result.fetchall()}

        # Apply pending migrations in order
        for version, sql_statements in MIGRATIONS:
            if version not in applied_versions:
                print(f" -> Applying migration: {version}")
                stmts = sql_statements if isinstance(sql_statements, (list, tuple)) else [sql_statements]
                for stmt in stmts:
                    cleaned = stmt.strip()
                    if cleaned:
                        conn.exec_driver_sql(cleaned)
                if version == "012_saas_companies_and_platform_separation":
                    _backfill_default_company(conn)
                conn.execute(
                    text("INSERT INTO schema_migrations (version, applied_at) VALUES (:version, :now)"),
                    {"version": version, "now": datetime.now(timezone.utc)}
                )
                print(f" [OK] {version} applied successfully.")
            else:
                print(f" [SKIP] {version} (already applied)")

    print("[SUCCESS] All migrations are up to date.")

if __name__ == '__main__':
    run_migrations()
