import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { from, Observable, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { shrinkImageIfLarge } from '@hau/shared/utils/image-resize.util';

export type UploadContextType = 'car' | 'maintenance' | 'maintenance_invoice' | 'document' | 'inspection' | 'journal' | 'trip_expense' | 'trip_moment';

/** Client-side shrink applied right before upload, per context (long edge px, JPEG quality). */
const UPLOAD_SHRINK: Partial<Record<UploadContextType, { maxDimension: number; quality: number }>> = {
  trip_moment: { maxDimension: 2560, quality: 0.85 },
  // Receipts stay sharp enough to read; the AI scan sends its own smaller copy.
  trip_expense: { maxDimension: 2400, quality: 0.9 },
};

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
   * Returns the fileId and fileKey on success.
   */
  uploadFile(file: File, contextType: UploadContextType, contextId?: number): Observable<UploadResult> {
    return from(this._prepare(file, contextType)).pipe(
      switchMap(prepared =>
        this._requestUploadUrl(prepared, contextType, contextId).pipe(
          switchMap(({ fileId, fileKey, uploadUrl }) =>
            from(this._putToR2(uploadUrl, prepared)).pipe(
              switchMap(() => this._confirmUpload(fileId)),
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

  // ── Private helpers ────────────────────────────────────────────────────────

  /** Shrinks big photos for the contexts that opt in (no-op when already small or not decodable). */
  private _prepare(file: File, contextType: UploadContextType): Promise<File> {
    const cfg = UPLOAD_SHRINK[contextType];
    return cfg ? shrinkImageIfLarge(file, cfg.maxDimension, cfg.quality) : Promise.resolve(file);
  }

  private _requestUploadUrl(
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

  private async _putToR2(signedUrl: string, file: File): Promise<void> {
    const response = await fetch(signedUrl, {
      method: 'PUT',
      body: file,
      headers: { 'Content-Type': file.type },
    });
    if (!response.ok) {
      throw new Error(`R2 upload failed: ${response.status} ${response.statusText}`);
    }
  }

  private _confirmUpload(fileId: number): Observable<ConfirmUploadResponse> {
    return this._http.post<ConfirmUploadResponse>(`${this._apiUrl}/upload/${fileId}/confirm`, {});
  }
}
