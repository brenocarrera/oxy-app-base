import crypto from 'crypto';
import { sbSelect, sbUpsert } from '../lib/supabase.js';
import { enviarEmail } from '../lib/authUtils.js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

function gerarSenha() {
  return crypto.randomBytes(6).toString('hex');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const secret = req.headers['x-greenn-token'] || req.query.token;
  if (secret !== process.env.GREENN_WEBHOOK_SECRET) {
    return res.status(401).json({ error: 'Webhook não autorizado' });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const email = body?.client?.email || body?.customer?.email || body?.email;
  const nome = body?.client?.name || body?.customer?.name || body?.name || '';
  const status = body?.currentStatus || body?.status || body?.sale?.status;

  if (!email) return res.status(400).json({ error: 'Email ausente no payload' });

  const emailNorm = email.toLowerCase().trim();
  const approved = ['paid', 'approved', 'completed', 'aprovado'].includes(String(status).toLowerCase());
  if (!approved) return res.status(200).json({ ok: true, info: 'Status não aprovado, ignorado' });

  const planoExpira = new Date(Date.now() + 31 * 24 * 60 * 60 * 1000).toISOString();

  // Verifica se usuário já existe
  const existingRows = await sbSelect('usuarios', { email: `eq.${emailNorm}`, select: 'id,auth_user_id' });
  const isPrimeiraCompra = existingRows.length === 0;

  let authUserId = existingRows.length > 0 ? existingRows[0].auth_user_id : null;
  let senha = null;

  if (isPrimeiraCompra) {
    senha = gerarSenha();
    const authRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`,
      },
      body: JSON.stringify({ email: emailNorm, password: senha, email_confirm: true }),
    });
    const authData = await authRes.json();
    if (authRes.ok) {
      authUserId = authData.id;
    } else {
      console.error('[webhook] Erro ao criar Auth user:', authData);
    }
  }

  // Upsert na tabela usuarios
  try {
    await sbUpsert('usuarios', {
      email: emailNorm,
      auth_user_id: authUserId,
      nome: nome || emailNorm,
      ativo: true,
      plano_expira_em: planoExpira,
      plano: 'base',
    }, 'email');
  } catch (e) {
    console.error('[webhook] Falha ao upsert usuarios:', e);
  }

  // Envia email de boas-vindas ou renovação
  try {
    if (isPrimeiraCompra && senha) {
      await enviarEmailBoasVindas(emailNorm, nome, senha);
    } else {
      await enviarEmailRenovacao(emailNorm, nome, planoExpira);
    }
  } catch (e) {
    console.error('[webhook] Falha ao enviar email:', e);
    return res.status(200).json({ ok: true, warn: 'Compra ok, email falhou' });
  }

  return res.status(200).json({ ok: true });
}

async function enviarEmailBoasVindas(email, nome, senha) {
  const base = process.env.APP_BASE_URL || 'https://oxy-message.vercel.app';
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><style>
body{font-family:Arial,sans-serif;background:#f3f4f6;padding:40px 20px}
.box{max-width:520px;margin:0 auto;background:#fff;border-radius:12px;padding:36px;box-shadow:0 4px 12px rgba(0,0,0,.08)}
h2{color:#111;margin:0 0 12px}p{color:#374151;font-size:15px;line-height:1.6;margin:8px 0}
.senha{font-size:24px;font-weight:700;letter-spacing:4px;color:#c9a227;text-align:center;padding:14px;background:#fafafa;border-radius:8px;margin:20px 0;font-family:monospace}
.btn{display:inline-block;background:#c9a227;color:#000;border-radius:10px;padding:14px 28px;text-decoration:none;font-weight:700;font-size:15px}
.info{color:#6b7280;font-size:13px;margin-top:20px;border-top:1px solid #e5e7eb;padding-top:16px}
</style></head><body><div class="box">
<h2>🎉 Bem-vindo ao Oxy-Message!</h2>
<p>Olá${nome ? ', <strong>' + nome + '</strong>' : ''}! Seu acesso foi liberado.</p>
<p><strong>Email de acesso:</strong> ${email}</p>
<p><strong>Senha de acesso:</strong></p>
<div class="senha">${senha}</div>
<p>Guarde esta senha. Você pode alterá-la a qualquer momento clicando em <strong>"Esqueci minha senha"</strong> na tela de login.</p>
<div style="text-align:center;margin:24px 0"><a href="${base}" class="btn">Acessar o Oxy-Message →</a></div>
<p class="info">Acesso liberado por 31 dias. Em caso de dúvidas, responda este email.</p>
</div></body></html>`;
  await enviarEmail(email, '🎉 Seu acesso ao Oxy-Message está liberado!', html);
}

async function enviarEmailRenovacao(email, nome, planoExpira) {
  const base = process.env.APP_BASE_URL || 'https://oxy-message.vercel.app';
  const dataExpira = new Date(planoExpira).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><style>
body{font-family:Arial,sans-serif;background:#f3f4f6;padding:40px 20px}
.box{max-width:520px;margin:0 auto;background:#fff;border-radius:12px;padding:36px;box-shadow:0 4px 12px rgba(0,0,0,.08)}
h2{color:#111;margin:0 0 12px}p{color:#374151;font-size:15px;line-height:1.6;margin:8px 0}
.btn{display:inline-block;background:#c9a227;color:#000;border-radius:10px;padding:14px 28px;text-decoration:none;font-weight:700;font-size:15px}
.info{color:#6b7280;font-size:13px;margin-top:20px;border-top:1px solid #e5e7eb;padding-top:16px}
</style></head><body><div class="box">
<h2>✅ Acesso renovado!</h2>
<p>Olá${nome ? ', <strong>' + nome + '</strong>' : ''}! Seu acesso ao Oxy-Message foi renovado.</p>
<p>Seu acesso está liberado até <strong>${dataExpira}</strong>.</p>
<div style="text-align:center;margin:24px 0"><a href="${base}" class="btn">Acessar o Oxy-Message →</a></div>
<p class="info">Use o mesmo email e senha que você já possui. Em caso de dúvidas, responda este email.</p>
</div></body></html>`;
  await enviarEmail(email, '✅ Seu acesso ao Oxy-Message foi renovado!', html);
}
