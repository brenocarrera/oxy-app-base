import { sql } from '../../lib/db.js';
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
    const acesso = await sql`
      SELECT id FROM compradores WHERE email = ${emailNorm} AND status = 'paid' AND expira_em > NOW()
    `;
    if (acesso.length === 0) {
      res.writeHead(302, { Location: '/?erro=sem-acesso' });
      return res.end();
    }
  }

  // Admin sem device tracking
  if (isAdmin) {
    setSessionCookie(res, { email: emailNorm, device_id: 'admin' });
    res.writeHead(302, { Location: '/app.html' });
    return res.end();
  }

  // Localiza ou cria usuário
  let users = await sql`SELECT * FROM usuarios WHERE google_id = ${profile.id} OR email = ${emailNorm}`;
  let user;
  if (users.length === 0) {
    const result = await sql`
      INSERT INTO usuarios (email, google_id, nome) VALUES (${emailNorm}, ${profile.id}, ${profile.name}) RETURNING *
    `;
    user = result[0];
  } else {
    user = users[0];
    if (!user.google_id) await sql`UPDATE usuarios SET google_id = ${profile.id} WHERE id = ${user.id}`;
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
  // Novo device → redireciona para OTP na index.html
  const params = new URLSearchParams({ pending_token: result.pending_token, usuario_id: result.usuario_id });
  res.writeHead(302, { Location: `/?${params}` });
  return res.end();
}
