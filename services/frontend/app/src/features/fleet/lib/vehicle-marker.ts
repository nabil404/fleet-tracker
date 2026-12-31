import type { PublicVehicle } from '@tracker/types/realtime';
import type { Marker } from 'maplibre-gl';

// A truck from above, facing north. The body is the cab, the mirrors and the cargo box. Draw
// all three clockwise, or they cut holes in each other where they overlap.
const MARKER = `
  <svg aria-hidden="true" viewBox="-22 -22 44 44">
    <circle class="vehicle-glow" r="26" />
    <g class="vehicle-truck">
      <path class="vehicle-body" d="
        M-8.5 -5 V-15 Q-8.5 -20 -4 -20 H4 Q8.5 -20 8.5 -15 V-5 Z
        M-10.2 -14 H10.2 a1.3 1.3 0 0 1 1.3 1.3 v1.9 a1.3 1.3 0 0 1 -1.3 1.3
        H-10.2 a1.3 1.3 0 0 1 -1.3 -1.3 v-1.9 a1.3 1.3 0 0 1 1.3 -1.3 Z
        M-8.5 -7 H8.5 a2.5 2.5 0 0 1 2.5 2.5 V17.5 a2.5 2.5 0 0 1 -2.5 2.5
        H-8.5 a2.5 2.5 0 0 1 -2.5 -2.5 V-4.5 a2.5 2.5 0 0 1 2.5 -2.5 Z" />
      <path class="vehicle-windscreen" d="M-6.8 -9.5 L-5.8 -15 Q0 -17.6 5.8 -15 L6.8 -9.5 Z" />
      <path class="vehicle-ribs" d="M-9.3 -6 H9.3 M-5.5 2.5 H5.5 M-5.5 8 H5.5 M-5.5 13.5 H5.5" />
    </g>
    <text class="vehicle-name row-title" x="32" y="5"></text>
  </svg>`;

/** The direction of travel, in degrees from north. Null when the vehicle is stopped or sent none. */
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
  // Without a new heading, the truck keeps facing the way it last went.
  if (heading !== null) element.style.setProperty('--heading', `${heading}deg`);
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
