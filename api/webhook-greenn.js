// api/webhook-greenn.js — recebe POST da Greenn quando há compra aprovada.
// Gera token de link mágico (validade 30min) e envia por email.
import { sign } from '../lib/auth.js';

export default async function handler(req, res){
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});

  // 1. (SEGURANÇA) valida que o webhook veio mesmo da Greenn.
  //    Ajuste conforme o header/secret que a Greenn enviar.
  const secret=req.headers['x-greenn-token']||req.query.token;
  if(secret!==process.env.GREENN_WEBHOOK_SECRET){
    return res.status(401).json({error:'Webhook não autorizado'});
  }

  // 2. extrai email do payload da Greenn.
  const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
  const email=body?.client?.email||body?.customer?.email||body?.email;
  const status=body?.currentStatus||body?.status||body?.sale?.status;

  if(!email)return res.status(400).json({error:'Email ausente no payload'});

  // 3. só libera se compra aprovada/paga.
  const approved=['paid','approved','completed','aprovado'].includes(String(status).toLowerCase());
  if(!approved)return res.status(200).json({ok:true,info:'Status não aprovado, ignorado'});

  // 4. gera link mágico (token curto, 30 min).
  const token=sign({email,purpose:'magic',exp:Date.now()+30*60*1000});
  const base=process.env.APP_BASE_URL||`https://${req.headers.host}`;
  const link=`${base}/api/verify?action=login&t=${encodeURIComponent(token)}`;

  // 5. envia email. PLACEHOLDER — plugue seu provedor (Resend/SMTP) depois.
  try{
    await sendEmail(email, link);
  }catch(e){
    console.error('Falha email:',e);
    // Não derruba o webhook: registra e segue (você pode reenviar manual).
    return res.status(200).json({ok:true,warn:'Compra ok, email falhou',link});
  }

  return res.status(200).json({ok:true});
}

// === PLACEHOLDER de envio de email ===
// Substitua pelo seu provedor. Exemplo Resend comentado abaixo.
async function sendEmail(to, link){
  if(process.env.RESEND_API_KEY){
    const r=await fetch('https://api.resend.com/emails',{
      method:'POST',
      headers:{'Authorization':`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json'},
      body:JSON.stringify({
        from:process.env.EMAIL_FROM||'Conquest <acesso@seudominio.com>',
        to,
        subject:'Seu acesso ao Conquest Coach',
        html:`<p>Bem-vindo! Clique para acessar (expira em 30 min):</p><p><a href="${link}">Entrar no app</a></p>`
      })
    });
    if(!r.ok)throw new Error('Resend '+r.status);
  }else{
    // sem provedor configurado ainda — só loga.
    console.log('[EMAIL PLACEHOLDER] para',to,'link:',link);
  }
}
