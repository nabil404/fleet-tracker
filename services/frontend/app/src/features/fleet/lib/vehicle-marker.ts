import type { PublicVehicle } from '@tracker/types/realtime';
import type { Marker } from 'maplibre-gl';

// The current stop on the route map (RoutePanel.tsx in features/auth), with its chevron
// turned to the heading.
const MARKER = `
  <svg aria-hidden="true" viewBox="-15 -15 30 30">
    <circle class="vehicle-glow" r="26" />
    <circle class="vehicle-dot" r="15" />
    <path class="vehicle-heading" d="M-4 2 L0 -4 L4 2" />
    <text class="vehicle-name row-title" x="32" y="5"></text>
  </svg>`;

/** The direction to show, in degrees from north. Null when the vehicle is stopped or sent none. */
export function headingOf({
  speedKmh,
  course,
}: Pick<PublicVehicle, 'speedKmh' | 'course'>): number | null {
  return isMoving(speedKmh) ? course : null;
}

/** Agrees with the speed on screen, which is in whole km/h. */
function isMoving(speedKmh: number): boolean {
  return Math.round(speedKmh) > 0;
}

export function createVehicleElement(): HTMLElement {
  const element = document.createElement('div');
  element.className = 'vehicle-marker';
  element.setAttribute('role', 'button');
  element.innerHTML = MARKER;
  return element;
}

export function updateVehicleElement(element: HTMLElement, vehicle: PublicVehicle): void {
  const heading = headingOf(vehicle);
  element.setAttribute('aria-label', vehicle.vehicleName);
  element.classList.toggle('is-moving', isMoving(vehicle.speedKmh));
  element.classList.toggle('has-heading', heading !== null);
  element.style.setProperty('--heading', `${heading ?? 0}deg`);
  element.querySelector('.vehicle-name')!.textContent = vehicle.vehicleName;
}

/** Shows the marker's popup while the mouse is over it. A tap or Enter still opens and closes it. */
export function openPopupOnHover(
  marker: Pick<Marker, 'getElement' | 'getPopup' | 'togglePopup'>,
): void {
  const element = marker.getElement();
  let hovered = false;
  element.addEventListener('pointerenter', (event) => {
    // A tap also enters, and its click would then close the popup again.
    if (event.pointerType !== 'mouse') return;
    hovered = true;
    if (!marker.getPopup().isOpen()) marker.togglePopup();
  });
  element.addEventListener('pointerleave', () => {
    if (!hovered) return;
    hovered = false;
    marker.getPopup().remove();
  });
  // MapLibre closes an open popup when its marker is clicked.
  element.addEventListener('click', (event) => {
    if (hovered) event.stopPropagation();
  });
}
