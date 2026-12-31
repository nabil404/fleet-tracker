import { CircleAlertIcon } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';

/** Asks before something that is hard to take back. The safe choice has the focus. */
export function ConfirmPopup({
  open,
  title,
  text,
  yes,
  no,
  onYes,
  onNo,
}: {
  open: boolean;
  title: string;
  text: string;
  yes: string;
  no: string;
  onYes: () => void;
  onNo: () => void;
}) {
  return (
    // An ordinary button for Yes, so that only No and Escape close it this way.
    <AlertDialog open={open} onOpenChange={onNo}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <CircleAlertIcon aria-hidden className="text-destructive" strokeWidth={1.75} />
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{text}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{no}</AlertDialogCancel>
          <Button variant="destructive" onClick={onYes}>
            {yes}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
