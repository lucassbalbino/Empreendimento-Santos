/* Google Analytics 4 — arranque, páginas vistas e retirada do consentimento.

   Este ficheiro NUNCA é pedido diretamente pelo HTML. O Base.astro deixa-o
   como molde inerte (<script type="text/plain" data-ams-consent="estatisticas">)
   e é o /consent.js que o transforma num <script> a sério, só depois de o
   visitante aceitar a categoria Estatísticas. É por isso que aqui não há
   verificação de consentimento à entrada: se este código corre, houve
   consentimento. O ID chega pelo atributo data-ga-id, que vem de
   src/data/seo.json > analytics.ga4Id.

   Porque é que as páginas vistas são enviadas à mão: com ViewTransitions o
   Astro troca de página sem recarregar, e o molde inerte volta a ser ativado
   em cada navegação. Sem a guarda __amsGA, o gtag.js era carregado e
   configurado de novo a cada clique. Com a guarda, carrega uma vez e cada
   astro:page-load envia um page_view com o título e o endereço já trocados.
   O GA4 também tenta detetar estas navegações sozinho ("alterações de página
   com base em eventos do histórico", na medição otimizada do fluxo). Essa
   opção TEM de estar desligada no painel do Analytics, senão cada navegação
   conta duas vezes — ver docs/COOKIES.md §9.

   ES5-ish, IIFE, `var` — igual ao /consent.js e ao /main.js. */
(function () {
  var script = document.currentScript;
  var id = script && script.getAttribute('data-ga-id');
  if (!id || !/^G-[A-Z0-9]+$/.test(id)) return;

  // Volta a ligar depois de uma recusa seguida de nova aceitação, sem recarregar.
  window['ga-disable-' + id] = false;

  if (window.__amsGA) return;   // re-ativado a cada navegação suave: arranca 1x
  window.__amsGA = true;

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = gtag;

  // Só se chega aqui com Estatísticas aceites. Tudo o que é publicidade fica
  // explicitamente negado: o visitante consentiu medição, não anúncios.
  gtag('consent', 'default', {
    analytics_storage: 'granted',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied'
  });
  gtag('js', new Date());
  gtag('config', id, {
    send_page_view: false,                  // enviado abaixo, uma vez por página
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    cookie_expires: 13 * 30 * 24 * 60 * 60  // ~13 meses (o habitual são 2 anos)
  });

  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
  document.head.appendChild(s);

  // document.referrer não muda nas navegações suaves; guarda-se o anterior à mão.
  var anterior = document.referrer;

  function consentido() {
    return !!(window.amsConsent && window.amsConsent.has('estatisticas'));
  }

  // Os links internos escrevem-se ora /contactos ora /contactos/. Num carregamento
  // direto o alojamento acrescenta a barra, mas na navegação suave o endereço
  // fica como estava no link — e o GA contaria a mesma página duas vezes, com
  // dois nomes. Normaliza-se para a forma com barra (a do sitemap e do canonical).
  function endereco() {
    var p = location.pathname;
    if (p.charAt(p.length - 1) !== '/' && !/\.[a-z0-9]+$/i.test(p)) p += '/';
    return location.origin + p + location.search + location.hash;
  }

  function paginaVista() {
    if (!consentido()) return;
    var aqui = endereco();
    gtag('event', 'page_view', {
      page_location: aqui,
      page_title: document.title,
      page_referrer: anterior
    });
    anterior = aqui;
  }

  // Ao ser ativado já estamos dentro do astro:page-load desta página (ou do
  // clique em Aceitar); um ouvinte acrescentado agora só apanha os seguintes.
  paginaVista();
  document.addEventListener('astro:page-load', paginaVista);

  // Os _ga são gravados no domínio de topo (.empreendimentossantos.pt), por isso só se apagam
  // com o mesmo atributo domain. Tenta-se cada nível do hostname, sem domain e
  // com ele: o browser ignora as combinações que não correspondem.
  function apagarCookiesGA() {
    var nomes = String(document.cookie || '').split(';');
    var partes = location.hostname.split('.');
    for (var i = 0; i < nomes.length; i++) {
      var n = nomes[i].split('=')[0].replace(/^\s+/, '');
      if (n !== '_ga' && n.indexOf('_ga_') !== 0) continue;
      var base = n + '=; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
      document.cookie = base;
      for (var j = 0; j < partes.length - 1; j++) {
        document.cookie = base + '; domain=.' + partes.slice(j).join('.');
      }
    }
  }

  // Recusa ou revogação a meio da visita: o gtag.js já carregado não se
  // descarrega, mas deixa de enviar (ga-disable-<ID>) e os cookies saem já.
  document.addEventListener('ams:consent', function () {
    if (consentido()) {
      window['ga-disable-' + id] = false;
      gtag('consent', 'update', { analytics_storage: 'granted' });
      return;
    }
    gtag('consent', 'update', { analytics_storage: 'denied' });
    window['ga-disable-' + id] = true;
    apagarCookiesGA();
  });
})();
