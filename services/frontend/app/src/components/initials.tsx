import { cn } from 'cn';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { initials } from '@/lib/format';

/** A person's photo, or their initials. It has no text for a screen reader, because the name is beside it. */
export function Initials({
  name,
  photoUrl,
  size = 'size-9 text-[13px]',
  className,
}: {
  name: string;
  /** The initials also show while it loads, and when it cannot. */
  photoUrl?: string | null;
  /** Classes for the circle and its letters. */
  size?: string;
  className?: string;
}) {
  return (
    <Avatar aria-hidden className={size}>
      {photoUrl && <AvatarImage src={photoUrl} alt="" className="object-cover" />}
      <AvatarFallback
        className={cn('border bg-accent text-[length:inherit] text-foreground', className)}
      >
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}
