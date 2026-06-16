// api/devlogin.js — acesso permanente para testes. Protegido pelo GREENN_WEBHOOK_SECRET.
// Uso: GET /api/devlogin?token=SEU_SECRET&email=brenocarrera@gmail.com
import { sign } from '../lib/auth.js';

export default function handler(req, res){
  const secret = req.headers['x-greenn-token'] || req.query.token;
  if(secret !== process.env.GREENN_WEBHOOK_SECRET){
    return res.status(401).send('Não autorizado.');
  }

  const email = req.query.email;
  if(!email) return res.status(400).send('Parâmetro email ausente.');

  // Token sem exp → nunca expira
  const session = sign({ email });
  res.setHeader('Set-Cookie', `cc_session=${encodeURIComponent(session)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${10*365*24*60*60}`);
  res.writeHead(302, { Location: '/app.html' });
  return res.end();
}
