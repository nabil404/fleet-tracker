import i18n from '@/i18n';
import { formatExactTime } from '@/lib/format';

export function ignitionText(ignition: boolean | null): string {
  if (ignition === null) return i18n.t('fleet:ignition.unknown');
  return i18n.t(ignition ? 'fleet:ignition.on' : 'fleet:ignition.off');
}

export function speedText(speedKmh: number): string {
  return i18n.t('fleet:speed', { speed: Math.round(speedKmh) });
}

export function updatedText(fixTime: string): string {
  return i18n.t('fleet:updated', { time: formatExactTime(new Date(fixTime)) });
}
