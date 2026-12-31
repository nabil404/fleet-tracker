/** Every list comes in pages. Ask for one with `?page=2&limit=20`. */
export type Page<T> = {
  data: T[];
  pagination: {
    /** The first page is 1. */
    page: number;
    limit: number;
    /** How many there are on all pages together. */
    total: number;
  };
};
