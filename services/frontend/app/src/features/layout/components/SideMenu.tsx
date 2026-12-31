import { useState, type ReactElement } from 'react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { cva } from 'class-variance-authority';
import { cn } from 'cn';
import { LogOutIcon, MenuIcon, MoonIcon, SunIcon, XIcon, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Logo, LogoMark } from '@/components/logo';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { useSignOut } from '@/features/auth';
import { toggleTheme, useTheme } from '@/lib/theme';
import { endTabs, mainTabs, type Tab } from '../tabs';
import { Hint } from './Hint';

const route = getRouteApi('/_app');

/** `icons` and `labels` are the side menu closed and open. `drawer` is the phone's menu. */
type Look = 'icons' | 'labels' | 'drawer';

const itemClass = cva(
  [
    'group ui-label relative flex shrink-0 items-center rounded-lg whitespace-nowrap text-muted-foreground outline-offset-2 outline-ring',
    'hover:bg-accent hover:text-foreground focus-visible:outline-2 disabled:opacity-40',
    'aria-[current=page]:bg-accent aria-[current=page]:text-(--link)',
    // The bar at the edge of the menu, beside the current tab.
    'before:absolute before:inset-y-1 before:hidden before:w-1 before:bg-brand aria-[current=page]:before:block',
  ],
  {
    variants: {
      look: {
        icons: 'size-10 justify-center self-center before:-left-[11.5px]',
        // Keeps the icons where they are when the menu opens.
        labels: 'h-10 gap-3 px-[7.5px] before:-left-3',
        drawer: 'h-11 gap-3 px-3 before:-left-3',
      },
    },
  },
);

/** What a link and a button in the menu have in common. */
function itemProps(look: Look, label: string, Icon: LucideIcon) {
  const iconOnly = look === 'icons';
  return {
    className: itemClass({ look }),
    'aria-label': iconOnly ? label : undefined,
    children: (
      <>
        <Icon aria-hidden className="size-6 shrink-0" strokeWidth={1.75} />
        {!iconOnly && (
          <span
            className={cn(
              'group-hover:text-foreground group-aria-[current=page]:text-foreground',
              look === 'drawer' && 'text-foreground',
            )}
          >
            {label}
          </span>
        )}
      </>
    ),
  };
}

/** Names an item that shows only its icon. */
function ItemHint({
  look,
  label,
  children,
}: {
  look: Look;
  label: string;
  children: ReactElement;
}) {
  if (look !== 'icons') return children;
  return (
    <Hint label={label} side="right">
      {children}
    </Hint>
  );
}

function MenuItems({ look, onPick }: { look: Look; onPick?: () => void }) {
  const { t } = useTranslation('layout');
  const { role } = route.useLoaderData();
  const signOut = useSignOut();
  const dark = useTheme() === 'dark';
  const themeLabel = t(dark ? 'menu.lightMode' : 'menu.darkMode');
  const mayOpen = ({ roles }: Tab) => !roles || roles.includes(role);
  const link = ({ to, label, icon }: Tab) => (
    <ItemHint key={to} look={look} label={t(label)}>
      <Link
        to={to}
        // Every address starts with the dashboard's.
        activeOptions={{ exact: to === '/', includeSearch: false }}
        onClick={onPick}
        {...itemProps(look, t(label), icon)}
      />
    </ItemHint>
  );
  return (
    <>
      <div className="flex flex-col gap-2">{mainTabs.filter(mayOpen).map(link)}</div>
      <div className="mt-auto flex flex-col gap-2 pt-4">
        {endTabs.filter(mayOpen).map(link)}
        <ItemHint look={look} label={themeLabel}>
          <button
            type="button"
            onClick={toggleTheme}
            {...itemProps(look, themeLabel, dark ? SunIcon : MoonIcon)}
          />
        </ItemHint>
        <ItemHint look={look} label={t('menu.logOut')}>
          <button
            type="button"
            disabled={signOut.isPending}
            onClick={() => signOut.mutate()}
            {...itemProps(look, t('menu.logOut'), LogOutIcon)}
          />
        </ItemHint>
      </div>
    </>
  );
}

export function SideMenu({ id, open }: { id: string; open: boolean }) {
  const { t } = useTranslation(['layout', 'common']);
  return (
    <nav
      id={id}
      aria-label={t('menu.main')}
      className="hidden min-w-0 flex-col overflow-x-hidden overflow-y-auto border-r bg-card px-3 py-4 wide:flex"
    >
      <div className="-mx-3 mb-4.5 flex h-14 shrink-0 items-center">
        <span className="flex w-(--menu-closed) shrink-0 justify-center">
          <LogoMark />
        </span>
        {open && (
          <span className="row-title -ml-[8.5px] whitespace-nowrap">{t('common:appName')}</span>
        )}
      </div>
      <MenuItems look={open ? 'labels' : 'icons'} />
    </nav>
  );
}

/** The button that opens the menu on a phone, and that menu. */
export function PhoneMenu() {
  const { t } = useTranslation('layout');
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <Hint label={t('menu.open')}>
        <SheetTrigger asChild>
          <Button variant="secondary" size="icon" aria-label={t('menu.open')}>
            <MenuIcon aria-hidden className="size-6" strokeWidth={1.75} />
          </Button>
        </SheetTrigger>
      </Hint>
      <SheetContent side="left" aria-describedby={undefined}>
        <SheetTitle className="sr-only">{t('menu.title')}</SheetTitle>
        <div className="mb-3 flex shrink-0 items-center justify-between gap-3 pl-3">
          <Logo />
          <Hint label={t('menu.close')}>
            <SheetClose asChild>
              <Button variant="ghost" size="icon" aria-label={t('menu.close')}>
                <XIcon aria-hidden className="size-6" strokeWidth={1.75} />
              </Button>
            </SheetClose>
          </Hint>
        </div>
        <nav aria-label={t('menu.main')} className="flex flex-1 flex-col">
          <MenuItems look="drawer" onPick={() => setOpen(false)} />
        </nav>
      </SheetContent>
    </Sheet>
  );
}
