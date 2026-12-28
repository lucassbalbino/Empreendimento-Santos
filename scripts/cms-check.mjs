#!/usr/bin/env node
/**
 * Confere que TUDO o que está nos ficheiros de conteúdo é editável no CMS.
 *
 * Para cada coleção do public/admin/config.yml (ficheiros fixos e pastas),
 * percorre os dados e os campos declarados em paralelo e aponta:
 *   - FALHA: chave nos dados sem campo no CMS — não aparece no painel, e o
 *            CMS pode apagá-la ao guardar;
 *   - FALHA: ficheiro de src/data sem coleção nenhuma;
 *   - AVISO: campo declarado que não existe nos dados (fica vazio no painel —
 *            normal num campo opcional, suspeito num obrigatório).
 *
 * E as traduções (en/src/... e fr/src/..., ver docs/TRADUCAO.md):
 *   - FALHA: texto em português sem tradução em EN ou FR (o painel obriga nos
 *            campos obrigatórios; esta regra cobre também os opcionais);
 *   - FALHA: texto traduzido num campo que não é traduzível (sem i18n: true)
 *            ou que não existe — o painel não o mostra;
 *   - AVISO: tradução de um ficheiro que já não existe em português;
 *   - AVISO: lista com número de itens diferente do português.
 *
 * Uso:  npm run cms:check      Sai com código 1 se houver falhas.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const config = yaml.load(readFileSync(join(RAIZ, 'public/admin/config.yml'), 'utf8'));

const falhas = [];
const avisos = [];

const lerJson = (rel) => JSON.parse(readFileSync(join(RAIZ, rel), 'utf8'));
const eObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Compara um valor com a definição de um campo; `onde` é o caminho legível. */
function confere(valor, campo, onde) {
  if (valor === undefined) {
    const temDefault = campo.default !== undefined || campo.widget === 'boolean';
    if (campo.required !== false && campo.widget !== 'hidden' && !temDefault) avisos.push(`${onde}: campo obrigatório sem valor nos dados`);
    return;
  }
  if (campo.widget === 'object') return confereObjeto(valor, campo.fields, onde);
  if (campo.widget === 'list' && Array.isArray(valor)) {
    valor.forEach((item, i) => {
      if (campo.fields) confereObjeto(item, campo.fields, `${onde}[${i}]`);
      else if (campo.field?.widget === 'object') confereObjeto(item, campo.field.fields, `${onde}[${i}]`);
    });
  }
}

function confereObjeto(dados, campos = [], onde) {
  if (!eObjeto(dados)) return;
  const porNome = new Map(campos.map((c) => [String(c.name), c]));
  for (const chave of Object.keys(dados)) {
    if (!porNome.has(chave)) falhas.push(`${onde}.${chave}: existe nos dados mas não no CMS`);
  }
  for (const [nome, campo] of porNome) confere(dados[nome], campo, `${onde}.${nome}`);
}

/* Traduções: a mesma forma do original, só com campos i18n: true. */
const LINGUAS = (config.i18n?.locales ?? []).filter((l) => l !== config.i18n?.default_locale);
const traduziveis = new Set();   // ficheiros PT com tradução possível

function confereTraducao(tr, pt, campos = [], onde) {
  if (!eObjeto(tr)) return;
  const porNome = new Map(campos.map((c) => [String(c.name), c]));
  for (const [chave, valor] of Object.entries(tr)) {
    const campo = porNome.get(chave);
    if (!campo || !campo.i18n) { falhas.push(`${onde}.${chave}: tradução num campo que não é traduzível`); continue; }
    if (campo.widget === 'object') confereTraducao(valor, pt?.[chave], campo.fields, `${onde}.${chave}`);
    else if (campo.widget === 'list' && Array.isArray(valor)) {
      const n = Array.isArray(pt?.[chave]) ? pt[chave].length : 0;
      if (valor.length !== n) avisos.push(`${onde}.${chave}: ${valor.length} itens traduzidos, ${n} em português — reveja a tradução`);
      valor.forEach((item, i) => confereTraducao(item, pt?.[chave]?.[i], campo.fields, `${onde}.${chave}[${i}]`));
    }
  }
}

/** Campos traduzíveis com texto em português e sem tradução. */
function faltaTraducao(campos = [], pt, tr, onde) {
  for (const c of campos) {
    if (!c.i18n) continue;
    const v = pt?.[c.name], t = tr?.[c.name];
    if (c.widget === 'object') faltaTraducao(c.fields, v, t, `${onde}.${c.name}`);
    else if (c.widget === 'list') (Array.isArray(v) ? v : []).forEach((item, i) => faltaTraducao(c.fields, item, t?.[i], `${onde}.${c.name}[${i}]`));
    else if (typeof v === 'string' && v.trim() && !(typeof t === 'string' && t.trim())) falhas.push(`${onde}.${c.name}: sem tradução (português: «${v.length > 50 ? v.slice(0, 50) + '…' : v}»)`);
  }
}

function confereTraducoes(rel, campos) {
  traduziveis.add(rel);
  for (const l of LINGUAS) {
    const trRel = posix.join(l, rel);
    const tr = existsSync(join(RAIZ, trRel)) ? lerJson(trRel) : {};
    confereTraducao(tr, lerJson(rel), campos, trRel);
    faltaTraducao(campos, lerJson(rel), tr, trRel);
  }
}

const cobertos = new Set();
for (const col of config.collections) {
  if (col.files) {
    for (const f of col.files) {
      // Com traduções, o caminho tem {{locale}}/ à frente; o português fica sem ele.
      const rel = f.file.replace(/^\{\{locale\}\}\//, '');
      cobertos.add(rel);
      confereObjeto(lerJson(rel), f.fields, rel);
      if (f.i18n) confereTraducoes(rel, f.fields);
    }
  } else if (col.folder && col.format === 'json') {
    for (const nome of readdirSync(join(RAIZ, col.folder)).filter((n) => n.endsWith('.json'))) {
      const rel = posix.join(col.folder, nome);
      confereObjeto(lerJson(rel), col.fields, rel);
      if (col.i18n) confereTraducoes(rel, col.fields);
    }
  }
}

// Traduções órfãs (o original foi apagado ou mudou de nome).
const listar = (dir) => readdirSync(join(RAIZ, dir), { withFileTypes: true })
  .flatMap((d) => (d.isDirectory() ? listar(posix.join(dir, d.name)) : d.name.endsWith('.json') ? [posix.join(dir, d.name)] : []));
for (const l of LINGUAS) {
  if (!existsSync(join(RAIZ, l))) continue;
  for (const trRel of listar(l)) {
    if (!traduziveis.has(trRel.slice(l.length + 1))) avisos.push(`${trRel}: tradução sem original em português`);
  }
}

for (const nome of readdirSync(join(RAIZ, 'src/data')).filter((n) => n.endsWith('.json'))) {
  const rel = `src/data/${nome}`;
  if (!cobertos.has(rel)) falhas.push(`${rel}: ficheiro sem coleção no CMS`);
}

avisos.forEach((a) => console.log(`  aviso  ${a}`));
falhas.forEach((f) => console.log(`  FALHA  ${f}`));
console.log(`\n${falhas.length} falha(s), ${avisos.length} aviso(s).`);
process.exit(falhas.length ? 1 : 0);
