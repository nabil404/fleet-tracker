import './depot-pin.css';

/** A square sign with the icon of the Depots tab. Its point marks the place. */
const SIGN = `
  <svg aria-hidden="true" viewBox="0 0 40 44">
    <path class="depot-sign" d="M10 2h20a6 6 0 0 1 6 6v20a6 6 0 0 1-6 6h-4l-6 8-6-8h-4a6 6 0 0 1-6-6V8a6 6 0 0 1 6-6z" />
    <path class="depot-house" transform="translate(9.2 7) scale(0.9)" d="M18 21V10a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1v11 M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 1.132-1.803l7.95-3.974a2 2 0 0 1 1.837 0l7.948 3.974A2 2 0 0 1 22 8z M6 13h12 M6 17h12" />
  </svg>
  <span class="depot-name row-title"></span>`;

/** The element of a marker with `anchor: 'bottom'`. It shows its name when it has `is-chosen`. */
export function createDepotPin(tag: 'button' | 'div'): HTMLElement {
  const element = document.createElement(tag);
  element.className = 'depot-pin';
  element.innerHTML = SIGN;
  return element;
}
