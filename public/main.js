/* Interações do mockup — header on-scroll, menu mobile, contadores.
   Re-executa a cada navegação suave (ViewTransitions), por isso liga os
   globais uma só vez (guarda __amsInit) e refaz o setup por `astro:page-load`. */
(function () {
  if (window.__amsInit) return;   // script re-executa no soft-nav; ligar 1x
  window.__amsInit = true;

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Ecrã tátil: o CSS anula o transform de esconder (ver .site-header--hidden
  // em styles.css), então nem vale a pena gastar ciclos a decidir direção.
  var semHideOnScroll = window.matchMedia('(pointer: coarse)').matches;

  // Header muda ao rolar (listener global permanente).
  var lastScrollY = window.scrollY;
  // Limiar mínimo de variação para decidir a direção. O Lenis (scroll suave)
  // dispara MUITOS eventos 'scroll' por gesto, e no instante em que o utilizador
  // inverte o sentido (ex.: sobe e logo a seguir tenta descer) a posição oscila
  // por sub-pixels durante alguns frames antes de assentar na nova direção. Sem
  // este limiar, cada oscilação alternava a classe --hidden e reiniciava a
  // transição do transform, e a barra ficava a "engasgar" a meio da animação
  // em vez de mostrar/esconder de forma limpa.
  var HIDE_DELTA = 8;
  function updateHeader() {
    var header = document.querySelector('.site-header');
    if (!header) return;
    var scrollY = window.scrollY;
    // Páginas sem hero (body.no-hero) nascem com o header sólido: sem imagem
    // escura por baixo, o estado transparente/logo-claro ficaria ilegível.
    header.classList.toggle('scrolled', document.body.classList.contains('no-hero') || scrollY > 60);

    // Esconde ao rolar para baixo, mostra ao rolar para cima. Só some depois
    // de um limiar para não oscilar logo no topo; menu mobile aberto nunca esconde.
    if (semHideOnScroll) return;
    var nav = document.querySelector('.nav');
    var menuOpen = nav && nav.classList.contains('open');
    var diff = scrollY - lastScrollY;
    if (Math.abs(diff) < HIDE_DELTA) return;   // ruído: não decide direção nem move a baseline
    if (!menuOpen) {
      header.classList.toggle('site-header--hidden', diff > 0 && scrollY > 120);
    }
    lastScrollY = scrollY;
  }
  window.addEventListener('scroll', updateHeader, { passive: true });

  // Menu mobile — painel de ecrã inteiro (ver "MENU DE ECRÃ INTEIRO" no
  // styles.css). O estado vive em DOIS sítios de propósito: `.open` no .nav
  // comanda a animação do painel, e `nav-aberto` no <html> comanda o que é
  // global — travar o scroll e repor as cores claras da barra do topo, que
  // passa a assentar sobre o painel escuro.
  function setMenu(open) {
    var nav = document.querySelector('.nav');
    if (!nav) return;
    var toggle = document.querySelector('.nav-toggle');
    nav.classList.toggle('open', open);
    document.documentElement.classList.toggle('nav-aberto', open);
    if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');

    // O overflow:hidden do <html> trava a página; o Lenis é parado à parte,
    // senão continuava a interpolar o scroll que ficou a meio e a página
    // reaparecia deslocada ao fechar o menu.
    if (open) {
      // A barra esconde-se ao rolar para baixo. Se o menu abre logo a seguir
      // a um gesto desses, abria sem o botão que o fecha à vista.
      var header = document.querySelector('.site-header');
      if (header) header.classList.remove('site-header--hidden');
      if (window.__amsLenis) window.__amsLenis.stop();
    } else if (window.__amsLenis) {
      window.__amsLenis.start();
    }
  }

  // Fecha só se estiver aberto: um `setMenu(false)` incondicional a cada
  // página chamaria lenis.start() e libertava o scroll que o preloader tinha
  // travado de propósito na primeira carga.
  function fecharMenu() {
    if (document.documentElement.classList.contains('nav-aberto')) setMenu(false);
  }

  // Liga por elemento, evitando duplicar em elementos já ligados.
  function bindMenu() {
    var toggle = document.querySelector('.nav-toggle');
    var nav = document.querySelector('.nav');
    if (toggle && nav && !toggle.dataset.bound) {
      toggle.dataset.bound = '1';
      toggle.addEventListener('click', function () {
        setMenu(!nav.classList.contains('open'));
      });
      nav.querySelectorAll('.nav__list a').forEach(function (a) {
        a.addEventListener('click', function () { setMenu(false); });
      });
    }
  }

  // Escape fecha o menu — ligado uma só vez, aqui e não no bindMenu (que
  // corre a cada página e acumularia um listener por navegação).
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') fecharMenu();
  });

  // pt-PT usa ponto como separador de milhares (185.000).
  function fmt(el, value) {
    return (el.dataset.prefix || '') +
      Math.round(value).toLocaleString('pt-PT') +
      (el.dataset.suffix || '');
  }
  function animate(el) {
    var target = parseFloat(el.dataset.target) || 0;
    if (reduce) { el.textContent = fmt(el, target); return; }
    var dur = 1600;
    var start = performance.now();
    var step = function (now) {
      var p = Math.min((now - start) / dur, 1);
      var eased = 1 - Math.pow(1 - p, 3); // easeOutCubic
      el.textContent = fmt(el, target * eased);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  // Contadores: IO novo por página (os elementos são novos após a troca).
  function bindCounters() {
    // .fact__v: contadores da home, que usam a grelha da ficha (.facts/.fact).
    var nums = document.querySelectorAll('.stat__num[data-target], .fact__v[data-target]');
    if (!nums.length) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { animate(e.target); io.unobserve(e.target); }
      });
    }, { threshold: 0.5 });
    nums.forEach(function (n) { io.observe(n); });
  }

  // ---------------------------------------------------------------------
  // I18N — troca de idioma PT/EN/FR client-side, sem recarregar a página.
  // Dicionários em /i18n/{lang}.json (gerados por src/pages/i18n/[lang].json.js).
  // Elementos marcados com data-i18n="caminho.para.chave" são preenchidos
  // a partir do dicionário do idioma atual (com fallback para PT). Guarda
  // tudo no closure desta IIFE (como lastScrollY) para sobreviver ao
  // soft-nav do ViewTransitions.
  // ---------------------------------------------------------------------
  var LANGS = ['pt', 'en', 'fr'];
  var LANG_KEY = 'ams-lang';
  var i18nDicts = {};      // cache por idioma, uma vez pedido nunca se repete
  var i18nLoading = {};
  var i18nListeners = [];  // callbacks de outros scripts (carrossel, modal) para re-traduzir conteúdo que não passa por data-i18n

  function getLang() {
    try {
      var l = localStorage.getItem(LANG_KEY);
      return LANGS.indexOf(l) !== -1 ? l : 'pt';
    } catch (e) { return 'pt'; }
  }

  function fetchDict(lang) {
    if (i18nDicts[lang]) return Promise.resolve(i18nDicts[lang]);
    if (i18nLoading[lang]) return i18nLoading[lang];
    i18nLoading[lang] = fetch('/i18n/' + lang + '.json')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) { if (data) i18nDicts[lang] = data; return data; })
      .catch(function () { return null; });
    return i18nLoading[lang];
  }

  function getPath(obj, path) {
    if (!obj || !path) return undefined;
    var parts = path.split('.');
    var cur = obj;
    for (var i = 0; i < parts.length; i++) {
      if (cur == null) return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }

  // Chave → valor no idioma atual. O PT de conteúdo vem do servidor (o HTML é
  // gerado a partir de src/data, que é o que o CMS edita): quem chama passa-o
  // como `fallback`, e em PT é esse que ganha — senão uma edição feita no CMS
  // era substituída pela cópia antiga do pt.json assim que a página carregava.
  // O pt.json só serve de último recurso (chaves sem valor no servidor).
  //
  // Em EN/FR, por esta ordem: o campo do painel com a mesma chave
  // (dict._campos), a tradução do mesmo texto em português (dict._textos) e,
  // por fim, os textos fixos da interface (src/i18n/), pela chave.
  function normalizaTexto(s) { return String(s).replace(/\s+/g, ' ').trim(); }

  function i18nGet(path, fallback) {
    var lang = getLang();
    var val = null;
    if (lang !== 'pt') {
      var dict = i18nDicts[lang];
      if (dict && dict._campos) val = dict._campos[path];
      if (val == null && dict && dict._textos && fallback != null) val = dict._textos[normalizaTexto(fallback)];
      if (val == null) val = getPath(dict, path);
    }
    if (val == null) val = fallback;
    if (val == null) val = getPath(i18nDicts.pt, path);
    return val;
  }

  // Texto original (PT, vindo do servidor) de cada elemento traduzível, em
  // data-i18n-pt, para ser reposto ao voltar a PT sem recarregar a página.
  // Tem de correr de forma SÍNCRONA no page-load, antes de o split-reveal
  // partir os parágrafos em linhas — a divisão deita fora os <br> da morada.
  var I18N_ORIGINAIS = '[data-i18n], [data-i18n-tpl], .dofazemos__word-t';

  function readOriginal(el) {
    var attr = el.dataset.i18nAttr;
    if (attr) return el.getAttribute(attr) || '';
    if (el.dataset.i18nSplit) return (el.querySelector('.title-split__text') || el).textContent;
    if ('i18nMultiline' in el.dataset) {   // atributo sem valor: dataset devolve ""
      var out = '';
      el.childNodes.forEach(function (n) { out += n.nodeName === 'BR' ? '\n' : n.textContent; });
      return out;
    }
    return el.textContent;
  }

  function guardaOriginais() {
    document.querySelectorAll(I18N_ORIGINAIS).forEach(function (el) {
      if (!('i18nPt' in el.dataset)) el.dataset.i18nPt = readOriginal(el);
    });
  }

  function i18nFactLabel(ptLabel) {
    var lang = getLang();
    var dict = lang !== 'pt' ? i18nDicts[lang] : null;
    var val = dict && dict.common && dict.common.factLabels && dict.common.factLabels[ptLabel];
    return val == null ? ptLabel : val;
  }

  // Endereços (morada) têm quebras de linha reais no JSON — reconstrói como
  // texto + <br>, tal como o Astro faz no server com moradaLinhas.map().
  function setMultiline(el, text) {
    el.textContent = '';
    String(text).split('\n').forEach(function (line, i) {
      if (i > 0) el.appendChild(document.createElement('br'));
      el.appendChild(document.createTextNode(line));
    });
  }

  // Traduz um título TitleSplit. Escreve no <span> interior em vez do
  // textContent do <h1>/<h2>, para não deitar fora a marcação
  // .title-split__text de que o split-reveal precisa. O texto vai inteiro:
  // as quebras de linha são do browser (ver .title-split no styles.css), não
  // de uma contagem de palavras — é o que permite a cada idioma partir o
  // título onde lhe fica melhor.
  function applyTitleSplit(el, fullText) {
    var textEl = el.querySelector('.title-split__text');
    if (textEl) textEl.textContent = fullText;
  }

  // Dados extra da página (ex.: slug do empreendimento em [slug].astro) para
  // os templates data-i18n-tpl (ex.: "Interessado no {nome}?").
  function i18nPageVar(name) {
    var el = document.getElementById('i18n-page-data');
    if (!el) return null;
    try {
      var data = JSON.parse(el.textContent);
      if (name === 'nome' && data.slug) return i18nGet('empreendimentos.' + data.slug + '.nome', data.nome);
    } catch (e) {}
    return null;
  }

  function applyI18nDom() {
    var lang = getLang();
    document.documentElement.lang = lang;

    // src/scripts/split-reveal.js divide títulos/parágrafos em linhas
    // (.line/.line__inner) para a animação de entrada; a biblioteca
    // split-type guarda o HTML ORIGINAL numa cache interna e RESTAURA-o
    // sempre que o elemento é dividido de novo. Por isso é preciso desfazer
    // essa divisão ANTES de escrever texto traduzido (senão o próximo split
    // reporia o português por cima) e refazê-la DEPOIS (para ler o texto já
    // traduzido como nova base) — ver __amsSplitReveal em split-reveal.js.
    var sr = window.__amsSplitReveal;
    var revealed = sr ? sr.snapshotAndTeardown() : null;

    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var attr = el.dataset.i18nAttr;
      var val = i18nGet(el.dataset.i18n, el.dataset.i18nPt);
      if (val == null) return;
      if (attr) { el.setAttribute(attr, val); return; }
      if (el.dataset.i18nSplit) applyTitleSplit(el, val);
      else if ('i18nMultiline' in el.dataset) setMultiline(el, val);
      else el.textContent = val;
    });

    // Frases com {nome} interpolado (ex.: CTA "Interessado no {nome}?"). Em PT
    // repõe-se o texto do servidor, que já vem interpolado.
    document.querySelectorAll('[data-i18n-tpl]').forEach(function (el) {
      // data-i18n-tpl-pt: o modelo em português, antes de interpolar.
      var val = lang === 'pt' ? el.dataset.i18nPt : i18nGet(el.dataset.i18nTpl, el.dataset.i18nTplPt);
      if (val == null) return;
      var nome = i18nPageVar('nome');
      if (nome != null) val = val.split('{nome}').join(nome);
      if (el.dataset.i18nSplit) applyTitleSplit(el, val);
      else el.textContent = val;
    });

    // Rótulos de ficha técnica (Localização, Ano, Estado…) — a chave é o
    // próprio rótulo em português, comum a todos os empreendimentos.
    document.querySelectorAll('[data-i18n-label]').forEach(function (el) {
      el.textContent = i18nFactLabel(el.dataset.i18nLabel);
    });

    // Título "O Que Fazemos" da home vira lista numerada por palavra — o
    // título completo é dividido pelo mesmo separador "—" usado no server.
    var dofazemosWords = document.querySelectorAll('.dofazemos__word-t');
    if (dofazemosWords.length) {
      var ptWords = Array.prototype.map.call(dofazemosWords, function (el) { return el.dataset.i18nPt; });
      var titleFull = i18nGet('home.oQueFazemos.title', ptWords.join(' — '));
      var parts = String(titleFull).split(/\s*—\s*/);
      if (parts.length === dofazemosWords.length) {
        dofazemosWords.forEach(function (el, i) { el.textContent = parts[i]; });
      }
    }

    if (sr) sr.rebuild(revealed);   // reparte com o texto já traduzido como base

    updateLangSwitchUI(lang);
    // Evento dedicado (não 'resize'): recalcula o fit do TitleSplit sem
    // acordar também o handler de resize do split-reveal (que já foi
    // tratado acima, de forma síncrona e sem re-render duplicado).
    document.dispatchEvent(new Event('ams:i18n-applied'));
    i18nListeners.forEach(function (cb) { try { cb(lang); } catch (e) {} });
  }

  // Garante PT + o idioma alvo carregados antes de aplicar (PT serve de
  // fallback universal quando falta uma chave numa tradução).
  function applyLang() {
    var lang = getLang();
    guardaOriginais();
    Promise.all([fetchDict('pt'), lang !== 'pt' ? fetchDict(lang) : null]).then(applyI18nDom);
  }

  function setLang(lang) {
    if (LANGS.indexOf(lang) === -1) return;
    try { localStorage.setItem(LANG_KEY, lang); } catch (e) {}
    applyLang();
  }

  function updateLangSwitchUI(lang) {
    document.querySelectorAll('[data-lang-switch]').forEach(function (root) {
      var btn = root.querySelector('[data-lang-toggle]');
      if (btn) btn.textContent = getPath(i18nDicts.pt, 'common.langCodes.' + lang) || lang.toUpperCase();
      root.querySelectorAll('[data-lang-option]').forEach(function (opt) {
        var active = opt.getAttribute('data-lang-option') === lang;
        opt.classList.toggle('is-active', active);
        opt.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    });
  }

  // Menu de idioma em cascata: um botão liga/desliga uma lista (role=listbox)
  // cujas opções aparecem escalonadas (delay por --i em CSS). Fecha ao
  // escolher, ao clicar fora ou com Escape — como qualquer dropdown acessível.
  function bindLangSwitch() {
    document.querySelectorAll('[data-lang-switch]').forEach(function (root) {
      if (root.dataset.bound) return;
      root.dataset.bound = '1';
      var btn = root.querySelector('[data-lang-toggle]');
      var options = root.querySelectorAll('[data-lang-option]');
      if (!btn) return;

      function close() { root.classList.remove('is-open'); btn.setAttribute('aria-expanded', 'false'); }
      function toggle() {
        var open = root.classList.contains('is-open');
        // Fecha qualquer outro switch aberto (desktop + mobile podem coexistir no DOM).
        document.querySelectorAll('[data-lang-switch].is-open').forEach(function (r) { r.classList.remove('is-open'); });
        if (!open) { root.classList.add('is-open'); btn.setAttribute('aria-expanded', 'true'); }
      }
      btn.addEventListener('click', function (e) { e.stopPropagation(); toggle(); });
      options.forEach(function (opt) {
        opt.addEventListener('click', function () { setLang(opt.getAttribute('data-lang-option')); close(); });
      });
      document.addEventListener('click', function (e) { if (!root.contains(e.target)) close(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    });
  }

  // API mínima para outros scripts inline (carrossel de equipa, modal do
  // histórico) que gerem o próprio texto a partir de JSON embutido e por
  // isso não passam pelo varrimento de [data-i18n].
  window.__amsI18n = {
    getLang: getLang,
    get: i18nGet,
    factLabel: i18nFactLabel,
    onChange: function (cb) { i18nListeners.push(cb); },
  };

  // fecharMenu() antes de tudo: numa navegação suave o painel fica aberto por
  // trás da página nova (o clique no link já o fecha, mas o botão «anterior»
  // do browser não passa por ele) e o scroll ficaria travado.
  // Formulário de contacto (ContactForm.astro → public/contacto.php): envia por
  // fetch para ficar na página e mostra o resultado em .contact__status, na
  // língua escolhida (o PT vem de data-msg-ok/-erro, a tradução do painel pelo
  // mesmo texto). Só conta como enviado se o PHP responder { ok: true } — em
  // `npm run dev` não há PHP, e o ficheiro servido em texto dá erro, como deve.
  function bindContactForm() {
    document.querySelectorAll('form.contact__form').forEach(function (form) {
      if (form.dataset.bound) return;
      form.dataset.bound = '1';
      var status = form.querySelector('.contact__status');
      var botao = form.querySelector('button[type="submit"]');
      function mostra(ok) {
        if (!status) return;
        var pt = ok ? form.dataset.msgOk : form.dataset.msgErro;
        status.textContent = i18nGet(ok ? 'common.contactForm.enviado' : 'common.contactForm.erro', pt);
        status.classList.toggle('is-erro', !ok);
      }
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (form.dataset.aEnviar) return;
        form.dataset.aEnviar = '1';
        if (botao) botao.disabled = true;
        if (status) { status.textContent = ''; status.classList.remove('is-erro'); }
        fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } })
          .then(function (r) { return r.json().catch(function () { return null; }); })
          .then(function (res) {
            var ok = !!(res && res.ok);
            if (ok) form.reset();
            mostra(ok);
          })
          .catch(function () { mostra(false); })
          .then(function () { delete form.dataset.aEnviar; if (botao) botao.disabled = false; });
      });
    });
  }

  function onPage() { fecharMenu(); updateHeader(); bindMenu(); bindCounters(); bindLangSwitch(); applyLang(); bindContactForm(); }
  // Dispara na 1.ª carga e em cada navegação suave.
  document.addEventListener('astro:page-load', onPage);
})();
