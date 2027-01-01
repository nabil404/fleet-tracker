const EVERYONE = ['owner', 'admin', 'manager', 'dispatcher'];
const MANAGERS = ['owner', 'admin', 'manager'];
const ADMINS = ['owner', 'admin'];

export const ACCESS = {
  fleet: { view: EVERYONE, edit: MANAGERS },
  depots: { view: EVERYONE, edit: ADMINS },
  reports: { view: MANAGERS, edit: MANAGERS },
};

export const mayView = (role, area) => ACCESS[area].view.includes(role);
export const mayEdit = (role, area) => ACCESS[area].edit.includes(role);
