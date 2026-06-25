import crypto from 'crypto';
import { setSessionCookie } from '../../lib/authUtils.js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function supabaseAuthLogin(email, senha) {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'apikey': SUPABASE_KEY },
    body: JSON.stringify({ email, password: senha }),
  });
  const data = await r.json();
  if (!r.ok) return { ok: false, error: data.error_description || data.msg || 'Credenciais inválidas.' };
  return { ok: true, user: data.user };
}

async function verificarAcessoAtivo(email) {
  const r = await fetch(
    `${SUPABASE_URL}/rest/v1/usuarios?email=eq.${encodeURIComponent(email)}&select=ativo,plano_expira_em`,
    { headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` } }
  );
  const rows = await r.json();
  if (!rows || rows.length === 0) return false;
  const u = rows[0];
  if (!u.ativo) return false;
  if (u.plano_expira_em && new Date(u.plano_expira_em) < new Date()) return false;
  return true;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const { email, senha, remember } = body || {};
  if (!email || !senha) return res.status(400).json({ error: 'Email e senha obrigatórios.' });

  const emailNorm = email.trim().toLowerCase();
  const adminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase();

  // 1. Tenta Supabase Auth primeiro (funciona para todos os usuários comuns)
  const auth = await supabaseAuthLogin(emailNorm, senha);

  if (auth.ok) {
    // Usuário autenticado no Supabase — verifica se tem acesso ativo
    // Admin não precisa checar tabela usuarios
    if (emailNorm !== adminEmail) {
      const temAcesso = await verificarAcessoAtivo(emailNorm);
      if (!temAcesso) return res.status(403).json({ error: 'Sem acesso ativo. Verifique sua assinatura.' });
    }
    setSessionCookie(res, { email: emailNorm, device_id: auth.user.id }, !!remember);
    return res.status(200).json({ ok: true });
  }

  // 2. Supabase Auth falhou — tenta admin com SHA-256 (admin não tem conta Supabase)
  if (emailNorm === adminEmail) {
    const adminHash = process.env.ADMIN_PASSWORD_HASH || '';
    const submitted = crypto.createHash('sha256').update(senha).digest('hex');
    let ok = false;
    try { ok = crypto.timingSafeEqual(Buffer.from(submitted), Buffer.from(adminHash)); } catch {}
    if (!ok) return res.status(401).json({ error: 'Email ou senha incorretos.' });
    setSessionCookie(res, { email: emailNorm, device_id: 'admin' }, true);
    return res.status(200).json({ ok: true });
  }

  return res.status(401).json({ error: auth.error });
}
