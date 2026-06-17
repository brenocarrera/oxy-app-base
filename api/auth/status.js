import { sql } from '../../lib/db.js';

export default async function handler(req, res) {
  const pending_token = req.query.pending_token;
  if (!pending_token) return res.status(400).json({ error: 'pending_token não fornecido.' });

  const rows = await sql`SELECT status, expira_em FROM pending_devices WHERE token = ${pending_token}`;
  if (rows.length === 0) return res.status(404).json({ error: 'Não encontrado.' });

  const p = rows[0];
  if (p.status === 'pendente' && new Date(p.expira_em) < new Date()) return res.json({ status: 'expirado' });
  return res.json({ status: p.status });
}
