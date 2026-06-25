import { sbSelect } from '../../lib/supabase.js';

export default async function handler(req, res) {
  const pending_token = req.query.pending_token;
  if (!pending_token) return res.status(400).json({ error: 'pending_token não fornecido.' });

  const rows = await sbSelect('pending_devices', {
    token: `eq.${pending_token}`,
    select: 'status,expira_em',
  });
  if (rows.length === 0) return res.status(404).json({ error: 'Não encontrado.' });

  const p = rows[0];
  if (p.status === 'pendente' && new Date(p.expira_em) < new Date()) return res.json({ status: 'expirado' });
  return res.json({ status: p.status });
}
