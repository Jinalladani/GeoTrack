from flask import request, g
from ..extensions import db
from ..models.notification import AuditLog
from .db import safe_uuid

def log_audit(action, entity_type, entity_id=None, user_id=None, project_id=None, company_id=None, old_values=None, new_values=None):
    try:
        ip_address = request.remote_addr if request else None
        user_agent = request.headers.get('User-Agent') if request else None
        current_user = getattr(g, 'current_user', None)
        if user_id is None and current_user and getattr(current_user, 'id', None):
            user_id = current_user.id
        if company_id is None and current_user and getattr(current_user, 'company_id', None):
            company_id = current_user.company_id

        audit = AuditLog(
            company_id=safe_uuid(company_id),
            user_id=safe_uuid(user_id),
            project_id=safe_uuid(project_id),
            entity_type=entity_type,
            entity_id=safe_uuid(entity_id),
            action=action,
            old_values=old_values,
            new_values=new_values,
            ip_address=ip_address,
            user_agent=user_agent
        )
        db.session.add(audit)
        db.session.commit()
    except Exception as e:
        db.session.rollback()
        print(f"Audit log error: {e}")
