from flask import Blueprint, request
from ..utils.response import success_response, error_response
from ..utils.storage import save_uploaded_file, sanitize_filename
from ..utils.auth import roles_required, get_current_company_id
from ..utils.limiter import rate_limit

upload_bp = Blueprint('upload', __name__)

@upload_bp.route('/upload', methods=['POST'])
@rate_limit(max_requests=30, window_seconds=60, key_prefix='file_upload')
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def upload_file():
    """
    Direct file upload endpoint for photos, documents, logos, and attachments.
    Accepts multipart/form-data with 'file' field and optional 'subfolder'.
    """
    company_id = get_current_company_id()
    if not company_id:
        return error_response("Company context required", 403)

    if 'file' not in request.files:
        return error_response("No file attached in 'file' form field", 400)

    file_obj = request.files['file']
    if not file_obj or file_obj.filename == '':
        return error_response("Selected file is empty", 400)

    subfolder = request.form.get('subfolder', 'photos').strip().lower()
    if subfolder not in ('photos', 'documents', 'logos', 'general'):
        subfolder = 'photos'

    success, result, saved_name = save_uploaded_file(file_obj, subfolder=subfolder, company_id=company_id)
    if not success:
        return error_response(result, 422)

    return success_response({
        'url': result,
        'file_name': saved_name,
        'original_name': sanitize_filename(file_obj.filename),
        'subfolder': subfolder
    }, message="File uploaded successfully", status_code=201)
