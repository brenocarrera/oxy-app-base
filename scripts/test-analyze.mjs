import https from 'https';

const SUPABASE_URL = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY;

function get(path) {
  return new Promise((resolve, reject) => {
    const url = new URL(SUPABASE_URL + path);
    https.get({
      hostname: url.hostname,
      path: url.pathname + url.search,
      headers: {
        'apikey': KEY,
        'Authorization': `Bearer ${KEY}`,
        'Accept': 'application/json'
      }
    }, (res) => {
      let b = '';
      res.on('data', d => b += d);
      res.on('end', () => resolve(JSON.parse(b)));
    }).on('error', reject);
  });
}

function post(path, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(SUPABASE_URL + path);
    const data = JSON.stringify(body);
    const req = https.request({
      hostname: url.hostname,
      path: url.pathname,
      method: 'POST',
      headers: {
        'apikey': KEY,
        'Authorization': `Bearer ${KEY}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
        'Prefer': 'return=representation'
      }
    }, (res) => {
      let b = '';
      res.on('data', d => b += d);
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(b) }));
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

// Busca dados reais
const usuarios = await get('/rest/v1/usuarios?limit=1&select=id,plano');
const mulheres = await get('/rest/v1/mulheres?limit=1&select=id');

if (!usuarios[0] || !mulheres[0]) {
  console.log('ERRO: banco sem dados reais');
  process.exit(1);
}

const usuario_id = usuarios[0].id;
const mulher_id = mulheres[0].id;
const mensagem_dela = 'Oi, tudo bem? rsrs';

console.log('usuario_id:', usuario_id);
console.log('mulher_id:', mulher_id);

// Chamar DeepSeek
const prompt = `Você é um analista especialista em comportamento feminino e dinâmicas de atração.

PERFIL DELA: (sem perfil registrado)
HISTÓRICO RECENTE DA CONVERSA: (sem historico)
ÚLTIMA MENSAGEM DELA: "${mensagem_dela}"

Analise e retorne APENAS um JSON válido com esta estrutura exata:
{
  "fase": <número de 1 a 5>,
  "interesse": <número de 1 a 10>,
  "timing": "<agir_agora | aguardar | recuar>",
  "tom_recomendado": "<string curta>",
  "observacao": "<string curta em portugues>"
}

Nada além do JSON. Sem explicações. Sem markdown.`;

const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${OPENROUTER_KEY}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    model: 'deepseek/deepseek-chat',
    messages: [{ role: 'user', content: prompt }],
    max_tokens: 200,
    temperature: 0.3
  })
});

const data = await resp.json();
const tokens_entrada = data.usage?.prompt_tokens || 0;
const tokens_saida = data.usage?.completion_tokens || 0;
const raw = data.choices?.[0]?.message?.content || '{}';

console.log('\nResposta DeepSeek:');
console.log(raw);

// Gravar no log_uso_ia
const log = await post('/rest/v1/log_uso_ia', {
  cliente_id: usuario_id,
  mulher_id,
  robo: 'analyze',
  modelo: 'deepseek/deepseek-chat',
  tokens_entrada,
  tokens_saida,
  custo_usd: (tokens_entrada + tokens_saida) * 0.00000014
});

console.log('\nLog gravado:');
console.log('status:', log.status);
console.log('body:', JSON.stringify(log.body, null, 2));

// Deletar registro de teste
if (log.body[0]?.id) {
  await new Promise((resolve, reject) => {
    const url = new URL(SUPABASE_URL + `/rest/v1/log_uso_ia?id=eq.${log.body[0].id}`);
    const req = https.request({
      hostname: url.hostname,
      path: url.pathname + url.search,
      method: 'DELETE',
      headers: {
        'apikey': KEY,
        'Authorization': `Bearer ${KEY}`
      }
    }, (res) => { res.resume(); resolve(); });
    req.on('error', reject);
    req.end();
  });
  console.log('\nRegistro de teste deletado. Banco limpo.');
}
