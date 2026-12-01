const Role = require('../models/Role');
const { ROLE_PERMISSIONS, USER_ROLES } = require('./constants');

/**
 * Seeds default roles from constants into the database if they don't exist
 */
const seedRoles = async () => {
  try {
    console.log('🌱 Checking for default roles to seed...');
    
    for (const [roleName, permissions] of Object.entries(ROLE_PERMISSIONS)) {
      // Logic: If role doesn't exist, create it. If it exists and is a system role, update its permissions?
      // Actually, let's only create if it doesn't exist to avoid overwriting manual changes 
      // unless we want system roles to be strictly tied to codebase.
      // For this transition, we create them as isSystemRole: true.
      
      const existingRole = await Role.findOne({ name: roleName });
      
      if (!existingRole) {
        console.log(`+ Creating system role: ${roleName}`);
        let description = `Built-in system role for ${roleName}`;
        if (roleName === 'organization_admin') {
          description = 'Organization admin with access to all campuses under the organization';
        } else if (roleName === 'admission_officer') {
          description = 'Admission officer with campus admission management access';
        } else if (roleName === 'parent') {
          description = 'Parent / Guardian with self-service access to linked children';
        } else if (roleName === 'student') {
          description = 'Student with self-service portal access';
        }

        await Role.create({
          name: roleName,
          permissions: permissions,
          isSystemRole: true,
          description
        });
      } else if (
        roleName === 'student' &&
        existingRole.isSystemRole &&
        existingRole.permissions.includes('fee:view') &&
        !existingRole.permissions.some((p) => p.startsWith('portal:'))
      ) {
        // One-time safe migration from legacy student permissions to Student/Parent Portal permissions
        existingRole.permissions = permissions;
        existingRole.description = 'Student with self-service portal access';
        await existingRole.save();
      }
    }
    
    console.log('✅ Role seeding completed.');
  } catch (err) {
    console.error('❌ Role seeding failed:', err.message);
  }
};

module.exports = seedRoles;
