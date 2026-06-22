import https from 'https';

const SUPABASE_URL = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY;

// 1) Ver resposta RAW do OpenRouter
console.log('=== TESTE OPENROUTER ===');
const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${OPENROUTER_KEY}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    model: 'deepseek/deepseek-chat',
    messages: [{ role: 'user', content: 'responda apenas: ok' }],
    max_tokens: 10
  })
});
const raw = await resp.text();
console.log('status:', resp.status);
console.log('body raw:', raw);

// 2) Ver colunas reais de log_uso_ia
console.log('\n=== COLUNAS log_uso_ia ===');
await new Promise((resolve, reject) => {
  const url = new URL(SUPABASE_URL + '/rest/v1/log_uso_ia?limit=1');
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
    res.on('end', () => {
      const rows = JSON.parse(b);
      if (rows.length > 0) console.log('colunas:', Object.keys(rows[0]));
      else console.log('(vazia — rodando information_schema)');
      resolve();
    });
  }).on('error', reject);
});
