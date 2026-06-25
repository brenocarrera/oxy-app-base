import { sbSelect, sbUpdate, sbUpsert } from '../../lib/supabase.js';
import { paginaHTML } from '../../lib/authUtils.js';

export default async function handler(req, res) {
  const { token } = req.query;
  if (!token) return res.status(400).send(paginaHTML('Erro', 'Token não fornecido.', false));

  const rows = await sbSelect('pending_devices', {
    token: `eq.${token}`,
    status: 'eq.pendente',
  });
  if (rows.length === 0) {
    return res.status(400).send(paginaHTML('Link expirado', 'Este link já foi utilizado ou expirou.', false));
  }

  const p = rows[0];
  const bloqueadoAte = new Date(Date.now() + 99 * 365 * 24 * 60 * 60 * 1000).toISOString();

  await sbUpsert('devices', {
    usuario_id: p.usuario_id,
    fingerprint_hash: p.fingerprint_hash,
    nome_device: 'Dispositivo bloqueado',
    suspenso_ate: bloqueadoAte,
  }, 'usuario_id,fingerprint_hash');

  await sbUpdate('pending_devices', { id: `eq.${p.id}` }, { status: 'bloqueado' });

  res.setHeader('Content-Type', 'text/html');
  return res.status(200).send(paginaHTML(
    'Dispositivo bloqueado!',
    'Acesso negado. Recomendamos trocar sua senha imediatamente. Pode fechar esta janela.',
    false
  ));
}
