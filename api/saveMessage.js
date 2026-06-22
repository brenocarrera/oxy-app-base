import { createClient } from '@supabase/supabase-js'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido' })
  }

  const { usuario_id, mulher_id, conteudo, direcao, plataforma = 'tinder' } = req.body ?? {}

  if (!usuario_id || !mulher_id || !conteudo || !direcao) {
    return res.status(400).json({ error: 'Campos obrigatórios ausentes: usuario_id, mulher_id, conteudo, direcao' })
  }

  if (direcao !== 'usuario' && direcao !== 'ela') {
    return res.status(400).json({ error: "direcao deve ser 'usuario' ou 'ela'" })
  }

  const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  )

  const { data, error } = await supabase
    .from('mensagens')
    .insert({ usuario_id, mulher_id, conteudo, direcao, plataforma, tokens_usados: 0 })
    .select('id, criado_em')

  if (error) {
    return res.status(500).json({ error: error.message })
  }

  return res.status(201).json({ id: data[0].id, criado_em: data[0].criado_em })
}
