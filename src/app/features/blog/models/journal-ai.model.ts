import { BlogCategory, VehicleEntryCategory } from './blog.model';

export type JournalAiAction = 'correct' | 'layout' | 'generate';

export interface BlogSeries {
  id: number;
  car_id: number;
  title: string;
  entry_count: number;
  last_entry_date: string | null;
}

export interface JournalQuota {
  daily_limit: number;
  daily_used: number;
  weekly_limit: number;
  weekly_used: number;
  remaining: number;
  limited_by: 'daily' | 'weekly' | null;
  retry_at: string | null;
}

export interface JournalAssistRequest {
  actions: JournalAiAction[];
  category: BlogCategory;
  title?: string;
  content_json?: Record<string, unknown>;
  images?: string[];
  cover?: string;
  car_id?: number;
  series_id?: number;
  entry_id?: number;
  date?: string;
  km?: number;
  vehicle_category?: VehicleEntryCategory;
  lang?: string;
}

export interface JournalTextChange {
  before: string;
  after: string;
}

export interface JournalAssistResult {
  title: string;
  content_json: Record<string, unknown>;
  changes: JournalTextChange[];
  tags: string[] | null;
  vehicle_category: VehicleEntryCategory | null;
  linked_entry_ids: number[];
  quota: JournalQuota;
}
