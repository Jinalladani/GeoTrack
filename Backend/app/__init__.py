import os
from flask import Flask, jsonify, send_from_directory, request, g
from sqlalchemy.exc import DataError, StatementError, IntegrityError, ProgrammingError
from sqlalchemy import text
# pyrefly: ignore [missing-import]
from .config import Config
from .extensions import db, cors
from .routes import register_routes
from .utils.storage import get_upload_base_dir
from .utils.logger import setup_logging

def create_app(config_class=Config):
    app = Flask(__name__)
    app.config.from_object(config_class)

    # Initialize Centralized Logging & Error Tracking
    setup_logging(app)

    # Initialize Extensions
    db.init_app(app)

    with app.app_context():
        try:
            # Ensure models are imported
            from . import models
            db.create_all()

            # Execute versioned schema migrations cleanly
            conn = db.session.connection()
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS schema_migrations (
                    version VARCHAR(100) PRIMARY KEY,
                    applied_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
                );
            """))
            applied = {row[0] for row in conn.execute(text("SELECT version FROM schema_migrations")).fetchall()}

            try:
                from run_migrations import MIGRATIONS
            except ImportError:
                import sys
                sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
                from run_migrations import MIGRATIONS

            for version, sql_statements in MIGRATIONS:
                if version not in applied:
                    conn.execute(text(sql_statements))
                    conn.execute(
                        text("INSERT INTO schema_migrations (version) VALUES (:v)"),
                        {"v": version}
                    )
                    app.logger.info(f"Database migration applied: {version}")
            db.session.commit()

        except Exception as e:
            db.session.rollback()
            app.logger.warning(f"Database sync/migration notice: {e}")

    # Configure CORS with origin whitelisting and local LAN network support in development
    allowed_origins = [
        origin.strip().rstrip('/')
        for origin in app.config.get(
            'CORS_ALLOWED_ORIGINS',
            ['http://localhost:5173', 'http://localhost:3000', 'http://127.0.0.1:5173', 'http://127.0.0.1:3000']
        )
        if origin and origin.strip()
    ]

    import re
    _lan_regex = re.compile(
        r'^https?://(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$'
    )

    def is_origin_allowed(origin):
        if not origin:
            return False
        if '*' in allowed_origins or origin in allowed_origins:
            return True
        # Allow private/local LAN origins dynamically in development
        is_dev = (
            app.debug
            or os.environ.get('FLASK_ENV', 'development') == 'development'
            or app.config.get('ENV') == 'development'
        )
        if is_dev and _lan_regex.match(origin):
            return True
        return False

    cors.init_app(
        app,
        resources={
            r"/api/*": {
                "origins": r".*" if os.environ.get('FLASK_ENV', 'development') == 'development' else allowed_origins,
                "methods": ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
                "allow_headers": ["Content-Type", "Authorization", "X-Requested-With", "Accept", "Origin"]
            },
            r"/uploads/*": {
                "origins": r".*" if os.environ.get('FLASK_ENV', 'development') == 'development' else allowed_origins,
                "methods": ["GET", "OPTIONS"]
            }
        },
        supports_credentials=True
    )

    def apply_cors_headers(response):
        origin = request.headers.get('Origin')
        if origin and is_origin_allowed(origin):
            response.headers['Access-Control-Allow-Origin'] = origin
            response.headers['Vary'] = 'Origin'
            response.headers['Access-Control-Allow-Credentials'] = 'true'
            response.headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, PATCH, DELETE, OPTIONS'
            response.headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, X-Requested-With, Accept, Origin'
            response.headers['Access-Control-Max-Age'] = '86400'
        return response

    @app.after_request
    def after_request_security(response):
        response = apply_cors_headers(response)
        # OWASP Security Headers
        response.headers['X-Content-Type-Options'] = 'nosniff'
        # Allow PDF & upload endpoints to render inside same-host cross-port frontend iframes
        req_path = request.path or ''
        if not (
            req_path.endswith('/generate-borelog-pdf')
            or req_path.endswith('/generate-rfi-pdf')
            or req_path.startswith('/uploads')
            or req_path.startswith('/api/uploads')
        ):
            response.headers['X-Frame-Options'] = 'SAMEORIGIN'
        response.headers['X-XSS-Protection'] = '1; mode=block'
        response.headers['Referrer-Policy'] = 'strict-origin-when-cross-origin'
        return response

    # Global Authentication Middleware
    @app.before_request
    def authenticate_request():
        # Preflight CORS requests
        if request.method == 'OPTIONS':
            res = app.make_response(('', 204))
            return apply_cors_headers(res)

        # Exclude ONLY public health and login from authentication
        path = request.path.rstrip('/')
        if path == '/api/health' or path == '/api/auth/login':
            return None

        # Enforce authentication on /api and /uploads endpoints
        if not (request.path.startswith('/api') or request.path.startswith('/uploads')):
            return None

        auth_header = request.headers.get('Authorization')
        token = None
        if auth_header:
            parts = auth_header.strip().split()
            if len(parts) == 2 and parts[0].lower() == 'bearer':
                token = parts[1]

        if not token:
            res = jsonify({
                "success": False,
                "message": "Authentication token is required"
            })
            return apply_cors_headers(res), 401

        from .utils.auth import decode_token
        from .models.user import User

        payload = decode_token(token)
        if not payload or not payload.get('user_id'):
            res = jsonify({
                "success": False,
                "message": "Invalid or expired authentication token"
            })
            return apply_cors_headers(res), 401

        current_user = db.session.get(User, payload['user_id'])
        if not current_user or not current_user.is_active or current_user.deleted_at:
            res = jsonify({
                "success": False,
                "message": "User account is inactive, deleted, or not found"
            })
            return apply_cors_headers(res), 401

        token_tv = payload.get('tv', 1)
        user_tv = getattr(current_user, 'token_version', 1) or 1
        if token_tv != user_tv:
            res = jsonify({
                "success": False,
                "message": "Session has been revoked. Please sign in again."
            })
            return apply_cors_headers(res), 401

        g.current_user = current_user
        g.company_id = getattr(current_user, 'company_id', None)

    # Register Blueprints
    register_routes(app)

    @app.route('/', methods=['GET'])
    def welcome():
        return jsonify({
            "success": True,
            "status": "running",
            "message": "Welcome to GeoTrack Backend API",
            "health": "/api/health"
        }), 200

    @app.route('/api/uploads/<path:filename>', methods=['GET'])
    @app.route('/uploads/<path:filename>', methods=['GET'])
    def serve_uploaded_file(filename):
        from .utils.auth import get_user_role_codes, is_site_manager_only, get_assigned_project_ids
        from .models.company import Company
        from .models.photo import Photo, Document

        current_user = getattr(g, 'current_user', None)
        if not current_user:
            res = jsonify({"success": False, "message": "Authentication required"})
            return apply_cors_headers(res), 401

        role_codes = get_user_role_codes(current_user)
        is_super_admin = 'SUPER_ADMIN' in role_codes

        # Enforce active company check on file downloads too
        if not is_super_admin:
            company = getattr(current_user, 'company', None)
            if not current_user.company_id or not company or company.deleted_at is not None or (company.status or '').upper() != 'ACTIVE':
                res = jsonify({"success": False, "message": "Company account is inactive or suspended"})
                return apply_cors_headers(res), 403

        rel_path = (filename or '').replace('\\', '/').lstrip('/')
        if not rel_path or '\x00' in rel_path or '..' in rel_path.split('/'):
            res = jsonify({"success": False, "message": "Invalid file path"})
            return apply_cors_headers(res), 400

        upload_dir = os.path.realpath(get_upload_base_dir())
        candidate_path = os.path.realpath(os.path.join(upload_dir, *rel_path.split('/')))
        if not candidate_path.startswith(upload_dir + os.sep) or not os.path.isfile(candidate_path):
            res = jsonify({"success": False, "message": "File not found"})
            return apply_cors_headers(res), 404

        parts = rel_path.split('/')
        authorized = False

        # Fast-path: tenant-partitioned folder companies/<company_id>/<subfolder>/<file>
        if len(parts) >= 3 and parts[0] == 'companies':
            target_cid = parts[1]
            subfolder = parts[2]
            if subfolder == 'logos':
                authorized = is_super_admin or str(current_user.company_id or '') == target_cid
            elif not is_super_admin and str(current_user.company_id or '') == target_cid:
                if is_site_manager_only(current_user):
                    assigned_ids = set(get_assigned_project_ids(current_user))
                    photo = Photo.query.filter(
                        db.or_(Photo.file_url.ilike(f"%{rel_path}"), Photo.thumbnail_url.ilike(f"%{rel_path}"))
                    ).first()
                    doc = None if photo else Document.query.filter(Document.file_url.ilike(f"%{rel_path}")).first()
                    rec = photo or doc
                    authorized = bool(rec and rec.project_id in assigned_ids)
                else:
                    authorized = True
        else:
            # Legacy unpartitioned path: resolve owning DB record strictly
            comp_logo = Company.query.filter(Company.logo_url.ilike(f"%{rel_path}"), Company.deleted_at.is_(None)).first()
            if comp_logo:
                authorized = is_super_admin or str(current_user.company_id or '') == str(comp_logo.id)
            else:
                photo = Photo.query.filter(
                    db.or_(Photo.file_url.ilike(f"%{rel_path}"), Photo.thumbnail_url.ilike(f"%{rel_path}"))
                ).first()
                doc = None if photo else Document.query.filter(Document.file_url.ilike(f"%{rel_path}")).first()
                rec = photo or doc
                if rec and rec.project and not is_super_admin and str(rec.project.company_id) == str(current_user.company_id or ''):
                    if is_site_manager_only(current_user):
                        authorized = rec.project_id in set(get_assigned_project_ids(current_user))
                    else:
                        authorized = True

        if not authorized:
            res = jsonify({"success": False, "message": "Access forbidden: You do not have permission to access this file"})
            return apply_cors_headers(res), 403

        ext = os.path.splitext(filename)[1].lower()
        inline_safe = ext in ('.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.pdf')
        response = send_from_directory(upload_dir, rel_path, as_attachment=not inline_safe)
        response.headers['Cache-Control'] = 'private, max-age=3600'
        response.headers['X-Content-Type-Options'] = 'nosniff'
        response.headers['Content-Security-Policy'] = "sandbox; default-src 'none'"
        return apply_cors_headers(response)

    # Global Centralized Error Handlers
    @app.errorhandler(IntegrityError)
    def database_integrity_error(error):
        db.session.rollback()
        req_id = getattr(g, 'request_id', None)
        app.logger.warning(f"IntegrityError: {error.orig if hasattr(error, 'orig') else error}")
        res = jsonify({
            "success": False,
            "message": "Cannot perform operation: related records depend on this resource or unique constraint violated.",
            "request_id": req_id
        })
        return apply_cors_headers(res), 409

    @app.errorhandler(ProgrammingError)
    def database_programming_error(error):
        db.session.rollback()
        req_id = getattr(g, 'request_id', None)
        app.logger.error(f"Database schema error: {error}")
        res = jsonify({
            "success": False,
            "message": "Database schema is out of sync with application models. Please run `python run_migrations.py` and restart the server.",
            "request_id": req_id
        })
        return apply_cors_headers(res), 500

    @app.errorhandler(DataError)
    @app.errorhandler(StatementError)
    def database_data_error(error):
        db.session.rollback()
        req_id = getattr(g, 'request_id', None)
        app.logger.warning(f"Database data error: {error}")
        res = jsonify({
            "success": False,
            "message": "Invalid parameter, UUID syntax, or data type provided",
            "request_id": req_id
        })
        return apply_cors_headers(res), 400

    @app.errorhandler(413)
    def payload_too_large(error):
        res = jsonify({
            "success": False,
            "message": "Request payload exceeds the maximum allowed upload size."
        })
        return apply_cors_headers(res), 413

    @app.errorhandler(404)
    def not_found(error):
        res = jsonify({
            "success": False,
            "message": "Resource or endpoint not found"
        })
        return apply_cors_headers(res), 404

    @app.errorhandler(500)
    @app.errorhandler(Exception)
    def internal_error(error):
        db.session.rollback()
        req_id = getattr(g, 'request_id', None)
        app.logger.error(f"Internal unhandled error: {error}", exc_info=True)
        res = jsonify({
            "success": False,
            "message": "An internal server error occurred. Please contact the administrator with the request ID.",
            "request_id": req_id
        })
        return apply_cors_headers(res), 500

    return app
