import crypto from 'crypto';
import { sbSelect, sbInsert, sbUpdate, sbDelete } from './supabase.js';
import { enviarAlertaNovoDispositivo } from './authUtils.js';

export async function registrarOuAtualizarDevice(usuario_id, fingerprintHash, userAgent) {
  const nome = (userAgent || 'Desconhecido').substring(0, 100);
  const existing = await sbSelect('devices', {
    usuario_id: `eq.${usuario_id}`,
    fingerprint_hash: `eq.${fingerprintHash}`,
    select: 'id',
  });
  if (existing.length > 0) {
    await sbUpdate('devices', { id: `eq.${existing[0].id}` }, {
      ultimo_acesso: new Date().toISOString(),
      suspenso_ate: null,
    });
    return existing[0].id;
  }
  const result = await sbInsert('devices', {
    usuario_id,
    fingerprint_hash: fingerprintHash,
    nome_device: nome,
    ultimo_acesso: new Date().toISOString(),
  });
  return result[0].id;
}

export async function suspenderOutrosDevices(usuario_id, fingerprintHashNovo) {
  const suspendoAte = new Date(Date.now() + 45 * 24 * 60 * 60 * 1000).toISOString();
  const now = new Date();
  const devices = await sbSelect('devices', {
    usuario_id: `eq.${usuario_id}`,
    fingerprint_hash: `neq.${fingerprintHashNovo}`,
  });
  for (const d of devices) {
    if (!d.suspenso_ate || new Date(d.suspenso_ate) < now) {
      await sbUpdate('devices', { id: `eq.${d.id}` }, { suspenso_ate: suspendoAte });
    }
  }
}

/**
 * Lógica central pós-autenticação. Retorna um resultado sem escrever na response.
 * { ok: true, device_id }            → device conhecido, libera
 * { error: 'DEVICE_SUSPENDED', ... } → device suspenso
 * { status: 'aguardando', ... }      → device novo, OTP enviado
 */
export async function processarLoginComDevice(req, user) {
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || '127.0.0.1';
  const userAgent = req.headers['user-agent'] || 'Desconhecido';
  const hash = crypto.createHash('sha256').update(`${ip}-${userAgent}`).digest('hex');

  const devices = await sbSelect('devices', {
    usuario_id: `eq.${user.id}`,
    fingerprint_hash: `eq.${hash}`,
  });

  if (devices.length > 0) {
    const device = devices[0];
    if (device.suspenso_ate && new Date(device.suspenso_ate) > new Date()) {
      return { error: 'DEVICE_SUSPENDED', suspenso_ate: device.suspenso_ate };
    }
    await sbUpdate('devices', { id: `eq.${device.id}` }, { ultimo_acesso: new Date().toISOString() });
    return { ok: true, device_id: device.id };
  }

  // Device novo → gera OTP e pending
  const pendingToken = crypto.randomBytes(32).toString('hex');
  const otp = String(Math.floor(100000 + Math.random() * 900000));
  const expira = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  await sbDelete('pending_devices', { usuario_id: `eq.${user.id}`, fingerprint_hash: `eq.${hash}` });
  await sbDelete('otp_tokens', { usuario_id: `eq.${user.id}`, usado: 'eq.false' });

  await sbInsert('pending_devices', {
    usuario_id: user.id,
    fingerprint_hash: hash,
    ip,
    user_agent: userAgent,
    token: pendingToken,
    expira_em: expira,
  });
  await sbInsert('otp_tokens', {
    usuario_id: user.id,
    codigo: otp,
    expira_em: expira,
  });

  enviarAlertaNovoDispositivo({ usuario: user, ip, userAgent, token: pendingToken, otp })
    .catch(err => console.error('[auth] Falha email alerta:', err));

  return { status: 'aguardando_confirmacao', pending_token: pendingToken, usuario_id: user.id };
}
