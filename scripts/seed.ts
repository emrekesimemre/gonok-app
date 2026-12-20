import { MongoClient } from 'mongodb';
import { defaultCategories } from '../src/lib/categories';
import { readFileSync } from 'node:fs';
try { for (const line of readFileSync('.env.local','utf8').split(/\r?\n/)) { const m=line.match(/^([A-Z_]+)=(.*)$/); if(m && !process.env[m[1]]) process.env[m[1]]=m[2].replace(/^['"]|['"]$/g,''); } } catch { /* ortam önceden ayarlanmış olabilir */ }
async function main() { if(!process.env.MONGODB_URI) throw new Error('MONGODB_URI gerekli'); const client=new MongoClient(process.env.MONGODB_URI); try { await client.connect(); await client.db(process.env.MONGODB_DB || 'gonok').collection('settings').updateOne({ _id:'app' } as never,{$setOnInsert:{clubName:'Gönok',defaultEnvironment:'indoor',maxScore:300,duplicateScorePolicy:'overwrite',categories:defaultCategories}},{upsert:true}); console.log('Ayarlar hazır.'); } finally { await client.close(); } }
main().catch(e=>{console.error(e);process.exitCode=1;});
