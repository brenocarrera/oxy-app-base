import { sql } from '../../lib/db.js';
import { setSessionCookie } from '../../lib/authUtils.js';
import { registrarOuAtualizarDevice, suspenderOutrosDevices } from '../../lib/deviceUtils.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const { usuario_id, codigo, pending_token } = body || {};
  if (!usuario_id || !codigo || !pending_token) return res.status(400).json({ error: 'Parâmetros ausentes.' });

  const otps = await sql`
    SELECT * FROM otp_tokens WHERE usuario_id = ${usuario_id} AND codigo = ${codigo} AND usado = false AND expira_em > NOW()
  `;
  if (otps.length === 0) return res.status(401).json({ error: 'Código inválido ou expirado.' });

  const pending = await sql`
    SELECT * FROM pending_devices WHERE token = ${pending_token} AND usuario_id = ${usuario_id}
      AND status NOT IN ('bloqueado','usado') AND expira_em > NOW()
  `;
  if (pending.length === 0) return res.status(400).json({ error: 'Solicitação expirada ou bloqueada.' });

  const p = pending[0];
  await sql`UPDATE otp_tokens SET usado = true WHERE id = ${otps[0].id}`;
  await sql`UPDATE pending_devices SET status = 'usado' WHERE id = ${p.id}`;

  const device_id = await registrarOuAtualizarDevice(usuario_id, p.fingerprint_hash, p.user_agent);
  await suspenderOutrosDevices(usuario_id, p.fingerprint_hash);

  const users = await sql`SELECT * FROM usuarios WHERE id = ${usuario_id}`;
  const user = users[0];

  setSessionCookie(res, { email: user.email, device_id });
  return res.status(200).json({ ok: true });
}
