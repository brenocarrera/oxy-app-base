import { getSessionFromRequest } from '../lib/authUtils.js';
import { sql } from '../lib/db.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const action = req.query.action || body?.action;

  if (action === 'check') {
    const session = getSessionFromRequest(req);
    if (!session) return res.status(401).json({ error: 'Sem sessão.' });

    // Admin não tem device no banco
    if (session.device_id === 'admin') {
      return res.status(200).json({ ok: true, email: session.email });
    }

    const devices = await sql`SELECT * FROM devices WHERE id = ${session.device_id}`;
    if (devices.length === 0) return res.status(401).json({ error: 'Dispositivo não encontrado.' });

    const device = devices[0];
    if (device.suspenso_ate && new Date(device.suspenso_ate) > new Date()) {
      return res.status(403).json({
        error: 'Dispositivo suspenso por segurança. Acesse de outro dispositivo ou aguarde.',
        code: 'DEVICE_SUSPENDED',
        suspenso_ate: device.suspenso_ate,
      });
    }

    return res.status(200).json({ ok: true, email: session.email });
  }

  return res.status(400).json({ error: 'Ação inválida.' });
}
