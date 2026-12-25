import re
from flask import Blueprint, request, g
from ..extensions import db
from ..models.company import Company
from ..utils.auth import roles_required, get_current_company_id, get_user_role_codes
from ..utils.audit import log_audit
from ..utils.response import success_response, error_response
from ..utils.storage import save_base64_file, delete_stored_file

company_bp = Blueprint('company', __name__)
EMAIL_REGEX = re.compile(r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$')


@company_bp.route('/company/profile', methods=['GET'])
@roles_required('ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER')
def get_company_profile():
    """Return the authenticated tenant company's profile details."""
    company_id = get_current_company_id()
    if not company_id:
        return error_response("Company context required", 403)

    company = Company.query.filter_by(id=company_id, deleted_at=None).first()
    if not company:
        return error_response("Company profile not found", 404)

    current_user = getattr(g, 'current_user', None)
    roles = get_user_role_codes(current_user)
    include_stats = bool(roles & {'ADMIN', 'MANAGER'})

    payload = company.to_dict(include_stats=include_stats)
    logo = payload.get('logo_url') or ''
    if logo.startswith('/') and request and hasattr(request, 'host_url'):
        payload['logo_url'] = f"{request.host_url.rstrip('/')}{logo}"

    return success_response(payload)


@company_bp.route('/company/profile', methods=['PUT', 'PATCH'])
@roles_required('ADMIN')
def update_company_profile():
    """Allow Company Admin to update their own company's contact & branding details."""
    company_id = get_current_company_id()
    if not company_id:
        return error_response("Company context required", 403)

    company = Company.query.filter_by(id=company_id, deleted_at=None).first()
    if not company:
        return error_response("Company profile not found", 404)

    data = request.get_json() or {}
    old_values = {
        'name': company.name,
        'contact_person': company.contact_person,
        'email': company.email,
        'phone': company.phone,
        'address': company.address,
    }

    if 'name' in data:
        name = str(data.get('name') or '').strip()
        if len(name) < 2 or len(name) > 255:
            return error_response("Company name must be between 2 and 255 characters", 422)
        company.name = name

    if 'contact_person' in data:
        company.contact_person = str(data.get('contact_person') or '').strip()[:150] or None

    if 'email' in data:
        email = str(data.get('email') or '').strip().lower()
        if email and not EMAIL_REGEX.match(email):
            return error_response("Please provide a valid company email address", 422)
        company.email = email or None

    if 'phone' in data:
        company.phone = str(data.get('phone') or '').strip()[:30] or None

    if 'address' in data:
        company.address = str(data.get('address') or '').strip() or None

    if 'logo_url' in data:
        raw_logo = data.get('logo_url')
        old_logo = company.logo_url
        if not raw_logo:
            if old_logo:
                delete_stored_file(old_logo)
            company.logo_url = None
        else:
            try:
                saved_logo = save_base64_file(
                    raw_logo,
                    subfolder='logos',
                    original_name=data.get('logo_file_name') or 'company_logo.png',
                    company_id=company.id,
                )
                if old_logo and old_logo != saved_logo:
                    delete_stored_file(old_logo)
                company.logo_url = saved_logo
            except ValueError as ve:
                return error_response(str(ve), 422)

    db.session.commit()
    log_audit(
        action='UPDATE_COMPANY_PROFILE',
        entity_type='Company',
        entity_id=str(company.id),
        company_id=company.id,
        old_values=old_values,
        new_values={
            'name': company.name,
            'contact_person': company.contact_person,
            'email': company.email,
            'phone': company.phone,
            'address': company.address,
        },
    )

    payload = company.to_dict(include_stats=True)
    logo = payload.get('logo_url') or ''
    if logo.startswith('/') and request and hasattr(request, 'host_url'):
        payload['logo_url'] = f"{request.host_url.rstrip('/')}{logo}"

    return success_response(payload, message="Company profile updated successfully")
