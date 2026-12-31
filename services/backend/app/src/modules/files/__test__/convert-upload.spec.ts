import sharp from 'sharp';
import { convertUpload } from '../convert-upload';

const notAllowed = { code: 'FILE_TYPE_NOT_ALLOWED' };
const canvas = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: 'red' } });
const PDF = Buffer.from('%PDF-1.7 rest of the paper');

it('makes a driver photo a square WebP', async () => {
  const jpeg = await canvas(900, 600).jpeg().toBuffer();
  const { body, contentType } = await convertUpload(jpeg, 'photo');
  expect(contentType).toBe('image/webp');
  expect(await sharp(body).metadata()).toMatchObject({ format: 'webp', width: 512, height: 512 });
});

it('drops where a photo was taken, and turns it upright', async () => {
  const jpeg = await canvas(400, 200)
    .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '23/1 48/1 0/1' } })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
  expect((await sharp(jpeg).metadata()).exif).toBeDefined();
  const metadata = await sharp((await convertUpload(jpeg, 'paper')).body).metadata();
  expect(metadata).toMatchObject({ width: 200, height: 400 });
  expect([metadata.exif, metadata.xmp, metadata.orientation]).toEqual(Array(3).fill(undefined));
});

it('makes a large paper smaller, and never enlarges a small one', async () => {
  const size = async (width: number, height: number) => {
    const png = await canvas(width, height).png().toBuffer();
    const { body } = await convertUpload(png, 'paper');
    const metadata = await sharp(body).metadata();
    return [metadata.width, metadata.height];
  };
  expect(await size(4800, 2400)).toEqual([2400, 1200]);
  expect(await size(300, 200)).toEqual([300, 200]);
});

it('keeps a PDF as it is for a paper, and refuses it as a photo', async () => {
  expect(await convertUpload(PDF, 'paper')).toEqual({ body: PDF, contentType: 'application/pdf' });
  await expect(convertUpload(PDF, 'photo')).rejects.toMatchObject(notAllowed);
});

it.each([
  ['text', Buffer.from('hello')],
  ['an empty file', Buffer.alloc(0)],
  ['an SVG', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>')],
  ['a page', Buffer.from('<html><script>alert(1)</script></html>')],
  ['a broken JPEG', Buffer.from('\xff\xd8\xff\xe0 not really', 'latin1')],
])('refuses %s', async (_, bytes) => {
  await expect(convertUpload(bytes, 'paper')).rejects.toMatchObject(notAllowed);
});

it('refuses a small file that would unpack to a huge image', async () => {
  const bomb = await canvas(12_000, 6_000).png({ compressionLevel: 9 }).toBuffer();
  expect(bomb.length).toBeLessThan(1_000_000);
  await expect(convertUpload(bomb, 'photo')).rejects.toMatchObject(notAllowed);
});
