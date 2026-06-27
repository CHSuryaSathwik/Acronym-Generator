export type KBEntry = [string, string, string]; // [acronym, fullForm, category]

export interface AcronymResult {
  acronym: string;
  full: string;
  confidence: number;
  source: string;
  category: string;
}

export interface ImportPreviewItem {
  acronym: string;
  full: string;
  category: string;
  dup: boolean;
}

export interface GeneratedAcronym {
  pt: string;
  label: string;
  map: { letter: string; word: string; html: string }[];
  acro: string;
}

export interface SmartSuggestResult {
  known: { acronym: string; full: string; domain: string }[];
  similar: { acronym: string; full: string; domain: string }[];
  suggestions: { acronym: string; full: string; note: string }[];
}

export type ToastType = 's' | 'w' | 'e';
export type SortDir = 'asc' | 'desc' | '';
export type ActiveTab = 'extract' | 'generate' | 'smart' | 'kb' | 'import' | 'download' | 'saved';
export type DownloadOpt = 'all' | 'cat' | 'results' | 'saved';
