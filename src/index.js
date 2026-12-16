import Resolver from '@forge/resolver';
import { kvs, WhereConditions } from '@forge/kvs';
import { privacy } from '@forge/api';
import { createHash } from 'node:crypto';

const resolver = new Resolver();
const chapters = new Set(['nodal','mesh','supernode','supermesh','thevenin','norton']);
const ACCOUNT = 'ct-v46-account:';
const LOCK = 'ct-v46-lock:';
const WEEK = 7 * 24 * 60 * 60 * 1000;
const MAX_RECORDS = 4000; // keeps the exact record-key index within the KVS object size limit
const isId = id => typeof id === 'string' && /^[0-9a-f]{32}$/.test(id);
const isScore = n => Number.isInteger(n) && n >= 0 && n <= 3;
const validAccount = id => typeof id === 'string' && /^[A-Za-z0-9:-]{1,128}$/.test(id) && !['unknown','unidentified','anonymous'].includes(id.toLowerCase());
const hash = id => createHash('sha256').update(id).digest('hex');
const prefix = h => `ct-v4:${h}:`;
const valid = r => r && isId(r.id) && chapters.has(r.lesson) && isScore(r.solved) && isScore(r.firstTry) && r.firstTry <= r.solved;
const validStored = r => valid(r) && typeof r.savedAt === 'string' && Number.isFinite(Date.parse(r.savedAt));
const publicRecord = r => ({id:r.id, lesson:r.lesson, solved:r.solved, firstTry:r.firstTry, savedAt:r.savedAt});
function account(context) {
  if (!validAccount(context?.accountId) || context.accountType === 'anonymous') throw new Error('An authenticated Atlassian user is required.');
  return context.accountId;
}
async function withLock(h, fn) {
  const key=LOCK+h;
  // The lock is not a user profile and carries no raw ID. Expiry is a crash fallback.
  await kvs.set(key, true, {keyPolicy:'FAIL_IF_EXISTS', ttl:{unit:'MINUTES',value:5}});
  try { return await fn(); } finally { await kvs.delete(key); }
}
async function* pages(p) {
  let cursor;
  do {
    let q=kvs.query().where('key',WhereConditions.beginsWith(p)).limit(20);
    if (cursor) q=q.cursor(cursor);
    const page=await q.getMany();
    yield page.results.filter(row=>row.key.startsWith(p));
    cursor=page.nextCursor;
  } while(cursor);
}
// V4.5 stored only the hash. On an authenticated return, discover its existing
// records and attach the trusted account ID; no old record keys are changed.
async function loadOrMigrate(id,h) {
  const existing=await kvs.get(ACCOUNT+h);
  if (existing) return existing;
  const ids=new Set();
  let oldest=Date.now();
  for await (const rows of pages(prefix(h))) for(const row of rows) {
    const rid=row.key.slice(prefix(h).length);
    if (!isId(rid)) continue;
    // Query results may lag a recent deletion; confirm the exact key before indexing.
    const actual=await kvs.get(row.key);
    if(actual===undefined||actual===null) continue;
    ids.add(rid);
    if(validStored(actual)) oldest=Math.min(oldest,Date.parse(actual.savedAt));
  }
  if(ids.size>MAX_RECORDS) throw new Error('Legacy history exceeds the supported index size. Contact support.');
  const meta={accountId:id,updatedAt:new Date(oldest).toISOString(),ids:[...ids],lastReportedAt:0,deleting:false};
  if(ids.size) await kvs.set(ACCOUNT+h,meta);
  return meta;
}
async function readMeta(id,h) {
  const meta=await kvs.get(ACCOUNT+h);
  return meta || await withLock(h,()=>loadOrMigrate(id,h));
}
async function deleteLocked(h, meta) {
  // Keep a resumable deletion marker and remove exact indexed keys in transactions.
  // An interrupted deletion can be retried by the user or the scheduled job.
  if(!meta.ids.length) { await kvs.delete(ACCOUNT+h); return {deleted:true}; }
  meta={...meta,deleting:true};
  await kvs.set(ACCOUNT+h,meta);
  const started=Date.now();
  while(meta.ids.length) {
    if(Date.now()-started>18000) throw new Error('Deletion in progress; retry to finish.');
    const remaining=meta.ids.slice(24);
    let tx=kvs.transact();
    for(const rid of meta.ids.slice(0,24)) tx=tx.delete(prefix(h)+rid);
    meta={...meta,ids:remaining};
    tx=remaining.length?tx.set(ACCOUNT+h,meta):tx.delete(ACCOUNT+h);
    await tx.execute();
  }
  return {deleted:true};
}
resolver.define('getText',()=> 'Hello world!');
resolver.define('getProgressPage',async({payload,context})=>{
  const id=account(context), h=hash(id), meta=await readMeta(id,h);
  if(meta.deleting) throw new Error('Deletion in progress. Retry deletion from Privacy Settings.');
  const raw=payload?.cursor;
  if(raw!==undefined && (typeof raw!=='string'||!/^\d{1,5}$/.test(raw))) throw new Error('Invalid cursor.');
  const offset=raw===undefined?0:Number(raw);
  const slice=meta.ids.slice(offset,offset+20);
  const values=await Promise.all(slice.map(rid=>kvs.get(prefix(h)+rid)));
  return {records:values.filter((r,i)=>validStored(r)&&r.id===slice[i]).map(publicRecord),nextCursor:offset+20<meta.ids.length?String(offset+20):null};
});
resolver.define('saveProgress',async({payload,context})=>{
  const id=account(context), h=hash(id);
  if(!valid(payload)) throw new Error('Invalid practice summary.');
  return withLock(h,async()=>{
    const meta=await loadOrMigrate(id,h);
    if(meta.deleting) throw new Error('Deletion in progress. Retry deletion first.');
    const key=prefix(h)+payload.id;
    const existing=await kvs.get(key);
    if(existing && meta.ids.includes(payload.id)) return publicRecord(existing);
    if(meta.ids.length>=MAX_RECORDS&&!meta.ids.includes(payload.id)) throw new Error('History capacity reached. Contact support.');
    const record=existing || {id:payload.id,lesson:payload.lesson,solved:payload.solved,firstTry:payload.firstTry,savedAt:new Date().toISOString()};
    if(!validStored(record)) throw new Error('Invalid stored record.');
    const ids=[...new Set([...meta.ids,record.id])];
    const updatedAt=new Date(Math.min(Date.parse(meta.updatedAt),Date.parse(record.savedAt))).toISOString();
    await kvs.transact().set(key,record).set(ACCOUNT+h,{...meta,ids,updatedAt}).execute();
    return publicRecord(record);
  });
});
resolver.define('deleteMyLearningData',async({payload,context})=>{
  const id=account(context), h=hash(id);
  if(payload?.confirmation!=='DELETE') throw new Error('Explicit confirmation required.');
  return withLock(h,async()=>deleteLocked(h,await loadOrMigrate(id,h)));
});
export const handler=resolver.getDefinitions();

// Scheduled hourly sweep; report each registered account at most once per default
// seven-day cycle. Pending deletions are resumed independently of reporting.
export async function reportLearningPrivacy() {
  let reported=0, removed=0, failed=0;
  for await (const rows of pages(ACCOUNT)) {
    // Small pages keep work bounded per request. The official helper batches reports.
    const due=[];
    for(const row of rows) {
      const m=row.value;
      if(!validAccount(m?.accountId)||row.key!==ACCOUNT+hash(m.accountId)) { failed++; continue; }
      const h=hash(m.accountId);
      if(m.deleting) {
        try { await withLock(h,async()=>{const current=await kvs.get(row.key);if(current?.deleting) await deleteLocked(h,current);}); removed++; } catch { failed++; }
      } else if(m.ids?.length && Date.now()-(m.lastReportedAt||0)>=WEEK) due.push(m.accountId);
    }
    // Re-read under per-user lock to avoid reporting an account just deleted in UI.
    // Single-account requests keep the report and its deletion/ack serialized.
    for(const id of due) {
      const h=hash(id), key=ACCOUNT+h;
      try {
        await withLock(h,async()=>{
          const m=await kvs.get(key);
          if(!m || m.deleting || !m.ids.length || Date.now()-(m.lastReportedAt||0)<WEEK) return;
          const updates=await privacy.reportPersonalData([{accountId:id,updatedAt:m.updatedAt}]);
          if(!Array.isArray(updates)) throw new Error('Unexpected privacy response');
          const update=updates.find(x=>x.accountId===id);
          if(update) {
            if(!['closed','updated'].includes(update.status)) throw new Error('Unexpected account status');
            // No profile attributes need refreshing; erase linked learning data on either request.
            await deleteLocked(h,m); removed++;
          } else { await kvs.set(key,{...m,lastReportedAt:Date.now()}); }
          reported++;
        });
      } catch { failed++; }
    }
  }
  // Never log IDs, keys, practice records, or API response bodies.
  console.log(`Circuit Tutor privacy sweep: reported=${reported}, deletionJobs=${removed}, failures=${failed}`);
  if(failed) throw new Error('One or more privacy operations need retry; next scheduled sweep will retry.');
}
