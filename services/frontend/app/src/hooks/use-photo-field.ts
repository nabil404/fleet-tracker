import { useEffect, useState } from 'react';

/** What a form does with a photo on Save: store this file, remove the saved one, or nothing. */
export type PhotoChange = File | 'remove' | null;

/** A photo that goes to the API on Save. `url` shows the picked file, or the saved photo. */
export function usePhotoField(
  value: PhotoChange,
  onChange: (value: PhotoChange) => void,
  saved: string | null,
) {
  /** Shows the picked file from this device. */
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => () => void (picked && URL.revokeObjectURL(picked)), [picked]);
  return {
    url: value instanceof File ? picked : value === 'remove' ? null : saved,
    pick: (file: File) => {
      setPicked(URL.createObjectURL(file));
      onChange(file);
    },
    remove: () => onChange(saved ? 'remove' : null),
  };
}
