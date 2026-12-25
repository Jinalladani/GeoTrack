/**
 * Role-Based Access Control (RBAC) Utilities for GeoTrack
 */

const ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN: 'ADMIN',
  MANAGER: 'MANAGER',
  ENGINEER: 'ENGINEER',
  SITE_MANAGER: 'SITE_MANAGER'
};

/**
 * Extract normalized uppercase role codes array from user object
 */
const getUserRoles = (user) => {
  if (!user) return [];
  const roles = [];
  if (Array.isArray(user.roles)) {
    user.roles.forEach((r) => {
      const code = typeof r === 'string' ? r : r.code || r.name;
      if (code) roles.push(code.toUpperCase().replace(/\s+/g, '_'));
    });
  }
  if (user.role) {
    const code = typeof user.role === 'string' ? user.role : user.role.code || user.role.name;
    if (code) roles.push(code.toUpperCase().replace(/\s+/g, '_'));
  }
  return [...new Set(roles)];
};

/**
 * Check if user has at least one of the allowed roles
 */
export const hasRole = (user, allowedRoles = []) => {
  if (!user) return false;
  const userRoles = getUserRoles(user);
  if (userRoles.length === 0 || !allowedRoles || allowedRoles.length === 0) return false;

  const targetRoles = allowedRoles.map((r) => r.toUpperCase().replace(/\s+/g, '_'));
  return targetRoles.some((r) => userRoles.includes(r));
};

export const isSuperAdmin = (user) => getUserRoles(user).includes(ROLES.SUPER_ADMIN);
export const isCompanyAdmin = (user) => getUserRoles(user).includes(ROLES.ADMIN);
export const isCompanyUser = (user) => {
  const roles = getUserRoles(user);
  return roles.some((r) => [ROLES.ADMIN, ROLES.MANAGER, ROLES.ENGINEER, ROLES.SITE_MANAGER].includes(r));
};
export const isManager = (user) => hasRole(user, [ROLES.ADMIN, ROLES.MANAGER]);
const isEngineer = (user) => hasRole(user, [ROLES.ADMIN, ROLES.MANAGER, ROLES.ENGINEER]);
export const isSiteManagerOnly = (user) => {
  if (!user) return false;
  const userRoles = getUserRoles(user);
  return userRoles.includes(ROLES.SITE_MANAGER) &&
    !userRoles.some((r) => [ROLES.ADMIN, ROLES.SUPER_ADMIN, ROLES.MANAGER, ROLES.ENGINEER].includes(r));
};

// Specific Permission Checks
export const canDeleteProject = (user) => isManager(user);
export const canManageProject = (user) => isEngineer(user);
export const canDeleteUser = (user) => isManager(user);
export const canManageUsers = (user) => isManager(user);
export const canViewUsers = (user) => isManager(user);
export const canDeleteBorehole = (user) => isEngineer(user);
