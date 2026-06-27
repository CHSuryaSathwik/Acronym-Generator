import type { AcronymResult } from '../types';

declare const XLSX: {
  utils: {
    book_new: () => unknown;
    json_to_sheet: (data: unknown[]) => unknown;
    book_append_sheet: (wb: unknown, ws: unknown, name: string) => void;
  };
  writeFile: (wb: unknown, name: string) => void;
};

function dl3(filename: string, content: string, mime: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type: mime }));
  a.download = filename;
  a.click();
}

export function exportData(fmt: string, data: AcronymResult[], label: string) {
  if (!data.length) return false;
  const stamp = new Date().toISOString().slice(0, 10);
  if (fmt === 'csv') {
    const rows = [
      ['Acronym', 'Full Form', 'Category', 'Confidence', 'Source'],
      ...data.map(r => [r.acronym, r.full || '', r.category || '', String(r.confidence || ''), r.source || ''])
    ];
    dl3(`AGLIS_${label}_${stamp}.csv`, rows.map(r => r.map(v => `"${(v || '').replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv');
  } else if (fmt === 'xlsx') {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(data.map(r => ({
      'Acronym': r.acronym, 'Full Form': r.full || '', 'Category': r.category || '',
      'Confidence': r.confidence || '', 'Source': r.source || ''
    })));
    XLSX.utils.book_append_sheet(wb, ws, 'Acronyms');
    XLSX.writeFile(wb, `AGLIS_${label}_${stamp}.xlsx`);
  } else if (fmt === 'json') {
    dl3(`AGLIS_${label}_${stamp}.json`, JSON.stringify({ generated: new Date().toISOString(), total: data.length, source: label, acronyms: data }, null, 2), 'application/json');
  } else if (fmt === 'txt') {
    let t = `AGLIS DocScan — Acronym Export\nSource: ${label} | Date: ${stamp}\n${'='.repeat(60)}\n\n`;
    data.forEach(r => { t += `${(r.acronym || '').padEnd(16)}${(r.full || '').slice(0, 50).padEnd(52)}${(r.category || '').padEnd(14)}\n`; });
    dl3(`AGLIS_${label}_${stamp}.txt`, t, 'text/plain');
  }
  return true;
}
