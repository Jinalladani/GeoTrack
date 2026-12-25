import os
import re
import uuid
import base64
import mimetypes
from typing import Optional, Tuple

# Base directory for storing uploads (use /tmp/uploads on Vercel read-only filesystem)
CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
APP_DIR = os.path.dirname(CURRENT_DIR)
BACKEND_ROOT = os.path.dirname(APP_DIR)
UPLOAD_BASE_DIR = os.getenv('UPLOAD_DIR') or (
    '/tmp/uploads' if os.getenv('VERCEL') else os.path.join(BACKEND_ROOT, 'uploads')
)

ALLOWED_EXTENSIONS = {
    'photos': {'.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp'},
    'logos': {'.jpg', '.jpeg', '.png', '.webp', '.gif'},
    'documents': {'.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.txt', '.zip'},
    'general': {'.jpg', '.jpeg', '.png', '.webp', '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.txt', '.zip'}
}

MIME_TO_EXT = {
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'image/bmp': '.bmp',
    'application/pdf': '.pdf',
    'application/msword': '.doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
    'application/vnd.ms-excel': '.xls',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
    'text/csv': '.csv',
    'text/plain': '.txt',
}

MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024  # 25 MB max limit

def get_upload_base_dir() -> str:
    """Return the absolute path to the base upload directory."""
    return UPLOAD_BASE_DIR

def sanitize_filename(name: str) -> str:
    """Remove path traversal characters and unsafe characters from filename."""
    if not name:
        return 'file'
    # Remove directory separators
    clean = os.path.basename(name)
    clean = re.sub(r'[^a-zA-Z0-9_\-\.]', '_', clean)
    return clean[:80]


def _resolve_company_folder(company_id=None) -> Optional[str]:
    """Resolve and sanitize tenant company_id segment for isolated file partitioning."""
    cid = company_id
    if not cid:
        try:
            from flask import g, has_request_context
            if has_request_context():
                cid = getattr(g, 'company_id', None)
                if not cid and getattr(g, 'current_user', None):
                    cid = getattr(g.current_user, 'company_id', None)
        except Exception:
            cid = None
    if not cid:
        return None
    cleaned = re.sub(r'[^a-zA-Z0-9_-]', '', str(cid).strip())
    return cleaned or None


class StorageBackend:
    """
    Abstract storage interface supporting Local Disk and Cloud Storage (AWS S3 / Cloudflare R2).
    """
    def save(self, content_bytes: bytes, filename: str, subfolder: str = 'photos', mime_type: Optional[str] = None, company_id: Optional[str] = None) -> str:
        raise NotImplementedError

    def delete(self, file_url: str) -> bool:
        raise NotImplementedError

class LocalStorageBackend(StorageBackend):
    def __init__(self, base_dir: str = UPLOAD_BASE_DIR):
        self.base_dir = base_dir

    def save(self, content_bytes: bytes, filename: str, subfolder: str = 'photos', mime_type: Optional[str] = None, company_id: Optional[str] = None) -> str:
        cid = _resolve_company_folder(company_id)
        if cid:
            rel_dir = os.path.join('companies', cid, subfolder)
            url_prefix = f"/api/uploads/companies/{cid}/{subfolder}/{filename}"
        else:
            rel_dir = subfolder
            url_prefix = f"/api/uploads/{subfolder}/{filename}"

        target_dir = os.path.join(self.base_dir, rel_dir)
        os.makedirs(target_dir, exist_ok=True)

        target_path = os.path.join(target_dir, filename)
        with open(target_path, 'wb') as f:
            f.write(content_bytes)

        return url_prefix

    def delete(self, file_url: str) -> bool:
        if not file_url or not isinstance(file_url, str):
            return False
        # Expected format: /api/uploads/<rel_path> or http(s)://.../api/uploads/<rel_path>
        clean_url = file_url.split('/api/uploads/', 1)[-1] if '/api/uploads/' in file_url else file_url.split('/uploads/', 1)[-1]
        clean_url = clean_url.lstrip('/').replace('\\', '/')
        if not clean_url or '..' in clean_url.split('/'):
            return False
        base_real = os.path.realpath(self.base_dir)
        local_path = os.path.realpath(os.path.join(base_real, *clean_url.split('/')))
        if not local_path.startswith(base_real + os.sep):
            return False
        try:
            if os.path.exists(local_path) and os.path.isfile(local_path):
                os.remove(local_path)
                return True
        except Exception as e:
            print(f"Error removing file {local_path}: {e}")
        return False

class S3StorageBackend(StorageBackend):
    """
    S3 / Cloudflare R2 storage implementation (used when AWS/R2 env vars are present).
    """
    def __init__(self):
        import boto3
        from botocore.config import Config
        self.bucket = os.getenv('S3_BUCKET_NAME')
        self.endpoint_url = os.getenv('S3_ENDPOINT_URL')
        self.public_domain = os.getenv('S3_PUBLIC_DOMAIN')
        
        self.client = boto3.client(
            's3',
            endpoint_url=self.endpoint_url,
            aws_access_key_id=os.getenv('AWS_ACCESS_KEY_ID'),
            aws_secret_access_key=os.getenv('AWS_SECRET_ACCESS_KEY'),
            region_name=os.getenv('AWS_REGION', 'auto'),
            config=Config(signature_version='s3v4')
        )

    def save(self, content_bytes: bytes, filename: str, subfolder: str = 'photos', mime_type: Optional[str] = None, company_id: Optional[str] = None) -> str:
        cid = _resolve_company_folder(company_id)
        key = f"geotrack/companies/{cid}/{subfolder}/{filename}" if cid else f"geotrack/{subfolder}/{filename}"
        extra_args = {}
        if mime_type:
            extra_args['ContentType'] = mime_type
        
        self.client.put_object(
            Bucket=self.bucket,
            Key=key,
            Body=content_bytes,
            **extra_args
        )
        if self.public_domain:
            return f"https://{self.public_domain}/{key}"
        return f"https://{self.bucket}.s3.amazonaws.com/{key}"

    def delete(self, file_url: str) -> bool:
        try:
            key = file_url.split('.com/')[-1].lstrip('/')
            self.client.delete_object(Bucket=self.bucket, Key=key)
            return True
        except Exception:
            return False

# Initialize the active storage provider based on environment
def get_storage_backend() -> StorageBackend:
    backend_type = os.getenv('STORAGE_BACKEND', 'local').lower()
    if backend_type in ('s3', 'r2') and os.getenv('S3_BUCKET_NAME'):
        try:
            return S3StorageBackend()
        except Exception as e:
            print(f"Warning: Failed to initialize S3 storage backend: {e}. Falling back to Local Disk.")
    return LocalStorageBackend()

_storage_instance = get_storage_backend()

def validate_magic_bytes(file_bytes: bytes, ext: str) -> bool:
    """Verifies that the initial bytes match known safe file signatures."""
    if not file_bytes or len(file_bytes) < 4:
        return False
    if ext in ('.jpg', '.jpeg'):
        return file_bytes.startswith(b'\xff\xd8\xff')
    if ext == '.png':
        return file_bytes.startswith(b'\x89PNG\r\n\x1a\n')
    if ext == '.gif':
        return file_bytes.startswith(b'GIF87a') or file_bytes.startswith(b'GIF89a')
    if ext == '.webp':
        return len(file_bytes) > 12 and file_bytes.startswith(b'RIFF') and file_bytes[8:12] == b'WEBP'
    if ext == '.pdf':
        return file_bytes.startswith(b'%PDF-')
    if ext in ('.docx', '.xlsx', '.zip'):
        return file_bytes.startswith(b'PK\x03\x04')
    return True

def save_uploaded_file(file_obj, subfolder: str = 'photos', company_id: Optional[str] = None) -> Tuple[bool, str, Optional[str]]:
    """
    Saves a Flask FileStorage object from a multipart/form-data upload.
    Returns (success, result_url_or_error_message, filename).
    """
    if not file_obj or not getattr(file_obj, 'filename', None):
        return False, "No file provided", None

    orig_name = sanitize_filename(file_obj.filename)
    name_root, ext = os.path.splitext(orig_name)
    ext = ext.lower()

    allowed = ALLOWED_EXTENSIONS.get(subfolder, ALLOWED_EXTENSIONS['general'])
    if ext not in allowed:
        return False, f"File type '{ext}' is not permitted in {subfolder}. Allowed: {', '.join(sorted(allowed))}", None

    file_bytes = file_obj.read()
    if len(file_bytes) > MAX_FILE_SIZE_BYTES:
        return False, f"File size exceeds maximum allowed limit of {MAX_FILE_SIZE_BYTES // (1024*1024)}MB", None

    if not validate_magic_bytes(file_bytes, ext):
        return False, f"File content does not match the expected signature for '{ext}'", None

    file_id = uuid.uuid4().hex[:12]
    saved_filename = f"{file_id}_{name_root}{ext}"
    mime = file_obj.mimetype or mimetypes.guess_type(orig_name)[0] or 'application/octet-stream'

    try:
        url = _storage_instance.save(file_bytes, saved_filename, subfolder=subfolder, mime_type=mime, company_id=company_id)
        return True, url, saved_filename
    except Exception as e:
        return False, f"Failed to persist file: {str(e)}", None

def save_base64_file(data_val, subfolder: str = 'photos', original_name: Optional[str] = None, company_id: Optional[str] = None) -> str:
    """
    Decodes a Base64 string or data URI, validates extension, size, and magic bytes,
    persists it to disk/storage, and returns the relative URL.
    """
    if not data_val or not isinstance(data_val, str):
        return data_val

    data_str = data_val.strip()
    if not data_str or data_str == '#':
        return data_str

    # If it is already a served URL or web link, do not touch it
    if data_str.startswith(('http://', 'https://', '/api/uploads/', '/uploads/')):
        return data_str

    # Check for data URI: e.g. "data:image/jpeg;base64,/9j/4AAQSk..."
    data_uri_match = re.match(r'^data:([^;]+);base64,(.+)$', data_str, re.DOTALL)

    mime_type = None
    b64_content = None

    if data_uri_match:
        mime_type = data_uri_match.group(1).lower().strip()
        b64_content = data_uri_match.group(2)
    elif len(data_str) > 200 and not data_str.startswith(('/', '.')) and re.match(r'^[A-Za-z0-9+/=\r\n]+$', data_str):
        b64_content = data_str

    if not b64_content:
        raise ValueError("Unsupported or unsafe file payload")

    # Determine file extension safely
    ext = ''
    if mime_type and mime_type in MIME_TO_EXT:
        ext = MIME_TO_EXT[mime_type]
    elif original_name and '.' in original_name:
        ext = os.path.splitext(original_name)[1].lower()
    else:
        ext = '.jpg' if subfolder == 'photos' else ''

    allowed = ALLOWED_EXTENSIONS.get(subfolder, ALLOWED_EXTENSIONS['general'])
    if ext not in allowed:
        raise ValueError(f"File type '{ext or mime_type}' is not permitted in {subfolder}")

    try:
        binary_data = base64.b64decode(b64_content, validate=True)
    except Exception as e:
        raise ValueError(f"Invalid base64 file content: {e}")

    if len(binary_data) > MAX_FILE_SIZE_BYTES:
        raise ValueError(f"File size exceeds maximum allowed limit of {MAX_FILE_SIZE_BYTES // (1024*1024)}MB")

    if not validate_magic_bytes(binary_data, ext):
        raise ValueError(f"File content does not match the expected signature for '{ext}'")

    clean_base = sanitize_filename(os.path.splitext(original_name or 'file')[0])
    file_id = uuid.uuid4().hex[:12]
    filename = f"{file_id}_{clean_base}{ext}"

    return _storage_instance.save(binary_data, filename, subfolder=subfolder, mime_type=mime_type, company_id=company_id)

def delete_stored_file(file_url: str) -> bool:
    """
    Safely delete a stored physical file when a database record is removed.
    """
    return _storage_instance.delete(file_url)


def resolve_stored_file_path(file_url: Optional[str]) -> str:
    """Resolve an internal /api/uploads/... or /uploads/... URL to a verified local file path."""
    if not file_url or not isinstance(file_url, str):
        return ""
    cleaned = file_url.strip()
    rel_path = ""
    for prefix in ("/api/uploads/", "/uploads/"):
        if cleaned.startswith(prefix):
            rel_path = cleaned[len(prefix):]
            break
    if not rel_path:
        return ""
    rel_path = rel_path.replace("\\", "/").lstrip("/")
    if not rel_path or "\x00" in rel_path or ".." in rel_path.split("/"):
        return ""
    upload_dir = os.path.realpath(get_upload_base_dir())
    candidate = os.path.realpath(os.path.join(upload_dir, *rel_path.split("/")))
    if candidate.startswith(upload_dir + os.sep) and os.path.isfile(candidate):
        return candidate
    return ""
