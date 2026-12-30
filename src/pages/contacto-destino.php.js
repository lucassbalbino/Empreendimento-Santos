import site from '../data/site.json';

/**
 * dist/contacto-destino.php — gerado no build. Diz ao public/contacto.php para
 * onde mandar as mensagens do formulário: o email do rodapé (site.json >
 * footer.email, editável no painel em Geral → Rodapé → E-mail). Mudar o email
 * no painel e publicar muda também o destino do formulário.
 *
 * É PHP para o servidor o executar em vez de o mostrar: aberto no browser dá
 * uma página em branco. (O email já é público no rodapé; isto só evita servir
 * configuração como texto.)
 */
export function GET() {
  const email = String(site.footer?.email ?? '').trim();
  // var_export do PHP à mão: string entre plicas, com \ e ' escapados.
  const lit = `'${email.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  return new Response(`<?php\n// Gerado no build a partir de src/data/site.json — não editar.\nreturn ['destino' => ${lit}];\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
