import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ erro: 'method_not_allowed' });

  const { cliente_id, mulher_id, robo, modelo, tokens_entrada, tokens_saida, custo_usd } = req.body ?? {};

  if (!cliente_id) return res.status(400).json({ erro: 'cliente_id_obrigatorio' });

  const teto = parseFloat(process.env.CUSTO_TETO_DIA_USD ?? '0.50');

  // Janela do dia atual em UTC (consistente com o timezone do Supabase)
  const agora = new Date();
  const inicio = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate())).toISOString();
  const amanha = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate() + 1)).toISOString();

  const { data, error: errConsulta } = await supabase
    .from('log_uso_ia')
    .select('custo_usd')
    .eq('cliente_id', cliente_id)
    .gte('criado_em', inicio)
    .lt('criado_em', amanha);

  if (errConsulta) return res.status(500).json({ erro: errConsulta.message });

  const acumulado = (data ?? []).reduce((acc, r) => acc + (r.custo_usd ?? 0), 0);

  if (acumulado >= teto) {
    return res.status(429).json({ erro: 'cota_diaria_excedida' });
  }

  const { error: errInsert } = await supabase.from('log_uso_ia').insert({
    cliente_id,
    mulher_id: mulher_id ?? null,
    robo,
    modelo,
    tokens_entrada,
    tokens_saida,
    custo_usd,
  });

  if (errInsert) return res.status(500).json({ erro: errInsert.message });

  const novoAcumulado = acumulado + (custo_usd ?? 0);
  const resposta = { ok: true, acumulado_usd: novoAcumulado };

  if (acumulado >= teto * 0.7) resposta.alerta = '70_porcento';

  return res.status(200).json(resposta);
}
