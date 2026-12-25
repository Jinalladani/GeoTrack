import os
import secrets
from dotenv import load_dotenv

# Load .env file
load_dotenv()

# Secure SECRET_KEY resolution: Avoid hardcoded defaults
_env_secret = os.getenv('SECRET_KEY')
_is_production = os.getenv('FLASK_ENV', 'development').lower() == 'production'

if not _env_secret or _env_secret.strip() in ('geotrack-secret-key-default-2026', 'geotrack-super-secret-key-change-in-production-2026'):
    if _is_production:
        raise RuntimeError("FATAL: SECRET_KEY environment variable must be set to a strong, unique secret key in production!")
    # In development, generate an ephemeral cryptographically secure 256-bit key
    _resolved_secret = secrets.token_hex(32)
else:
    _resolved_secret = _env_secret.strip()

class Config:
    SECRET_KEY = _resolved_secret
    
    # PostgreSQL Database URL
    SQLALCHEMY_DATABASE_URI = os.getenv(
        'DATABASE_URL', 
        'postgresql://postgres:password@localhost:5432/geotrack_db'
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {
        'pool_size': 15,
        'max_overflow': 25,
        'pool_timeout': 30,
        'pool_recycle': 1800,
        'pool_pre_ping': True
    }
    
    # CORS Configuration
    _cors_env = os.getenv(
        'CORS_ALLOWED_ORIGINS',
        'http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173,http://127.0.0.1:3000'
    )
    CORS_ALLOWED_ORIGINS = [origin.strip().rstrip('/') for origin in _cors_env.split(',') if origin.strip()]
    FRONTEND_URL = os.getenv('FRONTEND_URL', 'http://localhost:5173')
    
    # Request / Upload Size Limit (default 25 MB)
    MAX_CONTENT_LENGTH = int(os.getenv('MAX_CONTENT_LENGTH_BYTES', str(25 * 1024 * 1024)))

    # JWT Configuration
    JWT_EXPIRATION_HOURS = int(os.getenv('JWT_EXPIRATION_HOURS', '24'))

    # Configurable Organization / Report Branding Defaults
    DEFAULT_COMPANY_NAME = os.getenv('DEFAULT_COMPANY_NAME', 'GeoTrack Engineering Platform')
    DEFAULT_CLIENT_NAME = os.getenv('DEFAULT_CLIENT_NAME', 'Client Organization')
    DEFAULT_LOI_NO = os.getenv('DEFAULT_LOI_NO', '')
    DEFAULT_LOGGED_BY = os.getenv('DEFAULT_LOGGED_BY', '')
    DEFAULT_CHECKED_BY = os.getenv('DEFAULT_CHECKED_BY', '')
