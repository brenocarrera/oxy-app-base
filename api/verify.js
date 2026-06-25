import { getSessionFromRequest } from '../lib/authUtils.js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const action = req.query.action || body?.action;

  if (action === 'check') {
    const session = getSessionFromRequest(req);
    if (!session) return res.status(401).json({ error: 'Sem sessão.' });

    // Admin bypass
    if (session.device_id === 'admin') {
      return res.status(200).json({ ok: true, email: session.email });
    }

    // Usuário Supabase: verifica acesso ativo na tabela usuarios
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/usuarios?email=eq.${encodeURIComponent(session.email)}&select=ativo,plano_expira_em`,
      { headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` } }
    );
    const rows = await r.json();

    if (!rows || rows.length === 0) return res.status(401).json({ error: 'Acesso não encontrado.' });

    const u = rows[0];
    if (!u.ativo) return res.status(403).json({ error: 'Acesso inativo.' });
    if (u.plano_expira_em && new Date(u.plano_expira_em) < new Date()) {
      return res.status(403).json({ error: 'Plano expirado.' });
    }

    return res.status(200).json({ ok: true, email: session.email });
  }

  return res.status(400).json({ error: 'Ação inválida.' });
}
