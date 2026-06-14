// api/verify.js — 3 ações:
//  action=login  (GET via link mágico)  -> valida token, seta cookie de sessão, redireciona pro app
//  action=check  (POST do app.html)     -> confirma se há sessão válida
//  action=request(POST do index.html)   -> reenvia link mágico se email já comprou (opcional)
import { sign, verify, getSession } from '../lib/auth.js';

export default async function handler(req, res){
  const action=req.query.action||req.body?.action;

  // --- LOGIN via link mágico (GET) ---
  if(action==='login'){
    const token=req.query.t;
    const payload=verify(token);
    if(!payload||payload.purpose!=='magic'){
      return res.status(401).send('Link inválido ou expirado. Solicite outro.');
    }
    // cria sessão longa (30 dias).
    const session=sign({email:payload.email,exp:Date.now()+30*24*60*60*1000});
    res.setHeader('Set-Cookie',`cc_session=${encodeURIComponent(session)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${30*24*60*60}`);
    res.writeHead(302,{Location:'/app.html'});
    return res.end();
  }

  // --- CHECK de sessão (POST) ---
  if(action==='check'){
    const s=getSession(req);
    if(s)return res.status(200).json({ok:true,email:s.email});
    return res.status(401).json({error:'Sem sessão'});
  }

  // --- REQUEST de novo link (POST) ---
  // PLACEHOLDER: aqui você checaria numa lista/DB se o email comprou.
  // Por ora, responde ok genérico (sem vazar se comprou ou não).
  if(action==='request'){
    const email=req.body?.email;
    if(!email)return res.status(400).json({error:'Email ausente'});
    // TODO: verificar compra + reenviar link via mesmo sendEmail do webhook.
    return res.status(200).json({ok:true});
  }

  return res.status(400).json({error:'Ação inválida'});
}
