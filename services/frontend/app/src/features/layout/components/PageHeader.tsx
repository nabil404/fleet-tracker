import { useEffect, useState } from 'react';
import type { Me } from '@tracker/types/company';
import { cn } from 'cn';
import { CalendarDaysIcon, PanelLeftCloseIcon, PanelLeftOpenIcon, RadioIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Initials } from '@/components/initials';
import { Logo } from '@/components/logo';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { useLiveFleet, type RealtimeStatus } from '@/features/fleet';
import { usePageLoading } from '@/hooks/page-loading';
import { roleKeys } from '@/i18n/status-keys';
import { formatDay, formatTime } from '@/lib/format';
import { Hint } from './Hint';
import { PhoneMenu } from './SideMenu';

const boxClass =
  'flex h-14 items-center gap-3 rounded-md bg-card px-4 whitespace-nowrap';

type HeaderProps = { title: string; live?: boolean; me: Me };

/** Above <main>, so it stays in view while the page scrolls. */
export function PageHeader({
  title,
  live = false,
  me,
  menuId,
  menuOpen,
  onToggleMenu,
}: HeaderProps & {
  menuId: string;
  menuOpen: boolean;
  onToggleMenu: () => void;
}) {
  const { t } = useTranslation(['layout', 'common']);
  const loading = usePageLoading();
  const toggleLabel = t(menuOpen ? 'menu.collapse' : 'menu.expand');
  const ToggleIcon = menuOpen ? PanelLeftCloseIcon : PanelLeftOpenIcon;
  return (
    <header className="@container hidden shrink-0 px-4 pt-4 pb-3 wide:block">
      <div className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-3">
        <Hint label={toggleLabel}>
          <Button
            variant="secondary"
            size="icon"
            className="bg-card"
            aria-label={toggleLabel}
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={onToggleMenu}
          >
            <ToggleIcon aria-hidden className="size-5.5" strokeWidth={1.75} />
          </Button>
        </Hint>
        <h1 className="section-title">{title}</h1>
        {(live || loading) && (
          <>
            <Rule className="@max-[660px]:hidden" />
            {loading ? (
              <LoadingPill className="bg-card @max-[660px]:hidden" />
            ) : (
              <LiveStatus className="bg-card" hideLiveWhenNarrow />
            )}
          </>
        )}
        <div className="ml-auto flex gap-3">
          <ClockBox />
          <div className={cn(boxClass, '@max-[840px]:px-3')}>
            <Initials
              name={me.user.name}
              photoUrl={me.user.photoUrl}
              className="bg-secondary"
            />
            <div className="max-w-48 @max-[840px]:sr-only">
              <div className="ui-label truncate">{me.user.name}</div>
              <div className="caption text-muted-foreground">{t(roleKeys[me.role])}</div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

/** Inside <main>, so it scrolls away and leaves a small screen to the page. */
export function PhoneHeader({ title, live = false, me }: HeaderProps) {
  const loading = usePageLoading();
  return (
    <header className="flex shrink-0 flex-col gap-3 bg-card px-4 pt-2 wide:hidden">
      <div className="flex items-center gap-3">
        <PhoneMenu />
        <div className="min-w-0 flex-1">
          <Logo />
        </div>
        <Initials name={me.user.name} photoUrl={me.user.photoUrl} />
        <span className="sr-only">{me.user.name}</span>
      </div>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="section-title">{title}</h1>
          <ClockLine />
        </div>
        {loading ? (
          <LoadingPill className="bg-secondary" />
        ) : (
          live && <LiveStatus className="bg-secondary" />
        )}
      </div>
    </header>
  );
}

function Rule({ className }: { className?: string }) {
  return (
    <Separator
      orientation="vertical"
      className={cn('bg-input data-[orientation=vertical]:h-6', className)}
    />
  );
}

const pillClass =
  'ui-label flex h-8 shrink-0 items-center gap-2 rounded-full px-3 whitespace-nowrap';

/** The size of the icon that it stands in for. */
const Ring = () => <Spinner className="m-0.5 size-4.5 text-(--link)" />;

/** Only to look at, because the skeleton of the page tells a screen reader. */
function LoadingPill({ className }: { className: string }) {
  const { t } = useTranslation('layout');
  return (
    <div aria-hidden className={cn(pillClass, className)}>
      <Ring />
      {t('loading')}
    </div>
  );
}

const statusIcons: Record<Exclude<RealtimeStatus, 'connecting'>, string> = {
  live: 'text-(--link)',
  reconnecting: 'text-danger',
  refused: 'text-danger',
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
  const { t } = useTranslation('layout');
  return (
    <div
      role="status"
      className={cn(
        pillClass,
        hideLiveWhenNarrow && status === 'live' && '@max-[660px]:hidden',
        className,
      )}
    >
      {status === 'connecting' ? (
        <Ring />
      ) : (
        <RadioIcon
          aria-hidden
          className={cn('size-5.5 shrink-0', statusIcons[status])}
          strokeWidth={1.75}
        />
      )}
      <span>
        {t(`connection.${status}`)}
        {status === 'live' && (
          <span className="hidden wide:inline @max-[940px]:hidden"> {t('fleetStatus')}</span>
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
  return { time: formatTime(now), date: formatDay(now) };
}

function ClockBox() {
  const { time, date } = useClock();
  const [clock, half] = time.split(/\s/);
  return (
    <div className={cn(boxClass, 'row-title')}>
      <span>
        <span className="data">{clock}</span> <span className="caption">{half}</span>
      </span>
      <Rule />
      <CalendarDaysIcon aria-hidden className="size-5.5 shrink-0" strokeWidth={1.75} />
      <span>{date}</span>
    </div>
  );
}

function ClockLine() {
  const { time, date } = useClock();
  const [clock, half] = time.split(/\s/);
  return (
    <div className="caption text-muted-foreground">
      {date}, <span className="data">{clock}</span> {half}
    </div>
  );
}
