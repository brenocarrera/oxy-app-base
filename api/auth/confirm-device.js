import { sql } from '../../lib/db.js';
import { paginaHTML } from '../../lib/authUtils.js';
import { registrarOuAtualizarDevice, suspenderOutrosDevices } from '../../lib/deviceUtils.js';

export default async function handler(req, res) {
  const { token } = req.query;
  if (!token) return res.status(400).send(paginaHTML('Erro', 'Token não fornecido.', false));

  const rows = await sql`
    SELECT * FROM pending_devices WHERE token = ${token} AND status = 'pendente' AND expira_em > NOW()
  `;
  if (rows.length === 0) {
    return res.status(400).send(paginaHTML('Link expirado', 'Este link já foi utilizado ou expirou.', false));
  }

  const p = rows[0];
  await registrarOuAtualizarDevice(p.usuario_id, p.fingerprint_hash, p.user_agent);
  await suspenderOutrosDevices(p.usuario_id, p.fingerprint_hash);
  await sql`UPDATE pending_devices SET status = 'confirmado' WHERE id = ${p.id}`;

  res.setHeader('Content-Type', 'text/html');
  return res.status(200).send(paginaHTML(
    'Acesso confirmado!',
    'Novo dispositivo autorizado. Os demais foram suspensos por 45 dias. Pode fechar esta janela.',
    true
  ));
}
