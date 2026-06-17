import crypto from 'crypto';
import { sql } from './db.js';
import { setSessionCookie, enviarAlertaNovoDispositivo } from './authUtils.js';

export async function registrarOuAtualizarDevice(usuario_id, fingerprintHash, userAgent) {
  const nome = (userAgent || 'Desconhecido').substring(0, 100);
  const existing = await sql`
    SELECT id FROM devices WHERE usuario_id = ${usuario_id} AND fingerprint_hash = ${fingerprintHash}
  `;
  if (existing.length > 0) {
    await sql`UPDATE devices SET ultimo_acesso = NOW(), suspenso_ate = NULL WHERE id = ${existing[0].id}`;
    return existing[0].id;
  }
  const result = await sql`
    INSERT INTO devices (usuario_id, fingerprint_hash, nome_device, ultimo_acesso)
    VALUES (${usuario_id}, ${fingerprintHash}, ${nome}, NOW()) RETURNING id
  `;
  return result[0].id;
}

export async function suspenderOutrosDevices(usuario_id, fingerprintHashNovo) {
  await sql`
    UPDATE devices SET suspenso_ate = NOW() + INTERVAL '45 days'
    WHERE usuario_id = ${usuario_id} AND fingerprint_hash != ${fingerprintHashNovo}
      AND (suspenso_ate IS NULL OR suspenso_ate < NOW())
  `;
}

/**
 * Lógica central pós-autenticação. Retorna um resultado sem escrever na response.
 * { ok: true, device_id }           → device conhecido, libera
 * { error: 'DEVICE_SUSPENDED', ... } → device suspenso
 * { status: 'aguardando', ... }      → device novo, OTP enviado
 */
export async function processarLoginComDevice(req, user) {
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || '127.0.0.1';
  const userAgent = req.headers['user-agent'] || 'Desconhecido';
  const hash = crypto.createHash('sha256').update(`${ip}-${userAgent}`).digest('hex');

  const devices = await sql`
    SELECT * FROM devices WHERE usuario_id = ${user.id} AND fingerprint_hash = ${hash}
  `;

  if (devices.length > 0) {
    const device = devices[0];
    if (device.suspenso_ate && new Date(device.suspenso_ate) > new Date()) {
      return { error: 'DEVICE_SUSPENDED', suspenso_ate: device.suspenso_ate };
    }
    await sql`UPDATE devices SET ultimo_acesso = NOW() WHERE id = ${device.id}`;
    return { ok: true, device_id: device.id };
  }

  // Device novo → gera OTP e pending
  const pendingToken = crypto.randomBytes(32).toString('hex');
  const otp = String(Math.floor(100000 + Math.random() * 900000));
  const expira = new Date(Date.now() + 15 * 60 * 1000);

  await sql`DELETE FROM pending_devices WHERE usuario_id = ${user.id} AND fingerprint_hash = ${hash}`;
  await sql`DELETE FROM otp_tokens WHERE usuario_id = ${user.id} AND usado = false`;

  await sql`
    INSERT INTO pending_devices (usuario_id, fingerprint_hash, ip, user_agent, token, expira_em)
    VALUES (${user.id}, ${hash}, ${ip}, ${userAgent}, ${pendingToken}, ${expira})
  `;
  await sql`INSERT INTO otp_tokens (usuario_id, codigo, expira_em) VALUES (${user.id}, ${otp}, ${expira})`;

  enviarAlertaNovoDispositivo({ usuario: user, ip, userAgent, token: pendingToken, otp })
    .catch(err => console.error('[auth] Falha email alerta:', err));

  return { status: 'aguardando_confirmacao', pending_token: pendingToken, usuario_id: user.id };
}
