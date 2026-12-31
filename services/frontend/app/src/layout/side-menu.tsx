import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { cva } from 'class-variance-authority';
import { cn } from 'cn';
import { LogOutIcon, MenuIcon, MoonIcon, SunIcon, XIcon, type LucideIcon } from 'lucide-react';
import { useSignOut } from '@/auth/use-sign-out';
import { Logo, LogoMark } from '@/components/logo';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { toggleTheme, useTheme } from '@/lib/theme';
import { endTabs, mainTabs } from './tabs';

/** `icons` and `labels` are the side menu closed and open. `drawer` is the phone's menu. */
type Look = 'icons' | 'labels' | 'drawer';

const itemClass = cva(
  [
    'group ui-label relative flex h-12 shrink-0 items-center rounded-lg whitespace-nowrap text-muted-foreground outline-offset-2 outline-ring',
    'hover:bg-accent hover:text-foreground focus-visible:outline-2 disabled:opacity-40',
    'aria-[current=page]:bg-accent aria-[current=page]:text-(--link)',
    // The bar at the edge of the menu, beside the current tab.
    'before:absolute before:inset-y-1 before:hidden before:w-1 before:bg-brand aria-[current=page]:before:block',
  ],
  {
    variants: {
      look: {
        icons: 'w-12 justify-center self-center before:-left-[23.5px]',
        // Keeps the icons where they are when the menu opens.
        labels: 'gap-4 px-[19.5px] before:-left-4',
        drawer: 'gap-4 px-3 before:-left-3',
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
    title: iconOnly ? label : undefined,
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

function MenuItems({ look, onPick }: { look: Look; onPick?: () => void }) {
  const signOut = useSignOut();
  const dark = useTheme() === 'dark';
  const link = ({ to, label, icon }: (typeof mainTabs | typeof endTabs)[number]) => (
    <Link
      key={to}
      to={to}
      // Every address starts with the dashboard's.
      activeOptions={{ exact: true, includeSearch: false }}
      onClick={onPick}
      {...itemProps(look, label, icon)}
    />
  );
  return (
    <>
      <div className="flex flex-col gap-1">{mainTabs.map(link)}</div>
      <div className="mt-auto flex flex-col gap-1 pt-4">
        {endTabs.map(link)}
        <button
          type="button"
          onClick={toggleTheme}
          {...itemProps(look, dark ? 'Light Mode' : 'Dark Mode', dark ? SunIcon : MoonIcon)}
        />
        <button
          type="button"
          disabled={signOut.isPending}
          onClick={() => signOut.mutate()}
          {...itemProps(look, 'Log Out', LogOutIcon)}
        />
      </div>
    </>
  );
}

export function SideMenu({ id, open }: { id: string; open: boolean }) {
  return (
    <nav
      id={id}
      aria-label="Main"
      className="hidden min-w-0 flex-col overflow-x-hidden overflow-y-auto border-r bg-card px-4 py-6 wide:flex"
    >
      <div className="-mx-4 mb-4.5 flex h-17 shrink-0 items-center">
        <span className="flex w-(--menu-closed) shrink-0 justify-center">
          <LogoMark className="h-11 w-[34.33px]" />
        </span>
        {open && <span className="row-title -ml-[20.5px] whitespace-nowrap">Fleet Tracker</span>}
      </div>
      <MenuItems look={open ? 'labels' : 'icons'} />
    </nav>
  );
}

/** The button that opens the menu on a phone, and that menu. */
export function PhoneMenu() {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="secondary" size="icon" aria-label="Open menu" title="Open menu">
          <MenuIcon aria-hidden className="size-6" strokeWidth={1.75} />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" aria-describedby={undefined}>
        <SheetTitle className="sr-only">Menu</SheetTitle>
        <div className="mb-5 flex shrink-0 items-center justify-between gap-3 pl-3">
          <Logo />
          <SheetClose asChild>
            <Button variant="ghost" size="icon" aria-label="Close menu" title="Close menu">
              <XIcon aria-hidden className="size-6" strokeWidth={1.75} />
            </Button>
          </SheetClose>
        </div>
        <nav aria-label="Main" className="flex flex-1 flex-col">
          <MenuItems look="drawer" onPick={() => setOpen(false)} />
        </nav>
      </SheetContent>
    </Sheet>
  );
}
