import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { Resend } from 'resend';

const JWT_SECRET = process.env.JWT_SECRET || 'TROQUE_ESTE_SEGREDO';
const SESSION_MAX = 31 * 24 * 60 * 60;

export function gerarFingerprint(req) {
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || '127.0.0.1';
  const userAgent = req.headers['user-agent'] || 'Desconhecido';
  const hash = crypto.createHash('sha256').update(`${ip}-${userAgent}`).digest('hex');
  return { ip, userAgent, hash };
}

export function setSessionCookie(res, payload, persistent = false) {
  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '31d' });
  const maxAge = persistent ? `; Max-Age=${SESSION_MAX}` : '';
  res.setHeader('Set-Cookie',
    `cc_session=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Lax; Path=/${maxAge}`
  );
}

export function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', 'cc_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0');
}

export function getSessionFromRequest(req) {
  const cookie = req.headers.cookie || '';
  const m = cookie.match(/cc_session=([^;]+)/);
  if (!m) return null;
  try { return jwt.verify(decodeURIComponent(m[1]), JWT_SECRET); }
  catch { return null; }
}

export async function enviarEmail(para, assunto, html) {
  if (!process.env.RESEND_API_KEY) {
    console.log('[DEV] Email para:', para, '|', assunto);
    return;
  }
  const resend = new Resend(process.env.RESEND_API_KEY);
  await resend.emails.send({
    from: process.env.EMAIL_FROM || 'Oxy Message <onboarding@resend.dev>',
    to: para,
    subject: assunto,
    html,
  });
}

export async function enviarAlertaNovoDispositivo({ usuario, ip, userAgent, token, otp }) {
  const base = process.env.APP_BASE_URL || 'https://oxy-message.vercel.app';
  const urlConfirmar = `${base}/api/auth/confirm-device?token=${token}`;
  const urlBloquear = `${base}/api/auth/block-device?token=${token}`;
  const horario = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });

  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><style>
body{font-family:Arial,sans-serif;background:#f3f4f6;padding:40px 20px}
.box{max-width:520px;margin:0 auto;background:#fff;border-radius:12px;padding:36px;box-shadow:0 4px 12px rgba(0,0,0,.08)}
h2{color:#111;margin:0 0 12px}p{color:#374151;font-size:15px;line-height:1.6;margin:8px 0}
.otp{font-size:32px;font-weight:700;letter-spacing:8px;color:#c9a227;text-align:center;padding:16px;background:#fafafa;border-radius:8px;margin:20px 0}
.btn{display:inline-block;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:700;font-size:15px;margin:8px 4px}
.ok{background:#22c55e;color:#fff}.no{background:#ef4444;color:#fff}
.info{color:#6b7280;font-size:13px;margin-top:20px;border-top:1px solid #e5e7eb;padding-top:16px}
</style></head><body><div class="box">
<h2>⚠️ Novo dispositivo detectado</h2>
<p>Olá, <strong>${usuario.nome || usuario.email}</strong>!</p>
<p>Tentativa de acesso de um <strong>novo dispositivo</strong>:</p>
<p>📱 <strong>Dispositivo:</strong> ${(userAgent || 'Desconhecido').substring(0, 100)}</p>
<p>🌐 <strong>IP:</strong> ${ip}</p>
<p>🕐 <strong>Horário:</strong> ${horario}</p>
<p><strong>Código de acesso:</strong></p>
<div class="otp">${otp}</div>
<p>Ou clique abaixo:</p>
<div style="text-align:center;margin:24px 0">
<a href="${urlConfirmar}" class="btn ok">✅ Fui eu, autorizar</a>
<a href="${urlBloquear}" class="btn no">🚫 Não fui eu, bloquear</a>
</div>
<p class="info">Código expira em 15 minutos. Se não foi você, clique em Bloquear e troque sua senha.</p>
</div></body></html>`;

  await enviarEmail(usuario.email, `⚠️ Novo dispositivo — código ${otp}`, html);
}

export function paginaHTML(titulo, mensagem, sucesso) {
  const cor = sucesso ? '#22c55e' : '#ef4444';
  const emoji = sucesso ? '✅' : '⚠️';
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>${titulo}</title></head>
<body style="font-family:Arial,sans-serif;text-align:center;padding:60px 20px;background:#f3f4f6;">
<div style="max-width:480px;margin:0 auto;background:#fff;border-radius:10px;padding:40px;box-shadow:0 4px 12px rgba(0,0,0,.08);">
<div style="font-size:52px;margin-bottom:16px;">${emoji}</div>
<h2 style="color:${cor};margin:0 0 12px;">${titulo}</h2>
<p style="color:#374151;font-size:15px;line-height:1.6;">${mensagem}</p>
</div></body></html>`;
}
