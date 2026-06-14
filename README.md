# Conquest Coach — Shell PWA (Opção 2)

Casca pronta. Greenn + link mágico + segurança funcionando. Conteúdo plugado depois.

## 1. Deploy (Vercel)
1. Suba esta pasta no GitHub.
2. Importe o repo na Vercel.
3. Configure as variáveis de ambiente (abaixo).
4. Deploy.

## 2. Variáveis de ambiente (Vercel → Settings → Environment Variables)

| Variável | O que é | Obrigatória agora? |
|---|---|---|
| `SESSION_SECRET` | Segredo p/ assinar sessões. Use string longa aleatória. | SIM |
| `GREENN_WEBHOOK_SECRET` | Token que a Greenn envia p/ provar o webhook. | SIM |
| `APP_BASE_URL` | URL do app, ex: https://conquest.vercel.app | SIM |
| `RESEND_API_KEY` | Chave do provedor de email (Resend). | Pra enviar email real |
| `EMAIL_FROM` | Remetente, ex: acesso@seudominio.com | Com Resend |
| `DEEPSEEK_KEY` | Chave DeepSeek. | Só quando ligar IA |
| `ANTHROPIC_API_KEY` | Chave Haiku. | Só quando ligar IA |
| `OPENAI_API_KEY` | Chave GPT. | Só quando ligar IA |

## 3. Configurar webhook na Greenn
- URL: `https://SEU-APP/api/webhook-greenn`
- Header secreto: `x-greenn-token: <valor de GREENN_WEBHOOK_SECRET>`
- Ajuste em `api/webhook-greenn.js` o caminho do email/status conforme o payload real da Greenn (linhas 17-19).

## 4. Ícones PWA (faltam)
Adicione `icon-192.png` e `icon-512.png` na raiz. Sem eles o app instala mas sem ícone bonito.

## 5. Fluxo atual
1. Cliente compra → Greenn dispara webhook.
2. Webhook gera link mágico (30 min) e manda email.
3. Cliente clica → vira sessão de 30 dias (cookie).
4. Acessa `/app.html` (hoje: 3 tiles "EM BREVE").

## 6. O que plugar depois (sem mexer na estrutura)
- **IA** → preencher `route()` em `api/ia.js`.
- **Cofre** → preencher `buscarConteudo()` em `api/cofre.js`.
- **Msgs** → ligar Vercel KV/Upstash em `api/msgs.js`.

## Testar sem comprar
Chame o webhook manual (Postman/curl) com o secret e um email seu pra receber o link.
