import { registrarUso } from './logUsage.js';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

function escolherModelo(analise) {
  if (!analise || analise.fase === undefined) return 'openai/gpt-4o-mini';
  if (analise.critico === true || analise.fase === 4 || analise.fase === 5) {
    return 'anthropic/claude-sonnet-4-5';
  }
  if (analise.fase === 1 || analise.fase === 2 || analise.fase === 3) {
    return 'openai/gpt-4o-mini';
  }
  return 'openai/gpt-4o-mini';
}

function calcularCusto(modelo, tokens_prompt, tokens_resposta) {
  const multiplier = modelo.startsWith('anthropic/') ? 10 : 1;
  return (tokens_prompt * 0.00000015 + tokens_resposta * 0.0000006) * multiplier;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido' });
  }

  // 1. Autenticação
  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.replace('Bearer ', '');
  if (!token) {
    return res.status(401).json({ error: 'Token ausente' });
  }

  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError || !user) {
    return res.status(401).json({ error: 'Token inválido' });
  }

  const { cliente_id, mulher_id, analise, coach } = req.body;

  // 2. Verificar pagamento
  const { data: usuario, error: usuarioError } = await supabase
    .from('usuarios')
    .select('ativo')
    .eq('id', cliente_id)
    .single();

  if (usuarioError || !usuario || usuario.ativo !== true) {
    return res.status(403).json({ error: 'assinatura_inativa' });
  }

  // 3. Verificar cota diária
  const { count, error: cotaError } = await supabase
    .from('respostas_geradas')
    .select('id', { count: 'exact', head: true })
    .eq('usuario_id', cliente_id)
    .gte('criado_em', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());

  if (cotaError) {
    console.error('[generateMessage] Erro ao verificar cota:', cotaError);
    return res.status(500).json({ error: 'erro_verificar_cota' });
  }

  if (count >= 30) {
    return res.status(429).json({ error: 'cota_diaria_atingida' });
  }

  // 4. Escolher modelo
  const modelo = escolherModelo(analise);

  // 5. Montar prompts
  const systemPrompt = 'Você é um assistente especializado em comunicação de conquista masculina baseado no método ADICAS. Gere 3 opções de mensagem para o usuário enviar à mulher, baseadas no diagnóstico e instrução do coach. Retorne APENAS JSON válido, sem markdown, sem code fence, sem texto extra.';

  const userPrompt = `Diagnóstico: ${JSON.stringify(analise)}
Instrução do coach: ${JSON.stringify(coach)}

Gere 3 opções de mensagem. Retorne JSON exato:
{
  "opcao_a": "mensagem direta e assertiva",
  "opcao_b": "mensagem leve e bem-humorada",
  "opcao_c": "mensagem emocional e conectiva",
  "justificativa": "por que essas mensagens funcionam para esta fase"
}`;

  // 6. Chamar OpenRouter
  let openRouterData;
  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: modelo,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        max_tokens: 800
      })
    });

    openRouterData = await response.json();
  } catch (err) {
    console.error('[generateMessage] Erro OpenRouter:', err.message);
    return res.status(500).json({ error: 'erro_openrouter', message: err.message });
  }

  const rawText = openRouterData?.choices?.[0]?.message?.content ?? '';
  const usage = openRouterData?.usage ?? {};
  const tokens_prompt = usage.prompt_tokens ?? 0;
  const tokens_resposta = usage.completion_tokens ?? 0;

  // 7. Parse do JSON
  let resultado;
  try {
    const cleaned = rawText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    resultado = JSON.parse(cleaned);
  } catch (err) {
    console.error('[generateMessage] JSON.parse falhou:', err.message);
    return res.status(500).json({ error: 'ia_retornou_formato_invalido', raw: rawText });
  }

  // 8. Calcular custo
  const custo_usd = calcularCusto(modelo, tokens_prompt, tokens_resposta);

  // 9. Gravar em respostas_geradas
  const { error: insertError } = await supabase
    .from('respostas_geradas')
    .insert({
      usuario_id: cliente_id,
      mulher_id: mulher_id ?? null,
      mensagem_id: null,
      prompt_usado: userPrompt,
      resposta: JSON.stringify(resultado),
      modelo_ia: modelo,
      tokens_prompt,
      tokens_resposta,
      custo_usd
    });

  if (insertError) {
    console.error('[generateMessage] Erro ao gravar respostas_geradas:', insertError);
  }

  // 10. Fire and forget: registrar uso
  registrarUso({
    cliente_id,
    mulher_id: mulher_id ?? null,
    robo: 'generateMessage',
    modelo,
    tokens_entrada: tokens_prompt,
    tokens_saida: tokens_resposta,
    custo_usd
  }).catch(console.error);

  // 11. Retornar resultado
  return res.status(200).json({
    opcao_a: resultado.opcao_a,
    opcao_b: resultado.opcao_b,
    opcao_c: resultado.opcao_c,
    justificativa: resultado.justificativa,
    modelo_usado: modelo
  });
}
