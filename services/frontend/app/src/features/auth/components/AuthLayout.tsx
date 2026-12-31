import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Logo } from '@/components/logo';
import { RoutePanel, type RoutePanelProps } from './RoutePanel';

/** A form beside a map that shows how far along the person is. */
export function AuthLayout({
  title,
  intro,
  footer,
  route,
  children,
}: {
  title: string;
  intro: ReactNode;
  footer?: ReactNode;
  route: RoutePanelProps;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-dvh flex-col gap-3 p-3 wide:flex-row">
      <title>{`${title} · ${t('appName')}`}</title>
      <main className="flex min-w-0 flex-[1_0_auto] flex-col gap-6 rounded-xl border bg-card px-[max(20px,calc((100%-416px)/2))] py-5 wide:flex-[0_0_480px] wide:gap-8 wide:p-8">
        <Logo />
        <div className="flex flex-1 flex-col gap-6 pt-4">
          <div className="flex flex-col gap-2">
            <h1 className="page-title wrap-anywhere">{title}</h1>
            <p className="body wrap-anywhere text-pretty text-muted-foreground">{intro}</p>
          </div>
          {children}
        </div>
        {footer && <p className="body text-muted-foreground">{footer}</p>}
      </main>
      <aside className="relative -order-1 min-w-0 flex-[0_0_128px] overflow-hidden rounded-xl border bg-map-ground wide:order-none wide:flex-1">
        <RoutePanel {...route} />
      </aside>
    </div>
  );
}
