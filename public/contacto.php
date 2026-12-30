<?php
/**
 * Recebe o formulário de contacto (src/components/ContactForm.astro) e envia-o
 * por email. Corre no alojamento da Hostinger, que executa PHP e envia correio
 * pelo próprio domínio: não há serviço de terceiros pelo meio, e por isso o
 * único subcontratante é a Hostinger (já o é, por alojar o site).
 *
 * O ficheiro está em public/ e o build copia-o tal e qual para a raiz do site
 * (dist/contacto.php). Em `npm run dev` não há PHP: o envio só funciona no
 * servidor da Hostinger.
 *
 * Resposta: JSON ({ "ok": true } ou { "ok": false, "erro": "..." }) quando o
 * pedido vem do main.js; sem JavaScript, uma página curta com um link de volta.
 */

// ---------------------------------------------------------------- CONFIGURAÇÃO
// Para onde vão as mensagens: o email do rodapé do site (site.json >
// footer.email, editável no painel em Geral → Rodapé → E-mail). Chega aqui pelo
// contacto-destino.php, que o build gera (src/pages/contacto-destino.php.js).
$cfg = @include __DIR__ . '/contacto-destino.php';
$destino = is_array($cfg) ? trim((string)($cfg['destino'] ?? '')) : '';

// Quem aparece como remetente. TEM de ser uma caixa do domínio alojado na
// Hostinger (empreendimentossantos.pt), criada no hPanel (Emails): um email
// enviado pela Hostinger em nome de outro domínio (ex.: amsconstrucoes.com)
// falha a verificação SPF e cai no spam ou é recusado. O email de quem
// preencheu o formulário vai em Reply-To: «Responder» responde-lhe a ela.
const REMETENTE = 'site@empreendimentossantos.pt';
const NOME_REMETENTE = 'Site Empreendimentos Santos';
// ------------------------------------------------------------------------------

header('X-Content-Type-Options: nosniff');

$querJson = stripos($_SERVER['HTTP_ACCEPT'] ?? '', 'application/json') !== false;

function responder(bool $ok, string $erro = ''): void {
  global $querJson;
  if (!$ok) http_response_code($erro === 'metodo' ? 405 : 400);
  if ($querJson) {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($ok ? ['ok' => true] : ['ok' => false, 'erro' => $erro]);
  } else {
    // Sem JavaScript: uma página mínima, em português, com volta à anterior.
    header('Content-Type: text/html; charset=utf-8');
    $voltar = htmlspecialchars($_SERVER['HTTP_REFERER'] ?? '/', ENT_QUOTES, 'UTF-8');
    $texto = $ok
      ? 'Obrigado. A sua mensagem foi enviada e entraremos em contacto brevemente.'
      : 'Não foi possível enviar a mensagem. Verifique os campos obrigatórios e tente de novo.';
    echo '<!DOCTYPE html><html lang="pt"><meta charset="utf-8"><meta name="robots" content="noindex">'
       . '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Contacto</title>'
       . '<body style="font-family:system-ui,sans-serif;max-width:36rem;margin:4rem auto;padding:0 1.5rem;line-height:1.5">'
       . '<p>' . $texto . '</p><p><a href="' . $voltar . '">Voltar</a></p></body></html>';
  }
  exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') responder(false, 'metodo');
if (!filter_var($destino, FILTER_VALIDATE_EMAIL)) responder(false, 'envio');

// Campo-armadilha: invisível para pessoas, os robôs preenchem-no. Finge-se
// sucesso para o robô não aprender a contorná-lo.
if (trim($_POST['website'] ?? '') !== '') responder(true);

/** Texto de uma linha: sem quebras (impede injeção de cabeçalhos) e com limite. */
function linha(string $campo, int $max): string {
  $v = trim(preg_replace('/[\r\n\t]+/', ' ', (string)($_POST[$campo] ?? '')));
  return mb_substr($v, 0, $max, 'UTF-8');
}

$nome      = linha('nome', 120);
$email     = linha('email', 200);
$telefone  = linha('telefone', 40);
$assunto   = linha('assunto', 80);
$mensagem  = mb_substr(trim((string)($_POST['mensagem'] ?? '')), 0, 5000, 'UTF-8');
$consentiu = !empty($_POST['consentimento']);

if ($nome === '' || $mensagem === '' || !$consentiu || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
  responder(false, 'campos');
}

$titulo = 'Contacto pelo site' . ($assunto !== '' ? ' — ' . $assunto : '') . ' — ' . $nome;

$corpo = "Nova mensagem enviada pelo formulário do site.\n\n"
       . "Nome: $nome\n"
       . "Email: $email\n"
       . 'Telefone: ' . ($telefone !== '' ? $telefone : '—') . "\n"
       . 'Assunto: ' . ($assunto !== '' ? $assunto : '—') . "\n"
       . 'Página: ' . linha('pagina', 300) . "\n"
       . 'Data: ' . date('Y-m-d H:i') . "\n"
       . "Consentimento para tratamento de dados: sim\n\n"
       . "Mensagem:\n" . $mensagem . "\n";

$cabecalhos = [
  'From: ' . mb_encode_mimeheader(NOME_REMETENTE, 'UTF-8') . ' <' . REMETENTE . '>',
  'Reply-To: ' . mb_encode_mimeheader($nome, 'UTF-8') . ' <' . $email . '>',
  'MIME-Version: 1.0',
  'Content-Type: text/plain; charset=UTF-8',
  'Content-Transfer-Encoding: 8bit',
];

$enviado = mail(
  $destino,
  mb_encode_mimeheader($titulo, 'UTF-8'),
  $corpo,
  implode("\r\n", $cabecalhos),
  '-f' . REMETENTE   // remetente do envelope = caixa do domínio (SPF/DKIM)
);

responder($enviado, $enviado ? '' : 'envio');
