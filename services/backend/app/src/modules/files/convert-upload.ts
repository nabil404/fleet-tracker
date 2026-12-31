import sharp from 'sharp';
import { CodedException } from '@/common/errors/coded.exception';

export type UploadUse = 'photo' | 'paper';
export type Converted = { body: Buffer; contentType: 'image/webp' | 'application/pdf' };

/** Enough for a 50-megapixel phone. A small file can claim far more, to fill the memory. */
const MAX_PIXELS = 60_000_000;
const PHOTO_SIDE = 512;
const PAPER_SIDE = 2400;

/**
 * Makes an upload safe to keep. It goes by the content, because the browser's file name and
 * type can say anything. Images are drawn again, which drops the place a photo was taken and
 * anything else hidden in the file.
 */
export async function convertUpload(bytes: Buffer, use: UploadUse): Promise<Converted> {
  if (use === 'paper' && isPdf(bytes)) return { body: bytes, contentType: 'application/pdf' };
  // Checked first, so that sharp never opens the many other formats it knows.
  if (!isImage(bytes)) throw notAllowed();
  try {
    const image = sharp(bytes, { limitInputPixels: MAX_PIXELS }).autoOrient();
    const resized =
      use === 'photo'
        ? image.resize(PHOTO_SIDE, PHOTO_SIDE, { fit: 'cover' })
        : image.resize(PAPER_SIDE, PAPER_SIDE, { fit: 'inside', withoutEnlargement: true });
    return { body: await resized.webp({ quality: 82 }).toBuffer(), contentType: 'image/webp' };
  } catch {
    throw notAllowed();
  }
}

const startsWith = (bytes: Buffer, text: string, at = 0) =>
  bytes.toString('latin1', at, at + text.length) === text;

const isPdf = (bytes: Buffer) => startsWith(bytes, '%PDF-');

const isImage = (bytes: Buffer) =>
  startsWith(bytes, '\xff\xd8\xff') ||
  startsWith(bytes, '\x89PNG\r\n\x1a\n') ||
  (startsWith(bytes, 'RIFF') && startsWith(bytes, 'WEBP', 8));

const notAllowed = () =>
  new CodedException(415, 'FILE_TYPE_NOT_ALLOWED', 'This file cannot be read or is not allowed');
