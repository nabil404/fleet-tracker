import { useEffect, useState } from 'react';
import type { Me } from '@tracker/types/company';
import { cn } from 'cn';
import { CalendarDaysIcon, PanelLeftCloseIcon, PanelLeftOpenIcon, RadioIcon } from 'lucide-react';
import { Logo } from '@/components/logo';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { initials, roleNames } from '@/lib/people';
import { useLiveFleet } from '@/realtime/live-fleet';
import type { RealtimeStatus } from '@/realtime/use-realtime-vehicles';
import { PhoneMenu } from './side-menu';

const boxClass =
  'flex h-17 items-center gap-4 rounded-md bg-card px-8 whitespace-nowrap @max-[1120px]:px-5';

export function PageHeader({
  title,
  live = false,
  me,
  menuId,
  menuOpen,
  onToggleMenu,
}: {
  title: string;
  live?: boolean;
  me: Me;
  menuId: string;
  menuOpen: boolean;
  onToggleMenu: () => void;
}) {
  const toggleLabel = menuOpen ? 'Collapse menu' : 'Expand menu';
  const ToggleIcon = menuOpen ? PanelLeftCloseIcon : PanelLeftOpenIcon;
  return (
    <header className="@container shrink-0 bg-card wide:bg-transparent">
      <div className="hidden min-h-17 flex-wrap items-center gap-x-5 gap-y-3 wide:flex">
        <Button
          variant="secondary"
          size="icon"
          className="bg-card"
          aria-label={toggleLabel}
          title={toggleLabel}
          aria-expanded={menuOpen}
          aria-controls={menuId}
          onClick={onToggleMenu}
        >
          <ToggleIcon aria-hidden className="size-5.5" strokeWidth={1.75} />
        </Button>
        <h1 className="section-title">{title}</h1>
        {live && (
          <>
            <Rule className="@max-[860px]:hidden" />
            <LiveStatus className="bg-card" hideLiveWhenNarrow />
          </>
        )}
        <div className="ml-auto flex gap-5">
          <ClockBox />
          <div className={cn(boxClass, 'pl-5 @max-[960px]:px-3')}>
            <Initials name={me.user.name} />
            <div className="max-w-48 @max-[960px]:sr-only">
              <div className="ui-label truncate">{me.user.name}</div>
              <div className="caption text-muted-foreground">{roleNames[me.role]}</div>
            </div>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-5 px-5 pt-3 wide:hidden">
        <div className="flex items-center gap-3">
          <PhoneMenu />
          <div className="min-w-0 flex-1">
            <Logo />
          </div>
          <Initials name={me.user.name} />
          <span className="sr-only">{me.user.name}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="section-title">{title}</h1>
            <ClockLine />
          </div>
          {live && <LiveStatus className="bg-secondary" />}
        </div>
      </div>
    </header>
  );
}

function Rule({ className }: { className?: string }) {
  return (
    <Separator
      orientation="vertical"
      className={cn('bg-input data-[orientation=vertical]:h-9', className)}
    />
  );
}

function Initials({ name }: { name: string }) {
  return (
    <Avatar aria-hidden className="size-11">
      <AvatarFallback className="border bg-accent text-[13px] text-foreground">
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}

const statuses: Record<RealtimeStatus, { text: string; icon: string }> = {
  connecting: { text: 'Connecting…', icon: 'text-muted-foreground' },
  live: { text: 'Live', icon: 'text-(--link)' },
  reconnecting: { text: 'Reconnecting…', icon: 'text-danger' },
  refused: { text: 'Not Connected', icon: 'text-danger' },
};

function LiveStatus({
  className,
  hideLiveWhenNarrow = false,
}: {
  className?: string;
  /** A lost connection still shows. */
  hideLiveWhenNarrow?: boolean;
}) {
  const { status } = useLiveFleet();
  const { text, icon } = statuses[status];
  return (
    <div
      role="status"
      className={cn(
        'ui-label flex h-10 shrink-0 items-center gap-2 rounded-full px-4 whitespace-nowrap',
        hideLiveWhenNarrow && status === 'live' && '@max-[860px]:hidden',
        className,
      )}
    >
      <RadioIcon aria-hidden className={cn('size-5.5 shrink-0', icon)} strokeWidth={1.75} />
      <span>
        {text}
        {status === 'live' && (
          <span className="hidden wide:inline @max-[1120px]:hidden"> Fleet Status</span>
        )}
      </span>
    </div>
  );
}

function useClock(): { time: string; date: string } {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(timer);
  }, []);
  return {
    time: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
    date: now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
  };
}

function ClockBox() {
  const { time, date } = useClock();
  const [clock, half] = time.split(/\s/);
  return (
    <div className={cn(boxClass, 'row-title')}>
      <span>
        {clock} <span className="caption">{half}</span>
      </span>
      <Rule />
      <CalendarDaysIcon aria-hidden className="size-5.5 shrink-0" strokeWidth={1.75} />
      <span>{date}</span>
    </div>
  );
}

function ClockLine() {
  const { time, date } = useClock();
  return <div className="caption text-muted-foreground">{`${date}, ${time}`}</div>;
}
