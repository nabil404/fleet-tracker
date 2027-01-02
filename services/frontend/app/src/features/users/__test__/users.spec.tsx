// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { depot, failed, uuid } from '@/__test__/fake-fleet';
import {
  click,
  confirm,
  fieldOf,
  follow,
  names,
  open,
  openPicker,
  openRow,
  pick,
  problems,
  type,
  valueOf,
  withWholeApp,
} from '@/__test__/whole-app';
import { FakeUsers, invited, member } from './fake-users';

let api: FakeUsers;
beforeEach(() => {
  api = new FakeUsers();
  api.role = 'owner';
  api.depots = [depot(1), depot(2)];
});
withWholeApp(() => api.fetch as typeof fetch);

const USER = `/users/${uuid(401)}`;
const north = { id: uuid(1), name: 'Depot 1' };
const port = { id: uuid(2), name: 'Depot 2' };
const details = () => within(screen.getByRole('complementary', { name: 'User details' }));
const factOf = (name: string) => details().getByText(name).nextElementSibling?.textContent;
const buttons = () => [
  ...details()
    .queryAllByRole('button')
    .map((each) => each.textContent.trim())
    .filter((text) => text && !['Overview', 'Access'].includes(text)),
  ...details()
    .queryAllByRole('link')
    .map((each) => each.textContent),
];
const openUser = async (user: ReturnType<typeof member> | ReturnType<typeof invited>) => {
  api.users = [...api.users.filter(({ id }) => id !== user.id), user];
  const app = await open(`/users?user=${user.id}`);
  await waitFor(() => expect(details().getByText(user.email)).toBeTruthy());
  return app;
};
const popup = async () => within(await screen.findByRole('alertdialog'));
const headerName = () => within(screen.getAllByRole('banner')[0]);

const depots = () => fieldOf('Depots').textContent;
const ticked = () =>
  screen.queryAllByRole('option', { checked: true }).map((each) => each.textContent);

describe('the list', () => {
  it('asks for the tab, the role, the depot, the search and the page', async () => {
    api.users = [
      ...Array.from({ length: 11 }, (_, i) => member(i + 1)),
      invited(12, { depots: [north, port] }),
      invited(13, { status: 'inviteExpired' }),
      member(14, { status: 'suspended', role: 'manager' }),
    ];
    const app = await open('/users');
    await waitFor(() => expect(names()).toHaveLength(10));
    await click('Next page');
    await waitFor(() => expect(app.search()).toEqual({ page: 2 }));
    await click('Invited 2');
    await waitFor(() => expect(names()).toHaveLength(2));
    expect(app.search()).toEqual({ show: 'invited' });
    const table = within(screen.getByRole('table'));
    expect(table.getByText('2 Depots').title).toBe('Depot 1, Depot 2');
    expect(table.getByText('Invite Expired')).toBeTruthy();
    expect(table.getAllByText('Never')).toHaveLength(2);

    await click('All 14');
    await pick('Role', 'Transportation Manager');
    await waitFor(() => expect(names()).toHaveLength(1));
    await pick('Role', 'All Roles');
    await pick('Depot', 'All Depots');
    await waitFor(() => expect(app.search()).toEqual({ depotId: ['all'] }));
    fireEvent.click(screen.getByRole('option', { name: 'Depot 2' }));
    await waitFor(() => expect(app.search()).toEqual({ depotId: ['all', uuid(2)] }));
    await waitFor(() =>
      expect(api.lastAsked('/users')).toContain(`depotId=all&depotId=${uuid(2)}`),
    );
    fireEvent.click(screen.getByRole('option', { name: 'Any Depot' }));
    await waitFor(() => expect(app.search()).toEqual({}));
    await type('Search name or email', 'USER12@');
    await waitFor(() => expect(names()).toHaveLength(1));
    // An email must not get into the address.
    expect(app.href()).toBe('/users');
    await type('Search name or email', 'nobody');
    await screen.findByText('No users match.');
    await click('Clear Filters');
    await waitFor(() => expect(names()).toHaveLength(10));
  });

  it.each(['manager', 'dispatcher'] as const)('is not in the menu of a %s', async (role) => {
    api.role = role;
    await open('/');
    await screen.findAllByRole('link', { name: 'Help' });
    expect(screen.queryByRole('link', { name: 'Users' })).toBeNull();
  });

  it('is in the menu of an admin', async () => {
    api.role = 'admin';
    await open('/');
    await follow('Users');
    await screen.findByRole('link', { name: 'Invite User' });
  });
});

describe('the details', () => {
  it('show a member', async () => {
    const lastActiveAt = new Date(Date.now() - 5 * 60_000).toISOString();
    await openUser(
      member(1, { role: 'manager', depots: [north, port], lastActiveAt, twoStepOn: true }),
    );
    expect(factOf('Phone')).toBe('Not added');
    expect(factOf('Depots')).toBe('Depot 1, Depot 2');
    expect(factOf('Last active')).toBe('5 min ago');
    expect(factOf('Two-step code')).toBe('On');
    expect(factOf('Joined')).toBe('Mar 4, 2025');
    expect(buttons()).toEqual(['Send Password Reset', 'Suspend User', 'Edit User']);
    await click('Access');
    expect(factOf('Vehicles, Drivers and Trackers')).toBe('Can Edit');
    expect(factOf('Depots')).toBe('View Only');
    expect(factOf('Users')).toBe('No Access');
    expect(details().queryByText('Fleet Admins')).toBeNull();
  });

  it('show an invitation, and send it again', async () => {
    await openUser(invited(1, { status: 'inviteExpired' }));
    expect(factOf('Depot')).toBe('All Depots');
    expect(factOf('Invited by')).toBe('Dana Whitfield');
    expect(factOf('Invite link')).toBe('Expired');
    expect(buttons()).toEqual(['Resend Invite', 'Cancel Invite', 'Edit User']);
    await click('Resend Invite');
    await screen.findByText('Invite sent to User 1');
    await waitFor(() => expect(factOf('Invite link')).toBe('Waiting for reply'));
  });

  it('say why an invitation cannot go out again', async () => {
    api.answers[`POST ${USER}/resend-invitation`] = () =>
      failed(409, 'DEPOT_REMOVED', { depotName: 'Port' });
    await openUser(invited(1, { status: 'inviteExpired' }));
    await click('Resend Invite');
    await screen.findByText(/^Port was removed\. Choose another depot/);
  });

  it('let another admin only look at an admin and the owner', async () => {
    api.role = 'admin';
    api.users = [member(2, { role: 'owner' })];
    await openUser(member(1, { role: 'admin' }));
    expect(buttons()).toEqual([]);
    expect(details().getByText('Only the Owner can change a Fleet Admin.')).toBeTruthy();
    await openRow('Open User 2');
    await waitFor(() => details().getByText(/^This is the Owner\. Nobody else/));
    expect(buttons()).toEqual([]);
    await click('Access');
    expect(factOf('Fleet Admins')).toBe('Can Edit');
  });

  it('let an admin change only their own name and phone', async () => {
    api.role = 'admin';
    await openUser(api.self());
    expect(buttons()).toEqual(['Edit User']);
  });

  it('offer the owner to transfer the company, when there is someone', async () => {
    await openUser(api.self());
    await details().findByText('To transfer ownership, add another Fleet Admin first.');
    expect(buttons()).toEqual(['Edit User']);
  });

  it('suspend with Undo, and restore', async () => {
    await openUser(member(1));
    await click('Suspend User');
    expect((await popup()).queryByText(/All admins get an email/)).toBeNull();
    await confirm('Cancel');
    expect(api.changes).toEqual([]);
    await click('Suspend User');
    await confirm('Suspend User');
    await screen.findByText('User 1 suspended');
    await waitFor(() => expect(buttons()).toEqual(['Restore Access', 'Edit User']));
    await click('Undo');
    await screen.findByText('User 1 can sign in again');
    await waitFor(() => expect(buttons()).toContain('Suspend User'));
    expect(api.changes.map(({ request }) => request)).toEqual([
      `POST ${USER}/suspend`,
      `POST ${USER}/restore-access`,
    ]);
  });

  it('say that admins get an email when it is about an admin', async () => {
    await openUser(member(1, { role: 'admin' }));
    await click('Suspend User');
    expect((await popup()).getByText(/All admins get an email\.$/)).toBeTruthy();
  });

  it('send a password reset', async () => {
    await openUser(member(1));
    await click('Send Password Reset');
    await screen.findByText('Password reset sent to User 1');
    expect(api.changes).toEqual([{ request: `POST ${USER}/send-password-reset`, body: {} }]);
  });

  it('cancel an invitation, with Undo', async () => {
    const app = await openUser(invited(1));
    await click('Cancel Invite');
    await confirm('Keep Invite');
    await click('Cancel Invite');
    await confirm('Cancel Invite');
    await screen.findByText('Invite to User 1 canceled');
    await waitFor(() => expect(app.search()).toEqual({}));
    await click('Undo');
    await screen.findByText('The invite to User 1 works again');
    await waitFor(() => expect(names()).toHaveLength(1));
  });
});

describe('inviting', () => {
  const fillIn = async () => {
    await type('Full name', ' Sam Okafor ');
    await type('Work email', 'sam@example.com');
  };

  it('says what is missing', async () => {
    await open('/users/new');
    await screen.findByText('Choose a role to see its access.');
    await click('Send Invite');
    await screen.findByText('Enter the full name');
    for (const text of ['Enter a work email', 'Choose a role']) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(problems()).toContain('3 details need fixing');
    // The depots come with a role that needs them.
    expect(screen.queryByRole('combobox', { name: 'Depots' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Role' })).toBeTruthy();
    await pick('Role', 'Dispatcher');
    expect(screen.getByRole('region', { name: 'Role and Depots' })).toBeTruthy();
    await click('Send Invite');
    await screen.findByText('Choose at least one depot');
    expect(api.changes).toEqual([]);
  });

  it('invites a manager of two depots, and opens them in the list', async () => {
    const app = await open('/users/new');
    await fillIn();
    await pick('Role', 'Transportation Manager');
    await screen.findByText('Everything except changing depots and users');
    await pick('Depots', 'Depot 2');
    await screen.findByText('Changes only in this depot, can view the rest');
    // The list stays open.
    fireEvent.click(screen.getByRole('option', { name: 'Depot 1' }));
    await screen.findByText('Changes only in these depots, can view the rest');
    expect(ticked()).toEqual(['Depot 1', 'Depot 2']);
    expect(depots()).toBe('Depot 1, Depot 2');
    await click('Send Invite');
    await screen.findByText('Invite sent to Sam Okafor');
    expect(api.sent('POST /users')).toEqual({
      name: 'Sam Okafor',
      email: 'sam@example.com',
      phoneNumber: null,
      role: 'manager',
      depotIds: [uuid(1), uuid(2)],
    });
    await waitFor(() => expect(app.search()).toEqual({ user: uuid(450) }));
  });

  it('replaces the depots with All Depots, and back', async () => {
    await open('/users/new');
    await pick('Role', 'Dispatcher');
    await pick('Depots', 'Depot 1');
    const choose = (name: string) => fireEvent.click(screen.getByRole('option', { name }));
    choose('Depot 2');
    choose('Depot 1');
    expect(ticked()).toEqual(['Depot 2']);
    choose('All Depots');
    await screen.findByText('Can make changes in every depot');
    expect(ticked()).toEqual(['All Depots']);
    choose('Depot 1');
    expect(ticked()).toEqual(['Depot 1']);
    choose('Depot 1');
    expect(ticked()).toEqual([]);
    expect(depots()).toBe('Choose Depots');
  });

  it('forgets the depots when the role becomes admin', async () => {
    await open('/users/new');
    await pick('Role', 'Dispatcher');
    await pick('Depots', 'Depot 1');
    await pick('Role', 'Fleet Admin');
    await pick('Role', 'Dispatcher');
    expect(depots()).toBe('Choose Depots');
  });

  it('asks before it invites an admin, who always has every depot', async () => {
    await open('/users/new');
    await fillIn();
    await pick('Role', 'Fleet Admin');
    await screen.findByText('Admins can change every depot');
    expect(screen.queryByRole('combobox', { name: 'Depots' })).toBeNull();
    await click('Send Invite');
    expect((await popup()).getByText('Invite Sam Okafor as a Fleet Admin?')).toBeTruthy();
    await confirm('Go Back');
    expect(api.changes).toEqual([]);
    await click('Send Invite');
    await confirm('Send Invite');
    await screen.findByText('Invite sent to Sam Okafor');
    expect(api.sent('POST /users')).toMatchObject({ role: 'admin', depotIds: null });
  });

  it('offers no admin to someone who is not the owner', async () => {
    api.role = 'admin';
    await open('/users/new');
    await screen.findByText('Only the Owner can add a Fleet Admin');
    await openPicker('Role');
    await screen.findByRole('option', { name: 'Dispatcher' });
    expect(screen.queryByRole('option', { name: 'Fleet Admin' })).toBeNull();
  });

  it('names who has the email', async () => {
    api.answers['POST /users'] = () => failed(409, 'USER_EMAIL_TAKEN', { userName: 'Maya' });
    await open('/users/new');
    await fillIn();
    await pick('Role', 'Dispatcher');
    await pick('Depots', 'All Depots');
    await click('Send Invite');
    await screen.findByText('Already used by Maya');
    expect(valueOf('Full name')).toBe(' Sam Okafor ');
  });

  it('asks before it loses the invite', async () => {
    await open('/users/new');
    await fillIn();
    await follow('Cancel');
    expect((await popup()).getByText('This invite has not been sent yet.')).toBeTruthy();
  });
});

describe('editing', () => {
  const edit = async (...users: FakeUsers['users']) => {
    api.users = users;
    const app = await open(`/users/${users[0].id}/edit`);
    await screen.findByRole('textbox', { name: 'Full name' });
    return app;
  };

  it('sends only what changed, and never the email', async () => {
    await edit(member(1, { depots: [north] }));
    expect(screen.getByRole('textbox', { name: 'Work email' }).hasAttribute('readonly')).toBe(true);
    await type('Phone (optional)', '555-0143');
    await pick('Depots', 'Depot 2');
    await click('Save');
    await screen.findByText('User 1 saved');
    expect(api.sent(`PATCH ${USER}`)).toEqual({
      phoneNumber: '555-0143',
      depotIds: [uuid(1), uuid(2)],
    });
  });

  it('asks before it makes an admin', async () => {
    await edit(member(1, { role: 'manager', depots: [north] }));
    await pick('Role', 'Fleet Admin');
    await click('Save');
    expect((await popup()).getByText('Make User 1 a Fleet Admin?')).toBeTruthy();
    await confirm('Make Fleet Admin');
    await screen.findByText('User 1 saved');
    expect(api.sent(`PATCH ${USER}`)).toEqual({ role: 'admin', depotIds: null });
  });

  it('asks before it takes that away, and for the depots to keep', async () => {
    await edit(member(1, { role: 'admin' }));
    await pick('Role', 'Dispatcher');
    await click('Save');
    await screen.findByText('Choose at least one depot');
    await pick('Depots', 'Depot 2');
    await click('Save');
    expect((await popup()).getByText(/^Their role will change to Dispatcher\./)).toBeTruthy();
    await confirm('Change Role');
    await screen.findByText('User 1 saved');
    expect(api.sent(`PATCH ${USER}`)).toEqual({ role: 'dispatcher', depotIds: [uuid(2)] });
  });

  it('removes with Undo', async () => {
    const app = await edit(member(1));
    await click('Remove User');
    await confirm('Remove User');
    await screen.findByText('User 1 removed');
    expect(app.path()).toBe('/users');
    await click('Undo');
    await screen.findByText('User 1 is back');
  });

  it.each([
    ['owner', 'Transfer ownership before changing your role'],
    ['admin', 'Only the Owner can change your role'],
  ] as const)('keeps the own role of the %s, and shows a new name at the top', async (role, why) => {
    api.role = role;
    await edit(api.self());
    expect(screen.getByText(why)).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Role' }).hasAttribute('disabled')).toBe(true);
    expect(screen.queryByRole('combobox', { name: 'Depots' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove User' })).toBeNull();
    await type('Full name', 'Ana Costa');
    await click('Save');
    await waitFor(() => expect(headerName().getByText('Ana Costa')).toBeTruthy());
    expect(api.sent(`PATCH /users/${uuid(400)}`)).toEqual({ name: 'Ana Costa' });
  });

  it('gives an admin no form for another admin', async () => {
    api.role = 'admin';
    api.users = [member(1, { role: 'admin' })];
    await open(`${USER}/edit`);
    await screen.findByText('Only the Owner can change a Fleet Admin.');
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});

describe('transferring the company', () => {
  beforeEach(() => {
    api.users = [
      api.self(),
      member(1, { role: 'admin' }),
      member(2, { role: 'admin', status: 'suspended' }),
      member(3),
    ];
  });
  const fillIn = async () => {
    await type('Your password', 'my-password-1!');
    await pick('Fleet Admin', /^User 1/);
  };

  it('offers only active admins, and asks first', async () => {
    const app = await open(`/users?user=${uuid(400)}`);
    await follow('Transfer Ownership');
    await click('Transfer');
    await screen.findByText('Choose the new Owner');
    expect(screen.getByText('Enter your password')).toBeTruthy();
    await openPicker('Fleet Admin');
    await screen.findByRole('option', { name: /^User 1/ });
    expect(screen.getAllByRole('option')).toHaveLength(1);
    fireEvent.click(screen.getByRole('option', { name: /^User 1/ }));
    await type('Your password', 'my-password-1!');
    await click('Transfer');
    expect((await popup()).getByText('Make User 1 the Owner?')).toBeTruthy();
    await confirm('Transfer Ownership');
    await screen.findByText('User 1 is now the Owner');
    expect(api.sent(`POST ${USER}/make-owner`)).toEqual({ password: 'my-password-1!' });
    expect(app.href()).toBe('/users');
    await waitFor(() => expect(headerName().queryByText('Fleet Admin, Owner')).toBeNull());
  });

  it.each([
    [403, 'AUTH_WRONG_PASSWORD', {}, 'This password is wrong'],
    [
      429,
      'AUTH_ACCOUNT_LOCKED',
      { retryAfterSeconds: 840 },
      'Too many wrong passwords. Try again in 14 minutes.',
    ],
  ])('explains %i %s', async (status, code, params, text) => {
    api.answers[`POST ${USER}/make-owner`] = () => failed(status, code, params);
    const app = await open('/users/transfer');
    await fillIn();
    await click('Transfer');
    await confirm('Transfer Ownership');
    await screen.findByText(text);
    expect(app.path()).toBe('/users/transfer');
  });
});
