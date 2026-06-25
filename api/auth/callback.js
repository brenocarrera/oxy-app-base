import { sbSelect, sbInsert, sbUpdate } from '../../lib/supabase.js';
import { setSessionCookie } from '../../lib/authUtils.js';
import { processarLoginComDevice } from '../../lib/deviceUtils.js';

export default async function handler(req, res) {
  const { code } = req.query;
  if (!code) return res.status(400).send('Código de autorização não fornecido.');

  const base = process.env.APP_BASE_URL || `https://${req.headers.host}`;
  const redirectUri = `${base}/api/auth/callback`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  const tokenData = await tokenRes.json();
  if (tokenData.error) {
    res.writeHead(302, { Location: '/?erro=google-oauth' });
    return res.end();
  }

  const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  const profile = await profileRes.json();
  if (!profile.email) {
    res.writeHead(302, { Location: '/?erro=google-sem-email' });
    return res.end();
  }

  const emailNorm = profile.email.toLowerCase();
  const adminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase();
  const isAdmin = emailNorm === adminEmail;

  if (!isAdmin) {
    const rows = await sbSelect('usuarios', { email: `eq.${emailNorm}`, select: 'ativo,plano_expira_em' });
    const temAcesso = rows.length > 0 && rows[0].ativo &&
      (!rows[0].plano_expira_em || new Date(rows[0].plano_expira_em) > new Date());
    if (!temAcesso) {
      res.writeHead(302, { Location: '/?erro=sem-acesso' });
      return res.end();
    }
  }

  if (isAdmin) {
    setSessionCookie(res, { email: emailNorm, device_id: 'admin' });
    res.writeHead(302, { Location: '/app.html' });
    return res.end();
  }

  // Localiza ou cria usuário na tabela usuarios
  let existing = await sbSelect('usuarios', { google_id: `eq.${profile.id}` });
  if (existing.length === 0) {
    existing = await sbSelect('usuarios', { email: `eq.${emailNorm}` });
  }

  let user;
  if (existing.length === 0) {
    const result = await sbInsert('usuarios', {
      email: emailNorm,
      google_id: profile.id,
      nome: profile.name || emailNorm,
      ativo: true,
    });
    user = result[0];
  } else {
    user = existing[0];
    if (!user.google_id) {
      await sbUpdate('usuarios', { id: `eq.${user.id}` }, { google_id: profile.id });
    }
  }

  const result = await processarLoginComDevice(req, user);

  if (result.ok) {
    setSessionCookie(res, { email: emailNorm, device_id: result.device_id });
    res.writeHead(302, { Location: '/app.html' });
    return res.end();
  }
  if (result.error === 'DEVICE_SUSPENDED') {
    res.writeHead(302, { Location: '/?erro=suspenso' });
    return res.end();
  }
  const params = new URLSearchParams({ pending_token: result.pending_token, usuario_id: result.usuario_id });
  res.writeHead(302, { Location: `/?${params}` });
  return res.end();
}
