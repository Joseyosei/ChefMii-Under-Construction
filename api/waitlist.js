import { createHash, randomUUID } from 'node:crypto';

export function validate(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  if (typeof body.email !== 'string' || body.email.length > 254) return null;
  const email = body.email.trim().toLowerCase();
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name)) return null;
  if (!['host','chef','both'].includes(body.role) || body.consent !== true) return null;
  if (body.feedback != null && typeof body.feedback !== 'string') return null;
  const feedback = (body.feedback || '').trim();
  if (feedback.length > 1000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(feedback)) return null;
  return {email,name,role:body.role,feedback,consent:true,consentVersion:'vip-2026-12-v1'};
}
export function entryPath(email) {
  return 'vip-waitlist/' + createHash('sha256').update(email).digest('hex') + '.json';
}
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'POST only'});}
  if(req.headers.origin && !['https://www.chefmii.com','https://chefmii.com'].includes(req.headers.origin) && req.headers.origin !== 'https://'+req.headers.host) return res.status(403).json({error:'Request not allowed.'});
  if(!String(req.headers['content-type']||'').startsWith('application/json')) return res.status(415).json({error:'JSON required.'});
  if(Number(req.headers['content-length']||0)>8192) return res.status(413).json({error:'Request too large.'});
  let body=req.body;
  if(typeof body==='string'){try{body=JSON.parse(body);}catch{return res.status(400).json({error:'Invalid request.'});}}
  if(body?.website) return res.status(400).json({error:'Unable to submit. Please try again.'});
  const entry=validate(body);
  if(!entry)return res.status(400).json({error:'Enter a valid email, choose your interest, keep feedback within 1,000 characters and agree to receive waitlist updates.'});
  const token=process.env.BLOB_READ_WRITE_TOKEN;
  if(!token)return res.status(503).json({error:'Waitlist storage is temporarily unavailable. Please try again later.'});
  const pathname=entryPath(entry.email);
  try{
    const r=await fetch('https://vercel.com/api/blob/?'+new URLSearchParams({pathname}),{
      method:'PUT',
      headers:{authorization:'Bearer '+token,'x-api-version':'12','x-api-blob-request-id':randomUUID(),'x-api-blob-request-attempt':'0','x-vercel-blob-access':'private','x-add-random-suffix':'0','x-allow-overwrite':'0','x-content-type':'application/json','content-type':'application/json'},
      body:JSON.stringify({...entry,joinedAt:new Date().toISOString()}),
      signal:AbortSignal.timeout(12000)
    });
    if(!r.ok){
      const error=await r.json().catch(()=>({}));
      const message=String(error.error?.message||'');
      // Non-overwrite collisions are treated as idempotent success; never disclose membership.
      if(r.status===409 || error.error?.code==='precondition_failed' || (r.status===400 && /already exists|allowOverwrite/i.test(message))) return res.status(200).json({ok:true});
      console.error('[waitlist] storage status',r.status);
      return res.status(503).json({error:'Unable to save your registration right now. Please try again.'});
    }
    const saved=await r.json();
    if(typeof saved.url!=='string'||!new URL(saved.url).hostname.endsWith('.private.blob.vercel-storage.com')){console.error('[waitlist] unexpected storage response');return res.status(503).json({error:'Unable to confirm registration. Please retry.'});}
    return res.status(200).json({ok:true});
  }catch{console.error('[waitlist] storage request failed');return res.status(503).json({error:'Unable to save your registration right now. Please try again.'});}
}
