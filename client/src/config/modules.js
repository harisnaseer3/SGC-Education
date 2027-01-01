import {
  ContactMail,
  PersonAdd,
  AccountCircle,
  EventAvailable,
  Payment,
  Assessment,
  Notifications,
  Report,
  MenuBook,
  People,
  LocalLibrary,
  Inventory,
  AccountBalance,
  SupervisorAccount,
  Settings,
  DirectionsBus,
  Event,
  Brush,
  School,
  Business,
  Hotel,
  Description,
  CloudDownload,
  Security, // Add Security icon
  History, // Add History icon
} from '@mui/icons-material';
import { PERMISSIONS, ROLE_PERMISSIONS, USER_ROLES } from '../utils/constants';

/**
 * Application Modules Configuration
 * Defines all available modules with their routes, icons, and colors
 */
export const modules = [
  {
    name: 'Student / Parent Portal',
    icon: AccountCircle,
    color: '#0ea5e9',
    route: '/portal',
    permission: PERMISSIONS.PORTAL.VIEW,
  },
  { name: 'Inquiry', icon: ContactMail, color: '#667eea', route: null },
  { 
    name: 'Admissions', 
    icon: PersonAdd, 
    color: '#f093fb', 
    route: '/admissions',
    permission: PERMISSIONS.ADMISSIONS.VIEW,
    children: [
      { name: 'Admissions List', route: '/admissions', permission: PERMISSIONS.ADMISSIONS.VIEW },
      { name: 'New Admission', route: '/admissions/new', permission: PERMISSIONS.ADMISSIONS.CREATE },
      { name: 'Admissions Register', route: '/admissions/register', permission: PERMISSIONS.ADMISSIONS.VIEW },
      { name: 'Import Students', route: '/admissions/students/import', permission: PERMISSIONS.ADMISSIONS.CREATE },
      { name: 'Reports', route: '/admissions/reports', permission: PERMISSIONS.REPORTS.VIEW },
      { name: 'Admissions Analytics', route: '/admissions/analytics', permission: PERMISSIONS.REPORTS.VIEW },
      { name: 'Search (All)', route: '/admissions/students/search-all', permission: PERMISSIONS.ADMISSIONS.VIEW },
    ]
  },
  { 
    name: 'Academic Setup', 
    icon: MenuBook, 
    color: '#764ba2', 
    route: '/classes', 
    anyPermissions: [
      PERMISSIONS.ACADEMIC.VIEW,
      PERMISSIONS.ACADEMIC.MANAGE,
      PERMISSIONS.SUBJECTS.VIEW,
      PERMISSIONS.TEACHER_ALLOCATION.VIEW,
      PERMISSIONS.TIMETABLE.VIEW,
    ],
    children: [
      { name: 'Classes', route: '/classes', permission: PERMISSIONS.ACADEMIC.MANAGE },
      { name: 'Sections', route: '/sections', permission: PERMISSIONS.ACADEMIC.MANAGE },
      { name: 'Groups', route: '/groups', permission: PERMISSIONS.ACADEMIC.MANAGE },
      { name: 'Subjects', route: '/subjects', permission: PERMISSIONS.SUBJECTS.VIEW, fallbackPermissions: [PERMISSIONS.ACADEMIC.MANAGE] },
      { name: 'Teacher Allocation', route: '/teacher-allocation', permission: PERMISSIONS.TEACHER_ALLOCATION.VIEW, fallbackPermissions: [PERMISSIONS.ACADEMIC.MANAGE] },
      { name: 'Timetable', route: '/timetable', permission: PERMISSIONS.TIMETABLE.VIEW, fallbackPermissions: [PERMISSIONS.ACADEMIC.MANAGE] },
    ]
  },
  {
    name: 'Attendance',
    icon: EventAvailable,
    color: '#4facfe',
    route: '/attendance',
    anyPermissions: [
      PERMISSIONS.ATTENDANCE.VIEW,
      PERMISSIONS.ATTENDANCE.MARK,
      PERMISSIONS.ATTENDANCE.REGISTER,
      PERMISSIONS.ATTENDANCE.OVERVIEW,
    ],
    fallbackPermissions: [PERMISSIONS.ACADEMIC.MANAGE]
  },
  { 
    name: 'Fee Management', 
    icon: Payment, 
    color: '#43e97b', 
    route: '/fee-management',
    anyPermissions: [
      PERMISSIONS.FEES.PAGE_FEE_HEADS,
      PERMISSIONS.FEES.PAGE_FEE_STRUCTURE,
      PERMISSIONS.FEES.PAGE_ASSIGN_FEE_STRUCTURE,
      PERMISSIONS.FEES.PAGE_VOUCHER_GENERATION,
      PERMISSIONS.FEES.PAGE_PRINT_VOUCHER,
      PERMISSIONS.FEES.PAGE_FEE_DEPOSIT,
      PERMISSIONS.FEES.PAGE_RECEIPT,
      PERMISSIONS.FEES.PAGE_SUSPENSE,
      PERMISSIONS.FEES.PAGE_REPORTS,
      PERMISSIONS.FEES.VIEW,
      PERMISSIONS.FEES.MANAGE,
      PERMISSIONS.FEES.REPORT,
    ],
    children: [
      { name: 'Fee Heads', route: '/fee-management?tab=fee-heads', anyPermissions: [PERMISSIONS.FEES.PAGE_FEE_HEADS, PERMISSIONS.FEES.MANAGE] },
      { name: 'Fee Structure', route: '/fee-management?tab=fee-structure', anyPermissions: [PERMISSIONS.FEES.PAGE_FEE_STRUCTURE, PERMISSIONS.FEES.MANAGE] },
      { name: 'Assign Fee', route: '/fee-management?tab=assign-fee-structure', anyPermissions: [PERMISSIONS.FEES.PAGE_ASSIGN_FEE_STRUCTURE, PERMISSIONS.FEES.MANAGE] },
      { name: 'Voucher Generation', route: '/fee-management?tab=voucher-generation', anyPermissions: [PERMISSIONS.FEES.PAGE_VOUCHER_GENERATION, PERMISSIONS.FEES.MANAGE] },
      { name: 'Print Voucher', route: '/fee-management?tab=print-voucher', anyPermissions: [PERMISSIONS.FEES.PAGE_PRINT_VOUCHER, PERMISSIONS.FEES.VIEW] },
      { name: 'Fee Deposit', route: '/fee-management?tab=fee-deposit', anyPermissions: [PERMISSIONS.FEES.PAGE_FEE_DEPOSIT, PERMISSIONS.FEES.MANAGE] },
      { name: 'Receipts', route: '/fee-management?tab=receipt', anyPermissions: [PERMISSIONS.FEES.PAGE_RECEIPT, PERMISSIONS.FEES.VIEW] },
      { name: 'Suspense', route: '/fee-management?tab=suspense', anyPermissions: [PERMISSIONS.FEES.PAGE_SUSPENSE, PERMISSIONS.FEES.VIEW] },
      { name: 'Reports', route: '/fee-management?tab=reports', anyPermissions: [PERMISSIONS.FEES.PAGE_REPORTS, PERMISSIONS.FEES.REPORT] },
    ]
  },
  {
    name: 'Examinations',
    icon: Assessment,
    color: '#e11d48',
    route: '/examinations',
    anyPermissions: [
      PERMISSIONS.EXAMINATIONS.VIEW_EXAMS,
      PERMISSIONS.EXAMINATIONS.MANAGE_EXAMS,
      PERMISSIONS.EXAMINATIONS.ENTER_MARKS,
      PERMISSIONS.EXAMINATIONS.VIEW_REPORT_CARDS,
      PERMISSIONS.EXAMINATIONS.MANAGE_GRADES,
      PERMISSIONS.EXAMINATIONS.PROMOTE_STUDENTS,
    ],
    fallbackPermissions: [PERMISSIONS.ACADEMIC.MANAGE],
    children: [
      {
        name: 'Exams & Grading',
        route: '/examinations',
        anyPermissions: [PERMISSIONS.EXAMINATIONS.VIEW_EXAMS, PERMISSIONS.EXAMINATIONS.MANAGE_EXAMS, PERMISSIONS.EXAMINATIONS.MANAGE_GRADES],
        fallbackPermissions: [PERMISSIONS.ACADEMIC.MANAGE]
      },
      {
        name: 'Bulk Marks Entry',
        route: '/examinations/marks-entry',
        permission: PERMISSIONS.EXAMINATIONS.ENTER_MARKS,
        fallbackPermissions: [PERMISSIONS.ACADEMIC.MANAGE]
      },
      {
        name: 'Report Cards & Gazette',
        route: '/examinations/report-cards',
        permission: PERMISSIONS.EXAMINATIONS.VIEW_REPORT_CARDS,
        fallbackPermissions: [PERMISSIONS.ACADEMIC.MANAGE]
      },
      {
        name: 'Student Promotion',
        route: '/student-promotion',
        permission: PERMISSIONS.EXAMINATIONS.PROMOTE_STUDENTS,
        fallbackPermissions: [PERMISSIONS.ACADEMIC.MANAGE]
      },
    ]
  },
  { name: 'Complaints', icon: Report, color: '#ee5a6f', route: null },
  
  { name: 'HR Management', icon: People, color: '#667eea', route: null },
  { name: 'Library', icon: LocalLibrary, color: '#f093fb', route: null },
  { name: 'Assets Management', icon: Inventory, color: '#4facfe', route: null },
  { name: 'Finance Management', icon: AccountBalance, color: '#43e97b', route: null },
  { 
    name: 'User & Privilege', 
    icon: SupervisorAccount, 
    color: '#feca57', 
    route: '/users',
    permission: PERMISSIONS.USERS.VIEW,
    children: [
      { name: 'User List', route: '/users', permission: PERMISSIONS.USERS.VIEW },
      { name: 'Create User', route: '/users/new', permission: PERMISSIONS.USERS.CREATE },
      { name: 'Role Management', route: '/roles', icon: Security, permission: PERMISSIONS.SYSTEM.MANAGE, superAdminOnly: true },
      { name: 'Activity Logs', route: '/activity-logs', icon: History, permission: PERMISSIONS.SYSTEM.MANAGE, superAdminOnly: true },
    ]
  },
  { name: 'Transport', icon: DirectionsBus, color: '#ee5a6f', route: null },
  { name: 'Event', icon: Event, color: '#764ba2', route: '/calendar', permission: PERMISSIONS.ACADEMIC.VIEW },
  { name: 'Institute Branding', icon: Brush, color: '#667eea', route: null },
  { name: 'Student Consultancy', icon: School, color: '#f093fb', route: null },
  { name: 'Franchise Management', icon: Business, color: '#4facfe', route: null },
  { name: 'Hostel Management', icon: Hotel, color: '#43e97b', route: null },
  { name: 'Organization Management', icon: Business, color: '#f093fb', route: '/organizations', permission: PERMISSIONS.SYSTEM.MANAGE, superAdminOnly: true },
  { name: 'Campus Management', icon: Business, color: '#667eea', route: '/institutions', permission: PERMISSIONS.INSTITUTIONS.VIEW, superAdminOnly: true },
  { name: 'Bank Accounts', icon: AccountBalance, color: '#10b981', route: '/bank-accounts', permission: PERMISSIONS.SYSTEM.MANAGE, superAdminOnly: true },
  { name: 'Backup', icon: CloudDownload, color: '#667eea', route: '/backup-management', permission: PERMISSIONS.SYSTEM.MANAGE, superAdminOnly: true },
];

/**
 * Get modules with routes (available modules)
 */
export const getAvailableModules = () => {
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const userRole = user.role || '';
  const userPermissions = user.permissions || ROLE_PERMISSIONS[userRole] || [];
  const isCustomUser = Boolean(user.useCustomPermissions);

  const hasPermission = (permission, fallbackPermissions = []) => {
    if (!permission) return true;
    if (userPermissions.includes('*')) return true;
    if (userPermissions.includes(permission)) return true;
    if (!isCustomUser && Array.isArray(fallbackPermissions)) {
      return fallbackPermissions.some(p => userPermissions.includes(p));
    }
    return false;
  };

  const hasAny = (perms = [], fallbackPermissions = []) => {
    if (userPermissions.includes('*')) return true;
    if (perms.some(p => userPermissions.includes(p))) return true;
    if (!isCustomUser && Array.isArray(fallbackPermissions)) {
      return fallbackPermissions.some(p => userPermissions.includes(p));
    }
    return false;
  };

  return modules
    .map(m => (m.children ? { ...m, children: [...m.children] } : { ...m }))
    .filter(module => {
      if (module.route === null) return false;
      if (module.superAdminOnly && userRole !== USER_ROLES.SUPER_ADMIN) return false;
      
      // Check module level permission
      if (module.anyPermissions) {
        if (!hasAny(module.anyPermissions, module.fallbackPermissions)) return false;
      } else if (!hasPermission(module.permission, module.fallbackPermissions)) {
        return false;
      }

      // If module has children, filter them too
      if (module.children) {
        module.children = module.children.filter(child => {
          if (child.superAdminOnly && userRole !== USER_ROLES.SUPER_ADMIN) return false;
          if (child.anyPermissions) {
            return hasAny(child.anyPermissions, child.fallbackPermissions);
          }
          return hasPermission(child.permission, child.fallbackPermissions);
        });
        if (module.children.length === 0) return false;
      }

      return true;
    });
};

/**
 * Get all modules (including unavailable ones)
 */
export const getAllModules = () => {
  return modules;
};
