import crypto from 'crypto';
import { setSessionCookie } from '../../lib/authUtils.js';
import { sbSelect } from '../../lib/supabase.js';
import { processarLoginComDevice } from '../../lib/deviceUtils.js';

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

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const { email, senha, remember } = body || {};
  if (!email || !senha) return res.status(400).json({ error: 'Email e senha obrigatórios.' });

  const emailNorm = email.trim().toLowerCase();
  const adminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase();

  // 1. Tenta Supabase Auth
  const auth = await supabaseAuthLogin(emailNorm, senha);

  if (auth.ok) {
    // Admin: sem verificação de plano, sem device tracking
    if (emailNorm === adminEmail) {
      setSessionCookie(res, { email: emailNorm, device_id: 'admin' }, !!remember);
      return res.status(200).json({ ok: true });
    }

    // Usuário comum: verifica acesso ativo na tabela usuarios
    const rows = await sbSelect('usuarios', {
      email: `eq.${emailNorm}`,
      select: 'id,ativo,plano_expira_em,nome',
    });
    if (!rows || rows.length === 0) return res.status(403).json({ error: 'Sem acesso ativo. Verifique sua assinatura.' });
    const u = rows[0];
    if (!u.ativo) return res.status(403).json({ error: 'Sem acesso ativo. Verifique sua assinatura.' });
    if (u.plano_expira_em && new Date(u.plano_expira_em) < new Date()) {
      return res.status(403).json({ error: 'Plano expirado. Renove sua assinatura para continuar.' });
    }

    // Device tracking
    const result = await processarLoginComDevice(req, u);
    if (result.ok) {
      setSessionCookie(res, { email: emailNorm, device_id: result.device_id }, !!remember);
      return res.status(200).json({ ok: true });
    }
    if (result.error === 'DEVICE_SUSPENDED') {
      return res.status(403).json({ error: 'Dispositivo suspenso por segurança. Use o dispositivo autorizado ou aguarde o prazo de suspensão.' });
    }
    // Novo device: 202 com pending_token para OTP
    return res.status(202).json({ pending_token: result.pending_token, usuario_id: result.usuario_id });
  }

  // 2. Admin SHA-256 fallback (admin sem conta Supabase)
  if (emailNorm === adminEmail) {
    const adminHash = process.env.ADMIN_PASSWORD_HASH || '';
    const submitted = crypto.createHash('sha256').update(senha).digest('hex');
    let ok = false;
    try { ok = crypto.timingSafeEqual(Buffer.from(submitted), Buffer.from(adminHash)); } catch {}
    if (!ok) return res.status(401).json({ error: 'Email ou senha incorretos.' });
    setSessionCookie(res, { email: emailNorm, device_id: 'admin' }, true);
    return res.status(200).json({ ok: true });
  }

  return res.status(401).json({
    error: 'Senha incorreta. Se você acabou de comprar, verifique o email de boas-vindas com sua senha de acesso. Ou clique em "Esqueci minha senha" para criar uma nova senha.',
  });
}
