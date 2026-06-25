import { sbSelect, sbUpdate } from '../../lib/supabase.js';
import { setSessionCookie } from '../../lib/authUtils.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const { pending_token, usuario_id } = body || {};
  if (!pending_token || !usuario_id) return res.status(400).json({ error: 'Parâmetros ausentes.' });

  const pendingRows = await sbSelect('pending_devices', {
    token: `eq.${pending_token}`,
    usuario_id: `eq.${usuario_id}`,
    status: 'eq.confirmado',
  });
  if (pendingRows.length === 0) return res.status(400).json({ error: 'Confirmação não encontrada ou já utilizada.' });

  const p = pendingRows[0];
  const devices = await sbSelect('devices', {
    usuario_id: `eq.${usuario_id}`,
    fingerprint_hash: `eq.${p.fingerprint_hash}`,
  });
  if (devices.length === 0 || (devices[0].suspenso_ate && new Date(devices[0].suspenso_ate) > new Date())) {
    return res.status(403).json({ error: 'Dispositivo não autorizado.' });
  }

  await sbUpdate('pending_devices', { id: `eq.${p.id}` }, { status: 'usado' });

  const users = await sbSelect('usuarios', { id: `eq.${usuario_id}` });
  setSessionCookie(res, { email: users[0].email, device_id: devices[0].id });
  return res.status(200).json({ ok: true });
}
