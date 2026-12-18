/**
 * Downscales/compresses an image client-side via canvas before upload — keeps
 * phone-camera photos (often 8-12 MB) well under upload/API size limits.
 * Falls back to the original file if the image fails to decode.
 *
 * Decoding is the expensive half, and on a phone it happens on the main
 * thread: a 12 MP JPEG through `new Image()` freezes the UI long enough that
 * any spinner next to it stops animating. `createImageBitmap` hands the decode
 * to the browser's own worker, so the busy state stays alive while it runs —
 * hence it's tried first, with the `Image` path kept as the fallback for
 * WebViews that don't have it.
 */
export function resizeImage(file: File, maxDimension: number, quality: number): Promise<File> {
    return decodeViaBitmap(file)
        .catch(() => decodeViaImage(file))
        .then(source => encode(source, file, maxDimension, quality))
        .catch(() => file);
}

/** Reads a (already resized) file into a `data:` URL for use as an <img> src. */
export function readAsDataUrl(file: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
    });
}

type DecodedImage = ImageBitmap | HTMLImageElement;

function decodeViaBitmap(file: File): Promise<ImageBitmap> {
    if (typeof createImageBitmap !== 'function') {
        return Promise.reject(new Error('createImageBitmap unavailable'));
    }
    return createImageBitmap(file);
}

function decodeViaImage(file: File): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
            URL.revokeObjectURL(url);
            resolve(img);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('decode failed'));
        };
        img.src = url;
    });
}

function encode(source: DecodedImage, original: File, maxDimension: number, quality: number): Promise<File> {
    const width = source.width;
    const height = source.height;
    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
    if (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap) {
        source.close();
    }

    return new Promise(resolve => {
        canvas.toBlob(
            blob => resolve(blob ? new File([blob], original.name, { type: 'image/jpeg' }) : original),
            'image/jpeg',
            quality,
        );
    });
}

/**
 * Shrinks a photo only when it is worth it: longer edge above `maxDimension` or file above `maxBytes`.
 * Unlike `resizeImage` it honours EXIF orientation explicitly (the output has no EXIF, so the pixels must
 * already be upright), keeps the original base name with a `.jpg` extension, and hands the original back
 * untouched when it is small enough, can't be decoded (e.g. HEIC in a browser without support) or would not get smaller.
 * Read EXIF (date / GPS) from the ORIGINAL file before calling it — the result carries none.
 */
export async function shrinkImageIfLarge(
    file: File,
    maxDimension: number,
    quality: number,
    maxBytes = 1.5 * 1024 * 1024,
): Promise<File> {
    if (!file.type.startsWith('image/') || typeof createImageBitmap !== 'function') return file;
    let bitmap: ImageBitmap;
    try {
        bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
        return file;
    }
    try {
        const longEdge = Math.max(bitmap.width, bitmap.height);
        if (longEdge <= maxDimension && file.size <= maxBytes) return file;
        const scale = Math.min(1, maxDimension / longEdge);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (!blob || (scale === 1 && blob.size >= file.size)) return file;
        const base = file.name.replace(/\.[^./\\]+$/, '') || 'photo';
        return new File([blob], `${base}.jpg`, { type: 'image/jpeg', lastModified: file.lastModified });
    } catch {
        return file;
    } finally {
        bitmap.close();
    }
}

/** Thrown when an image's metadata (EXIF incl. GPS, XMP, IPTC) can't be removed: the file must not be uploaded as is. */
export class ImageMetadataError extends Error {
    constructor(message = 'Image metadata could not be removed') {
        super(message);
        this.name = 'ImageMetadataError';
    }
}

/**
 * Returns a copy of an image WITHOUT metadata (EXIF incl. GPS coordinates, XMP, IPTC, embedded MPF images),
 * whatever its size — the privacy policy promises trip photos never leave the device with their location.
 *
 * - Always re-encodes through a canvas (orientation applied, long edge capped at `maxDimension`, JPEG at
 *   `quality`): a canvas never carries the source's metadata.
 * - When the browser can't decode the file (e.g. HEIC without support), JPEG and PNG are stripped losslessly at
 *   byte level instead; any other undecodable image rejects with {@link ImageMetadataError} (callers treat it like
 *   a failed upload / scan).
 * - Non-images (PDF, ...) are returned unchanged.
 *
 * Read EXIF (date / GPS) for prefill from the ORIGINAL file before calling it.
 */
export async function stripImageMetadata(file: File, maxDimension: number, quality: number): Promise<File> {
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    const kind = sniffImage(head);
    if (!file.type.startsWith('image/') && kind === null) return file;

    const decoded = await decodeOriented(file).catch(() => null);
    if (decoded) {
        const blob = await encodeStrict(decoded, maxDimension, quality).catch(() => null);
        if (blob) return new File([blob], jpegName(file.name), { type: 'image/jpeg', lastModified: file.lastModified });
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const stripped = kind === 'jpeg' ? stripJpegMetadata(bytes) : kind === 'png' ? stripPngMetadata(bytes) : null;
    if (!stripped) throw new ImageMetadataError();
    return new File([stripped], file.name, {
        type: kind === 'jpeg' ? 'image/jpeg' : 'image/png',
        lastModified: file.lastModified,
    });
}

function sniffImage(b: Uint8Array): 'jpeg' | 'png' | null {
    if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
    if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
    return null;
}

function jpegName(name: string): string {
    return `${name.replace(/\.[^./\\]+$/, '') || 'photo'}.jpg`;
}

async function decodeOriented(file: File): Promise<DecodedImage> {
    if (typeof createImageBitmap === 'function') {
        try {
            return await createImageBitmap(file, { imageOrientation: 'from-image' });
        } catch {
            // fall through to the <img> decoder
        }
    }
    return decodeViaImage(file);
}

function encodeStrict(source: DecodedImage, maxDimension: number, quality: number): Promise<Blob> {
    try {
        const width = source.width;
        const height = source.height;
        if (!width || !height) return Promise.reject(new Error('empty image'));
        const scale = Math.min(1, maxDimension / Math.max(width, height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
        return new Promise((resolve, reject) =>
            canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('encode failed'))), 'image/jpeg', quality),
        );
    } finally {
        if (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap) source.close();
    }
}

function concat(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) {
        out.set(p, o);
        o += p.length;
    }
    return out;
}

function startsWithAscii(b: Uint8Array, offset: number, text: string): boolean {
    if (offset + text.length > b.length) return false;
    for (let k = 0; k < text.length; k++) if (b[offset + k] !== text.charCodeAt(k)) return false;
    return true;
}

/**
 * Lossless JPEG metadata strip: drops every APPn segment except JFIF (APP0), the ICC colour profile (APP2) and
 * Adobe (APP14), drops comments, and cuts everything after EOI (MPF / depth images appended by phones carry
 * their own EXIF). Returns null when the bytes are not a well-formed JPEG.
 */
export function stripJpegMetadata(b: Uint8Array): Uint8Array<ArrayBuffer> | null {
    if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
    const out: Uint8Array[] = [b.subarray(0, 2)];
    let i = 2;
    while (i < b.length) {
        if (b[i] !== 0xff) return null;
        const marker = b[i + 1];
        if (marker === undefined) return null;
        if (marker === 0xff) {
            i++; // fill byte
            continue;
        }
        if (marker === 0xd9) {
            out.push(b.subarray(i, i + 2));
            return concat(out);
        }
        if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
            out.push(b.subarray(i, i + 2));
            i += 2;
            continue;
        }
        if (i + 4 > b.length) return null;
        const len = (b[i + 2] << 8) | b[i + 3];
        const end = i + 2 + len;
        if (len < 2 || end > b.length) return null;
        if (marker === 0xda) {
            // Start of scan: header, then entropy-coded data up to the next real marker.
            let j = end;
            while (j < b.length) {
                if (b[j] === 0xff && j + 1 < b.length) {
                    const n = b[j + 1];
                    if (n === 0x00 || (n >= 0xd0 && n <= 0xd7)) {
                        j += 2;
                        continue;
                    }
                    if (n === 0xff) {
                        j++;
                        continue;
                    }
                    break;
                }
                j++;
            }
            out.push(b.subarray(i, j));
            i = j;
            continue;
        }
        const isApp = marker >= 0xe0 && marker <= 0xef;
        const keep = isApp
            ? (marker === 0xe0 && (startsWithAscii(b, i + 4, 'JFIF\0') || startsWithAscii(b, i + 4, 'JFXX\0'))) ||
              (marker === 0xe2 && startsWithAscii(b, i + 4, 'ICC_PROFILE\0')) ||
              (marker === 0xee && startsWithAscii(b, i + 4, 'Adobe'))
            : marker !== 0xfe; // COM
        if (keep) out.push(b.subarray(i, end));
        i = end;
    }
    return null; // no EOI
}

const PNG_METADATA_CHUNKS = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);

/** Lossless PNG metadata strip (eXIf / text / time chunks; stops at IEND). Null when not a well-formed PNG. */
export function stripPngMetadata(b: Uint8Array): Uint8Array<ArrayBuffer> | null {
    if (b.length < 8 || !(b[0] === 0x89 && startsWithAscii(b, 1, 'PNG\r\n\x1a\n'))) return null;
    const out: Uint8Array[] = [b.subarray(0, 8)];
    let i = 8;
    while (i + 12 <= b.length) {
        const len = ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
        const type = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
        const end = i + 12 + len;
        if (end > b.length) return null;
        if (!PNG_METADATA_CHUNKS.has(type)) out.push(b.subarray(i, end));
        if (type === 'IEND') return concat(out);
        i = end;
    }
    return null;
}
