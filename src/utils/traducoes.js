/**
 * Traduções preenchidas no painel (CMS).
 *
 * O painel guarda o português onde sempre esteve (src/data/*.json,
 * src/content/empreendimentos/*.json) e as traduções numa cópia da mesma
 * árvore por língua: en/src/... e fr/src/... (estrutura "multiple_root_folders"
 * do Sveltia, ver public/admin/config.yml). Cada ficheiro de tradução tem a
 * mesma forma do original, só com os campos traduzíveis.
 *
 * Daqui saem, por língua, dois mapas (ver i18nGet no public/main.js):
 *  - por campo (camposDoPainel): a chave data-i18n da página = o caminho do
 *    campo no ficheiro. É o que se usa primeiro;
 *  - por texto (textosDoPainel): «texto em português → tradução», para os
 *    sítios onde o mesmo texto aparece com outra chave (o formulário, o título
 *    com {nome}, os valores da ficha técnica).
 * Não há chaves a manter: um empreendimento novo ou um parágrafo novo ficam
 * traduzidos assim que alguém preenche a tradução no painel.
 */
const originais = import.meta.glob(['/src/data/*.json', '/src/content/empreendimentos/*.json'], { eager: true, import: 'default' });
const traducoes = import.meta.glob(['/en/src/**/*.json', '/fr/src/**/*.json'], { eager: true, import: 'default' });

/** Mesma normalização que o main.js aplica ao texto da página. */
export const normaliza = (s) => String(s).replace(/\s+/g, ' ').trim();

function emparelha(pt, tr, mapa) {
  if (typeof pt === 'string') {
    if (typeof tr === 'string' && tr.trim() && tr !== pt) {
      const chave = normaliza(pt);
      if (chave && !(chave in mapa)) mapa[chave] = tr;
    }
    return;
  }
  if (pt && tr && typeof pt === 'object' && typeof tr === 'object') {
    for (const k of Object.keys(tr)) emparelha(pt[k], tr[k], mapa);
  }
}

/** { "texto PT normalizado": "tradução" } para a língua pedida. */
export function textosDoPainel(lingua) {
  const mapa = {};
  for (const [caminho, tr] of Object.entries(traducoes)) {
    if (!caminho.startsWith(`/${lingua}/`)) continue;
    const pt = originais[caminho.slice(lingua.length + 1)];
    if (pt) emparelha(pt, tr, mapa);
  }
  return mapa;
}

/** Prefixo das chaves data-i18n de cada ficheiro: home.json → "home",
 *  empreendimentos/x.json → "empreendimentos.x" (é a convenção das páginas). */
function prefixo(caminhoPt) {
  const m = caminhoPt.match(/^\/src\/content\/empreendimentos\/(.+)\.json$/);
  return m ? `empreendimentos.${m[1]}` : caminhoPt.replace(/^\/src\/data\//, '').replace(/\.json$/, '');
}

function achata(pt, tr, chave, out) {
  if (typeof tr === 'string') {
    if (tr.trim() && tr !== pt) out[chave] = tr;
    return;
  }
  if (tr && typeof tr === 'object') for (const k of Object.keys(tr)) achata(pt?.[k], tr[k], `${chave}.${k}`, out);
}

/**
 * { "home.quemSomos.title": "tradução", "equipa.equipa.grupos.1.members.2.role": … }
 * A chave é a mesma que a página põe em data-i18n, por isso cada campo tem a
 * sua tradução mesmo quando o português se repete (dois cargos iguais em
 * português podem ter género diferente em francês).
 */
export function camposDoPainel(lingua) {
  const out = {};
  for (const [caminho, tr] of Object.entries(traducoes)) {
    if (!caminho.startsWith(`/${lingua}/`)) continue;
    const ptCaminho = caminho.slice(lingua.length + 1);
    if (originais[ptCaminho]) achata(originais[ptCaminho], tr, prefixo(ptCaminho), out);
  }
  return out;
}
