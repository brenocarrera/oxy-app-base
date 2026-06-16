// api/login.js — login com email + senha
import crypto from 'crypto';
import { sign } from '../lib/auth.js';

export default function handler(req, res){
  if(req.method !== 'POST') return res.status(405).end();

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const { email, password } = body || {};

  if(!email || !password) return res.status(400).json({ error: 'Email e senha obrigatórios.' });

  const adminEmail = process.env.ADMIN_EMAIL || '';
  const adminHash  = process.env.ADMIN_PASSWORD_HASH || '';

  const submittedHash = crypto.createHash('sha256').update(password).digest('hex');

  const emailOk    = email.trim().toLowerCase() === adminEmail.trim().toLowerCase();
  const passwordOk = crypto.timingSafeEqual(Buffer.from(submittedHash), Buffer.from(adminHash));

  if(!emailOk || !passwordOk){
    return res.status(401).json({ error: 'Email ou senha incorretos.' });
  }

  // sessão de 365 dias
  const session = sign({ email: email.trim().toLowerCase(), exp: Date.now() + 365*24*60*60*1000 });
  res.setHeader('Set-Cookie', `cc_session=${encodeURIComponent(session)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${365*24*60*60}`);
  return res.status(200).json({ ok: true });
}
