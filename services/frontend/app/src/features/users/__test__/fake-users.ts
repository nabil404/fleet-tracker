import type { InvitedUser, Member, User } from '@tracker/types/users';
import { depot, failed, FakeFleet, page, uuid, type Body } from '@/__test__/fake-fleet';

const person = (n: number) => ({
  id: uuid(400 + n),
  name: `User ${n}`,
  email: `user${n}@example.com`,
  phoneNumber: null,
  role: 'dispatcher' as const,
  depots: null,
});

export const member = (n: number, values: Partial<Member> = {}): Member => ({
  ...person(n),
  status: 'active',
  joinedAt: '2025-03-04T10:00:00.000Z',
  lastActiveAt: null,
  twoStepOn: false,
  ...values,
});

export const invited = (n: number, values: Partial<InvitedUser> = {}): InvitedUser => ({
  ...person(n),
  status: 'invited',
  invitedBy: 'Dana Whitfield',
  ...values,
});

const TABS: Record<string, string[]> = {
  active: ['active'],
  invited: ['invited', 'inviteExpired'],
  suspended: ['suspended'],
};

/** The parts of the API that the Users page uses, with the users in memory. */
export class FakeUsers extends FakeFleet {
  users: User[] = [];
  private gone = new Map<string, User>();

  /** The signed-in person, as they are in the list. */
  self = (values: Partial<Member> = {}): Member => {
    const { name, email } = this.me;
    return member(0, { name, email, role: this.role, ...values });
  };

  protected override more(method: string, path: string, query: URLSearchParams, body: Body) {
    const [, list, id, action = ''] = path.split('/');
    if (list !== 'users') return undefined;
    if (!id) return method === 'GET' ? this.find(query) : this.invite(body);
    if (action === 'restore') {
      const back = this.gone.get(id)!;
      this.users.unshift(back);
      return Response.json(back);
    }
    const user = this.users.find((each) => each.id === id);
    if (!user) return failed(404, 'HTTP_404');
    switch (`${method} ${action}`) {
      case 'GET ':
        return Response.json(user);
      case 'PATCH ':
        if (user.email === this.me.email && body.name) {
          this.me = { ...this.me, name: body.name as string };
        }
        return this.change(id, this.valuesOf(body));
      case 'DELETE ':
        this.gone.set(id, user);
        this.users = this.users.filter((each) => each.id !== id);
        return new Response(null, { status: 204 });
      case 'POST suspend':
        return this.change(id, { status: 'suspended' });
      case 'POST restore-access':
        return this.change(id, { status: 'active' });
      case 'POST resend-invitation':
        return this.change(id, { status: 'invited' });
      case 'POST send-password-reset':
        return new Response(null, { status: 204 });
      case 'POST make-owner':
        this.users = this.users.map((each) =>
          each.role === 'owner' ? { ...each, role: 'admin' } : each,
        );
        this.role = 'admin';
        return this.change(id, { role: 'owner' });
      default:
        return failed(404, 'HTTP_404');
    }
  }

  private find(query: URLSearchParams): Response {
    const q = (query.get('q') ?? '').toLowerCase();
    const role = query.get('role');
    const depotIds = query.getAll('depotId');
    const found = this.users.filter(
      (user) =>
        `${user.name} ${user.email}`.toLowerCase().includes(q) &&
        (!role || user.role === role || (role === 'admin' && user.role === 'owner')) &&
        (depotIds.length === 0 ||
          (user.depots ?? [{ id: 'all' }]).some(({ id }) => depotIds.includes(id))),
    );
    const inTab = (tab: string) => found.filter(({ status }) => TABS[tab].includes(status));
    const show = query.get('show');
    const counts = Object.fromEntries(Object.keys(TABS).map((tab) => [tab, inTab(tab).length]));
    return Response.json({
      ...page(show ? inTab(show) : found, query),
      counts: { all: found.length, ...counts },
    });
  }

  private invite(body: Body): Response {
    const added = { ...invited(50), ...this.valuesOf(body) } as User;
    this.users.unshift(added);
    return Response.json(added, { status: 201 });
  }

  private valuesOf({ depotIds, ...body }: Body): object {
    if (depotIds === undefined) return body;
    const ids = depotIds as string[] | null;
    const named = ids?.map((id) => depot(Number(id.slice(-3)))) ?? null;
    return { ...body, depots: named?.map(({ id, name }) => ({ id, name })) ?? null };
  }

  private change(id: string, values: object): Response {
    this.users = this.users.map((each) =>
      each.id === id ? ({ ...each, ...values } as User) : each,
    );
    return Response.json(this.users.find((each) => each.id === id));
  }
}
