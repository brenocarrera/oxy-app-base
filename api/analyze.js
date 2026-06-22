import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY;

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method not allowed' });

  const { usuario_id, mulher_id, mensagem_dela } = req.body;
  if (!usuario_id || !mulher_id || !mensagem_dela) {
    return res.status(400).json({ error: 'usuario_id, mulher_id e mensagem_dela obrigatorios' });
  }

  // Verificar se usuario existe e é pagante
  const { data: usuario, error: errUser } = await supabase
    .from('usuarios')
    .select('id, plano')
    .eq('id', usuario_id)
    .single();

  if (errUser || !usuario) return res.status(401).json({ error: 'usuario nao encontrado' });
  if (usuario.plano === 'gratuito') return res.status(403).json({ error: 'plano nao permite uso' });

  // Buscar perfil dela
  const { data: perfil } = await supabase
    .from('perfis_dela')
    .select('mbti_inferido, tracos, historico')
    .eq('usuario_id', usuario_id)
    .eq('mulher_id', mulher_id)
    .single();

  // Buscar últimas 10 mensagens
  const { data: historico } = await supabase
    .from('mensagens')
    .select('direcao, conteudo, criado_em')
    .eq('usuario_id', usuario_id)
    .eq('mulher_id', mulher_id)
    .order('criado_em', { ascending: false })
    .limit(10);

  const contexto = historico
    ? historico.reverse().map(m => `[${m.direcao}]: ${m.conteudo}`).join('\n')
    : '(sem historico)';

  const perfilTexto = perfil
    ? `MBTI inferido: ${perfil.mbti_inferido || 'desconhecido'} | Traços: ${JSON.stringify(perfil.tracos)} | Histórico: ${perfil.historico}`
    : '(sem perfil registrado)';

  const prompt = `Você é um analista especialista em comportamento feminino e dinâmicas de atração.

PERFIL DELA:
${perfilTexto}

HISTÓRICO RECENTE DA CONVERSA:
${contexto}

ÚLTIMA MENSAGEM DELA:
"${mensagem_dela}"

Analise e retorne APENAS um JSON válido com esta estrutura exata:
{
  "fase": <número de 1 a 5>,
  "interesse": <número de 1 a 10>,
  "timing": "<agir_agora | aguardar | recuar>",
  "tom_recomendado": "<string curta>",
  "observacao": "<string curta em portugues>"
}

Nada além do JSON. Sem explicações. Sem markdown.`;

  let analysis;
  let tokens_entrada = 0;
  let tokens_saida = 0;

  try {
    const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${OPENROUTER_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'deepseek/deepseek-chat',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 200,
        temperature: 0.3
      })
    });

    const data = await resp.json();
    tokens_entrada = data.usage?.prompt_tokens || 0;
    tokens_saida = data.usage?.completion_tokens || 0;
    const raw = data.choices?.[0]?.message?.content || '{}';
    analysis = JSON.parse(raw.trim());
  } catch (e) {
    return res.status(500).json({ error: 'falha na IA', detail: e.message });
  }

  // Registrar custo no log_uso_ia
  await supabase.from('log_uso_ia').insert({
    cliente_id: usuario_id,
    mulher_id,
    robo: 'analyze',
    modelo: 'deepseek/deepseek-chat',
    tokens_entrada,
    tokens_saida,
    custo_usd: (tokens_entrada + tokens_saida) * 0.00000014
  });

  return res.status(200).json(analysis);
}
