const EVERYONE = ['owner', 'admin', 'manager', 'dispatcher'];
const MANAGERS = ['owner', 'admin', 'manager'];
const ADMINS = ['owner', 'admin'];

export const ACCESS = {
  fleet: { view: EVERYONE, edit: MANAGERS },
  transit: { view: EVERYONE, edit: EVERYONE },
  depots: { view: EVERYONE, edit: ADMINS },
  reports: { view: MANAGERS, edit: MANAGERS },
  users: { view: ADMINS, edit: ADMINS },
  admins: { view: ADMINS, edit: ['owner'] },
};

export const mayView = (role, area) => ACCESS[area].view.includes(role);
export const mayEdit = (role, area) => ACCESS[area].edit.includes(role);
export const isAdmin = (role) => ADMINS.includes(role);
export const mayManage = (role, other) => mayEdit(role, isAdmin(other) ? 'admins' : 'users');
