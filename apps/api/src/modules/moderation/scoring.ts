// Tính độ tương đồng, phát hiện trang lặp và chấm điểm rủi ro.
import { createHash } from 'node:crypto';
import { pdfPageFingerprint } from '../documents/approval-reward.js';

export const digest = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
export const normalize = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu,' ').trim();
export type Vector = Record<string, number>;

// Count unigrams and adjacent pairs, retaining bounded hashed vocabulary per file.
export function frequencies(text: string): Vector {
  const tokens = normalize(text).split(' ').filter(Boolean);
  const counts = new Map<string,number>();
  for (let j=0; j<tokens.length; j++) {
    const word = tokens[j];
    counts.set(word,(counts.get(word)||0)+1);
    if (j) {
      const pair = tokens[j-1]+' '+word;
      counts.set(pair,(counts.get(pair)||0)+1);
    }
  }
  return Object.fromEntries([...counts].sort((a,b)=>b[1]-a[1]).slice(0,1200)
    .map(([k,v])=>[digest(k).slice(0,16),v]));
}

export function similarities(query: Vector, corpus: Vector[]) {
  const df = new Map<string,number>();
  for (const vector of [query,...corpus]) {
    for (const k of Object.keys(vector)) df.set(k,1+(df.get(k)||0));
  }
  function unit(v: Vector) {
    const out: Vector = {};
    let norm=0;
    for (const [k,n] of Object.entries(v)) {
      out[k]=(1+Math.log(n))*(1+Math.log((2+corpus.length)/(1+df.get(k)!)));
      norm+=out[k]**2;
    }
    for (const k in out) out[k]/=Math.sqrt(norm);
    return out;
  }
  const q=unit(query);
  return corpus.map(v=>Math.min(100,Math.round(100*Object.entries(unit(v)).reduce((sum,[k,w])=>sum+w*(q[k]||0),0))));
}

export function analyzePages(pages: string[]) {
  const seen = new Set<string>(), repeated:number[]=[], sparse:number[]=[];
  pages.forEach((text,j)=>{
    const key=pdfPageFingerprint(text);
    if (!key) sparse.push(j+1);
    else if (seen.has(key)) repeated.push(j+1);
    else seen.add(key);
  });
  return { valid:seen.size, repeated, sparse, terms:frequencies(pages.join(' ').slice(0,500000)) };
}
export const defaults = { content:30, duplicate:25, fraud:20, quality:10, history:5, mismatch:10 };
type Scores = typeof defaults;
export function evaluate(scores:Scores,digital:boolean,weights:Scores=defaults) {
  const keys=(Object.keys(weights) as (keyof Scores)[]).filter(k=>digital || k!=='fraud');
  const total=keys.reduce((sum,k)=>sum+weights[k],0);
  return Math.round(keys.reduce((sum,k)=>sum+scores[k]*weights[k],0)/total);
}

export function riskTier(score:number, warning:boolean) {
  if (!Number.isInteger(score) || score<0 || score>100) return 1;
  if (score>=80) return 3;
  if (score>=50) return 2;
  return score>=20 || warning ? 1 : 0;
}
