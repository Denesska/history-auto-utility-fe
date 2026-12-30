import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { from, Observable, switchMap, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { shrinkImageIfLarge, stripImageMetadata } from '@hau/shared/utils/image-resize.util';

export type UploadContextType = 'car' | 'maintenance' | 'maintenance_invoice' | 'document' | 'inspection' | 'journal' | 'trip_expense' | 'trip_moment';

/** Client-side shrink applied right before upload, per context (long edge px, JPEG quality). */
const UPLOAD_SHRINK: Partial<Record<UploadContextType, { maxDimension: number; quality: number }>> = {
  trip_moment: { maxDimension: 2560, quality: 0.85 },
  // Receipts stay sharp enough to read; the AI scan sends its own smaller copy.
  trip_expense: { maxDimension: 2400, quality: 0.9 },
};

/**
 * Contexts whose images are always re-encoded WITHOUT metadata (EXIF / GPS), whatever their size: the privacy
 * policy promises trip photos (memories and receipts) never reach storage with their location. An image whose
 * metadata can't be removed fails the upload instead of going up as is.
 */
const STRIP_METADATA: ReadonlySet<UploadContextType> = new Set<UploadContextType>(['trip_moment', 'trip_expense']);

/** The storage refused or failed the file itself. */
export class R2UploadError extends Error {
  constructor(readonly status: number, statusText: string) {
    super(`R2 upload failed: ${status} ${statusText}`);
  }
}

export interface UploadResult {
  fileId: number;
  fileKey: string;
}

interface RequestUploadResponse {
  fileId: number;
  fileKey: string;
  uploadUrl: string;
  expiresIn: number;
}

interface ConfirmUploadResponse {
  fileId: number;
  fileKey: string;
  uploadedAt: string;
}

export interface ContextFile {
  fileId: number;
  fileKey: string;
  fileName: string;
  mimeType: string;
  size: number;
}

@Injectable({ providedIn: 'root' })
export class UploadService {
  private readonly _http = inject(HttpClient);
  private readonly _apiUrl = environment.apiUrl;

  /**
   * Full upload flow:
   *   1. Request signed PUT URL from backend
   *   2. PUT file directly to R2 (native fetch — bypasses the withCredentials interceptor)
   *   3. Confirm upload with backend
   *
   * Returns the fileId and fileKey on success. `onUploaded` runs once the file is in storage, so a
   * caller can retry just the confirmation (starting over then would upload it twice).
   */
  uploadFile(
    file: File,
    contextType: UploadContextType,
    contextId?: number,
    onUploaded?: (fileId: number) => void,
  ): Observable<UploadResult> {
    return from(this.prepare(file, contextType)).pipe(
      switchMap(prepared =>
        this.requestUpload(prepared, contextType, contextId).pipe(
          switchMap(({ fileId, fileKey, uploadUrl }) =>
            from(this.putFile(uploadUrl, prepared)).pipe(
              tap(() => onUploaded?.(fileId)),
              switchMap(() => this.confirmUpload(fileId)),
              switchMap(confirmed => [{ fileId: confirmed.fileId, fileKey }] as UploadResult[]),
            ),
          ),
        ),
      ),
    );
  }

  /** `download` asks the backend for a forced-download (Content-Disposition: attachment) URL. */
  getReadUrl(fileId: number, download = false): Observable<{ readUrl: string; expiresIn: number }> {
    return this._http.get<{ readUrl: string; expiresIn: number }>(
      `${this._apiUrl}/upload/${fileId}/url`,
      download ? { params: { download: '1' } } : {},
    );
  }

  getFilesForContext(contextType: UploadContextType, contextId: number): Observable<ContextFile[]> {
    return this._http.get<ContextFile[]>(`${this._apiUrl}/upload/context/${contextType}/${contextId}`);
  }

  deleteFile(fileId: number): Observable<void> {
    return this._http.delete<void>(`${this._apiUrl}/upload/${fileId}`);
  }

  // ── The steps of `uploadFile`, also run one by one by the outbox ────────────

  /**
   * Trip contexts: always strip metadata (and shrink). Other contexts that opt in: shrink big photos only
   * (no-op when already small or not decodable).
   */
  prepare(file: File, contextType: UploadContextType): Promise<File> {
    const cfg = UPLOAD_SHRINK[contextType];
    if (STRIP_METADATA.has(contextType)) {
      return stripImageMetadata(file, cfg?.maxDimension ?? 2560, cfg?.quality ?? 0.85);
    }
    return cfg ? shrinkImageIfLarge(file, cfg.maxDimension, cfg.quality) : Promise.resolve(file);
  }

  requestUpload(
    file: File,
    contextType: UploadContextType,
    contextId?: number,
  ): Observable<RequestUploadResponse> {
    return this._http.post<RequestUploadResponse>(`${this._apiUrl}/upload/request`, {
      originalFileName: file.name,
      mimeType: file.type,
      size: file.size,
      contextType,
      ...(contextId != null ? { contextId } : {}),
    });
  }

  async putFile(signedUrl: string, file: File, signal?: AbortSignal): Promise<void> {
    const response = await fetch(signedUrl, {
      method: 'PUT',
      body: file,
      headers: { 'Content-Type': file.type },
      signal,
    });
    if (!response.ok) {
      throw new R2UploadError(response.status, response.statusText);
    }
  }

  confirmUpload(fileId: number): Observable<ConfirmUploadResponse> {
    return this._http.post<ConfirmUploadResponse>(`${this._apiUrl}/upload/${fileId}/confirm`, {});
  }
}
