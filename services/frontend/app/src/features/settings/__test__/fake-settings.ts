import type { Device, Security } from '@tracker/types/me';
import { failed, FakeFleet, page, uuid, type Body } from '@/__test__/fake-fleet';

export const PASSWORD = 'correct horse 1!';
export const KEY = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRST';
export const CODES = ['aaaa-bbbb-cccc', 'dddd-eeee-ffff'];

export const device = (n: number, values: Partial<Device> = {}): Device => ({
  id: uuid(500 + n),
  browser: 'Chrome',
  system: 'Mac',
  lastActiveAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
  current: false,
  ...values,
});

/** The parts of the API that the Settings page uses. The code 123456 is right. */
export class FakeSettings extends FakeFleet {
  security: Security = { passwordChangedAt: '2026-11-03T10:00:00.000Z', twoStepOn: false };
  devices: Device[] = [];

  protected override more(method: string, path: string, query: URLSearchParams, body: Body) {
    const done = () => new Response(null, { status: 204 });
    const wrong = () => failed(403, 'AUTH_WRONG_PASSWORD');
    const [, , , id] = path.split('/');
    switch (`${method} ${path}`) {
      case 'PATCH /me':
        this.me = { ...this.me, ...body };
        return Response.json({ user: this.me });
      case 'PUT /me/photo':
        this.me = { ...this.me, photoUrl: '/api/v1/me/photo?v=1' };
        return done();
      case 'DELETE /me/photo':
        this.me = { ...this.me, photoUrl: null };
        return done();
      case 'GET /me/security':
        return Response.json(this.security);
      case 'PUT /me/password':
        return body.currentPassword === PASSWORD ? done() : wrong();
      case 'GET /me/devices':
        return Response.json(page(this.devices, query));
      case 'DELETE /me/devices':
        this.devices = this.devices.filter(({ current }) => current);
        return done();
      case 'POST /auth/two-factor/enable':
        if (body.password !== PASSWORD) return wrong();
        return Response.json({
          totpURI: `otpauth://totp/Fleet:ana?secret=${KEY}&issuer=Fleet`,
          backupCodes: CODES,
        });
      case 'POST /auth/two-factor/verify-totp':
        if (body.code !== '123456') return failed(401, 'AUTH_INVALID_CODE');
        this.security = { ...this.security, twoStepOn: true };
        return Response.json({});
      case 'POST /auth/two-factor/disable':
        if (body.password !== PASSWORD) return wrong();
        this.security = { ...this.security, twoStepOn: false };
        return Response.json({});
    }
    if (method === 'DELETE' && path.startsWith('/me/devices/')) {
      this.devices = this.devices.filter((each) => each.id !== id);
      return done();
    }
    return undefined;
  }
}
