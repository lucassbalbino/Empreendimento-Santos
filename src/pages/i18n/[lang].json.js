/**
 * /i18n/pt.json, /i18n/en.json, /i18n/fr.json — os dicionários que o
 * public/main.js pede ao trocar de língua.
 *
 * Juntam três fontes:
 *  - src/i18n/{lingua}.json: textos fixos da interface (menu de acessibilidade,
 *    aviso de cookies, rótulos da ficha…), por chave, e `_textos` com os
 *    estados de obra («Em construção» → «Under construction»);
 *  - a frase de entrega que o código gera («Concluído em 2006»), traduzida
 *    pelo modelo em `_entrega` desse mesmo ficheiro;
 *  - as traduções preenchidas no painel (ver src/utils/traducoes.js), que
 *    ganham às outras: em `_campos` pela chave da página, e em `_textos`
 *    pelo texto em português.
 */
import pt from '../../i18n/pt.json';
import en from '../../i18n/en.json';
import fr from '../../i18n/fr.json';
import { textosDoPainel, camposDoPainel, normaliza } from '../../utils/traducoes.js';
import { todos, ENTREGA } from '../../utils/projetos.js';

const DICIONARIOS = { pt, en, fr };

export function getStaticPaths() {
  return Object.keys(DICIONARIOS).map((lang) => ({ params: { lang } }));
}

function entregas(modelos = {}) {
  const out = {};
  for (const p of todos) {
    const modelo = modelos[p.estado];
    if (modelo && ENTREGA[p.estado]) out[normaliza(ENTREGA[p.estado](p.ano))] = modelo.split('{ano}').join(p.ano);
  }
  return out;
}

export function GET({ params }) {
  const { _entrega, _textos, ...base } = DICIONARIOS[params.lang];
  const corpo = params.lang === 'pt'
    ? base
    : { ...base, _campos: camposDoPainel(params.lang), _textos: { ..._textos, ...entregas(_entrega), ...textosDoPainel(params.lang) } };
  return new Response(JSON.stringify(corpo), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
