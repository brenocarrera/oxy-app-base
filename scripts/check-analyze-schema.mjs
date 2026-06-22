import https from 'https';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function checkTable(table) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${SUPABASE_URL}/rest/v1/${table}?limit=0`);
    const options = {
      hostname: url.hostname,
      path: url.pathname + url.search,
      method: 'GET',
      headers: {
        'apikey': SUPABASE_SERVICE_ROLE_KEY,
        'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        'Prefer': 'count=exact'
      }
    };
    const req = https.request(options, (res) => {
      console.log(`\n=== ${table} ===`);
      console.log('Status:', res.statusCode);
      console.log('Content-Range:', res.headers['content-range']);
      let body = '';
      res.on('data', d => body += d);
      res.on('end', () => {
        // Pega colunas via OPTIONS
        const optReq = https.request({...options, method: 'OPTIONS', path: `/rest/v1/${table}`}, (r2) => {
          console.log('Definitions header presente:', !!r2.headers['content-profile']);
          resolve();
        });
        optReq.on('error', reject);
        optReq.end();
      });
    });
    req.on('error', reject);
    req.end();
  });
}

// Busca 1 linha real de cada tabela para ver os campos
async function sampleRow(table) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${SUPABASE_URL}/rest/v1/${table}?limit=1`);
    const options = {
      hostname: url.hostname,
      path: url.pathname + url.search,
      method: 'GET',
      headers: {
        'apikey': SUPABASE_SERVICE_ROLE_KEY,
        'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        'Accept': 'application/json'
      }
    };
    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', d => body += d);
      res.on('end', () => {
        try {
          const rows = JSON.parse(body);
          console.log(`\n--- Campos reais em ${table} ---`);
          if (rows.length > 0) console.log(Object.keys(rows[0]));
          else console.log('(tabela vazia — sem linhas)');
        } catch(e) { console.log('Erro parse:', body); }
        resolve();
      });
    });
    req.on('error', reject);
    req.end();
  });
}

await sampleRow('mensagens');
await sampleRow('perfis_dela');
