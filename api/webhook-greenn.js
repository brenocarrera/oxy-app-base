import { sign } from '../lib/auth.js';
import { sql } from '../lib/db.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const secret = req.headers['x-greenn-token'] || req.query.token;
  if (secret !== process.env.GREENN_WEBHOOK_SECRET) {
    return res.status(401).json({ error: 'Webhook não autorizado' });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const email = body?.client?.email || body?.customer?.email || body?.email;
  const status = body?.currentStatus || body?.status || body?.sale?.status;

  if (!email) return res.status(400).json({ error: 'Email ausente no payload' });

  const emailNorm = email.toLowerCase().trim();
  const approved = ['paid', 'approved', 'completed', 'aprovado'].includes(String(status).toLowerCase());

  if (!approved) return res.status(200).json({ ok: true, info: 'Status não aprovado, ignorado' });

  // Salva/atualiza comprador no banco — acesso por 31 dias
  try {
    await sql`
      INSERT INTO compradores (email, status, expira_em)
      VALUES (${emailNorm}, 'paid', NOW() + INTERVAL '31 days')
      ON CONFLICT (email) DO UPDATE SET status = 'paid', expira_em = NOW() + INTERVAL '31 days'
    `;
  } catch (e) {
    console.error('Falha ao salvar comprador:', e);
  }

  // Gera link mágico para primeiro acesso (30 min)
  const token = sign({ email: emailNorm, purpose: 'magic', exp: Date.now() + 30 * 60 * 1000 });
  const base = process.env.APP_BASE_URL || `https://${req.headers.host}`;
  const link = `${base}/api/verify?action=login&t=${encodeURIComponent(token)}`;

  try {
    await sendEmail(emailNorm, link);
  } catch (e) {
    console.error('Falha email:', e);
    return res.status(200).json({ ok: true, warn: 'Compra ok, email falhou', link });
  }

  return res.status(200).json({ ok: true });
}

async function sendEmail(to, link) {
  if (process.env.RESEND_API_KEY) {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || 'Conquest <onboarding@resend.dev>',
        to,
        subject: 'Seu acesso ao app',
        html: `<p>Bem-vindo! Clique para criar sua senha de acesso (expira em 30 min):</p><p><a href="${link}">Acessar agora</a></p><p>Após entrar, você poderá definir uma senha permanente.</p>`,
      }),
    });
    if (!r.ok) throw new Error('Resend ' + r.status);
  } else {
    console.log('[EMAIL PLACEHOLDER] para', to, 'link:', link);
  }
}
