import os
import logging
from logging.handlers import RotatingFileHandler
import uuid
from flask import request, g, has_request_context

class RequestIDFilter(logging.Filter):
    """
    Log filter that adds the current request ID and client IP to log records.
    """
    def filter(self, record):
        if has_request_context():
            record.request_id = getattr(g, 'request_id', 'no-req-id')
            record.client_ip = request.headers.get('X-Forwarded-For', request.remote_addr or 'unknown')
        else:
            record.request_id = 'system'
            record.client_ip = 'internal'
        return True

def setup_logging(app):
    """
    Configure rotating file logging and console logging with structured formatting.
    Creates:
      - Backend/logs/geotrack_app.log (INFO and above)
      - Backend/logs/geotrack_error.log (ERROR and above)
    """
    log_format = logging.Formatter(
        '[%(asctime)s] [%(levelname)s] [%(request_id)s] [%(client_ip)s] %(name)s: %(message)s',
        datefmt='%Y-%m-%d %H:%M:%S'
    )

    req_filter = RequestIDFilter()

    # 3. Stream Handler for terminal/console output (always enabled, including serverless)
    console_handler = logging.StreamHandler()
    console_handler.setLevel(logging.INFO)
    console_handler.setFormatter(log_format)
    console_handler.addFilter(req_filter)

    # Configure root and Flask app logger
    app.logger.setLevel(logging.INFO)
    app.logger.addHandler(console_handler)

    # Skip local rotating file logs on read-only serverless filesystems (e.g. Vercel)
    is_serverless = bool(os.getenv('VERCEL') or os.getenv('AWS_LAMBDA_FUNCTION_NAME'))
    if not is_serverless:
        backend_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        log_dir = os.path.join(backend_dir, 'logs')
        try:
            os.makedirs(log_dir, exist_ok=True)
            app_log_path = os.path.join(log_dir, 'geotrack_app.log')
            error_log_path = os.path.join(log_dir, 'geotrack_error.log')

            # 1. Rotating File Handler for general application logs (10MB per file, 5 backups)
            app_file_handler = RotatingFileHandler(
                app_log_path,
                maxBytes=10 * 1024 * 1024,
                backupCount=5,
                encoding='utf-8'
            )
            app_file_handler.setLevel(logging.INFO)
            app_file_handler.setFormatter(log_format)
            app_file_handler.addFilter(req_filter)

            # 2. Rotating File Handler strictly for Errors & Exceptions
            error_file_handler = RotatingFileHandler(
                error_log_path,
                maxBytes=10 * 1024 * 1024,
                backupCount=5,
                encoding='utf-8'
            )
            error_file_handler.setLevel(logging.ERROR)
            error_file_handler.setFormatter(log_format)
            error_file_handler.addFilter(req_filter)

            app.logger.addHandler(app_file_handler)
            app.logger.addHandler(error_file_handler)
        except OSError as e:
            app.logger.warning(f"File logging disabled (filesystem not writable): {e}")

    # Optional Sentry initialization if SENTRY_DSN is set in .env
    sentry_dsn = os.getenv('SENTRY_DSN')
    if sentry_dsn:
        try:
            import sentry_sdk
            from sentry_sdk.integrations.flask import FlaskIntegration
            sentry_sdk.init(
                dsn=sentry_dsn,
                integrations=[FlaskIntegration()],
                traces_sample_rate=1.0,
                environment=os.getenv('FLASK_ENV', 'production')
            )
            app.logger.info("Sentry monitoring initialized successfully")
        except ImportError:
            app.logger.warning("SENTRY_DSN provided but 'sentry-sdk' is not installed in environment")

    # Middleware to attach unique Request ID to each request
    @app.before_request
    def attach_request_id():
        req_id = request.headers.get('X-Request-ID') or uuid.uuid4().hex[:12]
        g.request_id = req_id

    @app.after_request
    def append_request_id_header(response):
        if hasattr(g, 'request_id'):
            response.headers['X-Request-ID'] = g.request_id
        return response

    app.logger.info("Centralized logging system initialized")
