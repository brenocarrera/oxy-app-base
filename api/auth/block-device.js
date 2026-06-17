import { sql } from '../../lib/db.js';
import { paginaHTML } from '../../lib/authUtils.js';

export default async function handler(req, res) {
  const { token } = req.query;
  if (!token) return res.status(400).send(paginaHTML('Erro', 'Token não fornecido.', false));

  const rows = await sql`SELECT * FROM pending_devices WHERE token = ${token} AND status = 'pendente'`;
  if (rows.length === 0) {
    return res.status(400).send(paginaHTML('Link expirado', 'Este link já foi utilizado ou expirou.', false));
  }

  const p = rows[0];
  await sql`
    INSERT INTO devices (usuario_id, fingerprint_hash, nome_device, suspenso_ate)
    VALUES (${p.usuario_id}, ${p.fingerprint_hash}, 'Dispositivo bloqueado', NOW() + INTERVAL '99 years')
    ON CONFLICT (usuario_id, fingerprint_hash) DO UPDATE
      SET suspenso_ate = NOW() + INTERVAL '99 years', nome_device = 'Dispositivo bloqueado'
  `;
  await sql`UPDATE pending_devices SET status = 'bloqueado' WHERE id = ${p.id}`;

  res.setHeader('Content-Type', 'text/html');
  return res.status(200).send(paginaHTML(
    'Dispositivo bloqueado!',
    'Acesso negado. Recomendamos trocar sua senha imediatamente. Pode fechar esta janela.',
    false
  ));
}
