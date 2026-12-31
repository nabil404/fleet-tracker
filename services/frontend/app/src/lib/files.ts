import i18n from '@/i18n';

/** The API has the same limit. */
const MAX_BYTES = 10 * 1024 * 1024;
const IMAGES = ['image/jpeg', 'image/png', 'image/webp'];
const PDF = 'application/pdf';

export type FileUse = 'photo' | 'paper';

/** Named one by one, not as image/*, so that an iPhone turns its HEIC photos into JPEG. */
export const acceptedTypes = (use: FileUse): string[] => (use === 'paper' ? [...IMAGES, PDF] : IMAGES);

/** Why a file cannot be used, or undefined. */
export function fileProblem(file: File, use: FileUse): string | undefined {
  if (!acceptedTypes(use).includes(file.type)) {
    return i18n.t(use === 'paper' ? 'common:file.wrongPaperType' : 'common:file.wrongType');
  }
  if (file.size > MAX_BYTES) {
    return i18n.t('common:file.tooLarge', { size: MAX_BYTES / 1024 / 1024 });
  }
  return undefined;
}

/** The body of an upload. */
export function fileBody(file: File): FormData {
  const body = new FormData();
  body.append('file', file);
  return body;
}
