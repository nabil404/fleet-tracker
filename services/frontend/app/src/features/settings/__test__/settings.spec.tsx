// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { depot, failed } from '@/__test__/fake-fleet';
import {
  click,
  confirm,
  follow,
  open,
  problems,
  type,
  valueOf,
  withWholeApp,
} from '@/__test__/whole-app';
import { CODES, device, FakeSettings, KEY, PASSWORD } from './fake-settings';

let api: FakeSettings;
beforeEach(() => {
  api = new FakeSettings();
  api.role = 'dispatcher';
  api.ownDepots = [depot(1)];
  // jsdom has none, and the theme reads it.
  vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: false }));
});
withWholeApp(() => api.fetch as typeof fetch);

const shown = (text: string | RegExp) => screen.findByText(text);
const gone = (text: string) => waitFor(() => expect(screen.queryByText(text)).toBeNull());
const factOf = (name: string) => screen.getByText(name).nextElementSibling?.textContent;
const here = () =>
  within(screen.getByRole('navigation', { name: 'Settings' }))
    .getAllByRole('link')
    .filter((link) => link.getAttribute('aria-current') === 'page')
    .map((link) => link.textContent);

it('gives each tab its own address, and leads back to the first', async () => {
  const app = await open('/settings');
  await shown('Edit Profile');
  expect(here()).toEqual(['Profile']);
  await follow('Security');
  await shown('Password and Security');
  expect(app.path()).toBe('/settings/security');
  expect(here()).toEqual(['Security']);
  const crumbs = within(screen.getByRole('navigation', { name: 'Breadcrumb' }));
  fireEvent.click(crumbs.getByRole('link', { name: 'Settings' }));
  await shown('Edit Profile');
  expect(app.path()).toBe('/settings');
});

describe('Profile', () => {
  const openForm = async () => {
    const app = await open('/settings');
    await click('Edit Profile');
    await screen.findByLabelText('Full name');
    return app;
  };

  it('shows the person, with a missing phone as missing', async () => {
    await open('/settings');
    await shown('Work email');
    expect(factOf('Work email')).toBe('ana@example.com');
    expect(factOf('Phone')).toBe('Not added');
    expect(factOf('Depot')).toBe('Depot 1');
  });

  it('sends only what changed, and shows the new name in the page header', async () => {
    await openForm();
    await type('Full name', 'Ana Souza');
    await click('Save Profile');
    await shown('Profile saved');
    expect(api.sent('PATCH /me')).toEqual({ name: 'Ana Souza' });
    const header = within(screen.getAllByRole('banner')[0]);
    await waitFor(() => expect(header.getByText('Ana Souza')).toBeTruthy());
  });

  it('refuses an empty name and a wrong phone number', async () => {
    await openForm();
    await type('Full name', ' ');
    await type('Phone (optional)', '12');
    await click('Save Profile');
    await waitFor(() =>
      expect(problems()).toEqual(
        expect.arrayContaining([
          'Enter your full name',
          'Enter a phone number with 3 to 20 digits',
        ]),
      ),
    );
    expect(api.changes).toEqual([]);
  });

  it('does not let the person change their email, role or depot', async () => {
    await openForm();
    for (const label of ['Work email', 'Role', 'Depot']) {
      expect((screen.getByLabelText(label) as HTMLInputElement).readOnly).toBe(true);
    }
    expect(valueOf('Role')).toBe('Dispatcher');
  });

  describe('photo', () => {
    beforeEach(() => {
      URL.createObjectURL = () => 'blob:photo';
      URL.revokeObjectURL = () => {};
    });
    const pickPhoto = () =>
      fireEvent.change(screen.getByLabelText('Choose your photo'), {
        target: { files: [new File(['x'], 'me.png', { type: 'image/png' })] },
      });

    it('is sent on Save, and can be removed', async () => {
      await openForm();
      pickPhoto();
      await click('Save Profile');
      await shown('Profile saved');
      expect(api.changes).toEqual([{ request: 'PUT /me/photo', body: { file: 'me.png' } }]);
      await click('Edit Profile');
      await click('Remove Photo');
      await click('Save Profile');
      await waitFor(() => expect(api.changes.at(-1)?.request).toBe('DELETE /me/photo'));
    });

    it('says when only the photo failed, and sends only that again', async () => {
      await openForm();
      await type('Full name', 'Ana Souza');
      pickPhoto();
      api.answers['PUT /me/photo'] = () => failed(503, 'HTTP_503');
      await click('Save Profile');
      await shown(/^Your details are saved, but the photo is not\./);
      api.answers = {};
      api.changes = [];
      await click('Save Profile');
      await shown('Profile saved');
      expect(api.changes.map(({ request }) => request)).toEqual(['PUT /me/photo']);
    });
  });

  it('asks before changes are lost, on Cancel and on another tab', async () => {
    const app = await openForm();
    await type('Full name', 'Ana Souza');
    await click('Cancel');
    await confirm('Keep Editing');
    expect(valueOf('Full name')).toBe('Ana Souza');
    await follow('Devices');
    await shown('Your profile changes have not been saved.');
    await confirm('Keep Editing');
    expect(app.path()).toBe('/settings');
    await click('Cancel');
    await confirm('Discard');
    await shown('Edit Profile');
    expect(screen.queryByLabelText('Full name')).toBeNull();
  });
});

describe('Password', () => {
  const fill = async (current: string, next: string, repeated = next) => {
    await type('Current password', current);
    await type('New password', next);
    await type('Repeat new password', repeated);
    await click('Save Password');
  };
  beforeEach(async () => {
    await open('/settings/security');
    await click('Change Password');
  });

  it('is changed with the current one', async () => {
    await fill(PASSWORD, 'another horse 2!');
    await shown('Password changed');
    expect(api.sent('PUT /me/password')).toEqual({
      currentPassword: PASSWORD,
      newPassword: 'another horse 2!',
    });
    expect(screen.queryByLabelText('Current password')).toBeNull();
  });

  it('is checked before it is sent', async () => {
    await fill('', 'short', 'other');
    await waitFor(() =>
      expect(problems()).toEqual([
        'Enter your current password',
        'Meet all three rules below',
        'Type the same password again',
      ]),
    );
    expect(api.changes).toEqual([]);
  });

  it('says what the API refused, under its field', async () => {
    await fill('wrong', 'another horse 2!');
    await waitFor(() =>
      expect(screen.getByLabelText('Current password').getAttribute('aria-invalid')).toBe('true'),
    );
    api.answers['PUT /me/password'] = () =>
      failed(400, 'VALIDATION_FAILED', {}, {
        newPassword: [{ code: 'PASSWORD_REUSED', message: '', params: {} }],
      });
    await fill(PASSWORD, 'another horse 2!');
    await shown('Choose a password you have not used');
  });
});

describe('Two-step code', () => {
  const password = async (value: string, button: string) => {
    await type('Current password', value);
    await click(button);
  };
  const enter = async (code: string) => {
    fireEvent.change(await screen.findByLabelText('6-digit code from the app'), {
      target: { value: code },
    });
    await click('Turn On');
  };

  it('is turned on with the password and a code, and shows the recovery codes once', async () => {
    const app = await open('/settings/security');
    await click('Turn on two-step code');
    await password('wrong', 'Continue');
    await waitFor(() => expect(problems()).toHaveLength(1));
    await password(PASSWORD, 'Continue');
    await shown(KEY.match(/.{4}/g)!.join(' '));
    await enter('12');
    await shown('Enter all 6 digits');
    await enter('999999');
    await shown('This code is wrong. Enter the one your app shows now.');
    await enter('123456');
    await shown('Two-step code turned on');
    for (const code of CODES) expect(screen.getByText(code)).toBeTruthy();

    await follow('Devices');
    await shown('Leave without these codes?');
    await confirm('Stay');
    expect(app.path()).toBe('/settings/security');
    await click('I Saved Them');
    await gone(CODES[0]);
    await screen.findByRole('button', { name: 'Turn off two-step code' });
  });

  it('says how long a person who tried too often has to wait', async () => {
    await open('/settings/security');
    await click('Turn on two-step code');
    await password(PASSWORD, 'Continue');
    api.answers['POST /auth/two-factor/verify-totp'] = () =>
      failed(429, 'AUTH_ACCOUNT_LOCKED', { retryAfterSeconds: 900 });
    await enter('999999');
    await shown('Too many wrong codes. Try again in 15 minutes.');
  });

  it('is turned off with the password', async () => {
    api.security.twoStepOn = true;
    await open('/settings/security');
    await click('Turn off two-step code');
    await password(PASSWORD, 'Turn Off');
    await shown('Two-step code turned off');
    await screen.findByRole('button', { name: 'Turn on two-step code' });
  });
});

describe('Preferences', () => {
  it('sets the theme right away', async () => {
    await open('/settings/preferences');
    const pressed = (name: string) =>
      screen.getByRole('button', { name }).getAttribute('aria-pressed');
    await screen.findByRole('button', { name: 'Match Device' });
    expect(pressed('Match Device')).toBe('true');
    await click('Dark');
    await waitFor(() => expect(pressed('Dark')).toBe('true'));
    expect(pressed('Match Device')).toBe('false');
    expect(document.documentElement.dataset.theme).toBe('dark');
    await click('Match Device');
    expect(localStorage.getItem('theme')).toBeNull();
  });
});

describe('Devices', () => {
  const list = () => screen.getAllByRole('heading', { level: 4 }).map((each) => each.textContent);

  it('signs out one device, and then all others after asking', async () => {
    api.devices = [
      device(1, { current: true }),
      device(2, { browser: 'Safari', system: 'iPhone' }),
      device(3, { browser: null, system: null }),
    ];
    await open('/settings/devices');
    await shown('This Device');
    expect(list()).toEqual(['Chrome on Mac', 'Safari on iPhone', 'Unknown device']);
    expect(screen.getByText('Active now')).toBeTruthy();
    expect(screen.getAllByText('Active 2 hours ago')).toHaveLength(2);
    await click('Sign out Safari on iPhone');
    await shown('Safari on iPhone signed out');
    await waitFor(() => expect(list()).toEqual(['Chrome on Mac', 'Unknown device']));
    await click('Sign Out All Others');
    await confirm('Sign Out All');
    await shown('Other devices signed out');
    await waitFor(() => expect(list()).toEqual(['Chrome on Mac']));
    expect(screen.queryByRole('button', { name: 'Sign Out All Others' })).toBeNull();
  });
});
