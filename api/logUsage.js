import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Função pura — usada por outros módulos
export async function registrarUso({ cliente_id, mulher_id, robo, modelo, tokens_entrada, tokens_saida, custo_usd }) {
  const { error } = await supabase
    .from('log_uso_ia')
    .insert({
      cliente_id,
      mulher_id,
      robo,
      modelo,
      tokens_entrada,
      tokens_saida,
      custo_usd,
      criado_em: new Date().toISOString()
    });

  if (error) {
    console.error('Erro ao registrar uso — COMPLETO:', JSON.stringify(error));
  }
}

// Handler Vercel — mantido para chamadas HTTP diretas
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ erro: 'Método não permitido' });
  }
  const body = req.body;
  await registrarUso(body);
  return res.status(200).json({ ok: true });
}
