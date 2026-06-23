import { createClient } from '@supabase/supabase-js';

const CUSTO_TETO_DIA_USD = parseFloat(process.env.CUSTO_TETO_DIA_USD || '0.50');
const CUSTO_TETO_GLOBAL_USD = parseFloat(process.env.CUSTO_TETO_GLOBAL_USD || '5.00');

function getSupabase() {
  return createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_KEY
  );
}

function inicioDiaUTC() {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString();
}

export async function verificarMargem(cliente_id) {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('log_uso_ia')
    .select('custo_usd')
    .eq('cliente_id', cliente_id)
    .gte('criado_em', inicioDiaUTC());

  if (error) throw new Error(error.message);

  const gasto = data.reduce((acc, r) => acc + (r.custo_usd || 0), 0);
  const pct = Math.round((gasto / CUSTO_TETO_DIA_USD) * 100);

  if (gasto >= CUSTO_TETO_DIA_USD) return { bloqueado: true, motivo: 'teto_cliente', pct };
  if (gasto >= CUSTO_TETO_DIA_USD * 0.7) return { bloqueado: false, alerta: true, pct };
  return { bloqueado: false, alerta: false, pct };
}

export async function verificarMargemGlobal() {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('log_uso_ia')
    .select('custo_usd')
    .gte('criado_em', inicioDiaUTC());

  if (error) throw new Error(error.message);

  const gasto = data.reduce((acc, r) => acc + (r.custo_usd || 0), 0);
  if (gasto >= CUSTO_TETO_GLOBAL_USD) return { bloqueado: true, motivo: 'teto_global' };
  return { bloqueado: false };
}
