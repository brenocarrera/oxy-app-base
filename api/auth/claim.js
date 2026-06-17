import { sql } from '../../lib/db.js';
import { setSessionCookie } from '../../lib/authUtils.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const { pending_token, usuario_id } = body || {};
  if (!pending_token || !usuario_id) return res.status(400).json({ error: 'Parâmetros ausentes.' });

  const pending = await sql`
    SELECT * FROM pending_devices WHERE token = ${pending_token} AND usuario_id = ${usuario_id} AND status = 'confirmado'
  `;
  if (pending.length === 0) return res.status(400).json({ error: 'Confirmação não encontrada ou já utilizada.' });

  const p = pending[0];
  const devices = await sql`
    SELECT * FROM devices WHERE usuario_id = ${usuario_id} AND fingerprint_hash = ${p.fingerprint_hash}
  `;
  if (devices.length === 0 || (devices[0].suspenso_ate && new Date(devices[0].suspenso_ate) > new Date())) {
    return res.status(403).json({ error: 'Dispositivo não autorizado.' });
  }

  await sql`UPDATE pending_devices SET status = 'usado' WHERE id = ${p.id}`;

  const users = await sql`SELECT * FROM usuarios WHERE id = ${usuario_id}`;
  setSessionCookie(res, { email: users[0].email, device_id: devices[0].id });
  return res.status(200).json({ ok: true });
}
