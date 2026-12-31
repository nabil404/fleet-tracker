import type { ReactNode } from 'react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { acceptedTypes, fileProblem, type FileUse } from '@/lib/files';
import { showFailed } from '@/lib/toast';

/** Looks like a button, and picks one file. It refuses a file that the API would refuse. */
export function FileButton({
  label,
  use,
  className,
  children,
  onPick,
}: {
  /** What the file is, for a screen reader. */
  label: string;
  use: FileUse;
  className?: string;
  children: ReactNode;
  onPick: (file: File) => void;
}) {
  return (
    <Button
      variant="secondary"
      className={cn('relative focus-within:outline-2', className)}
      asChild
    >
      <label>
        <input
          type="file"
          aria-label={label}
          accept={acceptedTypes(use).join()}
          className="absolute inset-0 cursor-pointer text-[0] opacity-0"
          onChange={({ target }) => {
            const file = target.files?.[0];
            // Otherwise picking the same file again does nothing.
            target.value = '';
            if (!file) return;
            const problem = fileProblem(file, use);
            if (problem) showFailed(problem);
            else onPick(file);
          }}
        />
        {children}
      </label>
    </Button>
  );
}
