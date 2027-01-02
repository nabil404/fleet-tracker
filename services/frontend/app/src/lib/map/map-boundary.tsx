import type { ReactNode } from 'react';
import { CatchBoundary, type ErrorComponentProps } from '@tanstack/react-router';
import { GPUInitializationError } from 'maplibre-gl';
import { useTranslation } from 'react-i18next';

/**
 * Goes around every map. A browser without WebGL2 cannot draw one, and then only the map is
 * missing, not the page. Chrome turns WebGL2 off until it restarts when its graphics crash.
 */
export function MapBoundary({ children }: { children: ReactNode }) {
  return (
    <CatchBoundary getResetKey={() => 'map'} errorComponent={NoMap}>
      {children}
    </CatchBoundary>
  );
}

function NoMap({ error }: ErrorComponentProps) {
  const { t } = useTranslation();
  if (!(error instanceof GPUInitializationError)) throw error;
  return (
    <div className="grid h-full min-h-40 place-items-center bg-map-ground p-5 text-center">
      <p className="body max-w-100 text-muted-foreground">{t('noMap')}</p>
    </div>
  );
}
