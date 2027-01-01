/* How every dropdown looks: Select, and the SearchPicker with its search box. */

/** The closed field. */
export const dropdownField =
  'flex h-(--control-height) w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-md border border-input bg-secondary px-3 text-left text-base/5.5 tracking-[0.01em] outline-offset-2 outline-ring enabled:hover:bg-accent focus-visible:outline-2 disabled:cursor-default disabled:border-border disabled:bg-card disabled:text-muted-foreground data-[state=open]:border-ring aria-invalid:border-destructive wide:text-[15px]/5.5';

/** The box that opens. */
export const dropdownList =
  'z-50 overflow-hidden rounded-lg border border-input bg-secondary text-foreground outline-none';

/** One choice. Add the highlight, whose attribute differs between Radix and cmdk. */
export const dropdownOption =
  'flex min-h-(--control-height) cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-base/5.5 tracking-[0.01em] outline-none select-none wide:text-[15px]/5.5 [&_svg]:shrink-0';
