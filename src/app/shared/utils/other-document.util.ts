import { DocumentDto } from '@hau/autogenapi/models';

/**
 * The "OTHER" document type: any personal file kept on a car. The rules mirror the
 * backend's `upload/document-upload.rules.ts`, which is the one that enforces them.
 */
export const OTHER_DOCUMENT_TYPE = 'OTHER';
export const MAX_OTHER_FILE_SIZE = 5 * 1024 * 1024;

const BASE_MIME_BY_EXTENSION: Record<string, string> = {
    pdf: 'application/pdf',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
};

/** Office/text formats, accepted only on OTHER documents; always downloaded, never previewed. */
const ATTACHMENT_MIME_BY_EXTENSION: Record<string, string> = {
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    odt: 'application/vnd.oasis.opendocument.text',
    ods: 'application/vnd.oasis.opendocument.spreadsheet',
    rtf: 'application/rtf',
    txt: 'text/plain',
    csv: 'text/csv',
};

export const BASE_FILE_ACCEPT = Object.keys(BASE_MIME_BY_EXTENSION).map(e => `.${e}`).join(',');
export const OTHER_FILE_ACCEPT = Object.keys({ ...BASE_MIME_BY_EXTENSION, ...ATTACHMENT_MIME_BY_EXTENSION })
    .map(e => `.${e}`)
    .join(',');

function extensionOf(fileName: string): string {
    return fileName.split('.').pop()?.toLowerCase() ?? '';
}

export function isAttachmentOnlyFile(fileName: string | null | undefined): boolean {
    return !!fileName && extensionOf(fileName) in ATTACHMENT_MIME_BY_EXTENSION;
}

export function isSupportedDocumentFile(file: File, documentType: string | null): boolean {
    if (isAttachmentOnlyFile(file.name)) return documentType === OTHER_DOCUMENT_TYPE;
    return Object.values(BASE_MIME_BY_EXTENSION).includes(file.type);
}

/** Browsers report an empty or odd MIME type for Office/CSV files: the extension decides. */
export function withDocumentMimeType(file: File): File {
    const ext = extensionOf(file.name);
    const type = ATTACHMENT_MIME_BY_EXTENSION[ext] ?? BASE_MIME_BY_EXTENSION[ext];
    if (!type || type === file.type) return file;
    return new File([file], file.name, { type, lastModified: file.lastModified });
}

/** The user's own name for an OTHER document; null means "use the type's label". */
export function customDocTitle(doc: Pick<DocumentDto, 'document_type' | 'title'>): string | null {
    return doc.document_type === OTHER_DOCUMENT_TYPE ? doc.title?.trim() || null : null;
}
