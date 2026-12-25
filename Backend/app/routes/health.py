from flask import Blueprint, jsonify
from sqlalchemy import text
from ..extensions import db

health_bp = Blueprint('health', __name__)

@health_bp.route('/health', methods=['GET'])
def health_check():
    db_status = "disconnected"
    try:
        db.session.execute(text('SELECT 1'))
        db_status = "connected"
        return jsonify({
            "status": "ok",
            "database": db_status,
            "system": "GeoTrack Enterprise Backend"
        }), 200
    except Exception as e:
        return jsonify({
            "status": "degraded",
            "database": db_status,
            "error": str(e)
        }), 500
