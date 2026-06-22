import { config } from 'dotenv'

config({ path: '.env.local' })

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env

const res = await fetch(`${SUPABASE_URL}/rest/v1/`, {
  headers: {
    apikey: SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    Accept: 'application/openapi+json',
  },
})

const spec = await res.json()

const def = spec?.definitions?.mensagens
if (!def) {
  console.error('Tabela "mensagens" não encontrada no schema.')
  process.exit(1)
}

const colunas = Object.entries(def.properties).map(([col, info]) => ({
  column_name: col,
  data_type: info.type ?? info.format ?? '?',
  description: info.description ?? '',
}))

console.log(JSON.stringify(colunas, null, 2))
