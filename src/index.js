import Resolver from '@forge/resolver';
import { kvs, WhereConditions } from '@forge/kvs';
import { createHash } from 'node:crypto';

const resolver = new Resolver();
const chapters = new Set(['nodal','mesh','supernode','supermesh','thevenin','norton']);
const isId = id => typeof id==='string' && /^[0-9a-f]{32}$/.test(id);
const isScore = n => Number.isInteger(n) && n>=0 && n<=3;
function prefixFor(context) {
  const id=context?.accountId;
  if (typeof id!=='string' || !id.trim() || id==='unidentified' || context.accountType==='anonymous') {
    throw new Error('An authenticated Atlassian user is required.');
  }
  // Never accept an account identifier supplied by the browser.
  return `ct-v4:${createHash('sha256').update(id).digest('hex')}:`;
}
function valid(r) {
  return r && isId(r.id) && chapters.has(r.lesson) && isScore(r.solved) && isScore(r.firstTry) && r.firstTry<=r.solved;
}
// Keep the original starter resolver callable during app upgrades.
resolver.define('getText',()=> 'Hello world!');
resolver.define('saveProgress',async({payload,context})=>{
  const prefix=prefixFor(context);
  if(!valid(payload)) throw new Error('Invalid practice summary.');
  const key=prefix+payload.id;
  const existing=await kvs.get(key);
  if(existing) return existing;
  const record={id:payload.id,lesson:payload.lesson,solved:payload.solved,firstTry:payload.firstTry,savedAt:new Date().toISOString()};
  try { await kvs.set(key,record,{keyPolicy:'FAIL_IF_EXISTS'}); }
  catch(error) {
    // Safe to retry even when the original write succeeded but its response was lost.
    const stored=await kvs.get(key);
    if(stored) return stored;
    throw error;
  }
  return record;
});
resolver.define('getProgressPage',async({payload,context})=>{
  const prefix=prefixFor(context);
  const cursor=payload?.cursor;
  if(cursor!==undefined && (typeof cursor!=='string'||cursor.length>4096)) throw new Error('Invalid cursor.');
  let query=kvs.query().where('key',WhereConditions.beginsWith(prefix)).limit(20);
  if(cursor) query=query.cursor(cursor);
  const page=await query.getMany();
  return {
    records:page.results.filter(row=>row.key.startsWith(prefix)&&valid(row.value)&&row.key===prefix+row.value.id&&typeof row.value.savedAt==='string').map(row=>row.value),
    nextCursor:page.nextCursor||null
  };
});
export const handler=resolver.getDefinitions();
