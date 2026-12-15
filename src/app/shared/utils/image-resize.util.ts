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
