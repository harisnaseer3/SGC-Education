/**
 * Role-Based Access Control (RBAC) Middleware
 * Restricts access based on user roles
 */

/**
 * Check if user has required role(s)
 * @param {string|string[]} allowedRoles - Single role or array of roles
 */
const Role = require('../models/Role');
const { ROLE_PERMISSIONS, USER_ROLES } = require('../utils/constants');

/**
 * Check if user has required role(s)
 * @param {string|string[]} allowedRoles - Single role or array of roles
 */
const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.'
      });
    }

    const hasRole = allowedRoles.includes(req.user.role);

    if (!hasRole) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Insufficient permissions.'
      });
    }

    next();
  };
};

/**
 * Resolve effective permissions for a user:
 * - If per-user customPermissions are enabled on the User document, use those strictly.
 * - Otherwise, fall back to the Role document in DB (or static ROLE_PERMISSIONS).
 */
const resolveEffectivePermissions = async (user) => {
  if (user.useCustomPermissions && Array.isArray(user.customPermissions)) {
    return user.customPermissions;
  }
  const roleDoc = await Role.findOne({ name: user.role, isActive: true });
  return roleDoc ? roleDoc.permissions : (ROLE_PERMISSIONS[user.role] || []);
};

/**
 * Check if user has required permission(s)
 * @param {string|string[]} requiredPermissions - Single permission or array of permissions
 */
const hasPermission = (...requiredPermissions) => {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.'
      });
    }

    try {
      const userPermissions = await resolveEffectivePermissions(req.user);

      // Super Admin has all permissions ('*')
      if (userPermissions.includes('*')) {
        return next();
      }

      const hasAllPermissions = requiredPermissions.every(perm => userPermissions.includes(perm));

      if (!hasAllPermissions) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You do not have the required permissions for this action.'
        });
      }

      next();
    } catch (err) {
      console.error('RBAC Middleware Error:', err);
      // Fallback to static permissions on DB error to prevent lockout
      const userPermissions = (req.user.useCustomPermissions && Array.isArray(req.user.customPermissions))
        ? req.user.customPermissions
        : (ROLE_PERMISSIONS[req.user.role] || []);
      if (userPermissions.includes('*') || requiredPermissions.every(perm => userPermissions.includes(perm))) {
        return next();
      }
      
      res.status(500).json({
        success: false,
        message: 'Error verifying permissions.'
      });
    }
  };
};

/**
 * Check if user has at least one of the required permission(s)
 * @param {string|string[]} requiredPermissions - Array of permissions where at least one is required
 */
const hasAnyPermission = (...requiredPermissions) => {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.'
      });
    }

    try {
      const userPermissions = await resolveEffectivePermissions(req.user);

      // Super Admin has all permissions ('*')
      if (userPermissions.includes('*')) {
        return next();
      }

      const hasSomePermission = requiredPermissions.some(perm => userPermissions.includes(perm));

      if (!hasSomePermission) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You do not have the required permissions for this action.'
        });
      }

      next();
    } catch (err) {
      console.error('RBAC Middleware Error (hasAnyPermission):', err);
      // Fallback to static permissions on DB error to prevent lockout
      const userPermissions = (req.user.useCustomPermissions && Array.isArray(req.user.customPermissions))
        ? req.user.customPermissions
        : (ROLE_PERMISSIONS[req.user.role] || []);
      if (userPermissions.includes('*') || requiredPermissions.some(perm => userPermissions.includes(perm))) {
        return next();
      }
      
      res.status(500).json({
        success: false,
        message: 'Error verifying permissions.'
      });
    }
  };
};

/**
 * Granular permission check with optional legacy fallback ONLY when the user
 * does not have per-user customPermissions enabled (so custom-permission users
 * get strict page/action isolation while existing live roles never break).
 */
const hasGranularPermission = (requiredPermissions, legacyFallbackPermissions = []) => {
  const requiredList = Array.isArray(requiredPermissions) ? requiredPermissions : [requiredPermissions];
  const fallbackList = Array.isArray(legacyFallbackPermissions) ? legacyFallbackPermissions : [legacyFallbackPermissions];

  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.'
      });
    }

    try {
      const userPermissions = await resolveEffectivePermissions(req.user);

      if (userPermissions.includes('*')) {
        return next();
      }

      if (requiredList.some(perm => userPermissions.includes(perm))) {
        return next();
      }

      if (!req.user.useCustomPermissions && fallbackList.some(perm => userPermissions.includes(perm))) {
        return next();
      }

      return res.status(403).json({
        success: false,
        message: 'Access denied. You do not have the required permissions for this action.'
      });
    } catch (err) {
      console.error('RBAC Middleware Error (hasGranularPermission):', err);
      const userPermissions = (req.user.useCustomPermissions && Array.isArray(req.user.customPermissions))
        ? req.user.customPermissions
        : (ROLE_PERMISSIONS[req.user.role] || []);

      if (
        userPermissions.includes('*') ||
        requiredList.some(perm => userPermissions.includes(perm)) ||
        (!req.user.useCustomPermissions && fallbackList.some(perm => userPermissions.includes(perm)))
      ) {
        return next();
      }

      return res.status(500).json({
        success: false,
        message: 'Error verifying permissions.'
      });
    }
  };
};

/**
 * Check if user is super admin
 */
const isSuperAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(403).json({
      success: false,
      message: 'Access denied. Authentication required.'
    });
  }
  
  if (req.user.role !== USER_ROLES.SUPER_ADMIN) {
    return res.status(403).json({
      success: false,
      message: `Access denied. Super Admin access required. Your role: ${req.user.role}`
    });
  }
  next();
};

/**
 * Check if user is admin (institution admin or super admin)
 */
const isAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(403).json({
      success: false,
      message: 'Access denied. Authentication required.'
    });
  }
  
  if (![USER_ROLES.SUPER_ADMIN, USER_ROLES.ADMIN].includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: `Access denied. Admin access required. Your role: ${req.user.role}`
    });
  }
  next();
};

/**
 * Check if user belongs to the same institution
 * (Super admin can access all institutions)
 */
const checkInstitutionAccess = (req, res, next) => {
  const { institutionId } = req.params;

  // Super admin has access to all institutions
  if (req.user.role === USER_ROLES.SUPER_ADMIN) {
    return next();
  }

  // Organization admin and finance manager have access across institutions under their organization
  if (req.user.role === USER_ROLES.ORGANIZATION_ADMIN || req.user.role === USER_ROLES.FINANCE_MANAGER) {
    return next();
  }

  // Check if user's institution matches the requested institution
  if (req.user.institution && req.user.institution.toString() !== institutionId) {
    return res.status(403).json({
      success: false,
      message: 'Access denied. You can only access your own institution.'
    });
  }

  next();
};

/**
 * Check if user is the system developer
 */
const isDeveloper = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Access denied. Authentication required.'
    });
  }

  const userEmail = (req.user.email || '').trim().toLowerCase();

  if (userEmail === 'harisnaseer3@gmail.com') {
    return next();
  }

  return res.status(403).json({
    success: false,
    message: 'Access denied. Developer privileges required.'
  });
};

module.exports = {
  authorize,
  hasPermission,
  hasAnyPermission,
  hasGranularPermission,
  isSuperAdmin,
  isAdmin,
  checkInstitutionAccess,
  isDeveloper
};
