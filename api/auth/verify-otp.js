import { sql } from '../../lib/db.js';
import { setSessionCookie, enviarEmail } from '../../lib/authUtils.js';
import { registrarOuAtualizarDevice, suspenderOutrosDevices } from '../../lib/deviceUtils.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const { usuario_id, codigo, pending_token } = body || {};
  if (!usuario_id || !codigo || !pending_token) return res.status(400).json({ error: 'Parâmetros ausentes.' });

  const otps = await sql`
    SELECT * FROM otp_tokens WHERE usuario_id = ${usuario_id} AND usado = false AND expira_em > NOW()
    ORDER BY criado_em DESC LIMIT 1
  `;
  if (otps.length === 0) return res.status(401).json({ error: 'Código inválido ou expirado.' });

  const otp = otps[0];

  if (otp.bloqueado_ate && new Date(otp.bloqueado_ate) > new Date()) {
    const liberacao = new Date(new Date(otp.bloqueado_ate).getTime() + 2 * 60 * 1000);
    const hora = liberacao.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
    return res.status(429).json({ error: `Você errou o código 5 vezes. Por segurança, o acesso foi bloqueado até as ${hora}. Tente novamente depois desse horário.` });
  }

  if (otp.codigo !== codigo) {
    const novasTentativas = (otp.tentativas || 0) + 1;
    if (novasTentativas >= 5) {
      await sql`UPDATE otp_tokens SET tentativas = ${novasTentativas}, bloqueado_ate = NOW() + INTERVAL '60 minutes', expira_em = NOW() + INTERVAL '60 minutes' WHERE id = ${otp.id}`;
      const liberacao = new Date(Date.now() + 62 * 60 * 1000);
      const hora = liberacao.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
      const alertaUsers = await sql`SELECT email FROM usuarios WHERE id = ${usuario_id}`;
      if (alertaUsers.length > 0) {
        const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><style>body{font-family:Arial,sans-serif;background:#f3f4f6;padding:40px 20px}.box{max-width:520px;margin:0 auto;background:#fff;border-radius:12px;padding:36px;box-shadow:0 4px 12px rgba(0,0,0,.08)}h2{color:#111;margin:0 0 12px}p{color:#374151;font-size:15px;line-height:1.6;margin:8px 0}.alerta{color:#ef4444;font-weight:700}.rodape{color:#6b7280;font-size:13px;margin-top:20px;border-top:1px solid #e5e7eb;padding-top:16px}</style></head><body><div class="box"><h2>🚨 Tentativa suspeita de acesso à sua conta</h2><p>Alguém tentou acessar sua conta <strong>5 vezes com código errado</strong> e foi bloqueado até as <strong>${hora}</strong>.</p><p>Se foi você, aguarde e tente novamente.</p><p class="alerta">Se não foi você — PERIGO — sua conta AINDA está segura, mas fique atento.</p><p><strong>VERIFIQUE IMEDIATAMENTE</strong> seu acesso a e-mail e outras plataformas.</p><p>Este é um <strong>FORTE INDÍCIO QUE ALGUMA SENHA</strong> possa estar nas mãos de outra pessoa não autorizada.</p><p><strong>VERIFIQUE E TROQUE SUAS SENHAS</strong> e quando possível ative autenticação em 2 fatores.</p><p class="rodape">Abço, Breno Carrera.</p></div></body></html>`;
        await enviarEmail(alertaUsers[0].email, 'Tentativa suspeita de acesso à sua conta', html).catch(() => {});
      }
      return res.status(429).json({ error: `Você errou o código 5 vezes. Por segurança, o acesso foi bloqueado até as ${hora}. Tente novamente depois desse horário.` });
    }
    await sql`UPDATE otp_tokens SET tentativas = tentativas + 1 WHERE id = ${otp.id}`;
    return res.status(401).json({ error: 'Código inválido.' });
  }

  const pending = await sql`
    SELECT * FROM pending_devices WHERE token = ${pending_token} AND usuario_id = ${usuario_id}
      AND status NOT IN ('bloqueado','usado') AND expira_em > NOW()
  `;
  if (pending.length === 0) return res.status(400).json({ error: 'Solicitação expirada ou bloqueada.' });

  const p = pending[0];
  await sql`UPDATE otp_tokens SET usado = true WHERE id = ${otp.id}`;
  await sql`UPDATE pending_devices SET status = 'usado' WHERE id = ${p.id}`;

  const device_id = await registrarOuAtualizarDevice(usuario_id, p.fingerprint_hash, p.user_agent);
  await suspenderOutrosDevices(usuario_id, p.fingerprint_hash);

  const users = await sql`SELECT * FROM usuarios WHERE id = ${usuario_id}`;
  const user = users[0];

  setSessionCookie(res, { email: user.email, device_id });
  return res.status(200).json({ ok: true });
}
