const FEATURE_ACCESS = {
  users_management: ['admin'],
  settings: ['admin'],
  export_import: ['admin', 'manager'],
  reports: ['admin', 'manager'],
  dashboard_manager: ['admin', 'manager'],
  templates: ['admin', 'manager'],
  recurring: ['admin', 'manager'],
};

export function canAccess(userRole, feature) {
  const allowed = FEATURE_ACCESS[feature];
  if (!allowed) return true;
  return allowed.includes(userRole);
}
