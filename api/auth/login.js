import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { sql } from '../../lib/db.js';
import { setSessionCookie } from '../../lib/authUtils.js';
import { processarLoginComDevice } from '../../lib/deviceUtils.js';

async function verificarAcesso(email) {
  const adminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase();
  if (email === adminEmail) return true;
  const rows = await sql`
    SELECT id FROM compradores WHERE email = ${email} AND status = 'paid' AND expira_em > NOW()
  `;
  return rows.length > 0;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const { email, senha } = body || {};
  if (!email || !senha) return res.status(400).json({ error: 'Email e senha obrigatórios.' });

  const emailNorm = email.trim().toLowerCase();

  // Admin: usa SHA-256 contra ADMIN_PASSWORD_HASH (sem tocar no banco)
  const adminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase();
  if (emailNorm === adminEmail) {
    const adminHash = process.env.ADMIN_PASSWORD_HASH || '';
    const submitted = crypto.createHash('sha256').update(senha).digest('hex');
    let ok = false;
    try { ok = crypto.timingSafeEqual(Buffer.from(submitted), Buffer.from(adminHash)); } catch {}
    if (!ok) return res.status(401).json({ error: 'Email ou senha incorretos.' });
    setSessionCookie(res, { email: emailNorm, device_id: 'admin' });
    return res.status(200).json({ ok: true });
  }

  // Usuário comum: verifica acesso + bcrypt
  if (!(await verificarAcesso(emailNorm))) {
    return res.status(403).json({ error: 'Sem acesso ativo. Verifique sua assinatura.' });
  }

  const users = await sql`SELECT * FROM usuarios WHERE email = ${emailNorm}`;
  if (users.length === 0) return res.status(401).json({ error: 'Credenciais inválidas.' });

  const user = users[0];
  if (!user.senha_hash) return res.status(401).json({ error: 'Esta conta usa login pelo Google.' });

  const valida = await bcrypt.compare(senha, user.senha_hash);
  if (!valida) return res.status(401).json({ error: 'Credenciais inválidas.' });

  const result = await processarLoginComDevice(req, user);

  if (result.ok) {
    setSessionCookie(res, { email: emailNorm, device_id: result.device_id });
    return res.status(200).json({ ok: true });
  }
  if (result.error === 'DEVICE_SUSPENDED') {
    return res.status(403).json({ error: 'Dispositivo suspenso por segurança.', code: 'DEVICE_SUSPENDED', suspenso_ate: result.suspenso_ate });
  }
  return res.status(202).json(result);
}
