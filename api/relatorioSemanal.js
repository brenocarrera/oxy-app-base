import { createClient } from '@supabase/supabase-js';

function getSupabase() {
  return createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_KEY
  );
}

function inicioSemanaUTC() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 7);
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString();
}

export async function gerarRelatorioSemanal(cliente_id) {
  const supabase = getSupabase();
  const semana_inicio = inicioSemanaUTC();
  const semana_fim = new Date().toISOString();

  const { data, error } = await supabase
    .from('log_uso_ia')
    .select('custo_usd, modelo')
    .eq('cliente_id', cliente_id)
    .gte('criado_em', semana_inicio)
    .lte('criado_em', semana_fim);

  if (error) throw new Error(error.message);

  const total_chamadas = data.length;
  const custo_total_usd = data.reduce((acc, r) => acc + (r.custo_usd || 0), 0);

  const contagem = {};
  for (const r of data) {
    contagem[r.modelo] = (contagem[r.modelo] || 0) + 1;
  }
  const modelo_mais_usado = Object.entries(contagem)
    .sort((a, b) => b[1] - a[1])[0]?.[0] || null;

  const { data: inserido, error: errInsert } = await supabase
    .from('relatorios')
    .insert({
      cliente_id,
      semana_inicio: semana_inicio.split('T')[0],
      semana_fim: semana_fim.split('T')[0],
      total_chamadas,
      custo_total_usd,
      modelo_mais_usado
    })
    .select()
    .single();

  if (errInsert) throw new Error(errInsert.message);
  return inserido;
}
