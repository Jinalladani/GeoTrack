import uuid

def safe_uuid(val):
    """
    Safely validate and convert a string or value to a UUID object.
    Returns uuid.UUID if valid, None otherwise.
    Prevents PostgreSQL DataError (invalid input syntax for type uuid).
    """
    if not val:
        return None
    if isinstance(val, uuid.UUID):
        return val
    try:
        val_str = str(val).strip()
        if not val_str or val_str.lower() in ('none', 'null', 'undefined', 'temp'):
            return None
        return uuid.UUID(val_str)
    except (ValueError, TypeError, AttributeError):
        return None

def safe_get(model, id_val):
    """
    Safely fetch a SQLAlchemy model instance by ID.
    Returns None if id_val is not a valid UUID instead of raising DataError.
    """
    parsed_id = safe_uuid(id_val)
    if not parsed_id:
        return None
    try:
        return model.query.get(parsed_id)
    except Exception:
        return None
