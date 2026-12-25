import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/layout/Layout';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { RoleRoute } from './components/auth/RoleRoute';
import { useApp } from './context/AppContext';
import { isSuperAdmin } from './utils/rbac';

const lazyPage = (importer, exportName) =>
  lazy(() => importer().then((mod) => ({ default: mod[exportName] || mod.default })));

// Company Workspace Pages (Route-split)
const LoginPage = lazyPage(() => import('./pages/Login'), 'LoginPage');
const DashboardPage = lazyPage(() => import('./pages/Dashboard'), 'DashboardPage');
const ProjectsPage = lazyPage(() => import('./pages/Projects'), 'ProjectsPage');
const ProjectDetailsPage = lazyPage(() => import('./pages/ProjectDetails'), 'ProjectDetailsPage');
const BoreholesPage = lazyPage(() => import('./pages/Boreholes'), 'BoreholesPage');
const BoreholeDetailsPage = lazyPage(() => import('./pages/BoreholeDetails'), 'BoreholeDetailsPage');
const FieldLogPage = lazyPage(() => import('./pages/FieldLog'), 'FieldLogPage');
const SamplesPage = lazyPage(() => import('./pages/Samples'), 'SamplesPage');
const PhotosPage = lazyPage(() => import('./pages/Photos'), 'PhotosPage');
const MapsPage = lazyPage(() => import('./pages/Maps'), 'MapsPage');
const ClientsPage = lazyPage(() => import('./pages/Clients'), 'ClientsPage');
const UsersPage = lazyPage(() => import('./pages/Users'), 'UsersPage');
const CompanyProfilePage = lazyPage(() => import('./pages/CompanyProfile'), 'CompanyProfilePage');

// Platform Super Admin Pages (Route-split)
const SuperAdminPage = lazyPage(() => import('./pages/SuperAdmin'), 'SuperAdminPage');
const SuperAdminCompaniesPage = lazyPage(() => import('./pages/SuperAdmin/Companies'), 'SuperAdminCompaniesPage');
const SuperAdminUsersPage = lazyPage(() => import('./pages/SuperAdmin/AdminUsers'), 'SuperAdminUsersPage');
const SuperAdminSubscriptionsPage = lazyPage(() => import('./pages/SuperAdmin/Subscriptions'), 'SuperAdminSubscriptionsPage');
const SuperAdminRolesPage = lazyPage(() => import('./pages/SuperAdmin/RolesPermissions'), 'SuperAdminRolesPage');
const SuperAdminSettingsPage = lazyPage(() => import('./pages/SuperAdmin/Settings'), 'SuperAdminSettingsPage');

const RouteFallback = () => (
  <div className="flex items-center justify-center min-h-[45vh] text-xs font-semibold text-slate-500">
    Loading view...
  </div>
);

const RootHomeRoute = () => {
  const { currentUser } = useApp();
  if (isSuperAdmin(currentUser)) {
    return <Navigate to="/super-admin" replace />;
  }
  return <DashboardPage />;
};

const FallbackRoute = () => {
  const { currentUser } = useApp();
  return <Navigate to={isSuperAdmin(currentUser) ? '/super-admin' : '/'} replace />;
};

const COMPANY_ALL_ROLES = ['ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER'];
const COMPANY_STAFF_ROLES = ['ADMIN', 'MANAGER', 'ENGINEER'];
const COMPANY_ADMIN_ROLES = ['ADMIN', 'MANAGER'];

export const App = () => {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
      {/* Standalone Authentication */}
      <Route path="/login" element={<LoginPage />} />

      {/* Main App Layout */}
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        {/* Role-aware Home */}
        <Route index element={<RootHomeRoute />} />

        {/* Platform Owner Super Admin Console (SUPER_ADMIN Only) */}
        <Route
          path="super-admin"
          element={
            <RoleRoute allowedRoles={['SUPER_ADMIN']}>
              <SuperAdminPage />
            </RoleRoute>
          }
        />
        <Route
          path="super-admin/companies"
          element={
            <RoleRoute allowedRoles={['SUPER_ADMIN']}>
              <SuperAdminCompaniesPage />
            </RoleRoute>
          }
        />
        <Route
          path="super-admin/users"
          element={
            <RoleRoute allowedRoles={['SUPER_ADMIN']}>
              <SuperAdminUsersPage />
            </RoleRoute>
          }
        />
        <Route
          path="super-admin/subscriptions"
          element={
            <RoleRoute allowedRoles={['SUPER_ADMIN']}>
              <SuperAdminSubscriptionsPage />
            </RoleRoute>
          }
        />
        <Route
          path="super-admin/roles"
          element={
            <RoleRoute allowedRoles={['SUPER_ADMIN']}>
              <SuperAdminRolesPage />
            </RoleRoute>
          }
        />
        <Route
          path="super-admin/settings"
          element={
            <RoleRoute allowedRoles={['SUPER_ADMIN']}>
              <SuperAdminSettingsPage />
            </RoleRoute>
          }
        />

        {/* Company Projects & Clients */}
        <Route
          path="projects"
          element={
            <RoleRoute allowedRoles={COMPANY_ALL_ROLES}>
              <ProjectsPage />
            </RoleRoute>
          }
        />
        <Route
          path="projects/:projectId"
          element={
            <RoleRoute allowedRoles={COMPANY_ALL_ROLES}>
              <ProjectDetailsPage />
            </RoleRoute>
          }
        />
        <Route
          path="clients"
          element={
            <RoleRoute allowedRoles={COMPANY_STAFF_ROLES}>
              <ClientsPage />
            </RoleRoute>
          }
        />

        {/* Company Drilling & Field Operations */}
        <Route
          path="boreholes"
          element={
            <RoleRoute allowedRoles={COMPANY_ALL_ROLES}>
              <BoreholesPage />
            </RoleRoute>
          }
        />
        <Route
          path="boreholes/:id"
          element={
            <RoleRoute allowedRoles={COMPANY_ALL_ROLES}>
              <BoreholeDetailsPage />
            </RoleRoute>
          }
        />
        <Route
          path="boreholes/:id/field-log"
          element={
            <RoleRoute allowedRoles={COMPANY_STAFF_ROLES}>
              <FieldLogPage />
            </RoleRoute>
          }
        />
        <Route
          path="field-log"
          element={
            <RoleRoute allowedRoles={COMPANY_STAFF_ROLES}>
              <FieldLogPage />
            </RoleRoute>
          }
        />

        {/* Company Samples */}
        <Route
          path="samples"
          element={
            <RoleRoute allowedRoles={COMPANY_STAFF_ROLES}>
              <SamplesPage />
            </RoleRoute>
          }
        />

        {/* Company Media, Documents & GIS */}
        <Route
          path="photos"
          element={
            <RoleRoute allowedRoles={COMPANY_STAFF_ROLES}>
              <PhotosPage />
            </RoleRoute>
          }
        />
        <Route
          path="maps"
          element={
            <RoleRoute allowedRoles={COMPANY_STAFF_ROLES}>
              <MapsPage />
            </RoleRoute>
          }
        />

        {/* Company User Management */}
        <Route
          path="users"
          element={
            <RoleRoute allowedRoles={COMPANY_ADMIN_ROLES}>
              <UsersPage />
            </RoleRoute>
          }
        />
        <Route
          path="company-profile"
          element={
            <RoleRoute allowedRoles={['ADMIN']}>
              <CompanyProfilePage />
            </RoleRoute>
          }
        />

        {/* Fallback */}
        <Route path="*" element={<FallbackRoute />} />
      </Route>
      </Routes>
    </Suspense>
  );
};

export default App;
