from .health import health_bp
from .auth import auth_bp
from .projects import projects_bp
from .clients import clients_bp
from .boreholes import boreholes_bp
from .samples import samples_bp
from .dashboard import dashboard_bp
from .maps import maps_bp
from .photos import photos_bp, documents_bp
from .users import users_bp, notifications_bp
from .stratifications import stratifications_bp
from .upload import upload_bp
from .admin import admin_bp
from .company import company_bp

def register_routes(app):
    api_prefix = '/api'
    app.register_blueprint(health_bp, url_prefix=api_prefix)
    app.register_blueprint(auth_bp, url_prefix=api_prefix)
    app.register_blueprint(upload_bp, url_prefix=api_prefix)
    app.register_blueprint(projects_bp, url_prefix=api_prefix)
    app.register_blueprint(clients_bp, url_prefix=api_prefix)
    app.register_blueprint(boreholes_bp, url_prefix=api_prefix)
    app.register_blueprint(samples_bp, url_prefix=api_prefix)
    app.register_blueprint(dashboard_bp, url_prefix=api_prefix)
    app.register_blueprint(maps_bp, url_prefix=api_prefix)
    app.register_blueprint(photos_bp, url_prefix=api_prefix)
    app.register_blueprint(documents_bp, url_prefix=api_prefix)
    app.register_blueprint(users_bp, url_prefix=api_prefix)
    app.register_blueprint(notifications_bp, url_prefix=api_prefix)
    app.register_blueprint(stratifications_bp, url_prefix=api_prefix)
    app.register_blueprint(admin_bp, url_prefix=api_prefix)
    app.register_blueprint(company_bp, url_prefix=api_prefix)
