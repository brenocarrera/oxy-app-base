export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const { email } = body || {};
  if (!email) return res.status(400).json({ error: 'Email obrigatório.' });

  const base = process.env.APP_BASE_URL || 'https://oxy-message.vercel.app';

  await fetch(`${process.env.SUPABASE_URL}/auth/v1/recover`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': process.env.SUPABASE_SERVICE_ROLE_KEY,
    },
    body: JSON.stringify({ email: email.trim().toLowerCase(), redirect_to: `${base}/index.html` }),
  });

  // Sempre retorna 200 para não vazar se o email existe ou não
  return res.status(200).json({ ok: true });
}
