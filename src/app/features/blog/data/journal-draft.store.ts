import { Injectable } from '@angular/core';
import { BlogCategory, BlogTag, VehicleEntryCategory } from '../models/blog.model';

/** Everything the composer holds that would be lost if the app closed. */
export interface JournalDraft {
  category: BlogCategory;
  carId: number | null;
  seriesId: number | null;
  title: string;
  date: string;
  contentJson: Record<string, unknown> | null;
  vehicleCategory: VehicleEntryCategory | null;
  km: number | null;
  price: number | null;
  tags: BlogTag[];
  photos: { url: string; isDefault: boolean; caption?: string }[];
}

export interface StoredJournalDraft {
  savedAt: number;
  draft: JournalDraft;
}

const PREFIX = 'hau.journal.draft.v1';

/**
 * Autosave of the entry being written, on this device only. Keyed by user, so a shared browser
 * never offers one person's text to another. Storage problems never break writing.
 */
@Injectable({ providedIn: 'root' })
export class JournalDraftStore {
  key(userId: number | string, entry: string): string {
    return `${PREFIX}.${userId}.${entry}`;
  }

  read(key: string): StoredJournalDraft | null {
    try {
      const raw = localStorage.getItem(key);
      const stored = raw ? (JSON.parse(raw) as StoredJournalDraft) : null;
      return stored?.draft && typeof stored.savedAt === 'number' ? stored : null;
    } catch {
      return null;
    }
  }

  /** Returns false when the device refused to store it. */
  write(key: string, draft: JournalDraft): boolean {
    try {
      localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), draft } satisfies StoredJournalDraft));
      return true;
    } catch {
      return false;
    }
  }

  remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}
