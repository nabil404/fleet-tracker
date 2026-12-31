export type PageNumber = number | 'gap';

/**
 * The pages to list as buttons: the first, the last and those beside the current one. Near
 * either end it lists four in a row, so the buttons move less. A gap never hides only one page.
 */
export function pageNumbers(current: number, last: number): PageNumber[] {
  const shown = Array.from({ length: last }, (_, index) => index + 1).filter(
    (page) =>
      page === 1 ||
      page === last ||
      Math.abs(page - current) <= 1 ||
      (current <= 3 && page <= 4) ||
      (current >= last - 2 && page >= last - 3),
  );
  return shown.flatMap((page, index): PageNumber[] => {
    const hidden = index === 0 ? 0 : page - shown[index - 1] - 1;
    if (hidden === 0) return [page];
    return [hidden === 1 ? page - 1 : 'gap', page];
  });
}
