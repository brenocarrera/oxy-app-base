// api/ia.js — roteador de IA. PROTEGIDO por sessão.
// Estrutura pronta p/ DeepSeek (barato) -> Haiku (médio) -> GPT (alto valor).
// Hoje retorna placeholder. Plugue as chaves depois.
import { getSession } from '../lib/auth.js';

export default async function handler(req, res){
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
  const s=getSession(req);
  if(!s)return res.status(401).json({error:'Não autorizado'});

  const { prompt, tier } = req.body||{};
  if(!prompt)return res.status(400).json({error:'Prompt ausente'});

  // === ROTEAMENTO (placeholder) ===
  // tier: 'low' -> DeepSeek | 'mid' -> Haiku | 'high' -> GPT
  // const out = await route(tier, prompt);

  return res.status(200).json({
    ok:true,
    placeholder:true,
    info:'Roteador IA ainda não conectado. Estrutura pronta.',
    receivedTier: tier||'low',
    echo: prompt.slice(0,80)
  });
}

/* ===== Plugue depois — exemplo de roteamento =====
async function route(tier, prompt){
  if(tier==='high'){      // GPT
    return callOpenAI(prompt);
  }else if(tier==='mid'){ // Haiku
    return callAnthropic(prompt);
  }else{                  // DeepSeek (default, mais barato)
    return callDeepSeek(prompt);
  }
}
async function callDeepSeek(prompt){
  const r=await fetch('https://api.deepseek.com/chat/completions',{
    method:'POST',
    headers:{'Authorization':`Bearer ${process.env.DEEPSEEK_KEY}`,'Content-Type':'application/json'},
    body:JSON.stringify({model:'deepseek-chat',messages:[{role:'user',content:prompt}]})
  });
  const d=await r.json();
  return d.choices?.[0]?.message?.content;
}
================================================ */
