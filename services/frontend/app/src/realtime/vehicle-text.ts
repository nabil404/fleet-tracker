export function ignitionText(ignition: boolean | null): string {
  if (ignition === null) return 'Ignition: Not available';
  return ignition ? 'Ignition: On' : 'Ignition: Off';
}

export function speedText(speedKmh: number): string {
  return `${Math.round(speedKmh)} km/h`;
}

export function updatedText(fixTime: string): string {
  return `Updated ${new Date(fixTime).toLocaleTimeString('en-GB')}`;
}
