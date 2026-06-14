// api/cofre.js — entrega conteúdo do cofre. PROTEGIDO por sessão.
// Hoje vazio. Depois: busca itens de um JSON/DB e retorna.
import { getSession } from '../lib/auth.js';

export default async function handler(req, res){
  const s=getSession(req);
  if(!s)return res.status(401).json({error:'Não autorizado'});

  // === PLACEHOLDER ===
  // const itens = await buscarConteudo();  // JSON estático, KV, ou DB
  const itens=[]; // vazio por enquanto

  return res.status(200).json({
    ok:true,
    placeholder:true,
    info:'Cofre vazio. Adicione conteúdo aqui depois.',
    itens
  });
}
