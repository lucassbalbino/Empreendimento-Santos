# Traduções (EN e FR) — como funcionam

As traduções são preenchidas à mão no painel, campo a campo. Não há tradução
automática nem serviço externo. Guia para o cliente: `GUIA-CLIENTE.md`, secção 6.

## Onde ficam

| O quê | Onde |
|---|---|
| Português (o que o site gera) | `src/data/*.json`, `src/content/empreendimentos/*.json` — como sempre |
| Traduções do painel | `en/src/...` e `fr/src/...`: a mesma árvore, só com os campos traduzidos |
| Textos fixos da interface | `src/i18n/{pt,en,fr}.json` (por chave), mais as regras `_textos` (estados de obra) e `_entrega` («Concluído em {ano}») |

No `public/admin/config.yml`:
- o bloco `i18n` no topo (estrutura `multiple_root_folders`, com o português
  sem prefixo);
- os ficheiros traduzíveis têm `file: "{{locale}}/src/data/…"` e `i18n: true`;
- cada campo traduzível tem `i18n: true`. Se for obrigatório (sem
  `required: false`), é-o nas três línguas: o painel não deixa guardar sem
  EN e FR. `initial_locales: all` abre as entradas novas já nas três línguas;
- as listas com campos traduzíveis têm `i18n: duplicate`. Os itens são os do
  português, e em EN/FR só se traduz o texto.

Imagens, links, números, nomes de pessoas e moradas não têm `i18n`. São iguais
nas três línguas e não aparecem no editor EN/FR.

## Como o site as usa

`src/pages/i18n/[lang].json.js` gera `/i18n/en.json` e `/i18n/fr.json` com:
- `_campos`: tradução por chave. A chave `data-i18n` da página é o caminho do
  campo (`home.quemSomos.title`, `empreendimentos.<slug>.resumo`,
  `equipa.equipa.grupos.1.members.2.role`…);
- `_textos`: tradução pelo texto em português, para quando o mesmo texto
  aparece noutra chave (formulário, título com `{nome}`, ficha técnica, painel
  do Histórico).

O `public/main.js` (`i18nGet`) procura por esta ordem: `_campos` pela chave,
`_textos` pelo texto em português e, por fim, o dicionário fixo pela chave.
Sem nada disto, fica o português.

## Para quem desenvolve

- **Campo novo traduzível:** pôr `i18n: true` no campo
  (e `i18n: true` no objeto, ou `i18n: duplicate` na lista, que o contém). Na
  página, usar `data-i18n` com a chave = `<ficheiro>.<caminho>`.
- **Texto fixo novo** (não editável no painel): pô-lo em `src/i18n/*.json` e
  usar essa chave.
- **Cuidado com textos repetidos:** `_textos` dá a mesma tradução a todos os
  sítios onde o mesmo português aparece sem campo próprio. A marca
  «Empreendimentos Santos» no topo da Início traduz-se por chave
  (`home.hero.title` no dicionário fixo) precisamente para não contaminar os
  outros sítios onde a marca aparece.
- `npm run cms:check` confere também as traduções. Dá falha se um texto em
  português não tiver EN ou FR (inclui os campos opcionais, que o painel não
  obriga) ou se houver texto traduzido num campo sem `i18n`. Dá aviso se uma
  lista tiver outro número de itens que o português, ou se uma tradução ficou
  sem original.
- Uma tradução **desatualizada** (o português mudou e o EN/FR não) não é
  detetada: continua preenchida.
- Em `npm run dev` as traduções do painel também funcionam (a rota `/i18n` é
  gerada em tempo real).
