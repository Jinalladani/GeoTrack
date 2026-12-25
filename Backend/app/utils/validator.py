import re
from functools import wraps
from typing import Dict, Any, List, Optional, Tuple
from flask import request
from .response import error_response

EMAIL_REGEX = re.compile(r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$')

class Field:
    """
    Field definition for validating JSON payload attributes.
    """
    def __init__(
        self,
        field_type: type,
        required: bool = False,
        nullable: bool = True,
        min_length: Optional[int] = None,
        max_length: Optional[int] = None,
        min_value: Optional[float] = None,
        max_value: Optional[float] = None,
        choices: Optional[List[Any]] = None,
        regex: Optional[re.Pattern] = None,
        description: str = ""
    ):
        self.field_type = field_type
        self.required = required
        self.nullable = nullable
        self.min_length = min_length
        self.max_length = max_length
        self.min_value = min_value
        self.max_value = max_value
        self.choices = choices
        self.regex = regex
        self.description = description

    def validate(self, value: Any, field_name: str) -> Optional[str]:
        if value is None:
            if self.required:
                return f"Field '{field_name}' is required"
            if not self.nullable:
                return f"Field '{field_name}' cannot be null"
            return None

        # String type
        if self.field_type is str:
            if not isinstance(value, str):
                return f"Field '{field_name}' must be a string"
            val_str = value.strip()
            if self.required and not val_str:
                return f"Field '{field_name}' cannot be blank"
            if self.min_length is not None and len(val_str) < self.min_length:
                return f"Field '{field_name}' must be at least {self.min_length} characters"
            if self.max_length is not None and len(val_str) > self.max_length:
                return f"Field '{field_name}' cannot exceed {self.max_length} characters"
            if self.choices and val_str not in self.choices:
                return f"Field '{field_name}' must be one of: {', '.join(map(str, self.choices))}"
            if self.regex and not self.regex.match(val_str):
                return f"Field '{field_name}' has an invalid format"

        # Number types
        elif self.field_type in (int, float):
            try:
                num = float(value)
                if self.field_type is int and not float(value).is_integer():
                    return f"Field '{field_name}' must be an integer"
                if self.min_value is not None and num < self.min_value:
                    return f"Field '{field_name}' must be at least {self.min_value}"
                if self.max_value is not None and num > self.max_value:
                    return f"Field '{field_name}' cannot exceed {self.max_value}"
            except (ValueError, TypeError):
                return f"Field '{field_name}' must be a valid number"

        # Boolean
        elif self.field_type is bool:
            if not isinstance(value, bool):
                return f"Field '{field_name}' must be a boolean (true/false)"

        # List
        elif self.field_type is list:
            if not isinstance(value, list):
                return f"Field '{field_name}' must be an array"

        # Dict
        elif self.field_type is dict:
            if not isinstance(value, dict):
                return f"Field '{field_name}' must be an object"

        return None

class Schema:
    """
    Base Schema class containing field definitions and validation logic.
    """
    fields: Dict[str, Field] = {}

    @classmethod
    def validate(cls, data: Dict[str, Any]) -> Tuple[bool, dict]:
        if not isinstance(data, dict):
            return False, {"_schema": "Request body must be a valid JSON object"}

        errors = {}
        for name, field in cls.fields.items():
            val = data.get(name)
            err = field.validate(val, name)
            if err:
                errors[name] = err

        return len(errors) == 0, errors

# --- PREDEFINED SCHEMAS ---

class LoginSchema(Schema):
    fields = {
        'email': Field(str, required=True, regex=EMAIL_REGEX, max_length=150),
        'password': Field(str, required=True, min_length=1, max_length=128)
    }

class UserCreateSchema(Schema):
    fields = {
        'full_name': Field(str, required=True, min_length=2, max_length=150),
        'email': Field(str, required=True, regex=EMAIL_REGEX, max_length=150),
        'password': Field(str, required=True, min_length=8, max_length=128),
        'phone': Field(str, required=False, max_length=50),
        'role': Field(str, required=False, max_length=50),
        'is_active': Field(bool, required=False)
    }

class ProjectCreateSchema(Schema):
    fields = {
        'project_name': Field(str, required=True, min_length=1),
        'project_code': Field(str, required=False),
        'client_id': Field(str, required=False),
        'loi_no': Field(str, required=False),
        'stretch': Field(str, required=False),
        'location': Field(str, required=False),
        'description': Field(str, required=False),
        'status': Field(str, required=False, choices=['NOT_STARTED', 'ONGOING', 'ON_HOLD', 'COMPLETED', 'CANCELLED']),
        'target_boreholes': Field(int, required=False, min_value=0),
        'start_date': Field(str, required=False),
        'end_date': Field(str, required=False)
    }

class UserUpdateSchema(Schema):
    fields = {
        'full_name': Field(str, required=False, min_length=2, max_length=150),
        'email': Field(str, required=False, regex=EMAIL_REGEX, max_length=150),
        'password': Field(str, required=False, min_length=8, max_length=128),
        'phone': Field(str, required=False, max_length=50),
        'role': Field(str, required=False, max_length=50),
        'is_active': Field(bool, required=False)
    }

class ClientSchema(Schema):
    fields = {
        'name': Field(str, required=True, min_length=2, max_length=255),
        'code': Field(str, required=False, max_length=50),
        'contact_person': Field(str, required=False, max_length=150),
        'email': Field(str, required=False, max_length=255),
        'phone': Field(str, required=False, max_length=30),
        'address': Field(str, required=False),
        'is_active': Field(bool, required=False)
    }

def validate_schema(schema_cls):
    """
    Route decorator that extracts JSON request payload and validates against given schema_cls.
    Returns HTTP 422 with detailed field-level error messages if invalid.
    """
    def decorator(f):
        @wraps(f)
        def wrapper(*args, **kwargs):
            # Skip validation for non-JSON or GET requests
            if request.method in ('POST', 'PUT', 'PATCH'):
                data = request.get_json(force=True, silent=True)
                if data is None:
                    # If content-type is json but payload empty, treat as {}
                    data = {}

                # Allow aliases (e.g. name -> full_name)
                if 'name' in data and 'full_name' not in data:
                    data['full_name'] = data['name']

                is_valid, errors = schema_cls.validate(data)
                if not is_valid:
                    return error_response(
                        "Validation error in request payload",
                        status_code=422,
                        errors=errors
                    )
            return f(*args, **kwargs)
        return wrapper
    return decorator
