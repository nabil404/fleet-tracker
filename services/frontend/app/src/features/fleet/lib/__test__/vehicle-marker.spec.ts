// @vitest-environment jsdom
import type { Marker, Popup } from 'maplibre-gl';
import { expect, it } from 'vitest';
import { createVehicleElement, headingOf, openPopupOnHover } from '../vehicle-marker';

it('shows the direction of a moving vehicle, north included', () => {
  expect(headingOf({ speedKmh: 40, course: 270 })).toBe(270);
  expect(headingOf({ speedKmh: 40, course: 0 })).toBe(0);
});

it('shows no direction when the device sent none', () => {
  expect(headingOf({ speedKmh: 40, course: null })).toBeNull();
});

it('shows no direction for a vehicle whose speed reads 0 km/h', () => {
  expect(headingOf({ speedKmh: 0.4, course: 90 })).toBeNull();
});

/** A marker on a map. Like MapLibre, the map toggles the popup when a click reaches it. */
function markerOnMap() {
  let open = false;
  const element = createVehicleElement();
  const map = document.createElement('div');
  map.append(element);
  const togglePopup = () => void (open = !open);
  map.addEventListener('click', togglePopup);
  const popup = { isOpen: () => open, remove: () => void (open = false) };
  openPopupOnHover({
    getElement: () => element,
    getPopup: () => popup as unknown as Popup,
    togglePopup: togglePopup as unknown as Marker['togglePopup'],
  });
  const send = (type: string, pointerType: string) =>
    element.dispatchEvent(new PointerEvent(type, { pointerType, bubbles: type === 'click' }));
  return { send, isOpen: () => open };
}

it('shows the popup while the mouse is over the vehicle, clicked or not', () => {
  const { send, isOpen } = markerOnMap();
  send('pointerenter', 'mouse');
  expect(isOpen()).toBe(true);
  send('click', 'mouse');
  expect(isOpen()).toBe(true);
  send('pointerleave', 'mouse');
  expect(isOpen()).toBe(false);
});

it('opens the popup with one tap and closes it with the next', () => {
  const { send, isOpen } = markerOnMap();
  const tap = () => {
    for (const type of ['pointerenter', 'pointerleave', 'click']) send(type, 'touch');
  };
  tap();
  expect(isOpen()).toBe(true);
  tap();
  expect(isOpen()).toBe(false);
});
