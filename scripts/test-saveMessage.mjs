import { createClient } from '@supabase/supabase-js'
import { config } from 'dotenv'
config({ path: '.env.local' })

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

const usuario_id = '1867b3f1-42ec-45f2-9942-cef1d056255b'
const mulher_id = 'f9dbe4f0-ec5e-4f61-a058-9cf365444081'

console.log('Inserindo mensagem de teste...')

const { data, error } = await supabase
  .from('mensagens')
  .insert({
    usuario_id,
    mulher_id,
    conteudo: 'Oi, tudo bem?',
    direcao: 'usuario',
    plataforma: 'tinder',
    tokens_usados: 0
  })
  .select('id, criado_em')

if (error) {
  console.error('ERRO:', error.message)
  process.exit(1)
}

console.log('SUCESSO:')
console.log('id:', data[0].id)
console.log('criado_em:', data[0].criado_em)

const { error: delError } = await supabase
  .from('mensagens')
  .delete()
  .eq('id', data[0].id)

if (delError) {
  console.warn('Aviso: não deletou registro de teste:', delError.message)
} else {
  console.log('Registro de teste deletado. Banco limpo.')
}
