# GeoTrack Enterprise API Specification (Phase 3)

Base URL: `http://localhost:5000/api`

---

## 1. System Health
### `GET /api/health`
Returns connection status to the real PostgreSQL database.

**Response (200 OK):**
```json
{
  "status": "ok",
  "database": "connected",
  "system": "GeoTrack Enterprise Backend"
}
```

---

## 2. Authentication & Roles
### `POST /api/auth/login`
Authenticates a user and returns a signed JWT token.

**Request:**
```json
{
  "email": "admin@geotrack.com",
  "password": "Password@123"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Logged in successfully",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsIn...",
    "user": {
      "id": "22222222-2222-2222-2222-222222222001",
      "full_name": "Shyam Marsonia",
      "email": "admin@geotrack.com",
      "roles": ["ADMIN"],
      "role": "ADMIN",
      "role_name": "Super Administrator"
    }
  }
}
```

---

## 3. Projects API
### `GET /api/projects`
Supports query parameters: `?page=1&limit=10&search=&status=&client_id=&location=`

**Response (200 OK):**
```json
{
  "success": true,
  "data": [
    {
      "id": "33333333-3333-3333-3333-333333333001",
      "project_code": "GOMA-HSR-2026",
      "project_name": "Ahmedabad - Rajkot High Speed Rail",
      "status": "ONGOING",
      "location": "Gujarat",
      "target_boreholes": 365,
      "completed_boreholes": 0,
      "progress_percent": 0.0
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 1,
    "pages": 1
  }
}
```

### `POST /api/projects`
Creates a new project.

**Request:**
```json
{
  "project_code": "METRO-PH1-2026",
  "project_name": "Ahmedabad Metro Phase 2 Corridor",
  "client_id": "optional-uuid",
  "status": "ONGOING",
  "location": "Ahmedabad, Gujarat",
  "start_date": "2026-10-01",
  "end_date": "2027-03-31",
  "target_boreholes": 180,
  "description": "Geotechnical investigation package"
}
```

### `GET /api/projects/:id`
Returns project details, client, manager, and aggregated progress.

### `PUT /api/projects/:id`
Updates project fields.

### `DELETE /api/projects/:id`
Performs a soft delete (`deleted_at = NOW()`).

---

## 4. Boreholes API
### `GET /api/boreholes`
Query parameters: `?project_id=&status=&search=&page=1&limit=50`

### `POST /api/boreholes`
**Request:**
```json
{
  "project_id": "uuid",
  "borehole_no": "BH-003",
  "chainage_text": "0+450",
  "chainage_value": 450,
  "latitude": 23.02215,
  "longitude": 72.53612,
  "rl": 42.9,
  "location_type": "Ground",
  "planned_depth": 25.0,
  "status": "NOT_STARTED"
}
```

---

## 5. Daily Drilling Updates (DDR)
### `GET /api/drilling-entries`
Lists daily drilling entries with pagination and date range filters.

### `POST /api/drilling-entries`
Backend calculates `drilled_length = ending_depth - starting_depth`, updates borehole progress, and creates audit log.

**Request:**
```json
{
  "project_id": "uuid",
  "borehole_id": "uuid",
  "entry_date": "2026-10-08",
  "start_time": "08:00",
  "end_time": "18:00",
  "starting_depth": 9.0,
  "ending_depth": 12.0,
  "drilling_method": "Rotary Mud Circulation",
  "casing_depth": 6.0,
  "water_level": 4.5,
  "remarks": "Encountered stiff clay to basalt transition",
  "status": "SUBMITTED"
}
```

---

## 6. Central Laboratory
### `GET /api/laboratory/dashboard`
Returns live sample and testing counts (`received`, `pending`, `testing`, `review`, `completed`).

### `GET /api/sample-tests`
Lists assigned and completed lab tests.

### `POST /api/sample-tests`
Assigns a test from the test catalog to a sample.

### `PUT /api/sample-tests/:id/status`
Updates status (`PENDING` &rarr; `ASSIGNED` &rarr; `TESTING` &rarr; `COMPLETED`).

---

## 7. Dashboard Metrics
### `GET /api/dashboard`
Optional: `?project_id=uuid`

Returns PostgreSQL aggregated summary for projects, boreholes, meterage, samples, and tests.

---

## 8. Clients Management API
### `GET /api/clients`
Query parameters: `?search=&status=active|inactive|all&include_projects=true|false`
Returns list of registered client organizations with associated projects summary.

### `GET /api/clients/:id`
Returns full profile of a single client, including detailed linked projects.

### `POST /api/clients`
Creates a new client organization.
**Request:**
```json
{
  "code": "NHSRCL",
  "name": "National High Speed Rail Corporation Limited",
  "contact_person": "Er. Devang Dave",
  "email": "client@nhsrcl.in",
  "phone": "+91 79 2320 0011",
  "address": "2nd Floor, Asia House, KG Marg, New Delhi 110001",
  "is_active": true
}
```

### `PUT /api/clients/:id`
Updates client profile fields (`name`, `code`, `contact_person`, `email`, `phone`, `address`, `is_active`).

### `POST /api/clients/:id/toggle-status` (or `PATCH`)
Quickly toggles the client's `is_active` status.

### `DELETE /api/clients/:id`
Deletes the client organization (requires 0 active projects or prompts deactivation).

---

## 9. Users & Role Access API
### `GET /api/users`
Query parameters: `?search=&role=&status=active|inactive|all`
Returns all users with assigned roles, contact details, project scope, and last login.

### `GET /api/roles`
Returns all available system roles (`ADMIN`, `MANAGER`, `ENGINEER`).

### `GET /api/users/:id`
Returns single user details with role definitions and project allocations.

### `POST /api/users`
Creates a new user and grants role-based access.
**Request:**
```json
{
  "full_name": "Bhavesh Shah",
  "email": "bhavesh.shah@geotrack.com",
  "phone": "+91 98254 56789",
  "role": "ENGINEER",
  "password": "Password@123",
  "projectAccess": "Ahmedabad – Rajkot HSR",
  "status": "Active"
}
```

### `PUT /api/users/:id`
Updates user details, password, role assignment, project access scope, or status.

### `POST /api/users/:id/toggle-status` (or `PATCH`)
Quickly toggles the user account active/inactive state.

### `DELETE /api/users/:id`
Deletes user account and associated role/project mappings.
