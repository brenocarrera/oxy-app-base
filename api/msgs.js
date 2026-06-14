// api/msgs.js — acumula mensagens geradas pelo usuário. PROTEGIDO por sessão.
// GET  -> lista msgs do usuário
// POST -> salva nova msg
// Hoje em memória/placeholder. Plugue KV ou DB (ex: Vercel KV, Upstash) depois.
import { getSession } from '../lib/auth.js';

export default async function handler(req, res){
  const s=getSession(req);
  if(!s)return res.status(401).json({error:'Não autorizado'});
  const email=s.email;

  if(req.method==='GET'){
    // === PLACEHOLDER === const msgs=await kv.get(`msgs:${email}`)||[];
    return res.status(200).json({ok:true,placeholder:true,msgs:[]});
  }

  if(req.method==='POST'){
    const { texto } = req.body||{};
    if(!texto)return res.status(400).json({error:'Texto ausente'});
    // === PLACEHOLDER === await kv.lpush(`msgs:${email}`,{texto,em:Date.now()});
    return res.status(200).json({ok:true,placeholder:true,info:'Msg recebida (não persistida ainda)'});
  }

  return res.status(405).json({error:'Method not allowed'});
}
