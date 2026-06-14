// lib/auth.js — JWT simples com HMAC-SHA256 nativo (sem libs).
// Usa SESSION_SECRET das env vars da Vercel.
import crypto from 'crypto';

const SECRET = process.env.SESSION_SECRET || 'TROQUE_ESTE_SEGREDO';

function b64url(buf){
  return Buffer.from(buf).toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function b64urlDecode(str){
  str=str.replace(/-/g,'+').replace(/_/g,'/');
  return Buffer.from(str,'base64').toString();
}

// Cria token assinado. payload = {email, exp}
export function sign(payload){
  const body=b64url(JSON.stringify(payload));
  const sig=b64url(crypto.createHmac('sha256',SECRET).update(body).digest());
  return `${body}.${sig}`;
}

// Valida e retorna payload, ou null se inválido/expirado.
export function verify(token){
  if(!token||!token.includes('.'))return null;
  const [body,sig]=token.split('.');
  const expected=b64url(crypto.createHmac('sha256',SECRET).update(body).digest());
  if(sig!==expected)return null;
  try{
    const payload=JSON.parse(b64urlDecode(body));
    if(payload.exp && Date.now()>payload.exp)return null;
    return payload;
  }catch(e){return null}
}

// Lê cookie cc_session da request.
export function getSession(req){
  const cookie=req.headers.cookie||'';
  const m=cookie.match(/cc_session=([^;]+)/);
  if(!m)return null;
  return verify(decodeURIComponent(m[1]));
}
