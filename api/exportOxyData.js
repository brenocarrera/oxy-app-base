import { createClient } from '@supabase/supabase-js';
import { createHash } from 'crypto';

function getSupabase() {
  return createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_KEY
  );
}

function hash(valor) {
  return createHash('sha256').update(String(valor)).digest('hex');
}

export async function exportarDados() {
  const supabase = getSupabase();

  const [{ data: mensagens, error: e1 }, { data: respostas, error: e2 }, { data: coach, error: e3 }] =
    await Promise.all([
      supabase.from('mensagens').select('id, usuario_id, mulher_id, plataforma, direcao, conteudo, tokens_usados, criado_em'),
      supabase.from('respostas_geradas').select('id, usuario_id, mulher_id, modelo_ia, tokens_prompt, tokens_resposta, custo_usd, avaliacao, criado_em'),
      supabase.from('coach_output').select('instrucao, o_que_evitar, evolucao_interesse, proxima_acao'),
    ]);

  if (e1) throw new Error(e1.message);
  if (e2) throw new Error(e2.message);
  if (e3) throw new Error(e3.message);

  const anonMensagens = (mensagens ?? []).map(r => ({
    ...r,
    usuario_id: hash(r.usuario_id),
    mulher_id: hash(r.mulher_id),
  }));

  const anonRespostas = (respostas ?? []).map(r => ({
    ...r,
    usuario_id: hash(r.usuario_id),
    mulher_id: hash(r.mulher_id),
  }));

  return { mensagens: anonMensagens, respostas: anonRespostas, coach: coach ?? [] };
}
