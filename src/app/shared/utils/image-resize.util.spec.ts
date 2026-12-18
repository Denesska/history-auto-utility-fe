import { ImageMetadataError, stripImageMetadata, stripJpegMetadata, stripPngMetadata } from './image-resize.util';

const ascii = (text: string): number[] => Array.from(text, c => c.charCodeAt(0));
const seg = (marker: number, payload: number[]): number[] => {
  const len = payload.length + 2;
  return [0xff, marker, len >> 8, len & 0xff, ...payload];
};
const contains = (bytes: Uint8Array, text: string): boolean => new TextDecoder('latin1').decode(bytes).includes(text);

/** SOI, JFIF, EXIF with a GPS tag name, XMP, comment, DQT, SOS + entropy data (with stuffed FF00 and RST), EOI, appended MPF image. */
function fakeJpeg(): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8,
    ...seg(0xe0, [...ascii('JFIF'), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]),
    ...seg(0xe1, [...ascii('Exif'), 0, 0, ...ascii('GPSLatitude 44.43')]),
    ...seg(0xe1, [...ascii('http://ns.adobe.com/xap/1.0/'), 0, ...ascii('<x:xmpmeta/>')]),
    ...seg(0xe2, [...ascii('ICC_PROFILE'), 0, 1, 1, 9, 9]),
    ...seg(0xfe, ascii('secret comment')),
    ...seg(0xdb, [0, ...new Array(64).fill(1)]),
    ...seg(0xda, [1, 1, 0, 0, 63, 0]),
    0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56,
    0xff, 0xd9,
    // Appended MPF secondary image with its own EXIF.
    0xff, 0xd8, ...seg(0xe1, [...ascii('Exif'), 0, 0, ...ascii('GPS')]), 0xff, 0xd9,
  ]);
}

describe('stripJpegMetadata', () => {
  it('drops EXIF / XMP / comments and data after EOI, keeps JFIF, ICC and the image data', () => {
    const out = stripJpegMetadata(fakeJpeg())!;
    expect(out).not.toBeNull();
    expect(contains(out, 'Exif')).toBeFalse();
    expect(contains(out, 'GPS')).toBeFalse();
    expect(contains(out, 'xmpmeta')).toBeFalse();
    expect(contains(out, 'secret comment')).toBeFalse();
    expect(contains(out, 'JFIF')).toBeTrue();
    expect(contains(out, 'ICC_PROFILE')).toBeTrue();
    expect(Array.from(out.subarray(0, 2))).toEqual([0xff, 0xd8]);
    expect(Array.from(out.subarray(out.length - 2))).toEqual([0xff, 0xd9]);
    // Entropy data (incl. the stuffed FF00 and the RST marker) survives untouched.
    expect(Array.from(out.subarray(out.length - 9, out.length - 2))).toEqual([0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56]);
  });

  it('returns null for bytes that are not a well-formed JPEG', () => {
    expect(stripJpegMetadata(new Uint8Array([1, 2, 3, 4]))).toBeNull();
    expect(stripJpegMetadata(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x40, 0x01]))).toBeNull(); // truncated segment
    expect(stripJpegMetadata(new Uint8Array([0xff, 0xd8, ...seg(0xe0, ascii('JFIF\0'))]))).toBeNull(); // no EOI
  });
});

describe('stripPngMetadata', () => {
  const chunk = (type: string, data: number[]): number[] => [
    0, 0, data.length >> 8, data.length & 0xff, ...ascii(type), ...data, 0, 0, 0, 0,
  ];
  const png = new Uint8Array([
    0x89, ...ascii('PNG\r\n\x1a\n'),
    ...chunk('IHDR', new Array(13).fill(0)),
    ...chunk('eXIf', ascii('GPS 44.43')),
    ...chunk('tEXt', ascii('Comment\0where')),
    ...chunk('IDAT', [1, 2, 3]),
    ...chunk('IEND', []),
    ...ascii('trailing GPS'),
  ]);

  it('drops eXIf / text chunks and anything after IEND', () => {
    const out = stripPngMetadata(png)!;
    expect(out).not.toBeNull();
    expect(contains(out, 'GPS')).toBeFalse();
    expect(contains(out, 'where')).toBeFalse();
    expect(contains(out, 'IHDR')).toBeTrue();
    expect(contains(out, 'IDAT')).toBeTrue();
    expect(contains(out, 'IEND')).toBeTrue();
  });

  it('returns null for a non-PNG', () => {
    expect(stripPngMetadata(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))).toBeNull();
  });
});

describe('stripImageMetadata', () => {
  it('returns non-images unchanged', async () => {
    const pdf = new File([new Uint8Array(ascii('%PDF-1.7 ...'))], 'bill.pdf', { type: 'application/pdf' });
    expect(await stripImageMetadata(pdf, 1600, 0.7)).toBe(pdf);
  });

  it('re-encodes a decodable image as a metadata-free JPEG', async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 40;
    canvas.height = 20;
    canvas.getContext('2d')!.fillRect(0, 0, 40, 20);
    const blob = await new Promise<Blob>(resolve => canvas.toBlob(b => resolve(b!), 'image/png'));
    const out = await stripImageMetadata(new File([blob], 'photo.png', { type: 'image/png' }), 1600, 0.8);
    expect(out.type).toBe('image/jpeg');
    expect(out.name).toBe('photo.jpg');
    const bytes = new Uint8Array(await out.arrayBuffer());
    expect(Array.from(bytes.subarray(0, 2))).toEqual([0xff, 0xd8]);
    expect(contains(bytes, 'Exif')).toBeFalse();
  });

  it('falls back to the byte-level strip for an undecodable JPEG', async () => {
    const out = await stripImageMetadata(new File([fakeJpeg() as Uint8Array<ArrayBuffer>], 'x.jpg', { type: 'image/jpeg' }), 1600, 0.8);
    const bytes = new Uint8Array(await out.arrayBuffer());
    expect(contains(bytes, 'GPS')).toBeFalse();
    expect(out.type).toBe('image/jpeg');
  });

  it('rejects an undecodable image it cannot strip', async () => {
    const heic = new File([new Uint8Array(ascii('....ftypheic GPS'))], 'x.heic', { type: 'image/heic' });
    await expectAsync(stripImageMetadata(heic, 1600, 0.8)).toBeRejectedWithError(ImageMetadataError);
  });
});
