"""
Automated end-to-end verification suite for:
1. Super Admin vs Company Admin RBAC separation (@roles_required)
2. Company creation & management via Super Admin APIs
3. Strict cross-company tenant data isolation
4. Role-based endpoint restrictions across ADMIN, MANAGER, ENGINEER, SITE_MANAGER
"""

import uuid
from app import create_app
from app.extensions import db
from app.models.company import Company
from app.models.user import User, UserRole
from app.utils.limiter import limiter


def login_as(client, email, password):
    resp = client.post('/api/auth/login', json={'email': email, 'password': password})
    data = resp.get_json() or {}
    assert resp.status_code == 200 and data.get('success'), f"Login failed for {email}: {resp.status_code} {data}"
    return data['data']['token'], data['data']['user']


def auth_headers(token):
    return {'Authorization': f'Bearer {token}'}


def run_tests():
    app = create_app()
    client = app.test_client()

    print("[1/5] Authenticating all roles...")
    sa_token, sa_user = login_as(client, 'superadmin@geotrack.com', 'SuperAdmin@123')
    c1_token, c1_user = login_as(client, 'admin@geotrack.com', 'Admin@123')
    c2_token, c2_user = login_as(client, 'admin@horizongeo.com', 'Horizon@123')
    eng_token, _ = login_as(client, 'engineer@geotrack.com', 'Engineer@123')
    sm_token, _ = login_as(client, 'sitemanager@geotrack.com', 'SiteManager@123')

    assert sa_user.get('company_id') is None, "SUPER_ADMIN must have company_id=None"
    assert c1_user.get('company_id') and c2_user.get('company_id'), "Company admins must belong to companies"
    assert c1_user['company_id'] != c2_user['company_id'], "Demo companies must be distinct"
    print("   -> All 5 logins & tenant assignments verified.")

    print("[2/5] Testing Super Admin isolation & SaaS endpoints...")
    # Super Admin CAN access Super Admin endpoints
    for endpoint in (
        '/api/superadmin/overview',
        '/api/superadmin/companies',
        '/api/superadmin/users',
        '/api/superadmin/roles',
        '/api/superadmin/settings',
        '/api/superadmin/audit-logs',
    ):
        r = client.get(endpoint, headers=auth_headers(sa_token))
        assert r.status_code == 200, f"Super Admin blocked from {endpoint}: {r.status_code} {r.get_json()}"

    # Overview must NOT leak sample/lab detail records
    ov = client.get('/api/superadmin/overview', headers=auth_headers(sa_token)).get_json()['data']
    assert 'samples' not in ov and 'lab_tests' not in ov, "Overview must not expose sample/lab records"

    # Super Admin MUST BE BLOCKED (403) from company operational endpoints
    for op_endpoint in (
        '/api/projects',
        '/api/clients',
        '/api/boreholes',
        '/api/samples',
        '/api/users',
    ):
        r = client.get(op_endpoint, headers=auth_headers(sa_token))
        assert r.status_code == 403, f"Super Admin should get 403 on {op_endpoint}, got {r.status_code}"

    # Removed modules must return 404
    for removed_ep in ('/api/drilling-entries', '/api/laboratory/dashboard', '/api/sample-tests', '/api/test-catalog'):
        assert client.get(removed_ep, headers=auth_headers(c1_token)).status_code == 404, f"Expected 404 for removed {removed_ep}"
    print("   -> Super Admin SaaS endpoints OK & operational endpoints blocked (403).")

    print("[3/5] Testing Company Admin, Engineer & Site Manager RBAC...")
    # Company Admin blocked from Super Admin APIs
    for sa_ep in ('/api/superadmin/overview', '/api/superadmin/companies', '/api/superadmin/users', '/api/superadmin/settings'):
        r = client.get(sa_ep, headers=auth_headers(c1_token))
        assert r.status_code == 403, f"Company Admin should get 403 on {sa_ep}, got {r.status_code}"

    # Admin user list NEVER includes Super Admin or Company 2 users
    c1_users = client.get('/api/users', headers=auth_headers(c1_token))
    assert c1_users.status_code == 200
    emails_c1 = {u['email'] for u in c1_users.get_json()['data']}
    assert 'superadmin@geotrack.com' not in emails_c1, "SUPER_ADMIN leaked into /api/users"
    assert 'admin@horizongeo.com' not in emails_c1, "Company 2 user leaked into Company 1 /api/users"

    # Admin cannot fetch Super Admin or Company 2 user by ID
    assert client.get(f"/api/users/{sa_user['id']}", headers=auth_headers(c1_token)).status_code == 404
    assert client.get(f"/api/users/{c2_user['id']}", headers=auth_headers(c1_token)).status_code == 403

    # Engineer allowed on projects/samples, blocked on /users & /superadmin
    assert client.get('/api/projects', headers=auth_headers(eng_token)).status_code == 200
    assert client.get('/api/samples', headers=auth_headers(eng_token)).status_code == 200
    assert client.get('/api/users', headers=auth_headers(eng_token)).status_code == 403
    assert client.get('/api/superadmin/overview', headers=auth_headers(eng_token)).status_code == 403

    # Site Manager allowed on projects/boreholes, blocked on clients/users/superadmin
    assert client.get('/api/projects', headers=auth_headers(sm_token)).status_code == 200
    assert client.get('/api/boreholes', headers=auth_headers(sm_token)).status_code == 200
    assert client.get('/api/clients', headers=auth_headers(sm_token)).status_code == 403
    assert client.get('/api/users', headers=auth_headers(sm_token)).status_code == 403
    assert client.get('/api/superadmin/overview', headers=auth_headers(sm_token)).status_code == 403
    print("   -> All role guards & Admin user isolation verified.")

    print("[4/5] Testing Company Profile, Uploads Isolation, Cross-Relation Guards & Suspension...")
    tag = uuid.uuid4().hex[:6].upper()
    temp_co_code = f"AUTO-{tag}"
    temp_admin_email = f"autoadmin_{tag.lower()}@example.com"
    temp_proj_id = None
    temp_co_id = None
    temp_bh_id = None
    temp_photo_id = None
    uploaded_url = None

    try:
        # Company Profile API permissions & PDF agency branding
        cp_res = client.get('/api/company/profile', headers=auth_headers(c1_token))
        assert cp_res.status_code == 200, f"Company 1 admin failed GET /company/profile: {cp_res.status_code}"
        c1_company_name = cp_res.get_json()['data']['name']
        assert client.get('/api/company/profile', headers=auth_headers(sa_token)).status_code == 403
        assert client.put('/api/company/profile', headers=auth_headers(eng_token), json={'name': 'Hijack'}).status_code == 403

        create_co_res = client.post(
            '/api/superadmin/companies',
            headers=auth_headers(sa_token),
            json={
                'name': f'AutoTest Geotech {tag}',
                'code': temp_co_code,
                'contact_person': 'Auto Tester',
                'email': f'contact_{tag.lower()}@example.com',
                'admin_name': 'Auto Company Admin',
                'admin_email': temp_admin_email,
                'admin_password': 'AutoPass@123',
            },
        )
        assert create_co_res.status_code == 201, f"Create company failed: {create_co_res.get_json()}"
        temp_co_id = create_co_res.get_json()['data']['id']

        # Company 1 creates a project; Company 2 must NOT see it or fetch it
        proj_res = client.post(
            '/api/projects',
            headers=auth_headers(c1_token),
            json={'project_code': f'ISO-{tag}', 'project_name': f'Isolation Project {tag}'},
        )
        assert proj_res.status_code == 201, f"Create project failed: {proj_res.get_json()}"
        temp_proj_id = proj_res.get_json()['data']['id']

        c2_list = client.get('/api/projects', headers=auth_headers(c2_token)).get_json()['data']
        assert all(p['id'] != temp_proj_id for p in c2_list), "Company 2 saw Company 1 project in list!"
        assert client.get(f'/api/projects/{temp_proj_id}', headers=auth_headers(c2_token)).status_code == 403

        # Create borehole in Company 1 project -> verify PDF agency branding + cross-relation rejection + upload isolation
        bh_res = client.post(
            '/api/boreholes',
            headers=auth_headers(c1_token),
            json={'project_id': temp_proj_id, 'borehole_no': f'BH-{tag}', 'planned_depth': 20},
        )
        assert bh_res.status_code == 201, f"Create borehole failed: {bh_res.get_json()}"
        temp_bh_id = bh_res.get_json()['data']['id']

        pdf_data_res = client.get(f'/api/boreholes/{temp_bh_id}/pdf-data', headers=auth_headers(c1_token))
        assert pdf_data_res.status_code == 200
        assert pdf_data_res.get_json()['data']['investigation_agency'] == c1_company_name

        # Company 2 cannot attach drilling/sample to Company 1 borehole or cross-link project/borehole
        c2_proj_res = client.get('/api/projects', headers=auth_headers(c2_token)).get_json()['data']
        if c2_proj_res:
            assert client.post(
                '/api/samples',
                headers=auth_headers(c2_token),
                json={'project_id': c2_proj_res[0]['id'], 'borehole_id': temp_bh_id, 'sample_type': 'SPT'},
            ).status_code in (403, 422)

        # Upload 1x1 valid PNG to Company 1 photos and verify strict tenant isolation on /api/uploads/...
        tiny_png_b64 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
        ph_res = client.post(
            '/api/photos',
            headers=auth_headers(c1_token),
            json={'project_id': temp_proj_id, 'borehole_id': temp_bh_id, 'file_name': 'iso_test.png', 'file_url': tiny_png_b64},
        )
        assert ph_res.status_code == 201, f"Create photo failed: {ph_res.get_json()}"
        temp_photo_id = ph_res.get_json()['data']['id']
        uploaded_url = ph_res.get_json()['data']['file_url']
        rel_upload_path = '/api/uploads/' + uploaded_url.split('/api/uploads/', 1)[-1]
        assert f"/companies/{c1_user['company_id']}/photos/" in rel_upload_path, f"Expected tenant-isolated upload path, got {rel_upload_path}"
        assert client.get(rel_upload_path).status_code == 401
        assert client.get(rel_upload_path, headers=auth_headers(c1_token)).status_code == 200
        assert client.get(rel_upload_path, headers=auth_headers(c2_token)).status_code == 403
        assert client.get(rel_upload_path, headers=auth_headers(sa_token)).status_code == 403

        # Suspend temp company -> active token revoked & fresh login blocked with 403
        limiter._records.clear()
        temp_token, _ = login_as(client, temp_admin_email, 'AutoPass@123')
        assert client.get('/api/projects', headers=auth_headers(temp_token)).status_code == 200

        susp_res = client.put(
            f'/api/superadmin/companies/{temp_co_id}/status',
            headers=auth_headers(sa_token),
            json={'status': 'SUSPENDED'},
        )
        assert susp_res.status_code == 200
        assert client.get('/api/projects', headers=auth_headers(temp_token)).status_code in (401, 403)

        limiter._records.clear()
        blocked_login = client.post('/api/auth/login', json={'email': temp_admin_email, 'password': 'AutoPass@123'})
        assert blocked_login.status_code == 403, f"Suspended company user should get 403, got {blocked_login.status_code}"
        print("   -> Company profile, upload isolation, cross-relation guards, and suspension enforcement verified.")
    finally:
        print("[5/5] Cleaning up temporary test records...")
        if uploaded_url:
            from app.utils.storage import delete_stored_file
            delete_stored_file(uploaded_url)
        with app.app_context():
            from app.models.project import Project
            from app.models.borehole import Borehole
            from app.models.photo import Photo
            if temp_photo_id:
                ph = db.session.get(Photo, temp_photo_id)
                if ph:
                    db.session.delete(ph)
            if temp_bh_id:
                bh = db.session.get(Borehole, temp_bh_id)
                if bh:
                    db.session.delete(bh)
            if temp_proj_id:
                p = db.session.get(Project, temp_proj_id)
                if p:
                    db.session.delete(p)
            if temp_co_id:
                for u in User.query.filter_by(company_id=temp_co_id).all():
                    UserRole.query.filter_by(user_id=u.id).delete()
                    db.session.delete(u)
                c = db.session.get(Company, temp_co_id)
                if c:
                    db.session.delete(c)
            db.session.commit()

    print("\nALL SAAS SEPARATION & ISOLATION TESTS PASSED!")


if __name__ == '__main__':
    run_tests()
