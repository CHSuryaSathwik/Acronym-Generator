import type { AcronymResult, KBEntry } from '../types';

const STOP = new Set(['a','an','the','of','for','and','or','in','on','at','to','by','as','is','its','from','with','de','van','der']);

export function pTab(text: string): AcronymResult[] {
  const res: AcronymResult[] = [], seen = new Set<string>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.length < 4) continue;
    if (/^(Introduction to|Page\s*\d+|^\d+\s*$|^[A-Z]\s*$)/i.test(line)) continue;
    let a = '', f = '';
    if (line.includes('\t')) {
      const p = line.split('\t'); const aa = p[0].trim(); const ff = p.slice(1).join(' ').trim();
      if (/^[A-Z][A-Z0-9\/\-&+]{0,14}$/.test(aa) && ff.length >= 4) { a = aa; f = ff; }
    }
    if (!a) { const m1 = line.match(/^([A-Z][A-Z0-9\/\-&+]{0,14})\s{2,}(.{4,})$/); if (m1) { a = m1[1]; f = m1[2]; } }
    if (!a) { const m2 = line.match(/^([A-Z][A-Z0-9\/\-&+]{0,14})\s*:\s*(.{4,})$/); if (m2) { a = m2[1]; f = m2[2]; } }
    if (!a) { const m3 = line.match(/^([A-Z][A-Z0-9\/\-&+]{0,14})\s*[–—-]\s*(.{4,})$/); if (m3) { a = m3[1]; f = m3[2]; } }
    if (!a) { const m4 = line.match(/^([A-Z][A-Z0-9]{1,14})\s+([A-Z][a-zA-Z].{3,})$/); if (m4) { a = m4[1]; f = m4[2]; } }
    if (!a && line.includes(',')) {
      const p = line.split(','); const aa = p[0].trim(); const ff = p.slice(1).join(',').trim();
      if (/^[A-Z][A-Z0-9\/\-&]{0,14}$/.test(aa) && ff.length >= 4) { a = aa; f = ff; }
    }
    if (!a || !f) continue;
    f = f.replace(/\s*\([A-Z]{2}-\d+\)\s*$/, '').replace(/\s+/g, ' ').trim();
    if (/^\d+$/.test(a)) continue;
    if (seen.has(a)) continue;
    seen.add(a);
    res.push({ acronym: a, full: f, confidence: 97, source: 'Tabular', category: '' });
  }
  return res;
}

function vPair(a: string, f: string): boolean {
  if (!a || !f) return false;
  if (!/^[A-Z]{2,15}$/.test(a)) return false;
  if (f.trim().length < 4) return false;
  const ws = f.trim().split(/[\s\-\/]+/).filter(w => w.length > 0);
  if (!ws.length) return false;
  const allInit = ws.map(w => w[0] ? w[0].toUpperCase() : '').join('');
  const sigInit = ws.filter(w => !STOP.has(w.toLowerCase())).map(w => w[0] ? w[0].toUpperCase() : '').join('');
  function isSub(acro: string, seq: string) { let i = 0; for (const c of seq) { if (c === acro[i]) i++; if (i === acro.length) return true; } return false; }
  const firstSigWord = ws.find(w => !STOP.has(w.toLowerCase())) || ws[0];
  if (!firstSigWord || !firstSigWord[0]) return false;
  const firstLetterMatch = a[0] === firstSigWord[0].toUpperCase();
  return firstLetterMatch && (isSub(a, allInit) || isSub(a, sigInit) || a.length <= 3);
}

export function pInl(text: string): AcronymResult[] {
  const res: AcronymResult[] = [], seen = new Set<string>();
  let m: RegExpExecArray | null;
  const pA = /\b([A-Z][a-zA-Z]*(?:\s+(?:[a-zA-Z]+))*)\s+\(([A-Z]{2,15})\)/g;
  while ((m = pA.exec(text)) !== null) {
    const [, f, a] = m;
    if (seen.has(a)) continue;
    if (vPair(a, f)) { seen.add(a); res.push({ acronym: a, full: f.trim(), confidence: 95, source: 'Inline', category: '' }); }
  }
  const pB = /\b([A-Z]{2,15})\s+\(([A-Z][a-zA-Z]+(?:\s+[a-zA-Z]+){1,15})\)/g;
  while ((m = pB.exec(text)) !== null) {
    const [, a, f] = m;
    if (seen.has(a)) continue;
    if (vPair(a, f)) { seen.add(a); res.push({ acronym: a, full: f.trim(), confidence: 94, source: 'Inline', category: '' }); }
  }
  const pC = /\b([A-Z]{2,15})\s*[–—]\s*([A-Z][a-zA-Z]+(?:\s+[a-zA-Z&,]+){1,12})(?=[.\n;,]|$)/gm;
  while ((m = pC.exec(text)) !== null) {
    const [, a, f] = m;
    if (seen.has(a)) continue;
    if (vPair(a, f.trim())) { seen.add(a); res.push({ acronym: a, full: f.trim(), confidence: 90, source: 'Dash Pattern', category: '' }); }
  }
  const pD = /\b([A-Z]{2,15})\s+(?:stands\s+for|is\s+short\s+for|abbreviated\s+as|known\s+as|refers\s+to|means)\s+["']?([A-Z][a-zA-Z]+(?:\s+[a-zA-Z&,]+){1,12})["']?(?=[.\n;,]|$)/gim;
  while ((m = pD.exec(text)) !== null) {
    const a2 = m[1].toUpperCase(), f2 = m[2].trim();
    if (seen.has(a2)) continue;
    if (vPair(a2, f2)) { seen.add(a2); res.push({ acronym: a2, full: f2, confidence: 88, source: 'Keyword', category: '' }); }
  }
  return res;
}

export function mKB(text: string, existing: AcronymResult[], allKB: KBEntry[]): AcronymResult[] {
  const exK = new Set(existing.map(r => r.acronym));
  const kbMap: Record<string, { full: string; cat: string }> = {};
  allKB.forEach(([a, f, c]) => { kbMap[a.toUpperCase()] = { full: f, cat: c }; });
  const extra: AcronymResult[] = [], seen = new Set<string>();
  for (const m of text.matchAll(/\b([A-Z]{2,12})\b/g)) {
    const w = m[1];
    if (seen.has(w) || exK.has(w)) { seen.add(w); continue; }
    seen.add(w);
    if (kbMap[w]) extra.push({ acronym: w, full: kbMap[w].full, confidence: 99, source: 'KB Match', category: kbMap[w].cat });
  }
  return extra;
}

const CKW: Record<string, string[]> = {
  Science: ['acid','biology','chemistry','protein','dna','rna','cell','atom','gene','enzyme','nucleus','radiation','organic','isotope','quantum','species','polymer','catalyst','molecule','photosynthesis'],
  Tech: ['cpu','computer','software','hardware','network','internet','data','digital','program','server','database','algorithm','processor','memory','protocol','cloud','wireless','byte','bit','circuit','device','application','mobile','router'],
  Govt: ['national','ministry','department','government','scheme','committee','authority','board','council','commission','parliament','policy','regulation','act','law','state','district','panchayat','sabha','union','republic','court','security','treaty'],
  Edu: ['school','education','teacher','student','curriculum','exam','university','college','scholarship','research','degree','diploma','certificate','learning','training','institute','academic','admission','literacy'],
  Medical: ['health','medical','disease','hospital','clinic','blood','heart','lung','brain','cancer','treatment','surgery','diagnosis','drug','medicine','therapy','patient','nurse','doctor','symptom','infection','immune','virus','bacteria'],
  Defence: ['military','defense','defence','army','navy','air force','security','weapon','missile','aircraft','force','command','combat','tactical','strategic','intelligence','surveillance','battalion','brigade'],
};

export function aCat(r: { acronym: string; full: string }): string {
  const t = (r.acronym + ' ' + r.full).toLowerCase();
  for (const [c, kws] of Object.entries(CKW)) if (kws.some(k => t.includes(k))) return c;
  return 'General';
}

export function editDist(a: string, b: string): number {
  const m = a.length, n = b.length;
  const d: number[][] = [];
  for (let i = 0; i <= m; i++) {
    d[i] = [];
    for (let j = 0; j <= n; j++) d[i][j] = i === 0 ? j : j === 0 ? i : 0;
  }
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      d[i][j] = a[i-1] === b[j-1] ? d[i-1][j-1] : 1 + Math.min(d[i-1][j], d[i][j-1], d[i-1][j-1]);
  return d[m][n];
}

export function pImp(txt: string, allKB: KBEntry[]): { acronym: string; full: string; category: string; dup: boolean }[] {
  const res: { acronym: string; full: string; category: string; dup: boolean }[] = [];
  const exKB = new Set(allKB.map(([a]) => a.toUpperCase()));
  for (const line of txt.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    let a = '', f = '', c = 'General';
    if (t.includes(','))     { const p = t.split(','); a = p[0].trim(); f = p[1]?.trim() || ''; c = p[2]?.trim() || 'General'; }
    else if (t.includes('\t')) { const p = t.split('\t'); a = p[0].trim(); f = p.slice(1).join('\t').trim(); }
    else if (t.includes(':'))  { const p = t.split(':'); a = p[0].trim(); f = p.slice(1).join(':').trim(); }
    else if (t.includes('–') || t.includes('—')) { const p = t.split(/[–—]/); a = p[0].trim(); f = p.slice(1).join('').trim(); }
    else { const mm = t.match(/^([A-Z][A-Z0-9\/\-]{1,12})\s+(.{3,})$/); if (mm) { a = mm[1]; f = mm[2]; } }
    if (!a || !f || a.length < 2) continue;
    res.push({ acronym: a.toUpperCase(), full: f, category: c, dup: exKB.has(a.toUpperCase()) });
  }
  return res;
}

export function getCatClass(cat: string): string {
  const map: Record<string, string> = {
    Science: 'csc', Tech: 'ctc', Govt: 'cgc', Edu: 'cec',
    Medical: 'cmc', Defence: 'cdc',
  };
  return map[cat] || 'cgen';
}

export function scA(acro: string): number {
  let s = 50;
  if (acro.length >= 3 && acro.length <= 6) s += 20;
  if (/^[A-Z]+$/.test(acro)) s += 15;
  if (acro.length > 8) s -= 15;
  if (acro.length < 2) s -= 30;
  return Math.max(0, Math.min(100, s));
}
