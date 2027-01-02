import type { ReactNode } from 'react';
import { cn } from 'cn';
import { useTranslation } from 'react-i18next';

/** The two columns of panels in a long form. They become one when there is little room. */
export function FormColumns({
  left,
  right,
  busy = false,
}: {
  left: ReactNode;
  right: ReactNode;
  /** Dims the fields while the form saves. */
  busy?: boolean;
}) {
  const column = 'flex min-w-0 flex-col gap-3';
  return (
    <div className={cn('@container', busy && 'pointer-events-none opacity-60')}>
      <div className="grid items-start gap-3 p-3 wide:p-0 @min-[901px]:grid-cols-2">
        <div className={column}>{left}</div>
        <div className={column}>{right}</div>
      </div>
    </div>
  );
}

/** Counts the fields with a problem, because some can be out of view. */
export function FormNote({ errors }: { errors: object }) {
  const { t } = useTranslation();
  const count = Object.keys(errors).length;
  if (count === 0) return null;
  return (
    <p
      role="alert"
      className="body sticky top-20 z-10 mx-3 mt-3 rounded-xl border border-destructive bg-card px-4 py-3 text-destructive wide:top-16 wide:m-0 wide:px-5"
    >
      {t('form.fix', { count })}
    </p>
  );
}

/** Under a form, for its Remove button. */
export function FormEnd({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3 px-3 pb-4 wide:px-0 wide:py-2">{children}</div>;
}
