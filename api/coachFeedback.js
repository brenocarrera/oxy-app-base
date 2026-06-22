// api/coachFeedback.js
import { createClient } from '@supabase/supabase-js';
import { registrarUso } from './logUsage.js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const CUSTO_TETO_DIA_USD = parseFloat(process.env.CUSTO_TETO_DIA_USD || '0.50');
const MODELO = 'deepseek/deepseek-chat';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ erro: 'Método não permitido' });
  }

  const { cliente_id, mulher_id, analise } = req.body;

  if (!cliente_id || !mulher_id || !analise) {
    return res.status(400).json({ erro: 'cliente_id, mulher_id e analise são obrigatórios' });
  }

  // Verificar usuário autenticado e pagante
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ erro: 'Não autenticado' });

  const token = authHeader.replace('Bearer ', '');
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError || !user) return res.status(401).json({ erro: 'Token inválido' });

  const { data: usuarioAtivo, error: atvErr } = await supabase
    .from('usuarios')
    .select('ativo')
    .eq('auth_user_id', user.id)
    .single();

  if (atvErr || !usuarioAtivo?.ativo) {
    return res.status(403).json({ erro: 'Assinatura inativa' });
  }

  // Verificar cota diária
  const hoje = new Date().toISOString().slice(0, 10);
  const { data: logs } = await supabase
    .from('log_uso_ia')
    .select('custo_usd')
    .eq('cliente_id', user.id)
    .gte('criado_em', hoje);

  const gastoHoje = (logs || []).reduce((acc, l) => acc + (l.custo_usd || 0), 0);
  if (gastoHoje >= CUSTO_TETO_DIA_USD) {
    return res.status(429).json({ erro: 'Cota diária atingida' });
  }

  // Buscar perfil dela
  const { data: perfil } = await supabase
    .from('perfis_dela')
    .select('mbti_inferido, tracos, historico')
    .eq('usuario_id', user.id)
    .eq('mulher_id', mulher_id)
    .single();

  // Buscar oxyreport do cliente
  const { data: oxyreport } = await supabase
    .from('oxyreport')
    .select('mbti, adicas, arquetipo, relatorio_json')
    .eq('usuario_id', user.id)
    .order('criado_em', { ascending: false })
    .limit(1)
    .single();

  // Montar prompt no backend
  const prompt = `Você é um coach de conquista experiente no método ADICAS.

PERFIL DO CLIENTE:
- MBTI: ${oxyreport?.mbti || 'não informado'}
- ADICAS: ${oxyreport?.adicas || 'não informado'}
- Arquétipo: ${oxyreport?.arquetipo || 'não informado'}

PERFIL DELA:
- MBTI inferido: ${perfil?.mbti_inferido || 'não identificado'}
- Traços: ${perfil?.tracos || 'não identificado'}
- Histórico: ${perfil?.historico || 'não disponível'}

DIAGNÓSTICO DA CONVERSA:
${JSON.stringify(analise, null, 2)}

Com base nesses dados, gere uma instrução de coaching objetiva e prática.
Responda APENAS com JSON válido neste formato exato:
{
  "instrucao": "o que ele deve fazer agora, em 2-3 frases diretas",
  "o_que_evitar": "comportamentos e frases que vão prejudicar, em 2-3 frases",
  "evolucao_interesse": "alto | médio | baixo | indefinido",
  "proxima_acao": "próxima mensagem ou ação concreta recomendada"
}`;

  // Chamar DeepSeek via OpenRouter
  let resposta;
  let tokensEntrada = 0;
  let tokensSaida = 0;

  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://oxy-message.vercel.app',
        'X-Title': 'OxyMessage'
      },
      body: JSON.stringify({
        model: MODELO,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.7,
        max_tokens: 500
      })
    });

    const data = await response.json();
    const conteudo = data.choices?.[0]?.message?.content || '';
    tokensEntrada = data.usage?.prompt_tokens || 0;
    tokensSaida = data.usage?.completion_tokens || 0;

    const jsonLimpo = conteudo.replace(/^```json\s*/i, '').replace(/\s*```$/, '').trim();
    resposta = JSON.parse(jsonLimpo);
  } catch (err) {
    return res.status(500).json({ erro: 'Falha ao chamar DeepSeek', detalhe: err.message });
  }

  // Gravar em coach_output
  const { error: insertErr } = await supabase
    .from('coach_output')
    .insert({
      usuario_id: user.id,
      mulher_id,
      instrucao: resposta.instrucao,
      o_que_evitar: resposta.o_que_evitar,
      evolucao_interesse: resposta.evolucao_interesse,
      proxima_acao: resposta.proxima_acao,
      modelo: MODELO,
      tokens_entrada: tokensEntrada,
      tokens_saida: tokensSaida
    });

  if (insertErr) {
    return res.status(500).json({ erro: 'Falha ao gravar coach_output', detalhe: insertErr.message });
  }

  // Registrar uso
  await registrarUso({
    cliente_id: user.id,
    mulher_id,
    robo: 'coachFeedback',
    modelo: MODELO,
    tokens_entrada: tokensEntrada,
    tokens_saida: tokensSaida,
    custo_usd: (tokensEntrada * 0.00000014) + (tokensSaida * 0.00000028)
  });

  return res.status(200).json(resposta);
}
