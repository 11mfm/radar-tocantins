/* Radar Tocantins — front-end sem dependências */
(function () {
  'use strict';

  var D = 'dados/';
  var cache = {};
  var meta = null;
  var INDICE = null;
  var RESUMO = null;
  var MURAL_KEY = 'radar_mural';

  // ------------------------------------------------------------------ util
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function brl(v) {
    v = Number(v) || 0;
    return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 2 });
  }
  function compacto(v) {
    v = Number(v) || 0;
    var a = Math.abs(v);
    if (a >= 1e9) return (v / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' bi';
    if (a >= 1e6) return (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi';
    if (a >= 1e3) return (v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
    return v.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
  }
  function n(v) { return (Number(v) || 0).toLocaleString('pt-BR'); }
  function dataBR(iso) {
    if (!iso) return '';
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    return m ? m[3] + '/' + m[2] + '/' + m[1] : iso;
  }
  function norm(s) {
    s = String(s == null ? '' : s).toLowerCase();
    try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { /* ok */ }
    return s;
  }
  var STOP = { de: 1, da: 1, do: 1, das: 1, dos: 1, que: 1, qual: 1, quais: 1, o: 1, a: 1, os: 1, as: 1, em: 1, para: 1, por: 1, com: 1, sobre: 1, e: 1, um: 1, uma: 1, no: 1, na: 1, nos: 1, nas: 1, ao: 1, seu: 1, sua: 1, me: 1, meu: 1, minha: 1, quanto: 1, quanta: 1, quantos: 1, quantas: 1, custa: 1, gasta: 1, gastou: 1, faz: 1, fez: 1, esta: 1, sao: 1, foi: 1, tem: 1, ter: 1, ver: 1, quero: 1, saber: 1, quem: 1, onde: 1, como: 1, porque: 1, ele: 1, ela: 1, eles: 1, elas: 1, isso: 1, esse: 1, essa: 1, mais: 1 };
  function tokens(q) {
    return norm(q).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(function (t) { return t.length > 1 && !STOP[t]; });
  }
  function get(nome) {
    if (!cache[nome]) {
      cache[nome] = fetch(D + nome).then(function (r) {
        if (!r.ok) throw new Error('Falha ao carregar ' + nome);
        return r.json();
      });
    }
    return cache[nome];
  }
  function el(id) { return document.getElementById(id); }

  // ------------------------------------------------------------------ visual
  var TEMAS = ['classico', 'foco', 'jornal', 'noturno'];
  var TEMA_KEY = 'radar_tema';
  var TEMA_NOTAS = {
    classico: 'Clássico: o visual original do site. O modo foco usa preto no branco, letras maiores e destaques coloridos nas informações importantes.',
    foco: 'Modo foco ativo: fundo branco, tinta preta, letras maiores, contornos fortes e destaques coloridos nos números e nas respostas importantes.',
    jornal: 'Jornal: papel sépia, letras com serifa e cartões retos, no estilo de um jornal impresso.',
    noturno: 'Noturno: fundo escuro e letras claras para ler à noite.'
  };
  function aplicarTema(t) {
    if (TEMAS.indexOf(t) < 0) t = 'classico';
    if (t === 'classico') document.documentElement.removeAttribute('data-tema');
    else document.documentElement.setAttribute('data-tema', t);
    try { localStorage.setItem(TEMA_KEY, t); } catch (e) { /* ok */ }
    Array.prototype.forEach.call(document.querySelectorAll('#temas button[data-tema]'), function (b) {
      var on = b.dataset.tema === t;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.classList.toggle('ativo', on);
    });
    var nota = el('temas-nota');
    if (nota) nota.textContent = TEMA_NOTAS[t];
  }
  function ligarTemas() {
    var box = el('temas');
    var salvo = 'classico';
    try { salvo = localStorage.getItem(TEMA_KEY) || 'classico'; } catch (e) { /* ok */ }
    aplicarTema(salvo);
    if (!box) return;
    box.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-tema]');
      if (b) aplicarTema(b.dataset.tema);
    });
  }

  function card(rotulo, numero, nota, cor) {
    return '<div class="card ' + (cor || '') + '"><p class="rotulo">' + rotulo + '</p><p class="numero">' + numero +
      '</p>' + (nota ? '<p class="nota">' + nota + '</p>' : '') + '</div>';
  }
  function barras(itens, chaveNome, chaveValor, opts) {
    opts = opts || {};
    if (!itens || !itens.length) return '<p class="sem">Sem dados.</p>';
    var max = Math.max.apply(null, itens.map(function (x) { return Number(x[chaveValor]) || 0; }));
    var lim = opts.limite || 12;
    var html = '<ul class="barras ' + (opts.classe || '') + '">';
    itens.slice(0, lim).forEach(function (x) {
      var v = Number(x[chaveValor]) || 0;
      var pct = max > 0 ? Math.max(1, Math.round(v / max * 100)) : 0;
      var extra = x.qtd != null && opts.mostrarQtd ? ' <span class="pill">' + n(x.qtd) + ' itens</span>' : '';
      html += '<li><div class="linha1"><span>' + esc(x[chaveNome]) + extra + '</span><strong>' +
        (opts.moeda === false ? n(v) : brl(v)) + '</strong></div><div class="trilho"><div class="fills" style="width:' + pct + '%"></div></div></li>';
    });
    return html + '</ul>';
  }
  function fonte(texto, url) {
    return '<p class="fonte">' + texto + (url ? ' — <a href="' + esc(url) + '" target="_blank" rel="noopener">fonte oficial</a>' : '') + '</p>';
  }
  function classeGrupo(g) {
    g = g || '';
    if (g.indexOf('Proposta') === 0) return 'l';
    if (g.indexOf('Requerimento') === 0) return 'b';
    if (g === 'Homenagem') return 'h';
    if (g.indexOf('Indicação') === 0) return 'b';
    if (g === 'Veto') return 'c';
    return 'o';
  }
  function splitHtml(itens) {
    var tot = 0;
    (itens || []).forEach(function (x) { tot += Number(x.qtd) || 0; });
    if (!tot) return '';
    var segs = '', cats = '';
    (itens || []).forEach(function (x) {
      if (!x.qtd) return;
      var c = classeGrupo(x.grupo);
      var pct = Math.max(1, Math.round(x.qtd / tot * 100));
      segs += '<div class="seg k-' + c + '" style="width:' + pct + '%" title="' + esc(x.grupo) + ': ' + n(x.qtd) + '"></div>';
      cats += '<span class="cat k-' + c + '"><i class="dot"></i>' + esc(x.grupo) + ' <b>' + n(x.qtd) + '</b> (' + Math.round(x.qtd / tot * 100) + '%)</span>';
    });
    return '<div class="split" role="img" aria-label="Divisão das proposições por grupo">' + segs + '</div><div class="cats">' + cats + '</div>';
  }
  function iniciais(nome) {
    return (nome || '?').replace(/[^A-Za-zÀ-ÿ ]/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map(function (x) { return x[0]; }).join('').toUpperCase();
  }
  function pessoaCard(p) {
    var foto = p.foto
      ? '<img src="' + esc(p.foto) + '" alt="Foto de ' + esc(p.nome) + '" loading="lazy" onerror="this.style.display=\'none\'">'
      : '<div class="ph">' + esc(iniciais(p.nome)) + '</div>';
    var tags = '';
    Object.keys(p.por_grupo || {}).forEach(function (g) {
      if (p.por_grupo[g]) tags += '<span class="pill g k-' + classeGrupo(g) + '">' + esc(g.split(' (')[0]) + ': ' + n(p.por_grupo[g]) + '</span>';
    });
    return '<article class="pcard" data-nome="' + esc(norm(p.nome)) + '" data-total="' + (p.total || 0) + '">' + foto +
      '<div><h3>' + esc(p.nome) + '</h3><div class="meta">' +
      (p.partido ? '<span class="pill">' + esc(p.partido) + '</span>' : '<span class="pill">partido não informado</span>') +
      '<span>' + n(p.total || 0) + ' proposições (2025–2026)</span></div>' +
      (tags ? '<div class="tags">' + tags + '</div>' : '') +
      '<div class="meta">' + (p.email ? '<a href="mailto:' + esc(p.email) + '">' + esc(p.email) + '</a>' : '') +
      (p.link ? (p.email ? ' · ' : '') + '<a href="' + esc(p.link) + '" target="_blank" rel="noopener">ficha oficial</a>' : '') +
      '</div></div></article>';
  }
  function ligarGridPessoas(gridId, buscaId, ordemId, contaId) {
    var grid = el(gridId), inp = el(buscaId), ord = el(ordemId), conta = el(contaId);
    if (!grid) return;
    var todos = Array.prototype.slice.call(grid.children);
    var original = todos.slice();
    function aplicar() {
      var q = norm(inp.value || '');
      var arr = todos.filter(function (c) { return !q || c.dataset.nome.indexOf(q) >= 0; });
      arr.sort(function (a, b) {
        if (ord.value === 'total') return Number(b.dataset.total) - Number(a.dataset.total);
        if (ord.value === 'nome') return a.dataset.nome < b.dataset.nome ? -1 : 1;
        return original.indexOf(a) - original.indexOf(b);
      });
      todos.forEach(function (c) { c.style.display = arr.indexOf(c) >= 0 ? '' : 'none'; });
      arr.forEach(function (c) { grid.appendChild(c); });
      if (conta) conta.textContent = arr.length + ' de ' + todos.length + ' pessoas';
    }
    inp.addEventListener('input', aplicar); ord.addEventListener('change', aplicar); aplicar();
  }
  function ligarLista(o) {
    var L = el(o.lista), B = el(o.busca), A = o.ano ? el(o.ano) : null, G = o.grupo ? el(o.grupo) : null;
    if (!L) return;
    var lim = o.limite || 80;
    function desenhar() {
      var tk = tokens(B.value || ''), ano = A ? A.value : '', g = G ? G.value : '';
      var arr = o.itens.filter(function (x) {
        if (ano && String(x.ano) !== ano) return false;
        if (g && x.grupo !== g) return false;
        if (!tk.length) return true;
        var s = norm(x.ementa + ' ' + x.tipo + ' ' + (x.autores || []).join(' ') + ' ' + x.numero + ' ' + (x.situacao || '') + ' ' + x.data);
        for (var i = 0; i < tk.length; i++) { if (s.indexOf(tk[i]) < 0) return false; }
        return true;
      });
      if (!arr.length) { L.innerHTML = '<li class="sem">Nada encontrado.</li>'; return; }
      L.innerHTML = arr.slice(0, lim).map(function (x) {
        return '<li><div class="meta">' + esc(x.tipo) + ' nº ' + esc(x.numero) + ' · ' + esc(dataBR(x.data)) + ' · ' + esc(x.grupo) +
          (x.autores && x.autores.length ? ' · ' + esc(x.autores.join(', ')) : '') + '</div>' +
          (x.situacao ? '<div class="st">Situação: ' + esc(x.situacao) + '</div>' : '') +
          '<p>' + esc(x.ementa) + ' <a href="' + esc(x.link) + '" target="_blank" rel="noopener">' + esc(o.linkTexto || 'abrir na fonte') + '</a></p></li>';
      }).join('') + (arr.length > lim ? '<li class="sem">Mostrando ' + lim + ' de ' + n(arr.length) + '. Refine a busca.</li>' : '');
    }
    B.addEventListener('input', desenhar);
    if (A) A.addEventListener('change', desenhar);
    if (G) G.addEventListener('change', desenhar);
    desenhar();
  }

  // ------------------------------------------- Quem Resolve? (contatos e comissões)
  function qrContato(p) {
    var out = [];
    (p.emails || []).forEach(function (e) { out.push('<a href="mailto:' + esc(e) + '">' + esc(e) + '</a>'); });
    (p.telefones || []).forEach(function (t) { out.push(esc(t)); });
    if (p.whatsapp) out.push('<a href="' + esc(p.whatsapp) + '" target="_blank" rel="noopener">WhatsApp</a>');
    (p.redes || []).forEach(function (r) { out.push('<a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(r.tipo) + ' ' + esc(r.usuario) + '</a>'); });
    return out.join('<br>') || '—';
  }
  function qrTemasHtml(temas, casa) {
    if (!temas || !temas.length) return '';
    return '<div class="panel"><h3>Quem cuida de cada tema na ' + esc(casa) + '</h3>' +
      '<div class="tabela-wrap" style="max-height:none"><table><thead><tr><th>Tema</th><th>Comissão</th><th>Quem preside hoje</th></tr></thead><tbody>' +
      temas.map(function (t) {
        return '<tr><td>' + esc((t.emoji ? t.emoji + ' ' : '') + t.tema) + (t.disputado ? '<br><span class="pill">tema disputado</span>' : '') + '</td><td>' +
          esc((t.comissoes || []).join('; ') || '—') + '</td><td>' + (t.presidente ? esc(t.presidente) : 'não informado') + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="fonte">Fazer parte da comissão quer dizer decidir sobre o assunto; não significa apoiar a sua causa. Fonte: Quem Resolve?, a partir do portal oficial da casa.</p></div>';
  }
  function qrTabelaHtml(parls, url) {
    if (!parls || !parls.length) return '';
    return '<div class="tabela-wrap"><table><thead><tr><th>Parlamentar</th><th>Partido</th><th>Comissões</th><th>Contatos e redes</th><th>Fonte</th></tr></thead><tbody>' +
      parls.map(function (p) {
        var txtCom = (p.cargo_comissao ? p.cargo_comissao + ': ' : '') + ((p.comissoes || []).length ? p.comissoes.join('; ') : 'não informado');
        return '<tr><td>' + esc(p.nome) + '</td><td>' + (p.partido ? '<span class="pill">' + esc(p.partido) + '</span>' : '—') + '</td>' +
          '<td>' + esc(txtCom) + '</td><td>' + qrContato(p) + '</td>' +
          '<td>' + (p.perfil_oficial ? '<a href="' + esc(p.perfil_oficial) + '" target="_blank" rel="noopener">perfil oficial</a>' : '<a href="' + esc(url) + '" target="_blank" rel="noopener">Quem Resolve?</a>') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  function qrEleitosHtml(e) {
    if (!e) return '';
    function lista(titulo, arr) {
      if (!arr || !arr.length) return '';
      return '<div class="panel"><h3>' + esc(titulo) + '</h3><div class="tabela-wrap" style="max-height:none"><table><thead><tr><th>Nome</th><th>Partido</th><th>Situação</th></tr></thead><tbody>' +
        arr.map(function (x) {
          return '<tr><td>' + esc(x.nome) + '</td><td>' + (x.partido ? '<span class="pill">' + esc(x.partido) + '</span>' : '—') + '</td><td>' + (x.situacao ? esc(x.situacao) : '—') + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';
    }
    var h = '<section id="qr-eleitos"><span class="eye">Eleições de 2026 no Tocantins</span><h2>Governador, senadores e deputados eleitos em outubro de 2026</h2>' +
      '<p class="sub">Quem venceu as eleições de 2026 no Tocantins, segundo o resultado oficial do Tribunal Superior Eleitoral (TSE) repassado pelo Quem Resolve?' + (e.atualizado ? ' (dados de ' + esc(e.atualizado) + ')' : '') + '. Quem foi eleito só toma posse em 2027; até lá, quem responde pelo cargo é quem está no mandato hoje.</p>';
    if (e.renovacao && e.renovacao.length) {
      h += '<div class="cards">' + e.renovacao.map(function (r) {
        return card('Renovação — ' + esc(r.cargo), r.percentual_renovacao + '%', n(r.reeleitos) + ' reeleitos de ' + n(r.total), 'k-l');
      }).join('') + '</div>';
    }
    if (e.governador) {
      h += '<div class="panel"><h3>Governador eleito</h3><p><strong>' + esc(e.governador.nome) + '</strong> (' + esc(e.governador.partido) + ')' +
        (e.vice ? ' — vice: ' + esc(e.vice) : '') + '</p></div>';
    }
    h += lista('Senadores eleitos', e.senadores) +
      lista('Deputados estaduais eleitos', e.deputados_estaduais) +
      lista('Deputados federais eleitos', e.deputados_federais) +
      '<p class="fonte">Fonte: <a href="' + esc(e.url) + '" target="_blank" rel="noopener">Quem Resolve? — Eleitos no Tocantins em 2026</a>, com base no resultado oficial do TSE. Situação "Reeleito" = já está na casa hoje; "Novo" = não está em exercício hoje.</p></section>';
    return h;
  }

  // ------------------------------------------------------------------ menu
  var PAGINAS = [
    ['inicio', 'Início'],
    ['camara', 'Câmara de Palmas'],
    ['aleto', 'Assembleia do TO'],
    ['emendas-to', 'Emendas para o TO'],
    ['emendas-palmas', 'Emendas para Palmas'],
    ['estado', 'Governo do TO'],
    ['palmas', 'Prefeitura de Palmas'],
    ['municipios', 'Municípios e câmaras do interior'],
    ['tce', 'TCE-TO'],
    ['promessas', 'Promessas e fórum'],
    ['salarios', 'Salários e verbas'],
    ['buscar', 'Buscar'],
    ['fontes', 'Fontes e método']
  ];
  // O menu pode ser organizado de três jeitos (guardado no navegador).
  var MENU_GRUPOS = {
    assunto: [
      ['Visão geral', ['inicio', 'buscar']],
      ['Dinheiro público', ['emendas-to', 'emendas-palmas', 'estado', 'palmas', 'tce']],
      ['Interior do Tocantins', ['municipios']],
      ['Quem decide e quanto custa', ['camara', 'aleto', 'salarios']],
      ['Participação e método', ['promessas', 'fontes']]
    ],
    poder: [
      ['Estado do Tocantins', ['estado', 'aleto', 'emendas-to', 'tce']],
      ['Palmas', ['palmas', 'camara', 'emendas-palmas', 'promessas']],
      ['Municípios e câmaras do interior', ['municipios']],
      ['Serviços', ['inicio', 'buscar', 'salarios', 'fontes']]
    ]
  };
  var MENU_KEY = 'radar_menu';
  var menuModo = 'assunto';
  function rotuloPagina(rota) {
    for (var i = 0; i < PAGINAS.length; i++) { if (PAGINAS[i][0] === rota) return PAGINAS[i][1]; }
    return rota;
  }
  function desenharMenu() {
    var nav = el('menu');
    if (!nav) return;
    if (menuModo === 'lista' || !MENU_GRUPOS[menuModo]) {
      nav.innerHTML = PAGINAS.map(function (p) {
        return '<button type="button" data-rota="' + p[0] + '">' + p[1] + '</button>';
      }).join('');
    } else {
      var vistos = {};
      nav.innerHTML = MENU_GRUPOS[menuModo].map(function (g) {
        var bs = g[1].filter(function (r) { if (vistos[r]) return false; vistos[r] = 1; return true; }).map(function (r) {
          return '<button type="button" data-rota="' + r + '">' + esc(rotuloPagina(r)) + '</button>';
        }).join('');
        return '<div class="mgrupo"><span class="mgrupo-t">' + esc(g[0]) + '</span><div class="mgrupo-b">' + bs + '</div></div>';
      }).join('');
    }
    Array.prototype.forEach.call(document.querySelectorAll('#menus button[data-modo]'), function (b) {
      var on = b.dataset.modo === menuModo;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.classList.toggle('ativo', on);
    });
    marcarMenu((location.hash || '#inicio').slice(1));
  }
  function montarMenu() {
    var nav = el('menu');
    try { menuModo = localStorage.getItem(MENU_KEY) || 'assunto'; } catch (e) { /* ok */ }
    if (menuModo !== 'lista' && !MENU_GRUPOS[menuModo]) menuModo = 'assunto';
    desenharMenu();
    nav.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-rota]');
      if (b) { location.hash = '#' + b.dataset.rota; }
    });
    var box = el('menus');
    if (box) box.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-modo]');
      if (!b) return;
      menuModo = b.dataset.modo;
      try { localStorage.setItem(MENU_KEY, menuModo); } catch (e) { /* ok */ }
      desenharMenu();
    });
  }
  function marcarMenu(rota) {
    Array.prototype.forEach.call(document.querySelectorAll('#menu button'), function (b) {
      b.classList.toggle('ativo', b.dataset.rota === rota);
    });
  }

  // ------------------------------------------------------ dados e busca local
  function carregarResumo() {
    if (RESUMO) return RESUMO;
    RESUMO = Promise.all([
      get('to_emendas.json'), get('to_despesas.json'), get('palmas_emendas.json'), get('palmas_despesas.json'),
      get('to_diarias.json'), get('palmas_diarias.json'), get('camara_proposicoes.json'), get('aleto.json'),
      get('salarios.json'), get('to_licitacoes.json'), get('palmas_licitacoes.json'), get('quemresolve.json').catch(function () { return null; }),
      get('camara_folha.json').catch(function () { return null; })
    ]).then(function (r) {
      return { te: r[0], td: r[1], pe: r[2], pd: r[3], tdia: r[4], pdia: r[5], cam: r[6], al: r[7], sal: r[8], tl: r[9], pl: r[10], qr: r[11], folha: r[12] };
    });
    return RESUMO;
  }
  // Dados novos (TCE-TO, contratos, sanções e folha da Prefeitura): carregados só quando a busca ou a aba precisa.
  var EXTRAS = null;
  function carregarExtras() {
    if (EXTRAS) return EXTRAS;
    EXTRAS = Promise.all([
      get('tce_to.json').catch(function () { return null; }),
      get('palmas_contratos.json').catch(function () { return null; }),
      get('palmas_sancoes.json').catch(function () { return null; }),
      get('palmas_folha.json').catch(function () { return null; })
    ]).then(function (r) { return { tce: r[0], pcon: r[1], psanc: r[2], pfolha: r[3] }; });
    return EXTRAS;
  }
  // ------------------------------------------------------ motor de busca
  var BUSCA = { p: null, idx: null };
  var STOP2 = {
    de: 1, da: 1, do: 1, das: 1, dos: 1, em: 1, no: 1, na: 1, nos: 1, nas: 1, ao: 1, aos: 1, a: 1, o: 1, os: 1, as: 1, e: 1, ou: 1, mas: 1,
    que: 1, qual: 1, quais: 1, quando: 1, onde: 1, como: 1, porque: 1, por: 1, para: 1, pra: 1, com: 1, sem: 1, sobre: 1, entre: 1, ate: 1, apos: 1,
    um: 1, uma: 1, uns: 1, umas: 1, seu: 1, sua: 1, seus: 1, suas: 1, meu: 1, minha: 1, me: 1, te: 1, se: 1, ele: 1, ela: 1, eles: 1, elas: 1,
    isso: 1, isto: 1, esse: 1, essa: 1, este: 1, esta: 1, aquele: 1, aquela: 1, mais: 1, menos: 1, muito: 1, pouco: 1, ja: 1, ainda: 1, tambem: 1,
    nao: 1, sim: 1, so: 1, ser: 1, e: 1, era: 1, foi: 1, foram: 1, tem: 1, tenho: 1, ter: 1, ha: 1, faz: 1, fez: 1, ver: 1, saber: 1, quero: 1,
    mostrar: 1, voce: 1, voces: 1, quanto: 1, quanta: 1, quantos: 1, quantas: 1, custa: 1, custam: 1, ganha: 1, ganham: 1, recebe: 1, recebem: 1,
    pelo: 1, pela: 1, pelos: 1, pelas: 1, num: 1, numa: 1, aqui: 1, la: 1, ai: 1, tudo: 1, todos: 1, todas: 1, alguma: 1, algum: 1, tipo: 1, coisa: 1, gastou: 1, gastaram: 1, pagou: 1, pagaram: 1, maiores: 1, maior: 1
  };

  // minúsculas e sem acento, mantendo o mesmo tamanho do texto (para destacar trechos)
  function fold(s) {
    return String(s == null ? '' : s).toLowerCase()
      .replace(/[áàâãä]/g, 'a').replace(/[éèêë]/g, 'e').replace(/[íìîï]/g, 'i')
      .replace(/[óòôõö]/g, 'o').replace(/[úùûü]/g, 'u').replace(/ç/g, 'c').replace(/ñ/g, 'n');
  }
  var stemCache = {};
  function stem(t) {
    if (Object.prototype.hasOwnProperty.call(stemCache, t)) return stemCache[t];
    var s = t;
    if (s.length > 4) {
      if (/coes$/.test(s)) s = s.slice(0, -4) + 'cao';
      else if (/soes$/.test(s)) s = s.slice(0, -4) + 'sao';
      else if (/oes$/.test(s)) s = s.slice(0, -3) + 'ao';
      else if (/ais$/.test(s)) s = s.slice(0, -3) + 'al';
      else if (/eis$/.test(s)) s = s.slice(0, -3) + 'el';
    }
    if (s.length > 5 && /(ores|eres)$/.test(s)) s = s.slice(0, -2);
    if (s.length > 4 && /s$/.test(s) && !/ss$/.test(s)) s = s.slice(0, -1);
    if (s.length > 6) {
      if (/(ando|endo|indo)$/.test(s)) s = s.slice(0, -4);
      else if (/(aram|eram|iram)$/.test(s)) s = s.slice(0, -4);
      else if (/ou$/.test(s)) s = s.slice(0, -2);
    }
    stemCache[t] = s;
    return s;
  }
  function stemFrase(s) {
    return fold(s).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).map(stem).join(' ');
  }
  function termosBusca(q) {
    var fq = fold(q).replace(/[^a-z0-9]+/g, ' ').trim();
    if (!fq) return [];
    var raw = fq.split(' ');
    var tk = raw.filter(function (t) { return t.length > 1 && !STOP2[t]; });
    if (!tk.length) tk = raw.filter(function (t) { return t.length > 1; });
    var seen = {}, out = [];
    tk.forEach(function (t) { if (!seen[t]) { seen[t] = 1; out.push(t); } });
    return out;
  }
  var SIN_GRUPOS = [
    ['salario', 'salarios', 'subsidio', 'subsidios', 'remuneracao', 'vencimento', 'ganha', 'ganham', 'ganhou', 'recebe', 'recebem', 'soldo'],
    ['gasto', 'gastos', 'despesa', 'despesas', 'gastou', 'pagou', 'pago', 'pagos', 'empenhado', 'empenho', 'custo', 'custou', 'custa', 'dinheiro', 'valor', 'valores'],
    ['emenda', 'emendas', 'convenio', 'convenios', 'repasse', 'repasses'],
    ['diaria', 'diarias', 'viagem', 'viagens', 'deslocamento', 'deslocamentos'],
    ['licitacao', 'licitacoes', 'edital', 'editais', 'contrato', 'contratos', 'contratacao', 'pregao', 'pregoes', 'concorrencia', 'obra', 'obras'],
    ['proposicao', 'proposicoes', 'projeto', 'projetos', 'requerimento', 'requerimentos', 'indicacao', 'indicacoes', 'lei', 'leis', 'proposta', 'propostas', 'materia', 'materias'],
    ['contato', 'contatos', 'email', 'emails', 'telefone', 'telefones', 'whatsapp', 'instagram', 'rede', 'redes', 'fone', 'ligar', 'falar'],
    ['comissao', 'comissoes', 'presidente', 'preside', 'presidida'],
    ['vereador', 'vereadores', 'vereadora', 'camara', 'municipal'],
    ['deputado', 'deputados', 'deputada', 'deputadas', 'assembleia', 'aleto', 'estadual', 'estaduais'],
    ['prefeito', 'prefeitura', 'palmas', 'municipio'],
    ['governador', 'governo', 'estado', 'tocantins'],
    ['eleicao', 'eleicoes', 'eleito', 'eleitos', 'eleita', 'eleitas', 'votacao', 'resultado']
  ];
  var SIN = {};
  SIN_GRUPOS.forEach(function (g) { g.forEach(function (w) { SIN[w] = (SIN[w] || []).concat(g); }); });

  function expandir(tks) {
    var out = [], seen = {};
    tks.forEach(function (t) {
      var s = stem(t);
      if (seen[s] && seen[s].w >= 1) return;
      seen[s] = { s: s, w: 1, o: true, raw: t };
      out.push(seen[s]);
    });
    tks.forEach(function (t) {
      var g = SIN[t];
      if (!g) return;
      g.forEach(function (w) {
        var s = stem(w);
        if (seen[s]) return;
        seen[s] = { s: s, w: 0.4, o: false, raw: w };
        out.push(seen[s]);
      });
    });
    return out;
  }

  function docBase(e) {
    var tf = fold(e.t), gf = fold((e.tg || []).join(' '));
    e.st = ' ' + stemFrase(tf) + ' ';
    e.sg = ' ' + stemFrase(gf) + ' ';
    e.sb = ' ' + stemFrase(e.x || '') + ' ';
    e.f = ' ' + (tf + ' ' + gf + ' ' + fold(e.x || '')).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
    return e;
  }
  function pontuar(e, termos, frase) {
    var sc = 0, origOk = 0, origAll = 0, any = false, i;
    for (i = 0; i < termos.length; i++) {
      var t = termos[i], ts = t.s, best = 0;
      if (t.o) origAll++;
      if (e.st.indexOf(' ' + ts + ' ') >= 0) best = 9;
      else if (ts.length >= 4 && e.st.indexOf(' ' + ts) >= 0) best = 4.5;
      if (e.sg.indexOf(' ' + ts + ' ') >= 0) best = Math.max(best, 4);
      else if (ts.length >= 4 && e.sg.indexOf(' ' + ts) >= 0) best = Math.max(best, 2);
      if (e.sb.indexOf(' ' + ts + ' ') >= 0) best = Math.max(best, 2.2);
      else if (ts.length >= 4 && e.sb.indexOf(' ' + ts) >= 0) best = Math.max(best, 1.0);
      if (best) {
        sc += best * t.w;
        any = true;
        if (t.o) origOk++;
      }
    }
    if (!any) return null;
    if (origAll) sc *= 0.55 + 0.45 * (origOk / origAll);
    if (frase && frase.length >= 4 && e.f.indexOf(' ' + frase + ' ') >= 0) sc += 9;
    return { sc: sc * (e.p || 1), ok: origOk };
  }

  // distância de edição simples (para "você quis dizer")
  function dist(a, b) {
    var la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 2) return 9;
    var prev = [], i, j, cur;
    for (j = 0; j <= lb; j++) prev[j] = j;
    for (i = 1; i <= la; i++) {
      cur = [i];
      for (j = 1; j <= lb; j++) {
        var cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      prev = cur;
    }
    return prev[lb];
  }
  function corrigir(ix, q) {
    var tks = termosBusca(q);
    if (!tks.length) return null;
    var mapa = {}, mudou = false;
    tks.forEach(function (t) {
      if (t.length < 5 || /\d/.test(t)) { mapa[t] = t; return; }
      var lim = t.length >= 8 ? 2 : 1, best = null, bd = lim + 1;
      for (var i = 0; i < ix.vocab.length; i++) {
        var v = ix.vocab[i];
        if (v.f === t || Math.abs(v.f.length - t.length) > lim) continue;
        if (lim === 1 && v.f.charAt(0) !== t.charAt(0)) continue;
        var dd = dist(t, v.f);
        if (dd > 0 && dd < bd) { bd = dd; best = v.f; }
      }
      mapa[t] = best || t;
      if (best) mudou = true;
    });
    if (!mudou) return null;
    var out = fold(q);
    Object.keys(mapa).forEach(function (t) {
      if (mapa[t] !== t) out = out.replace(new RegExp('\\b' + t + '\\b', 'g'), mapa[t]);
    });
    return out;
  }

  var CATS = ['Câmara de Palmas', 'Assembleia do TO', 'Emendas', 'Despesas', 'Diárias', 'Licitações', 'TCE-TO', 'Contratos e sanções', 'Salários e folha', 'Contatos e comissões', 'Eleitos 2026', 'Guia', 'Seções do site'];
  var ROTA_NOMES = {
    inicio: 'Início', camara: 'Câmara de Palmas', aleto: 'Assembleia do TO', 'emendas-to': 'Emendas para o TO',
    'emendas-palmas': 'Emendas para Palmas', estado: 'Governo do TO', palmas: 'Prefeitura de Palmas', tce: 'TCE-TO',
    promessas: 'Promessas e fórum', salarios: 'Salários e verbas', buscar: 'Buscar', fontes: 'Fontes e método'
  };
  var CAT_COR = {
    'Câmara de Palmas': 'k-l', 'Assembleia do TO': 'k-h', 'Emendas': 'k-b', 'Despesas': 'k-c', 'Diárias': 'k-h',
    'Licitações': 'k-l', 'TCE-TO': 'k-t', 'Contratos e sanções': 'k-p', 'Salários e folha': 'k-c', 'Contatos e comissões': 'k-l',
    'Eleitos 2026': 'k-b', 'Guia': 'k-o', 'Seções do site': 'k-o'
  };
  function nomeRota(r) { return ROTA_NOMES[r] || 'Início'; }
  function limpaNome(s) { return fold(s).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }

  function construirIndice(d) {
    var itens = [], sug = [], vocab = {}, cats = {}, vistos = {};
    function add(c, k, t, x, u, r, tg, dt, p) {
      var e = { c: c, k: k, t: t || '', x: x || '', u: u || '', r: r || '', tg: (tg || []).concat([k, c]), dt: dt || '', p: p || 1 };
      itens.push(e);
      cats[c] = (cats[c] || 0) + 1;
      return e;
    }
    function suger(label, tipo, q) {
      label = String(label || '').replace(/\s+/g, ' ').trim();
      var f = limpaNome(label);
      if (!f || seenSug[f]) return;
      seenSug[f] = 1;
      sug.push({ l: label, t: tipo, q: q || label, f: f });
      f.split(' ').forEach(function (w) {
        if (w.length < 4 || STOP2[w]) return;
        vocab[w] = (vocab[w] || 0) + 1;
        var sw = stem(w);
        if (sw.length >= 4 && sw !== w) vocab[sw] = (vocab[sw] || 0) + 1;
      });
    }
    var seenSug = {};

    // proposições
    (d.cam.itens || []).forEach(function (x) {
      add('Câmara de Palmas', x.tipo, x.tipo + ' nº ' + x.numero + '/' + x.ano + (x.autores && x.autores.length ? ' — ' + x.autores.join(', ') : ''),
        (x.situacao ? 'Situação: ' + x.situacao + '. ' : '') + (x.ementa || ''),
        x.link, 'camara', [x.grupo, String(x.ano), x.numero, x.tipo, (x.autores || []).join(' '), 'vereador camara palmas proposicao proposicoes'], x.data, 1);
    });
    (d.al.itens || []).forEach(function (x) {
      add('Assembleia do TO', x.tipo, x.tipo + ' nº ' + x.numero + '/' + x.ano + (x.autores && x.autores.length ? ' — ' + x.autores.join(', ') : ''),
        (x.situacao ? 'Situação: ' + x.situacao + '. ' : '') + (x.ementa || ''),
        x.link, 'aleto', [x.grupo, String(x.ano), x.numero, x.tipo, (x.autores || []).join(' '), 'deputado assembleia aleto proposicao proposicoes'], x.data, 1);
    });
    // emendas
    (d.te.itens || []).forEach(function (x) {
      add('Emendas', 'Emenda federal para o TO', x.autor + ' — ' + x.funcao + ' (' + x.ano + ')',
        (x.acao || '') + '. Tipo: ' + (x.tipo || 'não informado') + '. Localidade: ' + (x.localidade || 'não informada') +
        '. Empenhado ' + brl(x.empenhado) + ', pago ' + brl(x.pago) + '.',
        x.fonte, 'emendas-to',
        [String(x.ano), x.tipo, x.funcao, x.subfuncao || '', x.localidade || '', x.programa || '', x.codigo || '', x.autor, 'emenda federal tocantins'], String(x.ano), 1);
    });
    (d.pe.itens || []).forEach(function (x) {
      add('Emendas', 'Emenda para Palmas', (x.autoria || 'Sem autoria') + ' — ' + (x.objeto || 'objeto não informado'),
        'Esfera ' + (x.esfera || 'não informada') + ', ano ' + x.ano + '. Previsto ' + brl(x.previsto) + ', recebido ' + brl(x.realizado) +
        '. ' + (x.funcao || '') + '. Status: ' + (x.status || 'não informado') + (x.localidade ? '. Localidade: ' + x.localidade : '') +
        (x.responsavel ? '. Responsável: ' + x.responsavel : '') + '.',
        x.link || '', 'emendas-palmas',
        [String(x.ano), x.esfera || '', x.tipo || '', x.funcao || '', x.partido || '', x.localidade || '', x.autoria || '', x.status || '', 'emenda palmas prefeitura'], String(x.ano), 1);
    });
    // despesas
    (d.td.maiores || []).forEach(function (x) {
      add('Despesas', 'Despesa do Estado', x.orgao + ' — ' + x.favorecido,
        (x.historico || '') + ' (' + dataBR(x.data) + '). Empenhado ' + brl(x.empenhado) + ', liquidado ' + brl(x.liquidado) + ', pago ' + brl(x.pago) + '.',
        x.fonte || 'https://transparencia.to.gov.br/', 'estado',
        [x.orgao, x.favorecido, x.funcao || '', x.empenho || '', x.data || '', 'despesa gasto estado governo tocantins favorecido fornecedor'], x.data, 1);
    });
    (d.pd.maiores || []).forEach(function (x) {
      add('Despesas', 'Despesa da Prefeitura', x.orgao + ' — ' + x.fornecedor,
        (x.descricao || '') + ' (' + dataBR(x.data) + ', ' + (x.movimento || 'movimento') + (x.empenho ? ', empenho ' + x.empenho : '') + '). Valor ' + brl(x.valor) + '.',
        x.fonte || 'https://acessoainformacao.palmas.to.gov.br/cidadao/transparencia/sgdespesas', 'palmas',
        [x.orgao, x.fornecedor, x.descricao || '', x.movimento || '', x.data || '', 'despesa gasto prefeitura palmas fornecedor'], x.data, 1);
    });
    // diárias
    (d.tdia.maiores || []).forEach(function (x) {
      add('Diárias', 'Diária do Estado', x.orgao + ' — ' + (x.destino || 'destino não informado'),
        (x.motivo || '') + '. Período ' + dataBR(x.inicio) + ' a ' + dataBR(x.fim) + '. Valor ' + brl(x.valor) + '.',
        x.fonte || 'https://transparencia.to.gov.br/', 'estado',
        [x.orgao, x.destino || '', x.motivo || '', x.inicio || '', 'diaria viagem estado governo'], x.inicio || '', 1);
    });
    (d.pdia.maiores || []).forEach(function (x) {
      add('Diárias', 'Diária da Prefeitura', x.orgao + ' — ' + (x.favorecido || x.destino || 'sem nome'),
        (x.descricao || 'motivo não informado') + (x.destino ? '. Destino: ' + x.destino : '') +
        (x.inicio ? '. Período ' + dataBR(x.inicio) + ' a ' + dataBR(x.fim) : '') + '. Valor ' + brl(x.valor) + '.',
        x.fonte || 'https://acessoainformacao.palmas.to.gov.br/cidadao/transparencia/sgdiarias', 'palmas',
        [x.orgao, x.favorecido || '', x.destino || '', x.descricao || '', 'diaria viagem prefeitura palmas'], x.inicio || '', 1);
    });
    // licitações
    (d.tl.itens || []).forEach(function (x) {
      add('Licitações', 'Licitação do Estado', (x.numero || '') + ' — ' + (x.orgao || ''),
        (x.objeto || '') + '. Modalidade: ' + (x.modalidade || 'não informada') + '. Situação: ' + (x.situacao || 'não informada') +
        '. Abertura: ' + dataBR(x.abertura) + '. Valor estimado ' + brl(x.estimado) + ', homologado ' + brl(x.homologado) +
        (x.fornecedor ? '. Fornecedor: ' + x.fornecedor : '') + '.',
        x.fonte || 'https://pncp.gov.br/', 'estado',
        [x.numero || '', x.orgao || '', x.modalidade || '', x.objeto || '', x.situacao || '', x.fornecedor || '', (x.abertura || '').slice(0, 4), 'licitacao edital contrato obra estado governo tocantins pncp fornecedor'], x.abertura || '', 1);
    });
    (d.pl.itens || []).forEach(function (x) {
      add('Licitações', 'Licitação da Prefeitura', (x.numero || '') + ' — ' + (x.orgao || ''),
        (x.objeto || '') + '. Modalidade: ' + (x.modalidade || 'não informada') + '. Situação: ' + (x.situacao || 'não informada') +
        '. Data: ' + dataBR(x.data) + '. Valor ' + brl(x.valor) + (x.homologado ? ', homologado ' + brl(x.homologado) : '') + '.',
        x.fonte || 'https://acessoainformacao.palmas.to.gov.br/cidadao/informacao/sglicitacoes', 'palmas',
        [x.numero || '', x.orgao || '', x.modalidade || '', x.objeto || '', x.situacao || '', (x.data || '').slice(0, 4), 'licitacao edital contrato obra prefeitura palmas fornecedor'], x.data || '', 1);
    });
    // TCE-TO (contratos, licitações, diárias e servidores)
    if (d.tce && d.tce.totais) {
      var tce = d.tce, ftce = tce.fontes || {};
      (tce.contratos.itens || []).forEach(function (x) {
        add('TCE-TO', 'Contrato do TCE-TO', 'Contrato ' + x.numero + ' — ' + x.modalidade + ' (' + (x.finalidade || 'sem finalidade') + ')',
          (x.objeto || '') + '. Vigência ' + dataBR(x.vigencia) + '. Status: ' + (x.status || 'não informado') + '. Valor ' + brl(x.valor) + '. Unidade: ' + (x.unidade || '') + '.',
          ftce.contratos || 'https://transparencia.tceto.tc.br/contrato', 'tce',
          [x.numero, x.modalidade || '', x.finalidade || '', x.objeto || '', x.status || '', (x.vigencia || '').slice(0, 4), 'tce tribunal de contas contrato tce-to'], x.vigencia || '', 1);
      });
      (tce.licitacoes.itens || []).forEach(function (x) {
        add('TCE-TO', 'Licitação do TCE-TO', 'Licitação ' + x.numero + ' — ' + x.modalidade,
          (x.objeto || '') + '. Situação: ' + (x.situacao || 'não informada') + '. Data: ' + dataBR(x.data) + '. Valor estimado ' + brl(x.valor) + '.',
          ftce.licitacoes || 'https://transparencia.tceto.tc.br/licitacao', 'tce',
          [x.numero, x.modalidade || '', x.situacao || '', x.objeto || '', (x.data || '').slice(0, 4), 'tce tribunal de contas licitacao edital tce-to'], x.data || '', 1);
      });
      (tce.diarias.itens || []).forEach(function (x) {
        add('TCE-TO', 'Diária do TCE-TO', x.beneficiario + ' — ' + (x.destino || 'destino não informado'),
          (x.historico || '') + '. Período ' + dataBR(x.saida) + ' a ' + dataBR(x.retorno) + '. Valor ' + brl(x.valor) + '. Unidade: ' + (x.unidade || '') + '.',
          ftce.diarias || 'https://transparencia.tceto.tc.br/execucaoOrcamentaria/diaria', 'tce',
          [x.beneficiario || '', x.cargo || '', x.unidade || '', x.destino || '', x.historico || '', x.portaria || '', 'tce tribunal de contas diaria viagem'], x.saida || '', 1);
      });
      (tce.servidores.itens || []).forEach(function (x) {
        add('TCE-TO', 'Servidor do TCE-TO', x.nome + ' — ' + x.cargo,
          'Lotação: ' + (x.lotacao || 'não informada') + '. Vínculo: ' + (x.vinculo || 'não informado') + '. Situação: ' + (x.situacao || 'não informada') + '. Ingresso: ' + dataBR(x.ingresso) + '.',
          ftce.servidores || 'https://transparencia.tceto.tc.br/quadroservidor', 'tce',
          [x.nome || '', x.cargo || '', x.lotacao || '', x.vinculo || '', 'tce tribunal de contas servidor quadro'], '', 0.95);
        suger(x.nome, 'Servidor(a) do TCE-TO', x.nome);
      });
      suger('contratos do TCE-TO', 'Sugestão', 'contratos do TCE-TO');
      suger('licitações do TCE-TO', 'Sugestão', 'licitações do TCE-TO');
      suger('diárias do TCE-TO', 'Sugestão', 'diárias do TCE-TO');
      suger('servidores do TCE-TO', 'Sugestão', 'servidores do TCE-TO');
    }
    // Contratos, sanções e folha da Prefeitura (Portal do Cidadão)
    if (d.pcon && d.pcon.itens) {
      d.pcon.itens.forEach(function (x) {
        add('Contratos e sanções', 'Contrato da Prefeitura', 'Contrato ' + x.numero + '/' + x.ano + ' — ' + (x.orgao || ''),
          (x.objeto || '') + '. Contratado: ' + (x.contratado || 'não informado') + '. Valor ' + brl(x.valor) + '. Situação: ' + (x.situacao || 'não informada') + '. Período ' + dataBR(x.inicio) + ' a ' + dataBR(x.fim) + '.',
          'https://acessoainformacao.palmas.to.gov.br/cidadao/informacao/sgcontratos', 'palmas',
          [x.numero || '', x.ano || '', x.orgao || '', x.contratado || '', x.objeto || '', x.situacao || '', 'contrato prefeitura palmas fornecedor licitacao'], x.data || '', 1);
      });
      (d.pcon.top_fornecedores || []).slice(0, 15).forEach(function (x) { suger(x.nome, 'Fornecedor de Palmas', x.nome); });
      suger('contratos da Prefeitura de Palmas', 'Sugestão', 'contratos da Prefeitura');
      suger('sanções administrativas de Palmas', 'Sugestão', 'sanções administrativas');
    }
    if (d.psanc && d.psanc.itens) {
      d.psanc.itens.forEach(function (x) {
        add('Contratos e sanções', 'Empresa sancionada', x.nome + (x.sancao ? ' — ' + x.sancao : ''),
          'Sanção: ' + (x.sancao || 'não informada') + '. Período ' + dataBR(x.inicio) + ' a ' + dataBR(x.termino) + '. CNPJ ' + (x.cnpj || 'não informado') + '. ' + (x.descricao || '').slice(0, 320),
          'https://acessoainformacao.palmas.to.gov.br/cidadao/informacao/sancoes_administrativas', 'palmas',
          [x.nome || '', x.sancao || '', x.cnpj || '', x.descricao || '', 'sancao administrativa empresa punida impedimento multa suspensao prefeitura palmas'], x.inicio || '', 1.05);
      });
    }
    if (d.pfolha && d.pfolha.totais) {
      var pf = d.pfolha, prot = (pf.periodo && pf.periodo.rotulo) || '';
      add('Salários e folha', 'Folha da Prefeitura', 'Folha de pagamento da Prefeitura de Palmas — ' + prot,
        'Bruto ' + brl(pf.totais.folha_normal_bruto) + ' para ' + n(pf.totais.pessoas) + ' pessoas; líquido ' + brl(pf.totais.folha_normal_liquido) + '.',
        pf.fonte || '', 'salarios', ['folha pagamento prefeitura palmas servidores', prot], '', 1.12);
      (pf.top_pessoas || []).forEach(function (x) {
        add('Salários e folha', 'Servidor da Prefeitura', x.nome + ' — ' + x.cargo + ' (' + x.orgao + ')',
          'Lotação: ' + (x.lotacao || 'não informada') + '. Vínculo: ' + (x.vinculo || 'não informado') + '. Bruto ' + brl(x.bruto) + ', líquido ' + brl(x.liquido) + '. Mês: ' + prot + '.',
          pf.fonte || '', 'salarios', [x.nome || '', x.cargo || '', x.orgao || '', x.lotacao || '', x.vinculo || '', 'folha servidor prefeitura palmas salario'], '', 0.95);
        suger(x.nome, 'Servidor(a) da Prefeitura', x.nome);
      });
      suger('folha da Prefeitura de Palmas', 'Sugestão', 'folha da Prefeitura');
    }
    // salários e folha
    (d.sal.cargos || []).forEach(function (x) {
      add('Salários e folha', 'Salário e verba', x.cargo + ' — ' + x.nome,
        (x.subsidio != null ? 'Subsídio ' + brl(x.subsidio) + ' por mês (' + x.base + '). ' : 'Subsídio não localizado. ') + (x.gabinete || ''),
        x.fonte || '', 'salarios',
        [x.cargo, x.nome, x.partido || '', x.base || '', x.gabinete || '', 'salario subsidio remuneracao verba gabinete'], '', 1.08);
    });
    if (d.folha && d.folha.totais) {
      var fl = d.folha, rot = (fl.periodo && fl.periodo.rotulo) || '';
      add('Salários e folha', 'Folha da Câmara', 'Folha de pagamento da Câmara de Palmas — ' + rot,
        'Bruto ' + brl(fl.totais.folha_normal_bruto) + ' para ' + n(fl.totais.pessoas) + ' pessoas. Equipe dos gabinetes: ' + brl(fl.totais.gabinetes_bruto) +
        ' em ' + n(fl.totais.gabinetes_pessoas) + ' pessoas. Subsídio base do vereador: ' + brl(fl.totais.vereador_base) + '.',
        fl.fonte || '', 'salarios', ['folha pagamento camara palmas servidores gabinetes', rot], '', 1.15);
      (fl.vereadores || []).forEach(function (x) {
        add('Salários e folha', 'Folha da Câmara (vereador)', 'Folha da Câmara — ' + x.nome,
          'Bruto ' + brl(x.bruto) + ', líquido ' + brl(x.liquido) + '. Situação: ' + (x.situacao || 'não informada') + '. Mês: ' + rot + '.',
          fl.fonte || '', 'salarios', [x.nome, 'folha pagamento vereador camara palmas salario subsidio', rot], '', 1.05);
      });
      (fl.gabinetes || []).forEach(function (x) {
        add('Salários e folha', 'Equipe de gabinete', 'Gabinete ' + x.gabinete + ' — equipe',
          n(x.pessoas) + ' pessoas, bruto ' + brl(x.bruto) + ' no mês. Cargo mais comum: ' + (x.cargo_maior || 'não informado') + '. Mês: ' + rot + '.',
          fl.fonte || '', 'salarios', [x.gabinete, 'gabinete equipe assessoria folha camara palmas', rot], '', 1);
      });
      (fl.itens || []).forEach(function (x) {
        add('Salários e folha', 'Servidor da Câmara', x.nome + ' — ' + x.cargo,
          'Lotação: ' + (x.lotacao || 'não informada') + '. Vínculo: ' + (x.vinculo || 'não informado') + '. Situação: ' + (x.situacao || 'não informada') +
          '. Bruto ' + brl(x.bruto) + ', líquido ' + brl(x.liquido) + '. Mês: ' + rot + '.',
          fl.fonte || '', 'salarios', [x.nome, x.cargo, x.lotacao || '', x.vinculo || '', 'folha servidor camara palmas salario'], '', 0.95);
      });
    }
    // contatos, comissões, temas, eleitos e guias (Quem Resolve?)
    var parls = [];
    if (d.qr) {
      [['Vereador(a) de Palmas', 'Vereador(a)', 'Câmara de Palmas', 'camara', d.qr.vereadores_palmas],
       ['Deputado(a) estadual do TO', 'Deputado(a) estadual', 'Assembleia do TO', 'aleto', d.qr.deputados_estaduais],
       ['Deputado(a) federal do TO', 'Deputado(a) federal', 'Câmara dos Deputados', 'aleto', d.qr.deputados_federais]].forEach(function (cfg) {
        var sec = cfg[4] || {};
        (sec.parlamentares || []).forEach(function (p) {
          var cont = [];
          if ((p.emails || []).length) cont.push('E-mail: ' + p.emails.join(', '));
          if ((p.telefones || []).length) cont.push('Telefone: ' + p.telefones.join(', '));
          if (p.whatsapp) cont.push('WhatsApp: ' + p.whatsapp);
          (p.redes || []).forEach(function (r) { cont.push(r.tipo + ' ' + r.usuario); });
          add('Contatos e comissões', cfg[0], p.nome + (p.partido ? ' (' + p.partido + ')' : '') + ' — ' + cfg[2],
            ((p.comissoes || []).length ? (p.cargo_comissao ? p.cargo_comissao + ': ' : '') + p.comissoes.join('; ') + '. ' : 'Comissões não informadas. ') +
            (cont.length ? cont.join('. ') + '.' : 'Contato não informado.'),
            p.perfil_oficial || sec.url, cfg[3],
            [p.nome, p.partido || '', (p.comissoes || []).join(' '), (p.redes || []).map(function (r) { return r.usuario; }).join(' '),
              'contato comissao email telefone whatsapp instagram presidente ' + cfg[1]], '', 1.15);
          parls.push({ nome: p.nome, partido: p.partido || '', cargo: cfg[0], tipo: cfg[1], casa: cfg[2], rota: cfg[3], p: p, fonte: sec.url });
          suger(p.nome, cfg[1], p.nome);
        });
        (sec.temas || []).forEach(function (t) {
          add('Contatos e comissões', 'Tema', 'Tema ' + t.tema + ' — ' + cfg[2],
            'Comissões: ' + ((t.comissoes || []).join('; ') || 'não informadas') + '. Quem preside hoje: ' + (t.presidente || 'não informado') +
            (t.disputado ? '. Tema disputado.' : '.') + ' Fonte: Quem Resolve?.',
            sec.url, cfg[3], [t.tema, (t.comissoes || []).join(' '), t.presidente || '', 'comissao tema quem cuida ' + cfg[2]], '', 1.05);
        });
      });
      [].concat(d.qr.vereadores_palmas ? d.qr.vereadores_palmas.temas || [] : [], d.qr.deputados_estaduais ? d.qr.deputados_estaduais.temas || [] : []).forEach(function (t) {
        suger(t.tema, 'Tema', t.tema);
      });
      var e26 = d.qr.eleitos_2026;
      if (e26) {
        function addEleito(nome, partido, cargo, sit, url) {
          add('Eleitos 2026', 'Eleito em 2026', nome + (partido ? ' (' + partido + ')' : '') + ' — ' + cargo + ' eleito(a) em 2026',
            (sit ? 'Situação: ' + sit + '. ' : '') + 'Resultado oficial do TSE repassado pelo Quem Resolve?.',
            url || e26.url, 'aleto', [nome, partido || '', cargo, 'eleito 2026 eleicao governador senador deputado', sit || ''], '', 1.08);
          suger(nome, 'Eleito(a) em 2026', nome);
        }
        if (e26.governador) addEleito(e26.governador.nome, e26.governador.partido, 'Governador', 'eleito em 2026' + (e26.vice ? '; vice: ' + e26.vice : ''), e26.governador.contato_hoje);
        (e26.senadores || []).forEach(function (x) { addEleito(x.nome, x.partido, 'Senador', x.situacao || 'eleito em 2026', x.contato_hoje); });
        (e26.deputados_estaduais || []).forEach(function (x) { addEleito(x.nome, x.partido, 'Deputado estadual', x.situacao || 'eleito em 2026', x.contato_hoje); });
        (e26.deputados_federais || []).forEach(function (x) { addEleito(x.nome, x.partido, 'Deputado federal', x.situacao || 'eleito em 2026', x.contato_hoje); });
      }
      (d.qr.entenda || []).forEach(function (x) {
        add('Guia', 'Guia — Quem Resolve?', x.titulo, x.descricao || '', x.url, '', ['entenda guia como funciona direitos ' + (x.titulo || '')], '', 1);
      });
    }
    // pessoas dos portais oficiais (para sugestões)
    (d.cam.vereadores || []).forEach(function (v) { suger(v.nome, 'Vereador(a)', v.nome); });
    (d.al.deputados || []).forEach(function (v) { suger(v.nome, 'Deputado(a) estadual', v.nome); });
    (d.td.por_orgao || []).slice(0, 12).forEach(function (x) { suger(x.orgao, 'Órgão do Estado', x.orgao); });
    (d.pd.por_orgao || []).slice(0, 12).forEach(function (x) { suger(x.orgao, 'Órgão de Palmas', x.orgao); });
    (d.td.top_favorecidos || []).slice(0, 8).forEach(function (x) { if (!/folha de pagamento/i.test(x.nome)) suger(x.nome, 'Favorecido do Estado', x.nome); });
    (d.pd.top_fornecedores || []).slice(0, 8).forEach(function (x) { suger(x.nome, 'Fornecedor de Palmas', x.nome); });
    // seções do site
    var SECOES = [
      ['inicio', 'Início — busca e visão geral', 'Busca em todos os dados, divisão das proposições por grupo, visão geral e números do dia.', 'inicio busca começo visão geral números resumo'],
      ['camara', 'Câmara de Palmas — vereadores e proposições', 'Proposições de 2025–2026, vereadores, comissões, contatos, redes e temas; SAPL 2022–2024.', 'camara de palmas vereadores proposições comissões contatos'],
      ['aleto', 'Assembleia do TO — deputados e proposições', 'Deputados estaduais, proposições, comissões, contatos, redes, deputados federais do TO e eleitos de 2026.', 'assembleia aleto deputados estaduais federais eleitos'],
      ['emendas-to', 'Emendas para o Tocantins', 'Emendas parlamentares federais destinadas ao TO, por autor, área, tipo e valores.', 'emendas tocantins federais'],
      ['emendas-palmas', 'Emendas para Palmas', 'Emendas recebidas pela Prefeitura de Palmas.', 'emendas palmas prefeitura'],
      ['estado', 'Governo do TO — despesas, diárias e licitações', 'Despesas de 2026 por órgão, área e fornecedor; diárias; licitações do Estado.', 'governo estado tocantins despesas diárias licitações'],
      ['palmas', 'Prefeitura de Palmas — despesas, diárias, licitações, contratos e sanções', 'Despesas, diárias, licitações, contratos, sanções administrativas e folha de pagamento da Prefeitura de Palmas.', 'prefeitura palmas despesas diárias licitações contratos sanções folha'],
      ['tce', 'TCE-TO — contratos, licitações, diárias e servidores do Tribunal de Contas', 'Contratos, licitações, diárias e quadro de servidores do Tribunal de Contas do Estado do Tocantins.', 'tce tribunal de contas contratos licitações diárias servidores'],
      ['promessas', 'Promessas e fórum', 'O que cada vereador e deputado propôs e a situação oficial; fórum de recados.', 'promessas fórum recados propostas'],
      ['salarios', 'Salários e verbas', 'Subsídios de governador, vice, deputados, prefeito, vice e vereadores; folha real da Câmara; verba de gabinete.', 'salários verbas subsídios folha gabinete'],
      ['fontes', 'Fontes e método', 'Fontes, limites, regra da coleta e canal de correção.', 'fontes método limites correção erro']
    ];
    SECOES.forEach(function (s) {
      add('Seções do site', 'Seção do site', s[1], s[2], '', s[0], [s[3], 'aba página seção abrir'], '', 0.85);
    });
    // sugestões prontas
    [['salário governador', 'Sugestão'], ['salário vereador', 'Sugestão'], ['emendas para Palmas', 'Sugestão'],
     ['emendas federais para o TO', 'Sugestão'], ['diárias do Estado', 'Sugestão'], ['maiores despesas do Estado', 'Sugestão'],
     ['licitações do Estado', 'Sugestão'], ['proposições da Câmara', 'Sugestão'], ['comissões dos vereadores', 'Sugestão'],
     ['eleitos em 2026', 'Sugestão'], ['folha da Câmara', 'Sugestão'], ['quem são os deputados federais do TO', 'Sugestão'],
     ['contratos do TCE-TO', 'Sugestão'], ['licitações do TCE-TO', 'Sugestão'], ['diárias do TCE-TO', 'Sugestão'],
     ['servidores do TCE-TO', 'Sugestão'], ['contratos da Prefeitura de Palmas', 'Sugestão'],
     ['sanções administrativas de Palmas', 'Sugestão'], ['folha da Prefeitura de Palmas', 'Sugestão']
    ].forEach(function (p) { suger(p[0], p[1], p[0]); });

    itens.forEach(docBase);
    var vocabArr = Object.keys(vocab).map(function (k) { return { f: k, c: vocab[k] }; });
    vocabArr.sort(function (a, b) { return b.c - a.c; });
    return {
      itens: itens, cats: cats, catOrdem: CATS.filter(function (c) { return cats[c]; }),
      sug: sug, vocab: vocabArr.slice(0, 5000), parls: parls, d: d, guias: (d.qr && d.qr.entenda) || []
    };
  }
  function carregarIndice() {
    if (BUSCA.p) return BUSCA.p;
    BUSCA.p = Promise.all([carregarResumo(), carregarExtras()]).then(function (r) {
      var d = r[0], ex = r[1] || {};
      d.tce = ex.tce; d.pcon = ex.pcon; d.psanc = ex.psanc; d.pfolha = ex.pfolha;
      BUSCA.idx = construirIndice(d);
      return BUSCA.idx;
    });
    return BUSCA.p;
  }
  function buscarNoIndice(ix, q) {
    var tks = termosBusca(q);
    if (!tks.length) return { q: q, tks: [], termos: [], stems: [], total: 0, hits: [] };
    var termos = expandir(tks);
    var stems = termos.filter(function (t) { return t.o; }).map(function (t) { return t.s; });
    var frase = fold(q).replace(/[^a-z0-9]+/g, ' ').trim();
    var nOrig = 0, j;
    for (j = 0; j < termos.length; j++) { if (termos[j].o) nOrig++; }
    if (nOrig < 2) frase = '';
    var todos = [], i, rr;
    for (i = 0; i < ix.itens.length; i++) {
      rr = pontuar(ix.itens[i], termos, frase);
      if (rr) todos.push({ e: ix.itens[i], sc: rr.sc, ok: rr.ok });
    }
    var origAll = 0;
    for (i = 0; i < termos.length; i++) { if (termos[i].o) origAll++; }
    var need = origAll <= 2 ? origAll : origAll - 1;
    if (need < 1) need = 1;
    var hits = [];
    while (need >= 1) {
      hits = todos.filter(function (h) { return h.ok >= need; });
      if (hits.length) break;
      need--;
    }
    if (!hits.length) hits = todos;
    hits.sort(function (a, b) {
      if (b.sc !== a.sc) return b.sc - a.sc;
      return (b.e.dt || '') > (a.e.dt || '') ? 1 : (b.e.dt || '') < (a.e.dt || '') ? -1 : 0;
    });
    return { q: q, tks: tks, termos: termos, stems: stems, total: hits.length, hits: hits };
  }

  // --------------------------------------------------- exibição dos resultados
  function realcar(txt, stems) {
    txt = String(txt == null ? '' : txt);
    if (!stems || !stems.length) return esc(txt);
    var f = fold(txt), re = /[a-z0-9]+/g, m, last = 0, out = '';
    while ((m = re.exec(f))) {
      var w = stem(m[0]);
      var hit = stems.some(function (s) { return w === s || (s.length >= 4 && w.indexOf(s) === 0); });
      if (hit) {
        out += esc(txt.slice(last, m.index)) + '<mark>' + esc(txt.slice(m.index, m.index + m[0].length)) + '</mark>';
        last = m.index + m[0].length;
      }
    }
    return out + esc(txt.slice(last));
  }
  function trechoDe(e, r) {
    var x = e.x || '';
    if (!x) return '';
    var f = fold(x), pos = -1;
    r.tks.forEach(function (t) {
      if (t.length < 3) return;
      var re = new RegExp('(^|[^a-z0-9])' + t.replace(/[^a-z0-9]/g, '') + '[a-z0-9]*', 'g');
      var m = re.exec(f);
      if (m) {
        var p = m.index + m[1].length;
        if (pos < 0 || p < pos) pos = p;
      }
    });
    var ini = 0, fim = x.length;
    if (pos >= 0) {
      ini = Math.max(0, pos - 80);
      if (ini > 0) { var sp = f.indexOf(' ', ini); if (sp >= 0 && sp < pos) ini = sp + 1; }
      fim = Math.min(x.length, pos + 200);
      if (fim < x.length) { var sp2 = f.lastIndexOf(' ', fim); if (sp2 > pos) fim = sp2; }
    } else {
      fim = Math.min(x.length, 240);
      if (fim < x.length) { var sp3 = f.lastIndexOf(' ', fim); if (sp3 > 0) fim = sp3; }
    }
    var pedaco = x.slice(ini, fim);
    return (ini > 0 ? '… ' : '') + realcar(pedaco, r.stems) + (fim < x.length ? ' …' : '');
  }
  function htmlHit(e, r) {
    var links = [];
    if (e.u) links.push('<a href="' + esc(e.u) + '" target="_blank" rel="noopener">abrir na fonte oficial</a>');
    if (e.r) links.push('<a href="#' + esc(e.r) + '">ver na aba ' + esc(nomeRota(e.r)) + '</a>');
    return '<li class="hit"><div class="hit-top"><span class="badge ' + (CAT_COR[e.c] || 'k-o') + '">' + esc(e.k) + '</span></div>' +
      '<div class="hit-t">' + realcar(e.t, r.stems) + '</div>' +
      (e.x ? '<div class="hit-x">' + trechoDe(e, r) + '</div>' : '') +
      (links.length ? '<div class="hit-links">' + links.join(' · ') + '</div>' : '') + '</li>';
  }

  // --------------------------------------------------- respostas rápidas e recomendações
  function linha(rot, valor, det) {
    return '<div class="resp-l"><span class="rl">' + esc(rot) + '</span><div class="rv"><b>' + valor + '</b>' +
      (det ? '<span class="rd">' + det + '</span>' : '') + '</div></div>';
  }
  function cardResposta(titulo, linhas, fonteHtml) {
    return '<div class="resp"><h3>' + titulo + '</h3><div class="resp-linhas">' + linhas.join('') + '</div>' +
      (fonteHtml ? '<p class="fonte">' + fonteHtml + '</p>' : '') + '</div>';
  }
  function gruposTxt(grupos) {
    return (grupos || []).filter(function (g) { return g.qtd; }).map(function (g) {
      return esc(String(g.grupo).split(' (')[0]) + ': ' + n(g.qtd);
    }).join(' · ');
  }
  function acharPessoa(ix, q) {
    var toks = termosBusca(q), fq = ' ' + fold(q).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
    if (!toks.length || !ix.parls.length) return null;
    var cargoToks = { deputado: 1, deputada: 1, vereador: 1, vereadora: 1, professor: 1, professora: 1, dr: 1, dra: 1, pastor: 1, pastora: 1, senador: 1, senadora: 1 };
    var uteis = toks.filter(function (t) { return !cargoToks[t]; });
    var melhor = null, msc = 0;
    ix.parls.forEach(function (x) {
      var nt = limpaNome(x.nome).split(' ').filter(function (t) { return t.length > 1 && !STOP2[t] && !cargoToks[t]; });
      if (!nt.length) return;
      if (nt.length === 1 && (nt[0] === 'folha' || nt[0].length < 4)) return;
      var hits = nt.filter(function (t) {
        return toks.indexOf(t) >= 0 || toks.some(function (u) { return u.length >= 4 && (t.indexOf(u) === 0 || u.indexOf(t) === 0); });
      });
      if (!hits.length) return;
      if (!(hits.length === nt.length || hits.length >= 2 || uteis.length <= 2)) return;
      var sc = hits.length / nt.length + (fq.indexOf(' ' + nt.join(' ') + ' ') >= 0 ? 1.2 : 0) + (hits.length === nt.length ? 1 : 0) + hits.length * 0.1;
      if (sc > msc) { msc = sc; melhor = x; }
    });
    return melhor;
  }
  function cardPessoa(p, d) {
    var linhas = [], cont = [];
    var pc = limpaNome(p.nome);
    var total = null, grupos = null, email = '', link = '';
    if (p.rota === 'camara') {
      var v = (d.cam.vereadores || []).filter(function (x) { return limpaNome(x.nome) === pc; })[0];
      if (v) { total = v.total; grupos = v.por_grupo; email = v.email || ''; link = v.link || ''; }
    } else if (p.cargo === 'Deputado(a) estadual do TO') {
      var dep = (d.al.deputados || []).filter(function (x) { return limpaNome(x.nome) === pc; })[0];
      if (dep) { total = dep.total; grupos = dep.por_grupo; email = dep.email || ''; link = dep.link || ''; }
    }
    linhas.push(linha('Quem é', esc(p.nome) + (p.partido ? ' <span class="pill">' + esc(p.partido) + '</span>' : ''), esc(p.cargo) + ' · ' + esc(p.casa)));
    if (total != null) linhas.push(linha('Proposições 2025–2026', n(total), gruposTxt(Object.keys(grupos || {}).map(function (g) { return { grupo: g, qtd: grupos[g] }; }))));
    linhas.push(linha('Comissões', esc((p.p.comissoes || []).join('; ') || 'não informadas'),
      p.p.cargo_comissao ? 'Cargo: ' + esc(p.p.cargo_comissao) : ''));
    (p.p.emails || []).forEach(function (e) { cont.push('<a href="mailto:' + esc(e) + '">' + esc(e) + '</a>'); });
    (p.p.telefones || []).forEach(function (t) { cont.push(esc(t)); });
    if (p.p.whatsapp) cont.push('<a href="' + esc(p.p.whatsapp) + '" target="_blank" rel="noopener">WhatsApp</a>');
    (p.p.redes || []).forEach(function (r) { cont.push('<a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(r.tipo) + ' ' + esc(r.usuario) + '</a>'); });
    if (email && fold(cont.join(' ')).indexOf(fold(email)) < 0) cont.push('<a href="mailto:' + esc(email) + '">' + esc(email) + '</a>');
    linhas.push(linha('Contato', cont.join(' · ') || 'não informado', ''));
    var fontes = [];
    var perfil = p.p.perfil_oficial || link;
    if (perfil) fontes.push('<a href="' + esc(perfil) + '" target="_blank" rel="noopener">perfil oficial</a>');
    fontes.push('<a href="#' + p.rota + '">ver na aba ' + esc(nomeRota(p.rota)) + '</a>');
    fontes.push('Fonte: Quem Resolve? e portal oficial da casa.');
    return cardResposta(esc(p.nome) + ' — ' + esc(p.cargo), linhas, fontes.join(' · '));
  }
  function montarRespostas(ix, r, d, qq) {
    if (!r || !r.tks || !r.tks.length) return { html: '', pessoa: null };
    var fq = fold(qq || r.q);
    var cards = [], pessoa = acharPessoa(ix, qq || r.q);
    function addCard(html) { if (html && cards.length < 3) cards.push(html); }
    function rotaLink(rota, txt) { return '<a href="#' + rota + '">' + (txt || 'ver na aba ' + nomeRota(rota)) + '</a>'; }
    var pq = /palmas|prefeitura|municipal/.test(fq);
    var tq = /\bto\b|tocantins|estado|estadual|governo|federal/.test(fq);

    if (pessoa) addCard(cardPessoa(pessoa, d));

    // tema -> quem cuida nas comissões
    if (d.qr && !pessoa) {
      var temas = [];
      [['Câmara de Palmas', 'camara', d.qr.vereadores_palmas], ['Assembleia do TO', 'aleto', d.qr.deputados_estaduais], ['Câmara dos Deputados', 'aleto', d.qr.deputados_federais]].forEach(function (par) {
        var sec = par[2] || {};
        (sec.temas || []).forEach(function (t) {
          var palavras = fold(t.tema).split(/[^a-z0-9]+/).filter(function (w) { return w.length >= 4 && !STOP2[w]; });
          var bate = palavras.some(function (w) { return r.tks.some(function (q) { return q === w || (q.length >= 4 && (w.indexOf(q) === 0 || q.indexOf(w) === 0)); }); });
          if (bate) temas.push({ casa: par[0], t: t });
        });
      });
      if (temas.length) {
        var tl = temas.map(function (x) {
          return linha(x.casa + ' — ' + x.t.tema, esc((x.t.comissoes || []).join('; ') || 'comissão não informada'),
            'Quem preside hoje: ' + esc(x.t.presidente || 'não informado') + (x.t.disputado ? ' · tema disputado' : ''));
        });
        addCard(cardResposta('Quem cuida desse tema nas comissões', tl,
          'Fonte: Quem Resolve?, a partir dos portais oficiais. Fazer parte da comissão quer dizer decidir sobre o assunto; não significa apoiar a sua causa.'));
      }
    }

    // salário e verba
    if (/(salario|subsidio|remuneracao|ganha|ganham|ganhou|recebe|recebem|soldo|quanto custa|verba)/.test(fq) && !pessoa) {
      var querVice = /vice/.test(fq);
      var cs = (d.sal.cargos || []).filter(function (c) {
        var nc = fold(c.cargo);
        if (fold(c.nome).length > 5 && fq.indexOf(fold(c.nome)) >= 0) return true;
        if (/governador/.test(nc)) return /governador/.test(fq) && /vice/.test(nc) === querVice;
        if (/prefeito/.test(nc)) return /prefeito/.test(fq) && /vice/.test(nc) === querVice;
        if (/vereador/.test(nc)) return /vereador/.test(fq);
        if (/deputad/.test(nc)) return /deputad/.test(fq) && /federal/.test(nc) === /federal/.test(fq);
        return false;
      });
      if (cs.length) {
        var ls = cs.map(function (c) {
          return linha('Subsídio mensal', c.subsidio != null ? brl(c.subsidio) + ' por mês' : 'não localizado',
            esc(c.cargo) + ' — ' + esc(c.nome) + (c.partido ? ' (' + esc(c.partido) + ')' : '') + '. ' + esc(c.base || ''));
        });
        addCard(cardResposta('Salário e verba (valores fixados em lei ou decreto)', ls,
          'Fonte: <a href="' + esc(cs[0].fonte) + '" target="_blank" rel="noopener">norma oficial</a> · ' + rotaLink('salarios', 'ver todos os salários e a folha da Câmara')));
      }
    }
    // folha da Câmara
    if (d.folha && d.folha.totais && /(folha|quanto custa|equipe|assessoria|servidor|gabinete)/.test(fq) && /(camara|vereador|palmas|gabinete|servidor|folha)/.test(fq) && !/prefeitura/.test(fq)) {
      var ft = d.folha.totais;
      addCard(cardResposta('Folha de pagamento da Câmara de Palmas — ' + esc((d.folha.periodo || {}).rotulo || ''),
        [linha('Vereador (subsídio base)', brl(ft.vereador_base), 'valor do cargo VEREADOR na folha da Câmara.'),
         linha('Folha normal (bruto)', brl(ft.folha_normal_bruto), n(ft.pessoas) + ' pessoas; líquido ' + brl(ft.folha_normal_liquido) + '.'),
         linha('Equipe dos gabinetes (bruto)', brl(ft.gabinetes_bruto), n(ft.gabinetes_pessoas) + ' pessoas em ' + n(ft.gabinetes) + ' gabinetes.'),
         linha('Vereadores na folha', n(ft.vereadores), 'bruto ' + brl(ft.vereador_bruto) + '; líquido ' + brl(ft.vereador_liquido) + '.')],
        'Fonte: <a href="' + esc(d.folha.fonte) + '" target="_blank" rel="noopener">portal da Câmara de Palmas</a> · ' + rotaLink('salarios', 'ver a folha completa')));
    }
    // emendas
    if (/emenda/.test(fq)) {
      function cardEmendasPalmas() {
        var t = d.pe.totais;
        return cardResposta('Emendas para Palmas',
          [linha('Emendas cadastradas', n(t.qtd), 'previsto ' + brl(t.previsto) + '; recebido ' + brl(t.realizado) + '.'),
           linha('Em ' + esc(t.ano_atual), n(t.qtd_ano_atual) + ' emendas', 'previsto ' + brl(t.previsto_ano_atual) + '; recebido ' + brl(t.realizado_ano_atual) + '.')],
          'Previsto não é valor pago: recebido é o que a Prefeitura registrou como realizado. Fonte: Portal da Transparência da Prefeitura de Palmas · ' + rotaLink('emendas-palmas', 'ver as emendas para Palmas'));
      }
      function cardEmendasTO() {
        var t = d.te.totais;
        return cardResposta('Emendas federais para o Tocantins',
          [linha('Empenhado (todos os anos)', brl(t.empenhado), n(t.qtd) + ' emendas; liquidado ' + brl(t.liquidado) + '.'),
           linha('Pago (todos os anos)', brl(t.pago), 'pago é o que já saiu.'),
           linha('Em ' + esc(t.ano_atual), n(t.qtd_ano_atual) + ' emendas', 'empenhado ' + brl(t.empenhado_ano_atual) + '.')],
          'Fonte: <a href="https://portaldatransparencia.gov.br/emendas" target="_blank" rel="noopener">Portal da Transparência Federal</a> (via Contas à Vista TO) · ' + rotaLink('emendas-to', 'ver as emendas para o TO'));
      }
      if (pq && !tq) addCard(cardEmendasPalmas());
      else if (tq && !pq) addCard(cardEmendasTO());
      else { addCard(cardEmendasPalmas()); addCard(cardEmendasTO()); }
    }
    // despesas
    if (/(despesa|gastos?|gastou|empenhado|pagou|movimento)/.test(fq) && !/diaria/.test(fq)) {
      function cardDespTO() {
        var t = d.td.totais;
        return cardResposta('Despesas do Governo do Tocantins em 2026',
          [linha('Empenhado', brl(t.empenhado), 'valor reservado.'),
           linha('Liquidado', brl(t.liquidado), 'serviço ou bem entregue.'),
           linha('Pago', brl(t.pago), 'dinheiro que saiu.'),
           linha('Lançamentos', n(t.qtd), 'de ' + dataBR(t.periodo[0]) + ' a ' + dataBR(t.periodo[1]) + '.')],
          'Soma feita pelo site a partir do Portal da Transparência do TO (via Contas à Vista TO) · <a href="https://transparencia.to.gov.br/" target="_blank" rel="noopener">fonte oficial</a> · ' + rotaLink('estado', 'ver despesas do Estado'));
      }
      function cardDespPalmas() {
        var t = d.pd.totais;
        return cardResposta('Despesas da Prefeitura de Palmas',
          [linha('Empenhado', brl(t.empenhado), 'valor reservado.'),
           linha('Liquidado', brl(t.liquidado), 'serviço ou bem entregue.'),
           linha('Pago', brl(t.pago), 'dinheiro que saiu.'),
           linha('Movimentos', n(t.qtd), 'de ' + dataBR(t.periodo[0]) + ' a ' + dataBR(t.periodo[1]) + '.')],
          'Soma feita pelo site a partir do Portal da Transparência da Prefeitura · <a href="https://acessoainformacao.palmas.to.gov.br/cidadao/transparencia/sgdespesas" target="_blank" rel="noopener">fonte oficial</a> · ' + rotaLink('palmas', 'ver despesas da Prefeitura'));
      }
      if (pq && !tq) addCard(cardDespPalmas());
      else if (tq && !pq) addCard(cardDespTO());
      else { addCard(cardDespTO()); addCard(cardDespPalmas()); }
    }
    // maiores fornecedores / favorecidos
    if (/(fornecedor|fornecedores|favorecido|favorecidos|quem recebe|quem mais recebeu)/.test(fq)) {
      function cardTop(titulo, arr, rota, url, nota) {
        if (!arr || !arr.length) return;
        var ls = arr.slice(0, 5).map(function (x, i) { return linha((i + 1) + 'º', esc(x.nome), brl(x.valor)); });
        addCard(cardResposta(titulo, ls, nota + ' <a href="' + esc(url) + '" target="_blank" rel="noopener">fonte oficial</a> · ' + rotaLink(rota)));
      }
      if (pq || !tq) cardTop('Maiores fornecedores da Prefeitura de Palmas', d.pd.top_fornecedores, 'palmas', 'https://acessoainformacao.palmas.to.gov.br/cidadao/transparencia/sgdespesas', 'Soma dos movimentos por fornecedor no período coletado (feita pelo site).');
      if (tq || !pq) cardTop('Maiores favorecidos do Governo do TO em 2026', d.td.top_favorecidos, 'estado', 'https://transparencia.to.gov.br/', 'Soma dos lançamentos por favorecido em 2026 (feita pelo site).');
    }
    // diárias
    if (/(diaria|viagem|deslocamento)/.test(fq)) {
      function cardDiarias(titulo, obj, rota, url) {
        var t = obj.totais;
        return cardResposta(titulo,
          [linha('Valor total', brl(t.valor), ''), linha('Quantidade', n(t.qtd) + ' diárias', '')],
          'Soma feita pelo site a partir do portal oficial · <a href="' + esc(url) + '" target="_blank" rel="noopener">fonte oficial</a> · ' + rotaLink(rota));
      }
      if (pq && !tq) addCard(cardDiarias('Diárias da Prefeitura de Palmas', d.pdia, 'palmas', 'https://acessoainformacao.palmas.to.gov.br/cidadao/transparencia/sgdiarias'));
      else if (tq && !pq) addCard(cardDiarias('Diárias do Governo do Tocantins', d.tdia, 'estado', 'https://transparencia.to.gov.br/'));
      else {
        addCard(cardDiarias('Diárias do Governo do Tocantins', d.tdia, 'estado', 'https://transparencia.to.gov.br/'));
        addCard(cardDiarias('Diárias da Prefeitura de Palmas', d.pdia, 'palmas', 'https://acessoainformacao.palmas.to.gov.br/cidadao/transparencia/sgdiarias'));
      }
    }
    // licitações
    if (/(licitacao|edital|editais|contrato|contratacao|obra|obras|pregao|concorrencia)/.test(fq)) {
      if (tq || !pq) {
        var tl = d.tl.totais;
        addCard(cardResposta('Licitações do Governo do Tocantins',
          [linha('Processos', n(tl.qtd), ''), linha('Valor estimado', brl(tl.estimado), ''), linha('Homologado', brl(tl.homologado), '')],
          'Fonte: <a href="https://pncp.gov.br/" target="_blank" rel="noopener">PNCP</a> · ' + rotaLink('estado', 'ver licitações do Estado')));
      }
      if (pq || !tq) {
        addCard(cardResposta('Licitações da Prefeitura de Palmas',
          [linha('Processos registrados no portal', n(d.pl.totais.qtd), 'o site exibe os 600 primeiros itens coletados e lista até 80 na aba.')],
          'Fonte: <a href="https://acessoainformacao.palmas.to.gov.br/cidadao/informacao/sglicitacoes" target="_blank" rel="noopener">Portal da Transparência da Prefeitura</a> · ' + rotaLink('palmas', 'ver licitações da Prefeitura')));
      }
    }
    // TCE-TO
    if (d.tce && d.tce.totais && /(tce|tribunal de contas)/.test(fq)) {
      var tt = d.tce.totais;
      addCard(cardResposta('TCE-TO — Tribunal de Contas do Estado do Tocantins',
        [linha('Contratos', n(tt.contratos_qtd), 'valor total ' + brl(tt.contratos_valor) + ' (soma como publicada).'),
         linha('Licitações', n(tt.licitacoes_qtd), 'valor estimado ' + brl(tt.licitacoes_estimado) + '.'),
         linha('Diárias', n(tt.diarias_qtd), 'valor ' + brl(tt.diarias_valor) + '.'),
         linha('Servidores ativos', n(tt.servidores_qtd), 'quadro de servidores do Tribunal.')],
        'Fonte: <a href="https://transparencia.tceto.tc.br/" target="_blank" rel="noopener">Portal da Transparência do TCE-TO</a> · ' + rotaLink('tce', 'ver TCE-TO')));
    }
    // contratos da Prefeitura e sanções administrativas
    if (d.pcon && d.pcon.totais && /(contrato|contratos|contratad|aditivo)/.test(fq) && (pq || !/tce|tribunal|estado|estadual/.test(fq))) {
      var ct = d.pcon.totais, mc = (d.pcon.top_contratos || [])[0];
      addCard(cardResposta('Contratos da Prefeitura de Palmas',
        [linha('Contratos', n(ct.qtd), 'valor total ' + brl(ct.valor) + ' (soma como publicada no portal).'),
         linha('Aditivos', n(ct.aditivos_qtd), 'valor ' + brl(ct.aditivos_valor) + '.'),
         linha('Distratos', n(ct.distratos_qtd), ''),
         linha('Maior contrato', esc(mc ? mc.contratado : 'não informado'), mc ? 'contrato ' + esc(mc.numero) + '/' + esc(mc.ano) + ' · ' + brl(mc.valor) : '')],
        'Fonte: <a href="https://acessoainformacao.palmas.to.gov.br/cidadao/informacao/sgcontratos" target="_blank" rel="noopener">Portal do Cidadão da Prefeitura</a>. A soma inclui valores muito acima do usual que estão publicados assim no portal. ' + rotaLink('palmas', 'ver contratos e sanções')));
    }
    if (d.psanc && d.psanc.totais && /(sancao|sancoes|sancionad|punid|impedimento|inidoneidade)/.test(fq)) {
      addCard(cardResposta('Sanções administrativas da Prefeitura de Palmas',
        [linha('Empresas sancionadas', n(d.psanc.totais.qtd), 'cada empresa pode ter mais de uma sanção.'),
         linha('Por tipo de sanção', (d.psanc.categorias || []).slice(0, 4).map(function (c) { return esc(c.nome) + ': ' + n(c.valor); }).join(' · '), '')],
        'Fonte: <a href="https://acessoainformacao.palmas.to.gov.br/cidadao/informacao/sancoes_administrativas" target="_blank" rel="noopener">Portal do Cidadão da Prefeitura</a> · ' + rotaLink('palmas', 'ver as sanções')));
    }
    if (d.pfolha && d.pfolha.totais && /(folha|servidor|servidores|salario|remuneracao)/.test(fq) && (pq || /prefeitura/.test(fq)) && !/camara|vereador/.test(fq)) {
      var pft = d.pfolha.totais;
      addCard(cardResposta('Folha de pagamento da Prefeitura de Palmas — ' + esc((d.pfolha.periodo || {}).rotulo || ''),
        [linha('Folha normal (bruto)', brl(pft.folha_normal_bruto), n(pft.pessoas) + ' pessoas; líquido ' + brl(pft.folha_normal_liquido) + '.')],
        'Fonte: <a href="' + esc(d.pfolha.fonte) + '" target="_blank" rel="noopener">Portal do Cidadão da Prefeitura</a> · ' + rotaLink('salarios', 'ver a folha da Prefeitura')));
    }
    // proposições
    if (/(proposicao|proposicoes|projeto|projetos|requerimento|requerimentos|indicacao|indicacoes|homenagem|homenagens|voto|votos|materia|materias|proposta|propostas|\blei\b|\bleis\b)/.test(fq)) {
      var camQ = /(camara|vereador|vereadores|vereadora|palmas)/.test(fq);
      var alQ = /(assembleia|aleto|deputad|estadual|estaduais|estado)/.test(fq);
      if (!camQ && !alQ) { camQ = true; alQ = true; }
      var lix = [];
      if (camQ) lix.push(linha('Câmara de Palmas', n(d.cam.totais.qtd), gruposTxt(d.cam.por_grupo)));
      if (alQ) lix.push(linha('Assembleia do TO', n(d.al.totais.qtd), gruposTxt(d.al.por_grupo)));
      addCard(cardResposta('Proposições em 2025–2026', lix,
        'Proposta de lei = projeto; requerimento e indicação = pedido ou cobrança; voto e moção = homenagem. ' +
        rotaLink(camQ && !alQ ? 'camara' : 'aleto', camQ && !alQ ? 'ver proposições da Câmara' : 'ver proposições da Assembleia')));
    }
    // eleitos em 2026
    var e26 = d.qr && d.qr.eleitos_2026;
    if (e26 && /(eleic|eleicoes|eleito|eleita|eleitos|eleitas|senador|senadora|senadores|votacao|\btse\b)/.test(fq)) {
      var le = [];
      if (e26.governador) le.push(linha('Governador eleito', esc(e26.governador.nome) + (e26.governador.partido ? ' (' + esc(e26.governador.partido) + ')' : ''), e26.vice ? 'Vice: ' + esc(e26.vice) : ''));
      if (e26.senadores && e26.senadores.length) le.push(linha('Senadores eleitos', e26.senadores.map(function (x) { return esc(x.nome) + (x.partido ? ' (' + esc(x.partido) + ')' : ''); }).join(', '), ''));
      le.push(linha('Deputados estaduais eleitos', String((e26.deputados_estaduais || []).length), 'posse em 2027.'));
      le.push(linha('Deputados federais eleitos', String((e26.deputados_federais || []).length), 'posse em 2027.'));
      addCard(cardResposta('Eleições de 2026 no Tocantins', le,
        'Quem foi eleito só toma posse em 2027; até lá, quem responde pelo cargo é quem está no mandato hoje. Fonte: <a href="' + esc(e26.url) + '" target="_blank" rel="noopener">Quem Resolve? / TSE</a> · ' + rotaLink('aleto', 'ver a lista completa dos eleitos')));
    }
    // contatos (sem pessoa identificada)
    if (!pessoa && /(contato|contatos|email|emails|telefone|telefones|whatsapp|instagram|redes|comissao|comissoes|preside)/.test(fq) && d.qr) {
      addCard(cardResposta('Contatos e comissões', [
        linha('Vereadores de Palmas', n((d.qr.vereadores_palmas.parlamentares || []).length) + ' contatos', 'e-mail, telefone, WhatsApp, Instagram e comissões.'),
        linha('Deputados estaduais do TO', n((d.qr.deputados_estaduais.parlamentares || []).length) + ' contatos', 'comissões, e-mail, telefone e redes.'),
        linha('Deputados federais do TO', n((d.qr.deputados_federais.parlamentares || []).length) + ' contatos', 'comissões, e-mail e telefone.')
      ], 'Fonte: Quem Resolve?, a partir dos portais oficiais. Digite o nome da pessoa para ver o contato dela. ' + rotaLink('camara', 'ver contatos dos vereadores')));
    }

    return { html: cards.join(''), pessoa: pessoa };
  }

  function relacionadas(ix, r, pessoa, qq) {
    var out = [], vistos = {};
    var fq = fold(qq || r.q);
    function push(t) {
      t = String(t || '').replace(/\s+/g, ' ').trim();
      var f = limpaNome(t);
      if (!f || vistos[f] || f === limpaNome(qq || r.q)) return;
      vistos[f] = 1;
      out.push(t);
    }
    if (pessoa) {
      push(pessoa.nome + ' projetos de lei');
      push(pessoa.nome + ' requerimentos');
      push(pessoa.nome + ' contatos');
    }
    var mapa = [
      [/emenda/, ['emendas para Palmas', 'emendas federais para o TO']],
      [/diaria|viagem/, ['diárias do Estado', 'diárias da Prefeitura']],
      [/fornecedor|favorecido|quem recebe/, ['fornecedores da Prefeitura', 'favorecidos do Estado']],
      [/despesa|gasto|empenhado|pagou/, ['despesas do Estado', 'despesas da Prefeitura']],
      [/licitacao|edital|contrato|obra|pregao/, ['licitações do Estado', 'licitações da Prefeitura', 'licitações de saúde']],
      [/tce|tribunal de contas/, ['contratos do TCE-TO', 'licitações do TCE-TO', 'diárias do TCE-TO', 'servidores do TCE-TO']],
      [/contrato/, ['contratos do TCE-TO', 'contratos da Prefeitura', 'licitações do Estado']],
      [/sancao|sancionad|punid|impedimento/, ['sanções administrativas de Palmas', 'contratos da Prefeitura']],
      [/vereador|camara/, ['vereadores de Palmas', 'proposições da Câmara', 'comissões dos vereadores', 'salário vereador']],
      [/deputad|aleto|assembleia/, ['deputados estaduais', 'proposições da Assembleia', 'deputados federais do TO', 'salário deputado estadual']],
      [/salario|subsidio|ganha|folha|verba|remuneracao/, ['salário governador', 'salário prefeito', 'folha da Câmara', 'salário deputado estadual']],
      [/eleic|eleito|senador/, ['eleitos em 2026', 'deputados federais do TO', 'deputados estaduais']],
      [/contato|email|telefone|comissao|whatsapp|instagram|preside/, ['comissões dos vereadores', 'contatos dos deputados estaduais']],
      [/saude|educacao|seguranca|asfalto|buraco|transporte|rodovia|ambiente|lixo|iluminacao|agua|esgoto|lgbtqia/, ['comissões dos vereadores', 'emendas para Palmas', 'proposições da Câmara']]
    ];
    mapa.forEach(function (par) { if (par[0].test(fq)) par[1].forEach(push); });
    if (r.hits && r.hits.length) {
      // completa com um tema de destaque do topo, se for de outra categoria
      var top = r.hits[0].e;
      if (top.c === 'Assembleia do TO' && Math.random() < 2) push('proposições da Assembleia');
    }
    ['salário governador', 'emendas para Palmas', 'diárias do Estado', 'maiores despesas do Estado', 'proposições da Câmara', 'eleitos em 2026', 'salário vereador', 'folha da Câmara', 'comissões dos vereadores', 'licitações do Estado', 'contratos do TCE-TO', 'contratos da Prefeitura'].forEach(function (t) {
      if (out.length < 6) push(t);
    });
    return out.slice(0, 6);
  }

  function htmlRelacionadas(lista, titulo) {
    if (!lista || !lista.length) return '';
    return '<div class="relacionadas"><h3>' + esc(titulo || 'Pesquisas relacionadas') + '</h3><ul class="chips rel-chips">' +
      lista.map(function (t) { return '<li><button type="button" class="chip" data-busca-q="' + esc(t) + '">' + esc(t) + '</button></li>'; }).join('') +
      '</ul></div>';
  }
  function recBloco(titulo, itens) {
    return '<div class="rec-bloco"><h3>' + esc(titulo) + '</h3><ul class="chips rec-chips">' +
      itens.map(function (t) { return '<li><button type="button" class="chip" data-busca-q="' + esc(t) + '">' + esc(t) + '</button></li>'; }).join('') +
      '</ul></div>';
  }
  function htmlRecs(ix) {
    var h = '<p class="rec-intro">Digite um nome, um órgão, uma empresa ou um assunto. A busca procura em <strong>' + n(ix.itens.length) +
      ' registros</strong>: proposições, emendas, despesas, diárias, licitações, contratos, sanções, salários, folha, TCE-TO, contatos, comissões e eleitos. Use as setas do teclado para escolher uma sugestão.</p>';
    h += recBloco('Pessoas', ['Rubens Uchôa', 'Karina Café', 'Marilon Barbosa', 'Professora Janad Valcari', 'Amélio Cayres', 'Alexandre Guimarães']);
    h += recBloco('Dinheiro público', ['emendas para Palmas', 'emendas federais para o TO', 'despesas do Estado', 'despesas da Prefeitura', 'diárias do Estado', 'licitações do Estado', 'folha da Câmara']);
    h += recBloco('TCE-TO, contratos e sanções', ['contratos do TCE-TO', 'licitações do TCE-TO', 'diárias do TCE-TO', 'servidores do TCE-TO', 'contratos da Prefeitura', 'sanções administrativas de Palmas', 'folha da Prefeitura de Palmas']);
    h += recBloco('Trabalho na Câmara e na Assembleia', ['proposições da Câmara', 'proposições da Assembleia', 'projetos de lei', 'requerimentos', 'homenagens', 'comissões dos vereadores']);
    h += recBloco('Quem manda e quanto custa', ['salário governador', 'salário prefeito', 'salário vereador', 'salário deputado estadual', 'eleitos em 2026', 'deputados federais do TO']);
    h += recBloco('Temas e serviços públicos', ['saúde', 'educação', 'segurança', 'buraco / asfalto', 'iluminação', 'transporte / rodovias']);
    if (ix.guias && ix.guias.length) {
      h += '<div class="rec-bloco"><h3>Para entender melhor (Quem Resolve?)</h3><ul class="rec-guias">' +
        ix.guias.map(function (g) {
          return '<li><a href="' + esc(g.url) + '" target="_blank" rel="noopener">' + esc(g.titulo) + '</a>' + (g.descricao ? '<span>' + esc(g.descricao) + '</span>' : '') + '</li>';
        }).join('') + '</ul></div>';
    }
    return h;
  }

  function htmlBuscador(prefixo, placeholder) {
    return '<div class="buscador">' +
      '<label class="search" for="' + prefixo + '-q"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
      '<input id="' + prefixo + '-q" type="search" role="combobox" aria-expanded="false" aria-controls="' + prefixo + '-sug" aria-autocomplete="list" placeholder="' + esc(placeholder || 'Digite o nome, o órgão ou o assunto') + '" autocomplete="off" spellcheck="false" aria-label="Buscar nos dados"></label>' +
      '<ul class="sug" id="' + prefixo + '-sug" role="listbox" hidden></ul>' +
      '<div class="buscador-recs" id="' + prefixo + '-recs"><p class="sem">Carregando sugestões…</p></div>' +
      '<div class="buscador-res" id="' + prefixo + '-res" aria-live="polite"></div>' +
      '</div>';
  }

  function criarBuscador(prefixo) {
    var inp = el(prefixo + '-q'), sug = el(prefixo + '-sug'), recs = el(prefixo + '-recs'), res = el(prefixo + '-res');
    if (!inp || !res) return;
    var est = { q: '', cat: 'tudo', ord: 'rel', lim: 12, r: null, cards: '', pessoa: null, corrigidoDe: null, relacionadas: [] };
    var abertoSug = false, sugItens = [], sugAtivo = -1, tmr = null, seq = 0;

    function fecharSug() {
      abertoSug = false; sugAtivo = -1; inp.setAttribute('aria-expanded', 'false');
      if (sug) { sug.hidden = true; sug.innerHTML = ''; }
    }
    function marcarSug() {
      if (!sug) return;
      Array.prototype.forEach.call(sug.children, function (li, i) {
        var on = i === sugAtivo;
        li.classList.toggle('ativo', on);
        li.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    function mostrarSug() {
      if (!sug || !BUSCA.idx) return;
      var q = (inp.value || '').trim();
      if (q.length < 2) { fecharSug(); return; }
      var fq = limpaNome(q);
      if (!fq) { fecharSug(); return; }
      var out = [], vistos = {};
      BUSCA.idx.sug.forEach(function (s) {
        if (out.length >= 14) return;
        var pos = s.f.indexOf(fq);
        if (pos !== 0 && s.f.indexOf(' ' + fq) < 0) return;
        if (vistos[s.f]) return;
        vistos[s.f] = 1;
        out.push({ s: s, pos: pos });
      });
      out.sort(function (a, b) { return (a.pos === 0 ? 0 : 1) - (b.pos === 0 ? 0 : 1) || a.s.f.length - b.s.f.length; });
      out = out.slice(0, 7);
      if (!out.length) { fecharSug(); return; }
      sugItens = out; sugAtivo = -1; abertoSug = true;
      sug.innerHTML = out.map(function (o, i) {
        return '<li role="option" id="' + prefixo + '-sug-' + i + '" data-i="' + i + '" class="sug-item" aria-selected="false">' +
          '<span class="sug-t">' + esc(o.s.l) + '</span><span class="sug-l">' + esc(o.s.t) + '</span></li>';
      }).join('');
      sug.hidden = false;
      inp.setAttribute('aria-expanded', 'true');
      marcarSug();
    }
    function escolherSug(i) {
      if (!sugItens[i]) return;
      inp.value = sugItens[i].s.q;
      fecharSug();
      executar();
    }
    function ligarCliques(raiz) {
      if (!raiz) return;
      raiz.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-busca-q]');
        if (b) { ev.preventDefault(); inp.value = b.getAttribute('data-busca-q'); fecharSug(); executar(); return; }
        var mc = ev.target.closest('[data-cat]');
        if (mc) { ev.preventDefault(); est.cat = mc.getAttribute('data-cat'); est.lim = 12; render(); return; }
        var mm = ev.target.closest('[data-mais]');
        if (mm) { ev.preventDefault(); est.lim += 12; render(); return; }
        var dd = ev.target.closest('[data-dizer]');
        if (dd) { ev.preventDefault(); inp.value = dd.getAttribute('data-dizer'); executar(); return; }
      });
    }
    ligarCliques(res); ligarCliques(recs);
    res.addEventListener('change', function (ev) {
      if (ev.target && ev.target.id === prefixo + '-ord') { est.ord = ev.target.value; est.lim = 12; render(); }
    });
    inp.addEventListener('input', function () {
      var val = (inp.value || '').trim();
      if (val !== est.q) {
        seq++;
        est.q = ''; est.r = null; est.cards = ''; est.pessoa = null; est.corrigidoDe = null; est.relacionadas = [];
        res.innerHTML = '';
        if (recs) recs.hidden = false;
      }
      if (!BUSCA.idx) carregarIndice().then(function () { mostrarSug(); });
      else mostrarSug();
    });
    inp.addEventListener('keydown', function (ev) {
      if (!abertoSug) {
        if (ev.key === 'Enter') { ev.preventDefault(); fecharSug(); executar(); }
        else if (ev.key === 'Escape') { ev.preventDefault(); }
        return;
      }
      if (ev.key === 'ArrowDown') { ev.preventDefault(); sugAtivo = Math.min(sugItens.length - 1, sugAtivo + 1); marcarSug(); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); sugAtivo = Math.max(0, sugAtivo - 1); marcarSug(); }
      else if (ev.key === 'Escape') { ev.preventDefault(); fecharSug(); }
      else if (ev.key === 'Enter') { ev.preventDefault(); if (sugAtivo >= 0) escolherSug(sugAtivo); else { fecharSug(); executar(); } }
    });
    inp.addEventListener('blur', function () { setTimeout(fecharSug, 160); });
    if (sug) sug.addEventListener('mousedown', function (ev) { var li = ev.target.closest('li[data-i]'); if (li) { ev.preventDefault(); escolherSug(Number(li.getAttribute('data-i'))); } });

    function executar() {
      var q = (inp.value || '').trim();
      fecharSug();
      if (!q) {
        est.q = ''; est.r = null; res.innerHTML = '';
        if (recs) recs.hidden = false;
        return;
      }
      if (recs) recs.hidden = true;
      res.innerHTML = '<p class="sem">Procurando nos dados…</p>';
      var meu = ++seq;
      carregarIndice().then(function (ix) {
        if (meu !== seq) return;
        est.q = q; est.cat = 'tudo'; est.ord = 'rel'; est.lim = 12; est.corrigidoDe = null;
        var r = buscarNoIndice(ix, q), qq = q;
        if (!r.total) {
          var corr = corrigir(ix, q);
          if (corr) {
            var r2 = buscarNoIndice(ix, corr);
            if (r2.total) { est.corrigidoDe = q; r = r2; qq = corr; }
          }
        }
        est.r = r;
        var cards = montarRespostas(ix, r, ix.d, qq);
        est.cards = cards.html; est.pessoa = cards.pessoa;
        est.relacionadas = relacionadas(ix, r, cards.pessoa, qq);
        render();
      }).catch(function (e) {
        res.innerHTML = '<p class="sem">Não foi possível buscar: ' + esc(e.message || e) + '</p>';
      });
    }

    function render() {
      var ix = BUSCA.idx;
      if (!ix || !est.r) return;
      var r = est.r;
      if (recs) recs.hidden = true;
      var h = '';
      if (est.corrigidoDe) {
        h += '<p class="aviso-busca">Nada encontrado para “' + esc(est.corrigidoDe) + '”. Mostrando resultados para <strong>' + esc(r.q) + '</strong>.</p>';
      }
      if (!r.total) {
        h += '<div class="vazio"><p><strong>Nada encontrado para “' + esc(est.q) + '”.</strong></p>' +
          '<p class="sub">Tente uma palavra só, sem acento, ou outra escrita. Veja as sugestões abaixo.</p></div>';
        h += htmlRelacionadas(est.relacionadas, 'Tente buscar por');
        if (recs) { recs.hidden = false; if (!recs.innerHTML || recs.innerHTML.indexOf('Carregando') >= 0) recs.innerHTML = htmlRecs(ix); }
        res.innerHTML = h;
        return;
      }
      var cont = {};
      r.hits.forEach(function (x) { cont[x.e.c] = (cont[x.e.c] || 0) + 1; });
      var cats = ix.catOrdem.filter(function (c) { return cont[c]; });
      if (est.cat !== 'tudo' && !cont[est.cat]) est.cat = 'tudo';
      var arr = r.hits.filter(function (x) { return est.cat === 'tudo' || x.e.c === est.cat; });
      if (est.ord === 'data') {
        arr = arr.slice().sort(function (a, b) {
          return (b.e.dt || '') > (a.e.dt || '') ? 1 : (b.e.dt || '') < (a.e.dt || '') ? -1 : b.sc - a.sc;
        });
      }
      var totalCat = arr.length, mostrar = Math.min(est.lim, 48, totalCat);
      if (est.cards && est.cat === 'tudo' && est.ord === 'rel') h += est.cards;
      h += '<div class="bres-head"><p class="bres-conta">' + n(r.total) + ' resultado(s) para <strong>“' + esc(r.q) + '”</strong>' +
        (est.cat !== 'tudo' ? ' em ' + esc(est.cat) : '') + '.</p>';
      if (r.total > 1) {
        h += '<label class="bres-ord">Ordenar<select id="' + prefixo + '-ord" aria-label="Ordenar resultados">' +
          '<option value="rel"' + (est.ord === 'rel' ? ' selected' : '') + '>Relevância</option>' +
          '<option value="data"' + (est.ord === 'data' ? ' selected' : '') + '>Mais recentes</option></select></label>';
      }
      h += '</div>';
      h += '<div class="cats bcat" role="tablist" aria-label="Filtrar por tipo">' +
        '<button type="button" class="cat btab' + (est.cat === 'tudo' ? ' on' : '') + '" data-cat="tudo">Tudo <b>' + n(r.total) + '</b></button>' +
        cats.map(function (c) {
          return '<button type="button" class="cat btab' + (est.cat === c ? ' on' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + ' <b>' + n(cont[c]) + '</b></button>';
        }).join('') + '</div>';
      h += '<ol class="hits">' + arr.slice(0, mostrar).map(function (x) { return htmlHit(x.e, r); }).join('') + '</ol>';
      if (totalCat > mostrar) {
        if (mostrar < 48) h += '<p class="mais"><button type="button" class="btn ghost" data-mais="1">Mostrar mais resultados</button></p>';
        else h += '<p class="sem">Mostrando ' + mostrar + ' de ' + n(totalCat) + '. Use mais palavras ou um filtro para refinar.</p>';
      }
      if (est.relacionadas.length && est.cat === 'tudo') h += htmlRelacionadas(est.relacionadas, 'Pesquisas relacionadas');
      res.innerHTML = h;
    }

    carregarIndice().then(function (ix) {
      if (recs && recs.innerHTML.indexOf('Carregando') >= 0) recs.innerHTML = htmlRecs(ix);
    }).catch(function () {
      if (recs && recs.innerHTML.indexOf('Carregando') >= 0) recs.innerHTML = '';
    });
  }
  function ligarBuscador(prefixo) { criarBuscador(prefixo); }

  // --------------------------------------------------------------- páginas
  function caixaFiltro(id, placeholder, opcoes) {
    return '<div class="filtros"><input type="search" id="' + id + '-q" placeholder="' + esc(placeholder) + '" aria-label="' + esc(placeholder) + '">' +
      (opcoes && opcoes.length ? '<select id="' + id + '-f" aria-label="Filtrar"><option value="">Todos</option>' +
        opcoes.map(function (o) { return '<option>' + esc(o) + '</option>'; }).join('') + '</select>' : '') + '</div>';
  }
  function tabelaFiltravel(id, cfg) {
    var box = el(id);
    if (!box) return;
    var inp = el(id + '-q'), sel = el(id + '-f'), lim = cfg.limite || 120;
    function desenhar() {
      var tk = inp ? tokens(inp.value || '') : [], fl = sel ? sel.value : '';
      var arr = cfg.itens.filter(function (x) {
        if (fl && cfg.filtro && cfg.filtro(x) !== fl) return false;
        if (!tk.length) return true;
        var s = norm(cfg.chaves(x));
        for (var i = 0; i < tk.length; i++) { if (s.indexOf(tk[i]) < 0) return false; }
        return true;
      });
      box.innerHTML = '<table><thead><tr>' + cfg.colunas.map(function (c) {
        return c.num ? '<th class="num">' + esc(c.t) + '</th>' : '<th>' + esc(c.t) + '</th>';
      }).join('') + '</tr></thead><tbody>' +
        (arr.length ? arr.slice(0, lim).map(function (x) { return '<tr>' + cfg.linha(x) + '</tr>'; }).join('') : '<tr><td colspan="' + cfg.colunas.length + '">Nada encontrado.</td></tr>') +
        '</tbody></table>' + (arr.length > lim ? '<p class="sem">Mostrando ' + lim + ' de ' + n(arr.length) + '. Refine a busca.</p>' : '');
    }
    if (inp) inp.addEventListener('input', desenhar);
    if (sel) sel.addEventListener('change', desenhar);
    desenhar();
  }

  function paginaInicio() {
    return carregarResumo().then(function (d) {
      var te = d.te, td = d.td, pe = d.pe, pd = d.pd, tdia = d.tdia, cam = d.cam, al = d.al, sal = d.sal;
      var h = '<section aria-labelledby="h-busca"><span class="eye">Comece por aqui</span>' +
        '<h2 id="h-busca">O que você procura?</h2>' +
        '<p class="sub">Digite o nome de um vereador, deputado, órgão, empresa ou assunto (saúde, Educação, diárias, emendas). A busca lê todos os dados do site e mostra o link da fonte.</p>' +
        htmlBuscador('in', 'Ex.: Rubens Uchôa, deputada Janad, emendas para Palmas, diárias') + '</section>';

      h += '<section><span class="eye">O trabalho de quem foi eleito</span><h2>Homenagem ou trabalho?</h2>' +
        '<p class="sub">O site separa cada proposta pelo tipo oficial, com a mesma regra para todos: azul = pedido ou cobrança; laranja = veto e outros; rosa = homenagem; verde = proposta de lei; cinza = outros. Abra qualquer grupo e leia uma por uma.</p>' +
        '<h3>Câmara de Palmas — 2025–2026</h3>' + splitHtml(cam.por_grupo) +
        '<h3>Assembleia Legislativa do TO — 2025–2026</h3>' + splitHtml(al.por_grupo) +
        '<p class="fonte">Pedido de melhoria ou requerimento é só um pedido. O sistema oficial não informa se a Prefeitura ou o Governo atendeu. Somas feitas pelo site a partir das listas oficiais.</p></section>';

      h += '<section><span class="eye">Onde está o dinheiro</span><h2>Os números de hoje</h2><div class="cards">' +
        card('Emendas federais para o TO (' + esc(te.totais.ano_atual) + ')', compacto(te.totais.empenhado_ano_atual), n(te.totais.qtd_ano_atual) + ' emendas no ano', 'k-l') +
        card('Despesas do Estado em 2026', compacto(td.totais.empenhado), n(td.totais.qtd) + ' lançamentos · pago ' + compacto(td.totais.pago), 'k-b') +
        card('Emendas para Palmas (' + esc(pe.totais.ano_atual) + ')', compacto(pe.totais.previsto_ano_atual), n(pe.totais.qtd_ano_atual) + ' emendas · recebido ' + compacto(pe.totais.realizado_ano_atual), 'k-h') +
        card('Diárias do Estado', compacto(tdia.totais.valor), n(tdia.totais.qtd) + ' diárias', 'k-c') +
        card('Despesas da Prefeitura (movimentos)', compacto(pd.totais.empenhado), n(pd.totais.qtd) + ' lançamentos', 'k-b') +
        card('Proposições da Câmara (2025–2026)', n(cam.totais.qtd), 'sistema Nexlegis da Câmara', 'k-l') +
        card('Proposições da Assembleia (2025–2026)', n(al.totais.qtd), n(al.deputados.length) + ' deputados estaduais', 'k-h') +
        '</div></section>';

      h += '<section><span class="eye">Novidades no banco de dados</span><h2>TCE-TO e Portal do Cidadão de Palmas</h2>' +
        '<p class="sub">Duas fontes oficiais novas já entram na coleta conferida e na busca.</p>' +
        '<div class="cards">' +
        '<a class="card k-t" href="#tce" style="text-decoration:none;display:block"><p class="rotulo">TCE-TO</p><p class="numero" style="font-size:1.12rem">Contratos, licitações, diárias e servidores</p><p class="nota">Tribunal de Contas do Estado do Tocantins — abrir aba</p></a>' +
        '<a class="card k-p" href="#palmas" style="text-decoration:none;display:block"><p class="rotulo">Prefeitura de Palmas</p><p class="numero" style="font-size:1.12rem">Contratos e sanções administrativas</p><p class="nota">Portal do Cidadão da Prefeitura — abrir aba</p></a>' +
        '<a class="card k-l" href="#salarios" style="text-decoration:none;display:block"><p class="rotulo">Folha da Prefeitura</p><p class="numero" style="font-size:1.12rem">Salários dos servidores municipais</p><p class="nota">Portal do Cidadão — abrir aba Salários</p></a>' +
        '</div></section>';

      h += '<section><span class="eye">Quem manda e quanto custa</span><h2>Governo, Prefeitura, Assembleia e Câmara</h2>' +
        '<div class="cards">' + (sal.cargos || []).slice(0, 5).map(function (c) {
          return card(esc(c.cargo), c.subsidio != null ? brl(c.subsidio) : 'não localizado', esc(c.nome) + (c.partido ? ' · ' + esc(c.partido) : ''), 'k-o');
        }).join('') + '</div>' +
        '<p class="sub" style="margin-top:10px">Valores fixados em lei ou decreto. Verba de gabinete, cargos, limites e fontes estão na aba <a href="#salarios">Salários e verbas</a>.</p></section>';

      setTimeout(function () { ligarBuscador('in'); }, 0);
      return h;
    });
  }

  function paginaCamara() {
    return Promise.all([get('camara_proposicoes.json'), get('camara.json').catch(function () { return null; }), get('quemresolve.json').catch(function () { return null; })]).then(function (r) {
      var d = r[0], sap = r[1], qr = r[2];
      var m = d.totais;
      var h = '<section><span class="eye">Câmara Municipal de Palmas</span><h2>As proposições dos vereadores — 2025 e 2026</h2>' +
        '<p class="sub">Dados do sistema legislativo novo da Câmara (Nexlegis), atualizado pelo robô. Cada item tem o link da ficha oficial. Os anos de 2022–2024 estão no SAPL e aparecem no fim desta aba.</p>' +
        '<div class="cards">' +
        card('Proposições em 2025–2026', n(m.qtd), 'de ' + esc(dataBR(m.periodo[0])) + ' a ' + esc(dataBR(m.periodo[1])), 'k-l') +
        m.por_ano.map(function (a) { return card('Ano ' + esc(a.ano), n(a.qtd), 'proposições no ano', 'k-b'); }).join('') +
        card('Vereadores autores', n(d.por_autor.length), 'com proposição nos dois anos', 'k-h') +
        '</div>' +
        '<div class="panel"><h3>Homenagem ou trabalho?</h3>' + splitHtml(d.por_grupo) +
        '<p class="fonte">Regra do site: Projeto de Lei, PLC, PDL, PR, PEC, MP e afins = "Proposta de lei"; Voto de Congratulações, Voto de Pesar e Moção = "Homenagem"; Requerimento = "Requerimento (pedido ou cobrança)"; Indicação = "Indicação (pedido de melhoria)"; Veto = "Veto"; o resto = "Outros".</p></div>' +
        '<div class="duas">' +
        '<div class="panel"><h3>Por tipo de documento</h3>' + barras(d.por_tipo, 'tipo', 'qtd', { limite: 10, moeda: false }) + '</div>' +
        '<div class="panel"><h3>Situação informada</h3>' + barras(d.por_situacao, 'situacao', 'qtd', { limite: 10, moeda: false }) + '</div>' +
        '</div></section>';

      h += '<section><span class="eye">Um por um</span><h2>Os vereadores de Palmas</h2>' +
        '<p class="sub">Foto, partido (quando a biografia oficial cita), e-mail e número de proposições em 2025–2026. ' + esc(d.aviso_partido || '') + '</p>' +
        '<div class="tools">' +
        '<label class="field" for="pc-busca">Buscar por nome<input id="pc-busca" type="search" placeholder="Ex.: Rubens, Marilon" autocomplete="off"></label>' +
        '<label class="field" for="pc-ordem">Ordenar por<select id="pc-ordem"><option value="total">Mais proposições</option><option value="nome">Nome (A–Z)</option></select></label>' +
        '</div><p id="pc-conta" class="sem"></p><div class="grid" id="grid-cam">' +
        (d.vereadores || []).map(function (v) { return pessoaCard(v); }).join('') + '</div>' +
        fonte('Fonte oficial: sistema legislativo da Câmara (Nexlegis) — fotos, e-mail, presenças e proposições.', 'https://palmas.nexlegis.com.br/vereadores') + '</section>';

      if (qr && qr.vereadores_palmas) {
        var vq = qr.vereadores_palmas;
        h += '<section id="qr-camara"><span class="eye">Quem Resolve? — contatos, comissões e temas</span><h2>Comissões, contatos e redes dos vereadores de Palmas</h2>' +
          '<p class="sub">O portal Quem Resolve? (iniciativa cívica independente) publica os ' + n(vq.parlamentares.length) + ' vereadores em exercício com partido, comissões, e-mail, telefone, WhatsApp, Instagram e o link do perfil oficial. A página diz que os dados foram coletados do portal da Câmara em ' + esc(vq.coletado || 'data não informada') + '. Se o portal oficial mudar antes, vale o portal oficial.</p>' +
          qrTemasHtml(vq.temas, 'Câmara') +
          '<div class="panel"><h3>Os ' + n(vq.parlamentares.length) + ' vereadores, em ordem alfabética</h3>' + qrTabelaHtml(vq.parlamentares, vq.url) + '</div>' +
          fonte('Fonte: Quem Resolve? — Vereadores de Palmas (TO), a partir do portal oficial da Câmara.', vq.url) + '</section>';
      }

      h += '<section><span class="eye">O que cada um propôs</span><h2>Todas as proposições de 2025 e 2026</h2>' +
        '<div class="filtros"><input type="search" id="f-cam" placeholder="Buscar por ementa, autor, tipo ou número" aria-label="Buscar proposições">' +
        '<select id="f-ano" aria-label="Ano"><option value="">Todos os anos</option><option value="2026">2026</option><option value="2025">2025</option></select>' +
        '<select id="f-grupo" aria-label="Grupo"><option value="">Todos os grupos</option>' +
        d.por_grupo.map(function (g) { return '<option>' + esc(g.grupo) + '</option>'; }).join('') + '</select></div>' +
        '<ul class="lista-proposicoes" id="lista-cam"></ul>' +
        '<p class="fonte">Contagem e agrupamento feitos por este site. Situação e ementa são as publicadas pela Câmara. Fonte: <a href="https://palmas.nexlegis.com.br/materias" target="_blank" rel="noopener">Nexlegis – Câmara de Palmas</a>.</p></section>';

      if (sap) {
        h += '<section><span class="eye">Histórico</span><h2>SAPL: 2022–2024</h2><div class="panel">' +
          '<p class="sub">O sistema antigo (SAPL) tem proposições registradas até 2024. As mais recentes estão no Nexlegis, acima.</p>' +
          '<div class="cards">' +
          card('Vereadores cadastrados no SAPL', n(sap.sap.qtd), n(sap.sap.ativos) + ' ativos', 'k-o') +
          card('Proposições (2022–2024)', n(sap.materias.qtd), 'soma dos anos disponíveis', 'k-o') + '</div>' +
          '<div class="tabela-wrap" style="max-height:none"><table><thead><tr><th>Vereador (SAPL)</th><th>Partido</th><th>Contato público</th></tr></thead><tbody>' +
          sap.parlamentares.filter(function (p) { return p.ativo; }).map(function (p) {
            return '<tr><td>' + esc(p.nome) + '</td><td>' + esc(p.partido || '—') + '</td><td>' +
              (p.email ? '<a href="mailto:' + esc(p.email) + '">' + esc(p.email) + '</a>' : '') + '</td></tr>';
          }).join('') + '</tbody></table></div>' +
          fonte('Fonte oficial: SAPL da Câmara Municipal de Palmas.', 'https://sapl.palmas.to.leg.br/') + '</div></section>';
      }

      setTimeout(function () {
        ligarGridPessoas('grid-cam', 'pc-busca', 'pc-ordem', 'pc-conta');
        ligarLista({ lista: 'lista-cam', busca: 'f-cam', ano: 'f-ano', grupo: 'f-grupo', itens: d.itens, limite: 80, linkTexto: 'ver no Nexlegis' });
      }, 0);
      return h;
    });
  }

  function paginaAleto() {
    return Promise.all([get('aleto.json'), get('quemresolve.json').catch(function () { return null; })]).then(function (r) {
      var d = r[0], qr = r[1];
      var m = d.totais;
      var h = '<section><span class="eye">Assembleia Legislativa do TO</span><h2>Os deputados estaduais e o que eles propõem — 2025 e 2026</h2>' +
        '<p class="sub">Dados do SAPL da Assembleia (ALETO) e da página oficial de deputados. Nomes, partidos, fotos e contatos são os publicados pela própria Assembleia. A coleta é feita pelo robô.</p>' +
        '<div class="cards">' +
        card('Proposições em 2025–2026', n(m.qtd), 'de ' + esc(dataBR(m.periodo[0])) + ' a ' + esc(dataBR(m.periodo[1])), 'k-l') +
        m.por_ano.map(function (a) { return card('Ano ' + esc(a.ano), n(a.qtd), 'proposições no ano', 'k-b'); }).join('') +
        card('Deputados em exercício', n(d.deputados.length), '10ª legislatura (até dez/2026)', 'k-h') +
        '</div>' +
        '<div class="panel"><h3>Homenagem ou trabalho?</h3>' + splitHtml(d.por_grupo) +
        '<p class="fonte">Regra do site: Projeto de Lei, PEC, PDL, PR, MP e afins = "Proposta de lei"; Requerimento = "Requerimento (pedido ou cobrança)"; Votos de Aplausos = "Homenagem"; o resto = "Outros".</p></div>' +
        '<div class="duas">' +
        '<div class="panel"><h3>Por tipo de documento</h3>' + barras(d.por_tipo, 'tipo', 'qtd', { limite: 10, moeda: false }) + '</div>' +
        '<div class="panel"><h3>Verba indenizatória e gabinete</h3>' +
        '<p class="sub" style="margin-bottom:6px">A ALETO publica a verba indenizatória de cada deputado, mês a mês, mas só em PDF. O site linka a fonte e não lê o PDF.</p>' +
        '<p><a class="btn ghost" href="https://al.to.leg.br/transparencia/verbaIndenizatoria" target="_blank" rel="noopener">Ver verba indenizatória na ALETO</a></p>' +
        '<p class="fonte">Gabinete: verba de R$ 165.806,07 por mês para pagar até 65 secretários parlamentares (Ato da Mesa nº 7/2019; Manual do Parlamentar 2026). O valor não vai para o bolso do deputado.</p></div>' +
        '</div></section>';

      h += '<section><span class="eye">Um por um</span><h2>Os 24 deputados estaduais</h2>' +
        '<p class="sub">Partido, foto, contato e número de proposições em 2025–2026. Clique em "ficha oficial" para abrir o perfil na ALETO.</p>' +
        '<div class="tools">' +
        '<label class="field" for="al-busca">Buscar por nome<input id="al-busca" type="search" placeholder="Ex.: Janad, Léo Barbosa" autocomplete="off"></label>' +
        '<label class="field" for="al-ordem">Ordenar por<select id="al-ordem"><option value="padrao">Ordem da ALETO</option><option value="total">Mais proposições</option><option value="nome">Nome (A–Z)</option></select></label>' +
        '</div><p id="al-conta" class="sem"></p><div class="grid" id="grid-aleto">' +
        d.deputados.map(function (p) { return pessoaCard(p); }).join('') + '</div>' +
        fonte('Fonte oficial: ALETO — página de deputados e SAPL.', 'https://al.to.leg.br/perfil') + '</section>';

      if (qr) {
        var eq = qr.deputados_estaduais, fq = qr.deputados_federais;
        if (eq) {
          h += '<section id="qr-aleto"><span class="eye">Quem Resolve? — contatos, comissões e temas</span><h2>Comissões, contatos e redes dos deputados estaduais</h2>' +
            '<p class="sub">Dados publicados pelo portal Quem Resolve? (iniciativa cívica independente), coletados do portal oficial da Assembleia em ' + esc(eq.coletado || 'data não informada') + ': partido, comissões, e-mail, telefone, Instagram e o link do perfil oficial.</p>' +
            qrTemasHtml(eq.temas, 'Assembleia') +
            '<div class="panel"><h3>Os ' + n(eq.parlamentares.length) + ' deputados estaduais, em ordem alfabética</h3>' + qrTabelaHtml(eq.parlamentares, eq.url) + '</div>' +
            fonte('Fonte: Quem Resolve? — Deputados estaduais do Tocantins (TO).', eq.url) + '</section>';
        }
        if (fq) {
          h += '<section id="qr-federais"><span class="eye">Quem Resolve? — Câmara dos Deputados</span><h2>Os deputados federais do Tocantins</h2>' +
            '<p class="sub">Os ' + n(fq.parlamentares.length) + ' deputados federais em exercício eleitos pelo Tocantins, com partido, comissões, e-mail e telefone publicados pela Câmara dos Deputados (coleta do Quem Resolve? em ' + esc(fq.coletado || 'data não informada') + ').</p>' +
            qrTemasHtml(fq.temas, 'Câmara dos Deputados') +
            '<div class="panel"><h3>Os ' + n(fq.parlamentares.length) + ' deputados federais, em ordem alfabética</h3>' + qrTabelaHtml(fq.parlamentares, fq.url) + '</div>' +
            fonte('Fonte: Quem Resolve? — Deputados federais do Tocantins (TO).', fq.url) + '</section>';
        }
        if (qr.eleitos_2026) h += qrEleitosHtml(qr.eleitos_2026);
      }

      h += '<section><span class="eye">O que cada um propôs</span><h2>Todas as proposições de 2025 e 2026</h2>' +
        '<div class="filtros"><input type="search" id="f-al" placeholder="Buscar por ementa, autor, tipo ou número" aria-label="Buscar proposições">' +
        '<select id="f-al-ano" aria-label="Ano"><option value="">Todos os anos</option><option value="2026">2026</option><option value="2025">2025</option></select>' +
        '<select id="f-al-grupo" aria-label="Grupo"><option value="">Todos os grupos</option>' +
        d.por_grupo.map(function (g) { return '<option>' + esc(g.grupo) + '</option>'; }).join('') + '</select></div>' +
        '<ul class="lista-proposicoes" id="lista-al"></ul>' +
        '<p class="fonte">Contagem e agrupamento feitos por este site. Ementa publicada pela ALETO. Fonte: <a href="https://sapl.al.to.leg.br/" target="_blank" rel="noopener">SAPL – ALETO</a>.</p></section>';

      setTimeout(function () {
        ligarGridPessoas('grid-aleto', 'al-busca', 'al-ordem', 'al-conta');
        ligarLista({ lista: 'lista-al', busca: 'f-al', ano: 'f-al-ano', grupo: 'f-al-grupo', itens: d.itens, limite: 80, linkTexto: 'ver no SAPL' });
      }, 0);
      return h;
    });
  }

  function paginaSalarios() {
    return Promise.all([get('salarios.json'), get('aleto.json').catch(function () { return null; }), get('camara_proposicoes.json').catch(function () { return null; }), get('camara_folha.json').catch(function () { return null; }), get('palmas_folha.json').catch(function () { return null; })]).then(function (r) {
      var s = r[0], al = r[1], cam = r[2], folha = r[3], pfolha = r[4];
      var h = '<section><span class="eye">Quanto custa quem manda</span><h2>Salários e verbas de gabinete</h2>' +
        '<p class="sub">' + esc(s.observacao || '') + '</p>' +
        '<div class="tabela-wrap" style="max-height:none"><table><thead><tr><th>Cargo</th><th>Quem ocupa</th><th>Partido</th><th class="num">Subsídio mensal</th><th>Base legal e gabinete</th></tr></thead><tbody>' +
        s.cargos.map(function (c) {
          return '<tr><td><strong>' + esc(c.cargo) + '</strong></td><td>' + esc(c.nome) + '</td><td>' + (c.partido ? '<span class="pill">' + esc(c.partido) + '</span>' : '—') + '</td>' +
            '<td class="num">' + (c.subsidio != null ? '<strong>' + brl(c.subsidio) + '</strong>' : 'não localizado') +
            (c.desde && c.subsidio != null ? '<br><span class="pill">' + esc(c.desde) + '</span>' : '') + '</td>' +
            '<td>' + esc(c.base || '') + '<br><span class="mut e">' + esc(c.gabinete || '') + '</span>' +
            '<br><a href="' + esc(c.fonte) + '" target="_blank" rel="noopener">fonte do subsídio</a>' +
            (c.fonte_gabinete ? ' · <a href="' + esc(c.fonte_gabinete) + '" target="_blank" rel="noopener">fonte do gabinete</a>' : '') +
            (c.verba_indenizatoria ? '<br><span class="fonte">' + esc(c.verba_indenizatoria) + '</span>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<p class="fonte">Subsídio é o valor fixado em lei ou decreto; pode ter descontos legais (previdência, imposto) e revisão anual. Verba de gabinete não é salário: é o limite para pagar a equipe e os custos do mandato.</p></section>';

      if (folha && folha.totais) {
        var tf = folha.totais;
        h += '<section id="folha-camara"><span class="eye">Fonte oficial, mês a mês</span><h2>Folha de pagamento da Câmara de Palmas — ' + esc(folha.periodo.rotulo) + '</h2>' +
          '<p class="sub">' + esc(folha.observacao || '') + '</p>' +
          '<div class="cards">' +
          card('Subsídio base do vereador', brl(tf.vereador_base), 'Valor do cargo VEREADOR na folha da Câmara.') +
          card('Folha da Câmara (bruto)', brl(tf.folha_normal_bruto), n(tf.pessoas) + ' pessoas na folha normal.', 'k-l') +
          card('Equipe dos gabinetes (bruto)', brl(tf.gabinetes_bruto), n(tf.gabinetes_pessoas) + ' pessoas em ' + n(tf.gabinetes) + ' gabinetes.', 'k-b') +
          card('Vereadores na folha', n(tf.vereadores), 'Bruto ' + brl(tf.vereador_bruto) + '; líquido ' + brl(tf.vereador_liquido) + '.', 'k-h') +
          '</div>' +
          '<div class="panel"><h3>Vereadores na folha de ' + esc(folha.periodo.rotulo) + '</h3>' +
          '<div class="tabela-wrap"><table><thead><tr><th>Nome na folha</th><th class="num">Bruto</th><th class="num">Líquido</th><th>Situação</th></tr></thead><tbody>' +
          folha.vereadores.map(function (v) {
            return '<tr><td>' + esc(v.nome) + '</td><td class="num">' + brl(v.bruto) + '</td><td class="num">' + brl(v.liquido) + '</td><td>' + esc(v.situacao) + '</td></tr>';
          }).join('') + '</tbody></table></div>' +
          '<p class="fonte">Cada pessoa aparece pelo nome completo, como o portal publica; o site não junta nomes nem confere apelidos. O bruto do vereador é o subsídio do mês; o líquido já tem os descontos legais (previdência, imposto).</p></div>' +
          '<div class="panel"><h3>Quanto custa a equipe de cada gabinete</h3>' +
          '<p class="mut e">Soma dos salários brutos das pessoas lotadas no gabinete em ' + esc(folha.periodo.rotulo) + '. Inclui o Gabinete da Presidência. Não é dinheiro pago ao vereador.</p>' +
          '<div class="tabela-wrap"><table><thead><tr><th>Gabinete (como está na folha)</th><th class="num">Pessoas</th><th class="num">Bruto no mês</th><th>Cargo mais comum</th></tr></thead><tbody>' +
          folha.gabinetes.map(function (g) {
            return '<tr><td>' + esc(g.gabinete) + '</td><td class="num">' + n(g.pessoas) + '</td><td class="num"><strong>' + brl(g.bruto) + '</strong></td><td>' + esc(g.cargo_maior || '—') + '</td></tr>';
          }).join('') + '</tbody></table></div>' +
          '<p class="fonte">Fonte: <a href="' + esc(folha.fonte) + '" target="_blank" rel="noopener">Portal da Câmara de Palmas (folha de pagamento)</a>. Adiantamento de 13º na folha do mês: ' + brl(tf.adiantamento_13) + ' (contado à parte).</p></div></section>';
      }
      if (pfolha && pfolha.totais) {
        var tp = pfolha.totais;
        h += '<section id="folha-prefeitura"><span class="eye">Portal do Cidadão · folha da Prefeitura</span><h2>Folha de pagamento da Prefeitura de Palmas — ' + esc(pfolha.periodo.rotulo) + '</h2>' +
          '<p class="sub">' + esc(pfolha.observacao || '') + '</p>' +
          '<div class="cards">' +
          card('Folha normal (bruto)', brl(tp.folha_normal_bruto), n(tp.pessoas) + ' pessoas na folha normal.', 'k-p') +
          card('Folha normal (líquido)', brl(tp.folha_normal_liquido), 'depois dos descontos legais.', 'k-l') +
          card('Registros no mês', n(tp.linhas), 'inclui adiantamento de 13º e complementares.', 'k-t') +
          '</div>' +
          '<div class="duas"><div class="panel"><h3>Por órgão (folha normal, bruto)</h3>' + barras(pfolha.por_orgao, 'nome', 'valor', { limite: 12 }) + '</div>' +
          '<div class="panel"><h3>Por cargo (top 12)</h3>' + barras(pfolha.por_cargo, 'nome', 'valor', { limite: 12 }) + '</div></div>' +
          '<div class="panel"><h3>Tipos de pagamento no mês</h3>' +
          '<div class="tabela-wrap" style="max-height:none"><table><thead><tr><th>Tipo</th><th class="num">Registros</th><th class="num">Bruto</th></tr></thead><tbody>' +
          pfolha.por_tipo.map(function (t) { return '<tr><td>' + esc(t.nome) + '</td><td class="num">' + n(t.qtd) + '</td><td class="num">' + brl(t.bruto) + '</td></tr>'; }).join('') +
          '</tbody></table></div>' +
          '<p class="fonte">O adiantamento de 13º salário é metade do valor do mês seguinte; por isso aparece à parte, para não somar duas vezes.</p></div>' +
          '<div class="panel"><h3>Maiores salários da folha normal (top 50)</h3>' +
          '<p class="mut e">Valores brutos como publicados no portal; o líquido já tem os descontos. Pode incluir ajuda de custo, horas extras ou retroativos do mês.</p>' +
          '<div class="tabela-wrap"><table><thead><tr><th>Nome na folha</th><th>Órgão</th><th>Cargo</th><th class="num">Bruto</th><th class="num">Líquido</th></tr></thead><tbody>' +
          pfolha.top_pessoas.slice(0, 50).map(function (p) {
            return '<tr><td>' + esc(p.nome) + '</td><td>' + esc(p.orgao) + '</td><td>' + esc(p.cargo) + '</td><td class="num">' + brl(p.bruto) + '</td><td class="num">' + brl(p.liquido) + '</td></tr>';
          }).join('') + '</tbody></table></div>' +
          '<p class="fonte">Fonte: <a href="' + esc(pfolha.fonte) + '" target="_blank" rel="noopener">Portal do Cidadão da Prefeitura de Palmas (servidores)</a>. O site mostra os 150 maiores salários na busca e os 50 maiores aqui; o portal tem a lista completa.</p></div></section>';
      }
      if (al) {
        h += '<section><span class="eye">Junto com os dados</span><h2>Partido de cada deputado estadual</h2>' +
          '<p class="sub">Lista oficial da ALETO (dezembro de 2026). A partir de 1º/1/2027 toma posse a 11ª legislatura, eleita em outubro de 2026.</p>' +
          '<div class="tabela-wrap" style="max-height:none"><table><thead><tr><th>Deputado</th><th>Partido</th><th class="num">Proposições 2025–2026</th><th>Contato</th><th>Perfil</th></tr></thead><tbody>' +
          al.deputados.map(function (p) {
            return '<tr><td>' + esc(p.nome) + '</td><td><span class="pill">' + esc(p.partido || '—') + '</span></td><td class="num">' + n(p.total || 0) + '</td>' +
              '<td>' + (p.email ? '<a href="mailto:' + esc(p.email) + '">' + esc(p.email) + '</a>' : '') + (p.telefone ? ' · ' + esc(p.telefone) : '') + '</td>' +
              '<td><a href="' + esc(p.link) + '" target="_blank" rel="noopener">ALETO</a></td></tr>';
          }).join('') + '</tbody></table></div></section>';
      }
      if (cam && cam.vereadores) {
        h += '<section><span class="eye">Junto com os dados</span><h2>Partido de cada vereador de Palmas</h2>' +
          '<p class="sub">' + esc(cam.aviso_partido || '') + '</p>' +
          '<div class="tabela-wrap" style="max-height:none"><table><thead><tr><th>Vereador</th><th>Partido</th><th class="num">Proposições 2025–2026</th><th>Contato</th><th>Perfil</th></tr></thead><tbody>' +
          cam.vereadores.map(function (p) {
            return '<tr><td>' + esc(p.nome) + '</td><td>' + (p.partido ? '<span class="pill">' + esc(p.partido) + '</span>' : '—') + '</td><td class="num">' + n(p.total || 0) + '</td>' +
              '<td>' + (p.email ? '<a href="mailto:' + esc(p.email) + '">' + esc(p.email) + '</a>' : '') + '</td>' +
              '<td><a href="' + esc(p.link) + '" target="_blank" rel="noopener">Nexlegis</a></td></tr>';
          }).join('') + '</tbody></table></div></section>';
      }
      h += '<div class="panel"><h3>O que ainda não está nesta aba</h3><ul>' +
        '<li>A folha de pagamento nominal do Estado (com descontos e 13º) não é coletada: o portal do Estado bloqueia acesso automatizado.</li>' +
        '<li>A folha da ALETO tem captcha; o site mostra o subsídio fixado em lei.</li>' +
        '<li>A folha da Câmara e a folha da Prefeitura de Palmas são coletadas (seções acima). A da Prefeitura vem do Portal do Cidadão (mês mais recente publicado) e tem 150 maiores salários na busca.</li>' +
        '<li>Verba indenizatória/Codap dos vereadores fica no sistema Prodata (prodata.palmas.to.gov.br), que bloqueou o robô; a dos deputados estaduais está em PDF no site da ALETO. O site não lê esses PDFs.</li></ul></div>';
      return h;
    });
  }

  function paginaPromessas() {
    return Promise.all([get('camara_proposicoes.json'), get('aleto.json')]).then(function (r) {
      var cam = r[0], al = r[1];
      var pessoas = [];
      cam.por_autor.forEach(function (x) { pessoas.push({ chave: 'cam|' + x.parlamentar, nome: x.parlamentar, casa: 'Câmara', total: x.total }); });
      al.por_autor.forEach(function (x) {
        var nome = x.parlamentar;
        (al.deputados || []).forEach(function (d) { if (norm(d.nome) === norm(x.parlamentar)) nome = d.nome; });
        pessoas.push({ chave: 'al|' + x.parlamentar, nome: nome, casa: 'Assembleia', total: x.total });
      });
      pessoas.sort(function (a, b) { return norm(a.nome) < norm(b.nome) ? -1 : 1; });

      function opts(casa) {
        return pessoas.filter(function (p) { return p.casa === casa; }).map(function (p) {
          return '<option value="' + esc(p.chave) + '">' + esc(p.nome) + ' (' + n(p.total) + ')</option>';
        }).join('');
      }
      var h = '<section><span class="eye">Promessas, propostas e cobranças</span><h2>O que cada um prometeu e o que já virou proposta</h2>' +
        '<p class="sub">Escolha uma pessoa para ver o que ela propôs em 2025–2026, por tipo, e a situação que o sistema oficial registra. O site não julga se a promessa foi cumprida: mostra o que foi proposto e em que pé está. Ninguém aqui é acusado por um pedido que não foi atendido.</p>' +
        '<div class="tools"><label class="field" for="pr-pessoa">Vereador ou deputado' +
        '<select id="pr-pessoa"><option value="">Escolha uma pessoa…</option><optgroup label="Câmara de Palmas (vereador)">' + opts('Câmara') + '</optgroup>' +
        '<optgroup label="Assembleia do TO (deputado)">' + opts('Assembleia') + '</optgroup></select></label></div>' +
        '<div id="pr-res"></div></section>';
      h += forumHtml();
      setTimeout(function () {
        var sel = el('pr-pessoa'), res = el('pr-res');
        sel.addEventListener('change', function () {
          var v = sel.value;
          if (!v) { res.innerHTML = ''; return; }
          var casa = v.slice(0, 3), nome = v.slice(4);
          var itens = (casa === 'cam' ? cam.itens : al.itens).filter(function (x) { return (x.autores || []).indexOf(nome) >= 0; });
          var grupos = {}, sit = {};
          itens.forEach(function (x) { grupos[x.grupo] = (grupos[x.grupo] || 0) + 1; sit[x.situacao || 'Sem situação registrada'] = (sit[x.situacao || 'Sem situação registrada'] || 0) + 1; });
          var html = '<div class="panel"><h3>' + esc(nome) + ' — ' + esc(casa === 'cam' ? 'Câmara de Palmas (Nexlegis)' : 'Assembleia do TO (SAPL)') + '</h3><div class="cats">' +
            Object.keys(grupos).map(function (g) { return '<span class="cat k-' + classeGrupo(g) + '"><i class="dot"></i>' + esc(g) + ' <b>' + n(grupos[g]) + '</b></span>'; }).join('') + '</div>' +
            '<p class="fonte">Situação informada pelo sistema oficial: ' + Object.keys(sit).map(function (k) { return esc(k) + ' (' + n(sit[k]) + ')'; }).join(' · ') + '.</p>' +
            '<ul class="lista-proposicoes">' + itens.slice(0, 120).map(function (x) {
              return '<li><div class="meta">' + esc(x.tipo) + ' nº ' + esc(x.numero) + ' · ' + esc(dataBR(x.data)) + ' · ' + esc(x.grupo) +
                (x.situacao ? ' · <strong>' + esc(x.situacao) + '</strong>' : '') + '</div><p>' + esc(x.ementa) +
                ' <a href="' + esc(x.link) + '" target="_blank" rel="noopener">abrir na fonte</a></p></li>';
            }).join('') + '</ul>' + (itens.length > 120 ? '<p class="sem">Mostrando 120 de ' + n(itens.length) + '.</p>' : '') + '</div>';
          res.innerHTML = html;
        });
        ligarForum();
      }, 0);
      return h;
    });
  }
  function forumCfg() {
    var c = (typeof window !== 'undefined') && window.FORUM_CONFIG;
    return (c && c.url && c.key) ? { url: String(c.url).replace(/\/+$/, ''), key: String(c.key) } : null;
  }
  function dataHoraBR(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return dataBR(iso);
    return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Araguaina' });
  }
  function forumHtml() {
    var cats = ['Promessa não cumprida', 'Obra parada', 'O que foi cumprido', 'Cobrança ou pedido', 'Outro assunto'];
    return '<section id="forum"><span class="eye">Fórum dos moradores</span><h2>Fórum: o que prometeram, o que cumpriram, o que falta</h2>' +
      '<p class="sub">Aqui qualquer pessoa lê os recados e também pode escrever, sem precisar de conta. O recado fica guardado num banco de dados (Supabase) e aparece na hora para todo mundo. O site não confere o que é escrito: cada pessoa é responsável pelo seu recado.</p>' +
      '<div class="tools"><button class="btn" type="button" id="forum-novo">Escrever no fórum</button> ' +
      '<button class="btn ghost" type="button" id="forum-atualizar">Atualizar recados</button></div>' +
      '<form class="mural-form" id="forum-form" hidden>' +
      '<label class="field" for="f-cat">Assunto<select id="f-cat">' + cats.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('') + '</select></label>' +
      '<input id="f-onde" maxlength="90" placeholder="Bairro, setor ou órgão (opcional)" autocomplete="off">' +
      '<textarea id="f-texto" maxlength="1500" placeholder="Conte o fato: o que prometeram, quem prometeu, quando, onde e o que falta. Se tiver link da fonte, cole aqui." required></textarea>' +
      '<input id="f-fonte" maxlength="300" placeholder="Link da fonte (opcional)" autocomplete="off">' +
      '<div class="mut e">Ao clicar em publicar, o recado aparece aqui na hora para todo mundo. Não use dados pessoais de terceiros, ofensas ou acusação sem prova.</div>' +
      '<div><button class="btn" type="submit" id="forum-publicar">Publicar recado</button> <button class="btn ghost" type="button" id="forum-cancelar">Cancelar</button></div>' +
      '<div id="forum-status" class="mut e" role="status"></div></form>' +
      '<div id="forum-posts"><p class="sem">Carregando recados…</p></div>' +
      '<p class="fonte">Regras: sem dados pessoais de terceiros, sem ofensas e sem acusação sem prova. Promessa não cumprida não é crime: registre o fato, o local e a data. Promessa cumprida também vale. O site não edita nem apaga recados; para pedir remoção de algo irregular, use o canal de correção do repositório do projeto.</p></section>';
  }
  function ligarForum() {
    var box = el('forum-posts'), form = el('forum-form'), cfg = forumCfg();
    if (!box || !form) return;
    var btnPub = el('forum-publicar'), status = el('forum-status');
    function abrir(v) { form.hidden = !v; if (v) { var t = el('f-texto'); if (t) t.focus(); } }
    el('forum-novo').addEventListener('click', function () { abrir(form.hidden); });
    el('forum-cancelar').addEventListener('click', function () { abrir(false); });
    function authHeaders(extra) {
      var h = { 'apikey': cfg.key, 'Authorization': 'Bearer ' + cfg.key };
      if (extra) { for (var k in extra) h[k] = extra[k]; }
      return h;
    }
    function carregar() {
      if (!cfg) { box.innerHTML = '<p class="sem">O fórum ainda não foi configurado neste site. Tente de novo mais tarde.</p>'; return; }
      box.innerHTML = '<p class="sem">Carregando recados…</p>';
      fetch(cfg.url + '/rest/v1/forum_recados?select=criado_em,categoria,onde,texto,fonte&order=criado_em.desc&limit=60', { headers: authHeaders() })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (posts) {
          if (!posts.length) {
            box.innerHTML = '<p class="sem">Nenhum recado publicado ainda. Seja a primeira pessoa: clique em “Escrever no fórum”.</p>';
            return;
          }
          box.innerHTML = '<p class="mut e">' + n(posts.length) + ' recado(s) publicado(s). O site mostra até 60, do mais novo para o mais antigo.</p>' + posts.map(function (p) {
            var fonte = String(p.fonte || '').trim();
            return '<div class="post"><div class="meta">' + esc(p.categoria || 'Recado') + (p.onde ? ' · ' + esc(p.onde) : '') + ' · ' + esc(dataHoraBR(p.criado_em)) + '</div>' +
              '<p>' + esc(p.texto) + '</p>' +
              (fonte && /^https?:\/\//i.test(fonte) ? '<p class="fonte"><a href="' + esc(fonte) + '" target="_blank" rel="noopener">link informado no recado</a></p>' : '') + '</div>';
          }).join('');
        })
        .catch(function (err) {
          box.innerHTML = '<p class="sem">Não foi possível carregar o fórum agora (' + esc(err.message) + '). Tente de novo em alguns segundos.</p>';
        });
    }
    el('forum-atualizar').addEventListener('click', carregar);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (!cfg) { alert('O fórum ainda não foi configurado neste site.'); return; }
      var cat = el('f-cat').value, onde = (el('f-onde').value || '').trim(), txt = (el('f-texto').value || '').trim(), fnt = (el('f-fonte').value || '').trim();
      if (txt.length < 20) { alert('Escreva um pouco mais: conte o fato com o local e a data.'); return; }
      if (fnt && !/^https?:\/\//i.test(fnt)) { alert('O link da fonte precisa começar com http:// ou https://.'); return; }
      if (txt.length > 1500 || onde.length > 90 || fnt.length > 300) { alert('Texto longo demais. Diminua o recado, o local ou o link.'); return; }
      if (btnPub) btnPub.disabled = true;
      if (status) status.textContent = 'Publicando…';
      fetch(cfg.url + '/rest/v1/forum_recados', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ categoria: cat, onde: onde || null, texto: txt, fonte: fnt || null })
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('HTTP ' + r.status + (t ? ' — ' + String(t).slice(0, 120) : '')); });
      }).then(function () {
        form.reset();
        if (status) status.textContent = 'Recado publicado.';
        abrir(false);
        carregar();
      }).catch(function (err) {
        if (status) status.textContent = 'Não foi possível publicar agora (' + err.message + '). Tente de novo.';
      }).then(function () { if (btnPub) btnPub.disabled = false; });
    });
    carregar();
  }

  function paginaBuscar() {
    var h = '<section><span class="eye">Buscar nos dados</span><h2>Busca nos dados oficiais</h2>' +
      '<p class="sub">Digite o nome de um vereador, deputado, órgão, empresa ou assunto (saúde, Educação, diárias, emendas). A busca lê todos os dados do site, ordena pelo que mais combina, mostra uma resposta rápida com os números oficiais e indica a fonte. Quando nada aparece, ela sugere outros termos e o que você pode ver em seguida.</p>' +
      htmlBuscador('b', 'Ex.: Rubens Uchôa, deputada Janad, emendas para Palmas, salário governador') +
      '<p class="fonte">Limites: a busca lê os totais e os textos publicados (ementas, objetos, históricos, os maiores lançamentos e as listas completas de licitações) e também nomes de servidores da folha da Câmara e de pessoas citadas. Ela não lê os PDFs completos nem os processos administrativos. Dado ausente não é falta. Este site não dá nota nem opinião.</p></section>';
    setTimeout(function () { ligarBuscador('b'); }, 0);
    return h;
  }

  function paginaEmendasTo() {
    return get('to_emendas.json').then(function (d) {
      var h = '<section><span class="eye">Dinheiro federal para o TO</span><h2>Emendas parlamentares destinadas ao Tocantins</h2>' +
        '<p class="lead">Emenda parlamentar é dinheiro indicado por deputados federais, senadores ou bancadas que vai para o estado. Aqui aparecem as emendas federais destinadas ao Tocantins, com autor, área, valor empenhado, liquidado e pago. Empenhado é o valor reservado; pago é o que já saiu.</p>';
      var t = d.totais;
      h += '<div class="cards">' +
        card('Total empenhado (todos os anos)', compacto(t.empenhado), n(t.qtd) + ' emendas · ' + brl(t.empenhado), 'k-l') +
        card('Empenhado em ' + esc(t.ano_atual), compacto(t.empenhado_ano_atual), n(t.qtd_ano_atual) + ' emendas no ano', 'k-b') +
        card('Liquidado (todos os anos)', compacto(t.liquidado), 'pago: ' + compacto(t.pago), 'k-h') +
        '</div>';
      h += '<div class="duas">';
      h += '<div class="panel"><h3>Para onde vão (por área)</h3>' + barras(d.por_funcao, 'nome', 'valor', { limite: 10 }) +
        fonte('Soma do valor empenhado por área (função de governo).') + '</div>';
      h += '<div class="panel"><h3>Por tipo de emenda</h3>' + barras(d.por_tipo, 'nome', 'valor', { limite: 10 }) +
        fonte('Individual, bancada, comissão ou relator.') + '</div>';
      h += '</div>';
      h += '<div class="panel"><h3>Quem indicou</h3>' +
        '<div class="tabela-wrap"><table><thead><tr><th>Autor</th><th class="num">Emendas</th><th class="num">Empenhado</th></tr></thead><tbody>' +
        d.por_autor.map(function (x) {
          return '<tr><td>' + esc(x.autor) + '</td><td class="num">' + n(x.qtd) + '</td><td class="num">' + brl(x.empenhado) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        fonte('Somas feitas por este site a partir das emendas listadas. A fonte oficial de cada emenda está no detalhe abaixo.') + '</div>';
      h += '<div class="panel"><h3>Por ano</h3>' +
        '<div class="tabela-wrap" style="max-height:260px"><table><thead><tr><th>Ano</th><th class="num">Emendas</th><th class="num">Empenhado</th></tr></thead><tbody>' +
        d.por_ano.map(function (x) {
          return '<tr><td>' + esc(x.ano) + '</td><td class="num">' + n(x.qtd) + '</td><td class="num">' + brl(x.empenhado) + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';
      h += '<div class="panel"><h3>Todas as emendas</h3>' +
        '<div class="filtros"><input type="search" id="f-em" placeholder="Buscar por autor, área, ação ou número" aria-label="Buscar emendas"><select id="f-ano" aria-label="Ano"><option value="">Todos os anos</option>' +
        d.por_ano.map(function (a) { return '<option value="' + esc(a.ano) + '">' + esc(a.ano) + '</option>'; }).join('') + '</select></div>' +
        '<div class="tabela-wrap" id="tab-em"></div>' +
        '<p class="fonte">Cada linha traz o link da fonte oficial. Fonte principal: Portal da Transparência Federal, via <a href="https://contasavista.com.br/to/emendas" target="_blank" rel="noopener">Contas à Vista – Tocantins</a>.</p></div></section>';
      setTimeout(function () {
        var inp = el('f-em'), sel = el('f-ano');
        function desenhar() {
          var tk = tokens(inp.value || ''), ano = sel.value;
          var arr = d.itens.filter(function (x) {
            if (ano && String(x.ano) !== ano) return false;
            if (!tk.length) return true;
            var s = norm(x.autor + ' ' + x.funcao + ' ' + x.subfuncao + ' ' + x.acao + ' ' + x.programa + ' ' + x.numero + ' ' + x.tipo + ' ' + x.localidade);
            for (var i = 0; i < tk.length; i++) { if (s.indexOf(tk[i]) < 0) return false; }
            return true;
          });
          var lim = arr.slice(0, 400);
          el('tab-em').innerHTML = '<table><thead><tr><th>Ano</th><th>Autor</th><th>Área / ação</th><th>Tipo</th><th class="num">Empenhado</th><th class="num">Pago</th><th>Fonte</th></tr></thead><tbody>' +
            lim.map(function (x) {
              return '<tr><td>' + esc(x.ano) + '</td><td>' + esc(x.autor) + '</td><td>' + esc(x.funcao) + ' — ' + esc(x.acao) +
                '</td><td>' + esc(x.tipo.replace('Emenda ', '')) + '</td><td class="num">' + brl(x.empenhado) + '</td><td class="num">' + brl(x.pago) +
                '</td><td>' + (x.fonte ? '<a href="' + esc(x.fonte) + '" target="_blank" rel="noopener">abrir</a>' : '') + '</td></tr>';
            }).join('') + '</tbody></table>' + (arr.length > 400 ? '<p class="sem">Mostrando 400 de ' + n(arr.length) + '. Refine a busca.</p>' : '');
        }
        inp.addEventListener('input', desenhar); sel.addEventListener('change', desenhar); desenhar();
      }, 0);
      return h;
    });
  }

  function paginaEmendasPalmas() {
    return get('palmas_emendas.json').then(function (d) {
      var h = '<section><span class="eye">Dinheiro que chega a Palmas</span><h2>Emendas parlamentares recebidas pela Prefeitura de Palmas</h2>' +
        '<p class="lead">São as emendas indicadas por vereadores, deputados estaduais, deputados federais, senadores e bancadas para a Prefeitura de Palmas. O valor previsto é o que foi cadastrado; o realizado é o que a Prefeitura informa ter recebido. Emendas estaduais (dos deputados estaduais) ainda não são coletadas pelo site: a consulta oficial é o TransfereTO.</p>';
      var t = d.totais;
      h += '<div class="cards">' +
        card('Previsto em ' + esc(t.ano_atual), brl(t.previsto_ano_atual), n(t.qtd_ano_atual) + ' emendas no ano', 'k-l') +
        card('Recebido em ' + esc(t.ano_atual), brl(t.realizado_ano_atual), 'valor realizado informado', 'k-b') +
        card('Todas as emendas', n(t.qtd), 'previsto ' + compacto(t.previsto) + ' · recebido ' + compacto(t.realizado), 'k-h') +
        '</div>';
      h += '<div class="panel"><h3>Por esfera</h3>' +
        '<div class="tabela-wrap" style="max-height:none"><table><thead><tr><th>Esfera</th><th class="num">Emendas</th><th class="num">Previsto</th><th class="num">Recebido</th></tr></thead><tbody>' +
        d.por_esfera.map(function (x) {
          return '<tr><td>' + esc(x.esfera) + '</td><td class="num">' + n(x.qtd) + '</td><td class="num">' + brl(x.previsto) + '</td><td class="num">' + brl(x.realizado) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        fonte('Fonte oficial: Portal da Transparência da Prefeitura de Palmas.', 'https://acessoainformacao.palmas.to.gov.br/cidadao/informacao/emendas_federais') + '</div>';
      h += '<div class="duas">';
      h += '<div class="panel"><h3>Por área (previsto)</h3>' + barras(d.por_funcao, 'nome', 'valor', { limite: 10 }) + '</div>';
      h += '<div class="panel"><h3>Situação informada</h3>' + barras(d.por_status, 'nome', 'valor', { limite: 10 }) + '</div>';
      h += '</div>';
      h += '<div class="panel"><h3>Quem indicou</h3>' +
        '<div class="tabela-wrap"><table><thead><tr><th>Autoria</th><th>Esfera</th><th class="num">Emendas</th><th class="num">Previsto</th><th class="num">Recebido</th></tr></thead><tbody>' +
        d.por_autor.slice(0, 40).map(function (x) {
          return '<tr><td>' + esc(x.autor) + '</td><td>' + esc(x.esfera) + '</td><td class="num">' + n(x.qtd) + '</td><td class="num">' + brl(x.previsto) + '</td><td class="num">' + brl(x.realizado) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        fonte('Somas feitas por este site a partir da lista oficial de emendas.') + '</div>';
      h += '<div class="panel"><h3>Todas as emendas</h3>' +
        '<div class="filtros"><input type="search" id="f-pem" placeholder="Buscar por autor, objeto, área ou número" aria-label="Buscar emendas"><select id="f-pesf" aria-label="Esfera"><option value="">Todas as esferas</option><option>Federal</option><option>Estadual</option><option>Municipal</option></select></div>' +
        '<div class="tabela-wrap" id="tab-pem"></div></div></section>';
      setTimeout(function () {
        var inp = el('f-pem'), sel = el('f-pesf');
        function desenhar() {
          var tk = tokens(inp.value || ''), esf = sel.value;
          var arr = d.itens.filter(function (x) {
            if (esf && x.esfera !== esf) return false;
            if (!tk.length) return true;
            var s = norm(x.autoria + ' ' + x.objeto + ' ' + x.funcao + ' ' + x.numero + ' ' + x.localidade + ' ' + x.partido);
            for (var i = 0; i < tk.length; i++) { if (s.indexOf(tk[i]) < 0) return false; }
            return true;
          });
          el('tab-pem').innerHTML = '<table><thead><tr><th>Ano</th><th>Esfera</th><th>Autoria</th><th>Objeto</th><th class="num">Previsto</th><th class="num">Recebido</th><th>Situação</th></tr></thead><tbody>' +
            arr.slice(0, 300).map(function (x) {
              return '<tr><td>' + esc(x.ano) + '</td><td>' + esc(x.esfera) + '</td><td>' + esc(x.autoria) + (x.partido ? ' <span class="pill">' + esc(x.partido) + '</span>' : '') +
                '</td><td>' + esc(x.objeto) + (x.localidade ? '<br><span class="pill">' + esc(x.localidade) + '</span>' : '') +
                '</td><td class="num">' + brl(x.previsto) + '</td><td class="num">' + brl(x.realizado) + '</td><td>' + esc(x.status) +
                (x.link ? '<br><a href="' + esc(x.link) + '" target="_blank" rel="noopener">ver no portal</a>' : '') + '</td></tr>';
            }).join('') + '</tbody></table>' + (arr.length > 300 ? '<p class="sem">Mostrando 300 de ' + n(arr.length) + '. Refine a busca.</p>' : '');
        }
        inp.addEventListener('input', desenhar); sel.addEventListener('change', desenhar); desenhar();
      }, 0);
      return h;
    });
  }

  function paginaEstado() {
    return Promise.all([get('to_despesas.json'), get('to_diarias.json'), get('to_licitacoes.json')]).then(function (r) {
      var d = r[0], dia = r[1], lic = r[2];
      var h = '<section><span class="eye">Poder Executivo estadual</span><h2>Governo do Tocantins</h2>' +
        '<p class="lead">Despesas, diárias e licitações do Poder Executivo estadual em 2026. O governador em dezembro de 2026 é ' +
        'Wanderlei Barbosa (Republicanos), com mandato até 6 de janeiro de 2027; o vice é Laurez Moreira (PSD). Vicentinho Júnior (PSDB) foi eleito para o mandato seguinte. ' +
        'Os dados são do Portal da Transparência do Tocantins.</p>';
      h += '<div class="cards">' +
        card('Empenhado em 2026', compacto(d.totais.empenhado), n(d.totais.qtd) + ' lançamentos · ' + esc(dataBR(d.totais.periodo[0])) + ' a ' + esc(dataBR(d.totais.periodo[1])), 'k-b') +
        card('Liquidado em 2026', compacto(d.totais.liquidado), 'pago: ' + compacto(d.totais.pago), 'k-l') +
        card('Diárias pagas', compacto(dia.totais.valor), n(dia.totais.qtd) + ' diárias', 'k-h') +
        card('Licitações', n(lic.totais.qtd), 'valor estimado ' + compacto(lic.totais.estimado), 'k-c') +
        '</div>';
      h += '<div class="panel"><h3>Para onde vão as despesas (por órgão)</h3>' + barras(d.por_orgao, 'orgao', 'empenhado', { limite: 15, mostrarQtd: true }) +
        fonte('Soma do valor empenhado por órgão em 2026. Fonte:', 'https://transparencia.to.gov.br/despesas') + '</div>';
      h += '<div class="duas">';
      h += '<div class="panel"><h3>Por área</h3>' + barras(d.por_funcao, 'nome', 'valor', { limite: 10 }) + '</div>';
      h += '<div class="panel"><h3>Por mês</h3>' + barras(d.por_mes, 'mes', 'empenhado', { limite: 12, moeda: true }) + '</div>';
      h += '</div>';
      h += '<div class="panel"><h3>Maiores fornecedores</h3>' +
        '<div class="tabela-wrap"><table><thead><tr><th>Fornecedor</th><th class="num">Empenhado</th></tr></thead><tbody>' +
        d.top_favorecidos.map(function (x) { return '<tr><td>' + esc(x.nome) + '</td><td class="num">' + brl(x.valor) + '</td></tr>'; }).join('') +
        '</tbody></table></div>' + fonte('Soma do valor empenhado por favorecido em 2026.') + '</div>';
      h += '<div class="panel"><h3>Maiores despesas</h3>' +
        '<div class="tabela-wrap"><table><thead><tr><th>Data</th><th>Órgão</th><th>Favorecido / objeto</th><th class="num">Empenhado</th></tr></thead><tbody>' +
        d.maiores.slice(0, 60).map(function (x) {
          return '<tr><td>' + esc(dataBR(x.data)) + '</td><td>' + esc(x.orgao) + '</td><td>' + esc(x.favorecido) + '<br><span class="pill">' + esc(x.historico) + '</span>' +
            '</td><td class="num">' + brl(x.empenhado) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        fonte('Fonte oficial:', 'https://transparencia.to.gov.br/despesas') + '</div>';
      h += '<div class="panel"><h3>Diárias: quem viaja e quanto custa</h3>' +
        '<p class="lead">Diária é o valor pago a servidores por viagem a trabalho. Os dados abaixo são do Portal da Transparência estadual.</p>' +
        '<div class="cards">' + card('Total de diárias', compacto(dia.totais.valor), n(dia.totais.qtd) + ' diárias', 'k-h') + '</div>' +
        '<div class="duas"><div><h3>Por órgão</h3>' + barras(dia.por_orgao, 'orgao', 'valor', { limite: 12, mostrarQtd: true }) + '</div>' +
        '<div><h3>Por destino</h3>' + barras(dia.por_destino, 'destino', 'valor', { limite: 12 }) + '</div></div>';
      if (dia.gabinete_governador && dia.gabinete_governador.length) {
        h += '<h3>Estrutura do governador</h3>' +
          '<div class="tabela-wrap" style="max-height:none"><table><thead><tr><th>Órgão</th><th class="num">Diárias</th><th class="num">Valor</th></tr></thead><tbody>' +
          dia.gabinete_governador.map(function (x) {
            return '<tr><td>' + esc(x.orgao) + '</td><td class="num">' + n(x.qtd) + '</td><td class="num">' + brl(x.valor) + '</td></tr>';
          }).join('') + '</tbody></table></div>' +
          '<p class="fonte">Secretaria Executiva da Governadoria, Casa Civil, Casa Militar e Secretaria da Comunicação. Fonte oficial: <a href="https://transparencia.to.gov.br/" target="_blank" rel="noopener">Portal da Transparência do TO</a>.</p>';
      }
      h += '<h3>Maiores diárias</h3>' +
        '<div class="tabela-wrap"><table><thead><tr><th>Órgão</th><th>Destino</th><th>Período</th><th>Motivo</th><th class="num">Valor</th></tr></thead><tbody>' +
        dia.maiores.slice(0, 50).map(function (x) {
          return '<tr><td>' + esc(x.orgao) + '</td><td>' + esc(x.destino) + '</td><td>' + esc(dataBR(x.inicio)) + ' a ' + esc(dataBR(x.fim)) +
            '</td><td>' + esc(x.motivo) + '</td><td class="num">' + brl(x.valor) + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';
      h += '<div class="panel"><h3>Licitações do Estado</h3>' +
        '<div class="tabela-wrap"><table><thead><tr><th>Abertura</th><th>Número</th><th>Órgão</th><th>Objeto</th><th>Situação</th><th class="num">Estimado</th><th class="num">Homologado</th></tr></thead><tbody>' +
        lic.itens.slice(0, 80).map(function (x) {
          return '<tr><td>' + esc(dataBR(x.abertura)) + '</td><td>' + esc(x.numero) + '</td><td>' + esc(x.orgao) + '</td><td>' + esc(x.objeto) +
            '</td><td>' + esc(x.situacao) + '</td><td class="num">' + brl(x.estimado) + '</td><td class="num">' + (x.homologado ? brl(x.homologado) : '—') + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        fonte('Fonte: PNCP e Portal da Transparência do TO, via Contas à Vista.') + '</div></section>';
      return h;
    });
  }

  function paginaPalmas() {
    return Promise.all([get('palmas_despesas.json'), get('palmas_diarias.json'), get('palmas_licitacoes.json'),
      get('palmas_contratos.json').catch(function () { return null; }),
      get('palmas_sancoes.json').catch(function () { return null; })]).then(function (r) {
      var d = r[0], dia = r[1], lic = r[2], con = r[3], san = r[4];
      var h = '<section><span class="eye">Poder Executivo municipal</span><h2>Prefeitura de Palmas</h2>' +
        '<p class="lead">Despesas, diárias e licitações da Prefeitura de Palmas. O prefeito é Eduardo Siqueira Campos (Podemos) e o vice é Pastor Carlos Eduardo (Agir). ' +
        'Os dados vêm do Portal da Transparência municipal e mostram os movimentos publicados no período de ' + esc(dataBR(d.totais.periodo[0])) + ' a ' + esc(dataBR(d.totais.periodo[1])) + '. ' +
        'As emendas recebidas pela Prefeitura estão na aba própria.</p>';
      h += '<div class="cards">' +
        card('Movimentos de empenho', compacto(d.totais.empenhado), n(d.totais.qtd) + ' lançamentos no período', 'k-b') +
        card('Movimentos de liquidação', compacto(d.totais.liquidado), 'pagamentos: ' + compacto(d.totais.pago), 'k-l') +
        card('Diárias', compacto(dia.totais.valor), n(dia.totais.qtd) + ' diárias', 'k-h') +
        card('Licitações', n(lic.totais.qtd), 'processos registrados', 'k-c') +
        '</div>';
      h += '<div class="duas">';
      h += '<div class="panel"><h3>Despesas por órgão</h3>' + barras(d.por_orgao, 'orgao', 'valor', { limite: 12, mostrarQtd: true }) + '</div>';
      h += '<div class="panel"><h3>Maiores fornecedores</h3>' + barras(d.top_fornecedores, 'nome', 'valor', { limite: 12 }) + '</div>';
      h += '</div>';
      h += '<div class="duas">';
      h += '<div class="panel"><h3>Por tipo de movimento</h3>' + barras(d.por_movimento, 'nome', 'valor', { limite: 8 }) + '</div>';
      h += '<div class="panel"><h3>Por mês</h3>' + barras(d.por_mes, 'mes', 'valor', { limite: 14 }) + '</div>';
      h += '</div>';
      h += '<div class="panel"><h3>Maiores despesas da Prefeitura</h3>' +
        '<div class="tabela-wrap"><table><thead><tr><th>Data</th><th>Órgão</th><th>Fornecedor / descrição</th><th class="num">Valor</th></tr></thead><tbody>' +
        d.maiores.slice(0, 60).map(function (x) {
          return '<tr><td>' + esc(dataBR(x.data)) + '</td><td>' + esc(x.orgao) + '</td><td>' + esc(x.fornecedor) + '<br><span class="pill">' + esc(x.descricao) + '</span>' +
            '</td><td class="num">' + brl(x.valor) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        fonte('Fonte oficial: Portal da Transparência de Palmas.', 'https://acessoainformacao.palmas.to.gov.br/cidadao/transparencia/sgdespesas') + '</div>';
      h += '<div class="panel"><h3>Diárias da Prefeitura</h3>' +
        '<div class="duas"><div><h4>Por órgão</h4>' + barras(dia.por_orgao, 'orgao', 'valor', { limite: 10, mostrarQtd: true }) + '</div>' +
        '<div><h4>Por destino</h4>' + barras(dia.por_destino, 'destino', 'valor', { limite: 10 }) + '</div></div>' +
        '<h4>Maiores diárias</h4><div class="tabela-wrap"><table><thead><tr><th>Órgão</th><th>Servidor</th><th>Destino</th><th>Período</th><th>Motivo</th><th class="num">Valor</th></tr></thead><tbody>' +
        dia.maiores.slice(0, 50).map(function (x) {
          return '<tr><td>' + esc(x.orgao) + '</td><td>' + esc(x.favorecido) + '</td><td>' + esc(x.destino) + '</td><td>' + esc(dataBR(x.inicio)) + ' a ' + esc(dataBR(x.fim)) +
            '</td><td>' + esc(x.descricao) + '</td><td class="num">' + brl(x.valor) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        fonte('Nome, cargo e destino são dados públicos de diária. Fonte oficial:', 'https://acessoainformacao.palmas.to.gov.br/cidadao/transparencia/sgdiarias') + '</div>';
      h += '<div class="panel"><h3>Licitações da Prefeitura</h3>' +
        '<div class="duas"><div><h4>Por modalidade</h4>' + barras(lic.por_modalidade, 'nome', 'valor', { limite: 8, moeda: false }) +
        '</div><div><h4>Por situação</h4>' + barras(lic.por_situacao, 'nome', 'valor', { limite: 8, moeda: false }) + '</div></div>' +
        '<div class="tabela-wrap"><table><thead><tr><th>Data</th><th>Número</th><th>Modalidade</th><th>Órgão</th><th>Objeto</th><th>Situação</th></tr></thead><tbody>' +
        lic.itens.slice(0, 80).map(function (x) {
          return '<tr><td>' + esc(dataBR(x.data)) + '</td><td>' + esc(x.numero) + '</td><td>' + esc(x.modalidade) + '</td><td>' + esc(x.orgao) +
            '</td><td>' + esc(x.objeto) + '</td><td>' + esc(x.situacao) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        fonte('Fonte oficial:', 'https://acessoainformacao.palmas.to.gov.br/cidadao/informacao/sglicitacoes') + '</div></section>';

      if (con && con.totais) {
        var ct = con.totais;
        var atip = con.itens.filter(function (x) { return x.valor > 1e9; }).sort(function (a, b) { return b.valor - a.valor; });
        h += '<section id="contratos-palmas"><span class="eye">Portal do Cidadão · contratos</span><h2>Contratos da Prefeitura de Palmas</h2>' +
          '<p class="lead">Contratos firmados pela Prefeitura de Palmas, como o Portal do Cidadão publica (NucleoGov). Aditivos e distratos aparecem à parte para não somar duas vezes. Fonte oficial em cada lista.</p>' +
          '<div class="cards">' +
          card('Contratos', n(ct.qtd), 'valor total ' + brl(ct.valor) + ' (soma como publicada)', 'k-p') +
          card('Aditivos', n(ct.aditivos_qtd), 'valor ' + brl(ct.aditivos_valor), 'k-t') +
          card('Distratos', n(ct.distratos_qtd), 'contratos encerrados por distrato', 'k-o') +
          card('Empresas sancionadas', san && san.totais ? n(san.totais.qtd) : '—', 'sanções administrativas publicadas', 'k-c') +
          '</div>';
        if (atip.length) {
          h += '<p class="nota-alerta"><strong>Atenção aos valores:</strong> a soma inclui os valores exatamente como estão publicados no portal. ' +
            n(atip.length) + ' contrato(s) têm valor muito acima do usual (o maior é o contrato ' + esc(atip[0].numero) + '/' + esc(atip[0].ano) + ', de ' + esc(atip[0].contratado || 'contratado não informado') + ', com ' + brl(atip[0].valor) + '). ' +
            'Isso pode ser erro de lançamento no portal; confira na fonte oficial antes de usar o número.</p>';
        }
        h += '<div class="duas"><div class="panel"><h3>Por situação</h3>' + barras(con.por_situacao, 'nome', 'valor', { limite: 8, moeda: false }) + '</div>' +
          '<div class="panel"><h3>Por órgão (valor)</h3>' + barras(con.por_orgao, 'nome', 'valor', { limite: 12 }) + '</div></div>' +
          '<div class="panel"><h3>Maiores contratos</h3><ul class="item-lista">' +
          con.top_contratos.slice(0, 8).map(function (x) {
            return '<li class="k-p"><div class="il-corpo"><div class="il-topo"><span class="badge k-p">Contrato ' + esc(x.numero) + '/' + esc(x.ano) + '</span><span>' + esc(x.orgao) + '</span><span class="pill">' + esc(x.situacao) + '</span></div>' +
              '<div class="il-tit">' + esc(x.contratado || 'Contratado não informado') + '</div><p class="il-x">' + esc(x.objeto) + (x.inicio ? ' · vigência ' + esc(dataBR(x.inicio)) + ' a ' + esc(dataBR(x.fim)) : '') + '</p></div>' +
              '<b class="il-val">' + brl(x.valor) + '</b></li>';
          }).join('') + '</ul></div>' +
          '<div class="panel"><h3>Todos os contratos (' + n(ct.qtd) + ')</h3>' +
          caixaFiltro('tab-pcon', 'Buscar por número, órgão, contratado ou objeto', con.por_situacao.map(function (s) { return s.nome; })) +
          '<div class="tabela-wrap compacta" id="tab-pcon"></div>' +
          fonte('Fonte oficial dos contratos:', con.fonte) + '</div></section>';
      }
      if (san && san.itens) {
        h += '<section id="sancoes-palmas"><span class="eye">Portal do Cidadão · sanções</span><h2>Sanções administrativas da Prefeitura de Palmas</h2>' +
          '<p class="lead">Empresas punidas pela Prefeitura de Palmas, com o tipo de sanção, o período e o link para a publicação oficial. Sanção administrativa é uma penalidade aplicada após processo administrativo; não é condenação judicial.</p>' +
          '<div class="cards">' + san.categorias.slice(0, 5).map(function (c, i) {
            return card(esc(c.nome), n(c.valor), 'empresas com essa sanção', ['k-p', 'k-c', 'k-t', 'k-y', 'k-h'][i] || 'k-o');
          }).join('') + '</div>' +
          '<div class="panel"><h3>Empresas sancionadas (' + n(san.totais.qtd) + ')</h3><ul class="item-lista">' +
          san.itens.map(function (x) {
            return '<li class="k-c"><div class="il-corpo"><div class="il-topo"><span class="badge k-c">' + esc(x.sancao) + '</span><span>' + esc(dataBR(x.inicio)) + ' a ' + esc(dataBR(x.termino)) + '</span>' + (x.cnpj ? '<span class="pill">CNPJ ' + esc(x.cnpj) + '</span>' : '') + '</div>' +
              '<div class="il-tit">' + esc(x.nome) + '</div><p class="il-x">' + esc((x.descricao || '').slice(0, 420)) + ((x.descricao || '').length > 420 ? '…' : '') + '</p>' +
              '<p class="il-fonte"><a href="' + esc(san.fonte) + '" target="_blank" rel="noopener">ver na fonte oficial</a>' + (x.link ? ' · ' + esc(x.link) : '') + '</p></div></li>';
          }).join('') + '</ul>' +
          fonte('Fonte oficial das sanções:', san.fonte) + '</div></section>';
      }
      setTimeout(function () {
        if (con && con.itens) {
          tabelaFiltravel('tab-pcon', {
            itens: con.itens, limite: 150,
            chaves: function (x) { return x.numero + ' ' + x.ano + ' ' + x.orgao + ' ' + x.contratado + ' ' + x.objeto + ' ' + x.situacao; },
            filtro: function (x) { return x.situacao || 'Sem informação'; },
            colunas: [{ t: 'Data' }, { t: 'Contrato' }, { t: 'Órgão e objeto' }, { t: 'Contratado' }, { t: 'Situação' }, { t: 'Valor', num: true }],
            linha: function (x) {
              return '<td>' + esc(dataBR(x.data)) + '</td><td><strong>' + esc(x.numero) + '/' + esc(x.ano) + '</strong></td><td>' + esc(x.orgao) + '<br><span class="pill">' + esc(x.objeto) + '</span></td>' +
                '<td>' + esc(x.contratado || '—') + '</td><td>' + esc(x.situacao) + '</td><td class="num"><strong>' + brl(x.valor) + '</strong></td>';
            }
          });
        }
      }, 0);
      return h;
    });
  }

  function paginaTce() {
    return get('tce_to.json').catch(function () { return null; }).then(function (d) {
      if (!d || !d.totais) {
        return '<section><div class="tce-hero"><h2>TCE-TO</h2><p class="aviso">Não foi possível carregar os dados do TCE-TO agora. Tente de novo em alguns segundos.</p></div></section>';
      }
      var t = d.totais, c = d.contratos, l = d.licitacoes, di = d.diarias, sv = d.servidores;
      var fBase = d.fonte || 'https://transparencia.tceto.tc.br/';
      var h = '<section><div class="tce-hero"><span class="eye">Controle externo · dados oficiais</span><h2>TCE-TO — Tribunal de Contas do Estado do Tocantins</h2>' +
        '<p class="lead">O TCE-TO é o órgão que fiscaliza as contas e os gastos do Estado e dos municípios do Tocantins. Aqui estão os contratos, as licitações, as diárias e o quadro de servidores do próprio Tribunal, como publicados no Portal da Transparência do TCE-TO.</p></div>' +
        '<div class="cards">' +
        card('Contratos do TCE-TO', n(t.contratos_qtd), 'valor total ' + brl(t.contratos_valor), 'k-t') +
        card('Licitações', n(t.licitacoes_qtd), 'valor estimado ' + brl(t.licitacoes_estimado), 'k-p') +
        card('Diárias', n(t.diarias_qtd), 'valor ' + brl(t.diarias_valor), 'k-y') +
        card('Servidores ativos', n(t.servidores_qtd), 'quadro de servidores do Tribunal', 'k-l') +
        '</div>' +
        '<p class="fonte">Somas e agrupamentos feitos por este site a partir das listas oficiais. Fonte oficial: <a href="' + esc(fBase) + '" target="_blank" rel="noopener">Portal da Transparência do TCE-TO</a>.</p></section>';

      h += '<section id="tce-contratos"><span class="eye">TCE-TO · contratos</span><h2>Contratos do TCE-TO</h2>' +
        '<div class="duas"><div class="panel"><h3>Por status</h3>' + barras(c.por_status, 'nome', 'valor', { limite: 6, moeda: false }) + '</div>' +
        '<div class="panel"><h3>Por ano (valor)</h3>' + barras(c.por_ano, 'nome', 'valor', { limite: 10 }) + '</div></div>' +
        '<div class="panel"><h3>Por modalidade (valor)</h3>' + barras(c.por_modalidade, 'nome', 'valor', { limite: 10 }) + '</div>' +
        '<div class="panel"><h3>Maiores contratos</h3><ul class="item-lista">' +
        c.itens.slice().sort(function (a, b) { return b.valor - a.valor; }).slice(0, 10).map(function (x) {
          return '<li class="k-t"><div class="il-corpo"><div class="il-topo"><span class="badge k-t">' + esc(x.numero) + '</span><span>' + esc(x.modalidade) + '</span><span class="pill tce">' + esc(x.status) + '</span></div>' +
            '<div class="il-tit">' + (x.finalidade ? esc(x.finalidade) + ' — ' : '') + esc(x.objeto) + '</div><p class="il-x">Vigência até ' + esc(dataBR(x.vigencia)) + ' · ' + esc(x.unidade) + '</p></div>' +
            '<b class="il-val">' + brl(x.valor) + '</b></li>';
        }).join('') + '</ul></div>' +
        '<div class="panel"><h3>Todos os contratos (' + n(t.contratos_qtd) + ')</h3>' +
        caixaFiltro('tab-tcec', 'Buscar por número, modalidade, finalidade ou objeto') +
        '<div class="tabela-wrap compacta" id="tab-tcec"></div>' +
        fonte('Fonte oficial dos contratos:', fBase + 'contrato') + '</div></section>';

      h += '<section id="tce-licitacoes"><span class="eye">TCE-TO · licitações</span><h2>Licitações do TCE-TO</h2>' +
        '<div class="duas"><div class="panel"><h3>Por modalidade</h3>' + barras(l.por_modalidade, 'nome', 'valor', { limite: 10, moeda: false }) + '</div>' +
        '<div class="panel"><h3>Por situação</h3>' + barras(l.por_situacao, 'nome', 'valor', { limite: 8, moeda: false }) + '</div></div>' +
        '<div class="panel"><h3>Todas as licitações (' + n(t.licitacoes_qtd) + ')</h3>' +
        caixaFiltro('tab-tcel', 'Buscar por número, modalidade, situação ou objeto', l.por_modalidade.map(function (m) { return m.nome; })) +
        '<div class="tabela-wrap compacta" id="tab-tcel"></div>' +
        fonte('Fonte oficial das licitações:', fBase + 'licitacao') + '</div></section>';

      h += '<section id="tce-diarias"><span class="eye">TCE-TO · diárias</span><h2>Diárias do TCE-TO</h2>' +
        '<p class="lead">Diárias são valores pagos por dia para cobrir alimentação, transporte e estadia em viagem a serviço. Valor total ' + brl(t.diarias_valor) + ' em ' + n(t.diarias_qtd) + ' diárias.</p>' +
        '<div class="duas"><div class="panel"><h3>Por unidade (valor)</h3>' + barras(di.por_unidade, 'nome', 'valor', { limite: 10 }) + '</div>' +
        '<div class="panel"><h3>Por ano (valor)</h3>' + barras(di.por_ano, 'nome', 'valor', { limite: 8 }) + '</div></div>' +
        '<div class="panel"><h3>Maiores diárias</h3><ul class="item-lista">' +
        di.itens.slice().sort(function (a, b) { return b.valor - a.valor; }).slice(0, 10).map(function (x) {
          return '<li class="k-y"><div class="il-corpo"><div class="il-topo"><span class="badge k-y">' + esc(x.beneficiario) + '</span><span>' + esc(x.cargo) + '</span></div>' +
            '<div class="il-tit">' + esc(x.destino) + '</div><p class="il-x">' + esc(x.historico) + ' · ' + esc(dataBR(x.saida)) + ' a ' + esc(dataBR(x.retorno)) + ' · portaria ' + esc(x.portaria) + '</p></div>' +
            '<b class="il-val">' + brl(x.valor) + '</b></li>';
        }).join('') + '</ul></div>' +
        '<div class="panel"><h3>Buscar diárias</h3>' + caixaFiltro('tab-tced', 'Buscar por beneficiário, destino, unidade ou histórico') +
        '<div class="tabela-wrap compacta" id="tab-tced"></div>' +
        fonte('Fonte oficial das diárias:', fBase + 'execucaoOrcamentaria/diaria') + '</div></section>';

      h += '<section id="tce-servidores"><span class="eye">TCE-TO · pessoas</span><h2>Quadro de servidores do TCE-TO</h2>' +
        '<p class="lead">Servidores ativos do Tribunal, com cargo, lotação, vínculo e data de ingresso. O portal não publica CPF nem salário individual nesta lista.</p>' +
        '<div class="duas"><div class="panel"><h3>Por vínculo</h3>' + barras(sv.por_vinculo, 'nome', 'valor', { limite: 8, moeda: false }) + '</div>' +
        '<div class="panel"><h3>Por lotação</h3>' + barras(sv.por_lotacao, 'nome', 'valor', { limite: 10, moeda: false }) + '</div></div>' +
        '<div class="panel"><h3>Buscar servidores (' + n(t.servidores_qtd) + ')</h3>' +
        caixaFiltro('tab-tces', 'Buscar por nome, cargo ou lotação', sv.por_vinculo.map(function (v) { return v.nome; })) +
        '<div class="tabela-wrap compacta" id="tab-tces"></div>' +
        fonte('Fonte oficial do quadro de servidores:', fBase + 'quadroservidor') + '</div></section>';

      setTimeout(function () {
        tabelaFiltravel('tab-tcec', {
          itens: c.itens.slice().sort(function (a, b) { return (b.vigencia || '').localeCompare(a.vigencia || ''); }), limite: 150,
          chaves: function (x) { return x.numero + ' ' + x.modalidade + ' ' + x.finalidade + ' ' + x.objeto + ' ' + x.status + ' ' + x.unidade; },
          colunas: [{ t: 'Número' }, { t: 'Modalidade / finalidade' }, { t: 'Objeto' }, { t: 'Status' }, { t: 'Vigência' }, { t: 'Valor', num: true }],
          linha: function (x) {
            return '<td><strong>' + esc(x.numero) + '</strong></td><td>' + esc(x.modalidade) + '<br><span class="pill tce">' + esc(x.finalidade) + '</span></td><td>' + esc(x.objeto) + '</td>' +
              '<td>' + esc(x.status) + '</td><td>' + esc(dataBR(x.vigencia)) + '</td><td class="num"><strong>' + brl(x.valor) + '</strong></td>';
          }
        });
        tabelaFiltravel('tab-tcel', {
          itens: l.itens.slice().sort(function (a, b) { return (b.data || '').localeCompare(a.data || ''); }), limite: 150,
          chaves: function (x) { return x.numero + ' ' + x.modalidade + ' ' + x.situacao + ' ' + x.objeto; },
          filtro: function (x) { return x.modalidade; },
          colunas: [{ t: 'Data' }, { t: 'Número' }, { t: 'Modalidade' }, { t: 'Objeto' }, { t: 'Situação' }, { t: 'Valor estimado', num: true }],
          linha: function (x) {
            return '<td>' + esc(dataBR(x.data)) + '</td><td><strong>' + esc(x.numero) + '</strong></td><td>' + esc(x.modalidade) + '</td><td>' + esc(x.objeto) + '</td>' +
              '<td>' + esc(x.situacao) + '</td><td class="num">' + brl(x.valor) + '</td>';
          }
        });
        tabelaFiltravel('tab-tced', {
          itens: di.itens.slice().sort(function (a, b) { return (b.saida || '').localeCompare(a.saida || ''); }), limite: 120,
          chaves: function (x) { return x.beneficiario + ' ' + x.destino + ' ' + x.unidade + ' ' + x.historico + ' ' + x.portaria; },
          colunas: [{ t: 'Beneficiário' }, { t: 'Cargo / unidade' }, { t: 'Destino e motivo' }, { t: 'Período' }, { t: 'Valor', num: true }],
          linha: function (x) {
            return '<td><strong>' + esc(x.beneficiario) + '</strong><br><span class="mut e">Portaria ' + esc(x.portaria) + '</span></td><td>' + esc(x.cargo) + '<br><span class="pill tce">' + esc(x.unidade) + '</span></td>' +
              '<td>' + esc(x.destino) + '<br><span class="mut e">' + esc(x.historico) + '</span></td><td>' + esc(dataBR(x.saida)) + ' a ' + esc(dataBR(x.retorno)) + '</td><td class="num"><strong>' + brl(x.valor) + '</strong></td>';
          }
        });
        tabelaFiltravel('tab-tces', {
          itens: sv.itens, limite: 150,
          chaves: function (x) { return x.nome + ' ' + x.cargo + ' ' + x.lotacao + ' ' + x.vinculo; },
          filtro: function (x) { return x.vinculo; },
          colunas: [{ t: 'Nome' }, { t: 'Cargo' }, { t: 'Lotação' }, { t: 'Vínculo' }, { t: 'Ingresso' }],
          linha: function (x) {
            return '<td><strong>' + esc(x.nome) + '</strong></td><td>' + esc(x.cargo) + '</td><td>' + esc(x.lotacao) + '</td><td><span class="pill tce">' + esc(x.vinculo) + '</span></td><td>' + esc(dataBR(x.ingresso)) + '</td>';
          }
        });
      }, 0);
      return h;
    });
  }

  function paginaFontes() {
    return Promise.all([
      get('meta.json').catch(function () { return null; }),
      get('fontes.json').catch(function () { return null; })
    ]).then(function (r) {
      var m = r[0], fontes = r[1];
      if (m) meta = m;
      var h = '<section><span class="eye">Transparência</span><h2>Fontes e método</h2>' +
        '<p class="sub">Este site só mostra dados publicados por órgãos públicos. Ele não dá nota, não aponta culpa e não usa notícia como fonte de número. Tudo sai do sistema oficial; nada é digitado à mão.</p>' +
        '<div class="panel"><h3>De onde vêm os dados</h3><ul>' +
        '<li><strong>Governo do Tocantins</strong>: Portal da Transparência do Tocantins (transparencia.to.gov.br), coletado por meio do espelho público Contas à Vista – Tocantins, que aponta o link oficial em cada linha.</li>' +
        '<li><strong>Emendas federais no Tocantins</strong>: Portal da Transparência Federal (via Contas à Vista).</li>' +
        '<li><strong>Prefeitura de Palmas</strong>: Portal do Cidadão da Prefeitura (API pública NucleoGov): emendas parlamentares, despesas, diárias, licitações, contratos, aditivos, distratos, sanções administrativas e folha de pagamento dos servidores (mês mais recente).</li>' +
        '<li><strong>Tribunal de Contas do Estado do TO (TCE-TO)</strong>: Portal da Transparência do TCE-TO (transparencia.tceto.tc.br), download público em CSV: contratos, licitações, diárias e quadro de servidores ativos do próprio Tribunal.</li>' +
        '<li><strong>Câmara de Palmas (2025–2026)</strong>: sistema legislativo Nexlegis (palmas.nexlegis.com.br), API pública: proposições, vereadores, fotos e presenças.</li>' +
        '<li><strong>Câmara de Palmas (2022–2024)</strong>: SAPL (sapl.palmas.to.leg.br), API pública.</li>' +
        '<li><strong>Folha de pagamento da Câmara de Palmas</strong>: portal oficial da Câmara (acessoainformacao.palmas.to.leg.br, sistema NucleoGov), API pública: subsídio dos vereadores, servidores e equipe de cada gabinete, mês a mês.</li>' +
        '<li><strong>Prefeituras e câmaras do interior (NucleoGov)</strong>: 41 portais de acesso à informação confirmados no catálogo (22 prefeituras e 19 câmaras), no mesmo sistema do Portal do Cidadão de Palmas. O robô lê a API pública de cada um: despesas, diárias, licitações, contratos, sanções, emendas e folha. O que o portal não publica na API fica como "sem dados". Veja a aba <a href="#municipios">Municípios e câmaras do interior</a>.</li>' +
        '<li><strong>Assembleia Legislativa do TO</strong>: página oficial de deputados (al.to.leg.br/perfil) e SAPL da ALETO (sapl.al.to.leg.br), API pública.</li>' +
        '<li><strong>Quem Resolve? (contatos, comissões e eleitos)</strong>: iniciativa cívica independente que reúne dados dos portais oficiais. O robô lê as páginas públicas do Tocantins: os 24 vereadores de Palmas, os 24 deputados estaduais, os 8 deputados federais, os eleitos de 2026 e os textos "Entenda". Cada parlamentar traz o link do perfil oficial; quando o Quem Resolve? divergir da fonte oficial, vale a fonte oficial.</li>' +
        '<li><strong>Salários e verbas</strong>: leis, decretos e o Manual do Parlamentar, com o link de cada norma; folha real da Câmara de Palmas e da Prefeitura de Palmas coletada dos portais oficiais.</li></ul></div>' +
        '<div class="panel"><h3>O que é soma feita por este site</h3>' +
        '<p>Somas e agrupamentos (por órgão, por área, por autor, por mês, por grupo) são contas feitas por este site a partir das listas oficiais. ' +
        'Onde existe um total publicado pelo próprio órgão, ele é mostrado como publicado. Um número calculado nunca é apresentado como se fosse publicado pelo órgão.</p></div>' +
        '<div class="panel"><h3>Quando o robô coleta</h3>' +
        '<p>O robô coleta <strong>1 ou 2 vezes por dia, em horários sorteados</strong>, com pelo menos <strong>4 horas</strong> de intervalo entre uma coleta e a seguinte. ' +
        'O GitHub dispara a verificação a cada hora; o script decide se é hora de coletar. ' +
        'Se a coleta falhar, ele tenta de novo depois de <strong>3 a 5 horas</strong>. O GitHub pode atrasar alguns minutos. ' +
        'Se a coleta vier incompleta, o site mantém a última versão boa.</p></div>' +
        '<div class="panel"><h3>Limites conhecidos</h3><ul>' +
        '<li>Os dados de 2026 são parciais: dependem do que cada portal já publicou na data da coleta.</li>' +
        '<li>O Contas à Vista entrega até 200 mil lançamentos por consulta. Para 2026, o site baixa o ano em quatro partes (um trimestre por vez).</li>' +
        '<li>O SAPL da Câmara de Palmas tem proposições até 2024; as de 2025–2026 estão no Nexlegis.</li>' +
        '<li>O Nexlegis não informa o partido dos vereadores no cadastro; o site mostra a sigla quando a biografia oficial cita e avisa quando não cita. Para os 24 vereadores em exercício, o partido e as comissões aparecem no painel do Quem Resolve? (dados do portal oficial da Câmara, coletados em outubro de 2026). O site da Câmara (palmas.to.leg.br) também não mostra o partido nas páginas dos vereadores, e a filiação do SAPL está desatualizada.</li>' +
        '<li>Emendas de deputados estaduais (emendas estaduais) ainda não são coletadas: o sistema TransfereTO/SEPLAN não respondeu ao robô.</li>' +
        '<li>Salários: o site mostra o subsídio fixado em lei/decreto e as folhas reais da Câmara de Palmas e da Prefeitura de Palmas (aba Salários). A folha da Prefeitura é do mês mais recente publicado no Portal do Cidadão; a busca guarda os 150 maiores salários e o portal tem a lista completa. A folha do Estado bloqueia acesso automatizado; a da ALETO exige captcha.</li>' +
        '<li>Contratos da Prefeitura de Palmas: a soma total inclui valores exatamente como estão publicados no portal, e alguns contratos antigos têm valores muito acima do usual (ex.: contrato 015/2019, de R$ 201,9 bilhões). O site não corrige nem altera o valor oficial; mostra um aviso na aba Palmas. Somas de contratos sem esses registros não são feitas pelo site.</li>' +
        '<li>Contratos do TCE-TO: o Tribunal publica 1.239 contratos com status e vigência; os valores são somados como publicados, sem correção. A hora das licitações vem malformada no CSV oficial e não é exibida.</li>' +
        '<li>Verba indenizatória dos deputados estaduais está publicada só em PDF no site da ALETO; o site não lê esses PDFs.</li>' +
        '<li>Fórum: os recados ficam numa tabela do Supabase (banco de dados online) e qualquer pessoa lê e escreve sem conta. O site não edita nem apaga; a remoção de recado irregular é feita pelo painel do projeto no Supabase.</li>' +
        '<li>Sites que não responderam ao robô (tempo esgotado) e ficaram fora: transparencia.to.gov.br, portaldatransparencia.palmas.to.gov.br, dadosabertos.palmas.to.gov.br, diariooficial.palmas.to.gov.br e legislativo.palmas.to.gov.br (portal antigo da Câmara).</li>' +
        '<li>Portal da Transparência Federal (portaldatransparencia.gov.br/localidades/1721000-palmas): mostra captcha para robôs; a API oficial pede uma chave pedida por e-mail. O radar do Atricon (radardatransparencia.atricon.org.br) é de terceiros e bloqueou o robô (403). Ficaram como links de consulta.</li>' +
        '<li>Previpalmas (previpalmas.to.gov.br/transparencia): portal oficial da previdência municipal; não tem dados abertos coletados pelo robô.</li>' +
        '<li>Verba indenizatória/Codap dos vereadores: fica no sistema Prodata (prodata.palmas.to.gov.br), que bloqueou o robô (403).</li>' +
        '<li>Valor previsto de emenda não é valor pago. Empenhado é reserva; liquidado é serviço entregue; pago é dinheiro que saiu.</li>' +
        '<li>Dado ausente não é falta: se o portal não registrou algo, o site não acusa ninguém.</li></ul></div>' +
        '<div class="panel"><h3>Mais fontes oficiais testadas para o banco de dados</h3>' +
        '<p>O robô testou fontes públicas em cinco rodadas em 25/12/2026. O TCE-TO e o Portal do Cidadão de Palmas já estão integrados à coleta e ao site; as demais responderam e podem entrar nas próximas coletas. Na 5ª rodada, o robô testou mais 252 endereços (órgãos federais, organismos internacionais e portais de dados abertos de outros governos) e o catálogo chegou a 693 fontes oficiais em 19 categorias. Ao todo foram 1.567 endereços candidatos. As que bloquearam o robô ficam como links para consulta manual.</p>' +
        '<h4>Já integradas</h4><ul>' +
        '<li><a href="https://transparencia.tceto.tc.br/" target="_blank" rel="noopener">Tribunal de Contas do Estado do TO (TCE-TO)</a> — contratos, licitações, diárias e quadro de servidores ativos do próprio Tribunal (CSV público). Folha de servidores e membros, cargos comissionados, convênios e obras ficam como links de consulta.</li>' +
        '<li><a href="https://acessoainformacao.palmas.to.gov.br/" target="_blank" rel="noopener">Portal do Cidadão da Prefeitura de Palmas</a> — contratos, aditivos, distratos, sanções administrativas e folha de pagamento dos servidores (API pública). Emendas estaduais recebidas, dispensas e padrão remuneratório ficam como links de consulta.</li>' +
        '</ul><h4>Responderam e podem ser usadas nas próximas coletas</h4><ul>' +
        '<li><a href="https://legis.senado.leg.br/dadosabertos/" target="_blank" rel="noopener">Senado Federal — Dados Abertos</a> — senadores do TO, votações, matérias e discursos, em XML aberto.</li>' +
        '<li><a href="https://dadosabertos.camara.leg.br/" target="_blank" rel="noopener">Câmara dos Deputados — Dados Abertos</a> — API pública com deputados federais do TO, proposições, discursos e despesas da cota parlamentar.</li>' +
        '<li><a href="https://dadosabertos.tse.jus.br/" target="_blank" rel="noopener">TSE — Dados Abertos</a> — resultados das eleições de 2026 no TO, candidaturas, bens e prestação de contas de campanha.</li>' +
        '<li><a href="https://siconfi.tesouro.gov.br/" target="_blank" rel="noopener">SICONFI / Tesouro Nacional</a> — receitas, despesas, dívida e contas anuais declaradas pelo Estado do TO e pelos municípios (RREO, RGF e DCA).</li>' +
        '<li><a href="https://portaldatransparencia.defensoria.to.def.br/" target="_blank" rel="noopener">Defensoria Pública do Estado do TO</a> — despesas, licitações, contratos, convênios, diárias e folha da Defensoria.</li>' +
        '<li><a href="https://previpalmas.to.gov.br/transparencia" target="_blank" rel="noopener">Previpalmas</a> — pagamentos, diárias, contratos e folha do instituto de previdência dos servidores de Palmas.</li>' +
        '<li><a href="https://pncp.gov.br/" target="_blank" rel="noopener">PNCP — Portal Nacional de Contratações Públicas</a> — API pública de licitações e contratos de todos os entes; hoje o site usa o PNCP por meio do Contas à Vista.</li>' +
        '<li><a href="https://www.gov.br/inep/pt-br/acesso-a-informacao/dados-abertos" target="_blank" rel="noopener">INEP — Dados Abertos</a> — Censo Escolar, IDEB e indicadores da educação no TO e em Palmas.</li>' +
        '<li><a href="https://dadosabertos.aneel.gov.br/" target="_blank" rel="noopener">ANEEL — Dados Abertos</a> — fiscalização e reclamações das distribuidoras de energia que atendem o Tocantins.</li>' +
        '<li><a href="https://www.gov.br/cgu/pt-br/acesso-a-informacao/dados-abertos" target="_blank" rel="noopener">CGU — Dados Abertos</a> — cadastros de empresas punidas (CEIS/CNEP), obras e despesas federais.</li>' +
        '<li><a href="https://servicodados.ibge.gov.br/api/v1/localidades/estados/TO/municipios" target="_blank" rel="noopener">IBGE — API de localidades</a> — população e lista oficial dos 139 municípios do TO (o site do IBGE bloqueou o robô; a API respondeu).</li>' +
        '<li><a href="https://datasus.saude.gov.br/" target="_blank" rel="noopener">DATASUS</a> — dados de saúde do TO e de Palmas (internações, leitos, cobertura).</li>' +
        '</ul><h4>Novas fontes que responderam (2ª rodada, 25/12/2026)</h4><ul>' +
        '<li><a href="https://cigma.to.gov.br/" target="_blank" rel="noopener">CIGMA / SEMARH-TO</a> — dados ambientais oficiais do Tocantins: focos de queimadas, área queimada, desmatamento (DETER, PRODES e MapBiomas), CAR, autorização de exploração florestal e recursos hídricos, com painéis e exportação em CSV (ex.: ranking de desmatamento por município). Fonte do próprio Estado; respondeu ao robô.</li>' +
        '<li><a href="https://transparencia.araguaina.to.gov.br/" target="_blank" rel="noopener">Prefeitura de Araguaína — Portal da Transparência</a> — diárias, despesas, licitações, obras e a página de Dados Abertos e Estatísticas (plataforma Barco Digital, com API própria em api-araguaina.barcodigital.com.br); respondeu ao robô.</li>' +
        '<li><a href="https://transparencia.gurupi.to.gov.br/" target="_blank" rel="noopener">Prefeitura de Gurupi — Portal da Transparência</a> — despesas, diárias, licitações, contratos, folha e diário oficial; as páginas responderam ao robô.</li>' +
        '<li><a href="https://acessoainformacao.araguaina.to.leg.br/" target="_blank" rel="noopener">Câmaras de Araguaína</a>, <a href="https://acessoainformacao.gurupi.to.leg.br/" target="_blank" rel="noopener">Gurupi</a> e <a href="https://acessoainformacao.paraisodotocantins.to.leg.br/" target="_blank" rel="noopener">Paraíso do TO</a> — usam o mesmo sistema NucleoGov do Portal do Cidadão de Palmas; a API pública respondeu (estrutura organizacional e as demais rotas no padrão do Portal do Cidadão).</li>' +
        '<li><a href="https://portonacional.to.leg.br/apidata" target="_blank" rel="noopener">Câmara de Porto Nacional</a> — API pública Interlegis (processo legislativo, transparência, ouvidoria e /apidata); respondeu em JSON.</li>' +
        '<li><a href="https://www.tre-to.jus.br/transparencia-e-prestacao-de-contas/dados-abertos" target="_blank" rel="noopener">TRE-TO — Dados Abertos</a> — API pública (dadosabertos-api.tre-to.jus.br) com metadados e consulta de processos; respondeu.</li>' +
        '<li><a href="https://dados.ifto.edu.br/" target="_blank" rel="noopener">IFTO — Portal de Dados Abertos</a> — catálogo CKAN com docentes, cursos, disciplinas e setores; a API respondeu.</li>' +
        '<li><a href="https://www.uft.edu.br/transparencia" target="_blank" rel="noopener">UFT — Transparência</a> — o portal respondeu ao robô; a página de dados ainda precisa de conferência.</li>' +
        '<li><a href="https://portaldatransparencia.defensoria.to.def.br/dados-abertos" target="_blank" rel="noopener">Defensoria Pública do TO — Dados Abertos</a> — o portal e a página de dados abertos responderam; a coleta dos arquivos ainda precisa de conferência.</li>' +
        '<li><a href="https://pncp.gov.br/api/consulta/v1/contratacoes/publicacao" target="_blank" rel="noopener">PNCP — API pública</a> — consulta direta de contratações e órgãos respondeu sem chave; hoje o site usa o PNCP por meio do Contas à Vista.</li>' +
        '<li><a href="https://dadosabertos.compras.gov.br/" target="_blank" rel="noopener">Compras.gov.br — API de Dados Abertos</a> — compras e contratos federais (SIASG) em API REST pública; respondeu sem chave.</li>' +
        '<li><a href="https://portal.tcu.gov.br/dados-abertos/" target="_blank" rel="noopener">TCU — Dados Abertos</a> — o portal respondeu; os arquivos de download ficam no dados.gov.br, que bloqueou o robô.</li>' +
        '<li><a href="https://terrabrasilis.dpi.inpe.br/" target="_blank" rel="noopener">INPE — TerraBrasilis</a> e <a href="https://data.inpe.br/queimadas/dados-abertos/index.html" target="_blank" rel="noopener">focos de queimadas em CSV</a> — o TerraBrasilis respondeu; o INPE publica focos de queimadas e desmatamento em arquivos abertos.</li>' +
        '<li>Páginas de dados abertos do Gov.br que responderam: <a href="https://www.gov.br/ibama/pt-br/acesso-a-informacao/dados-abertos" target="_blank" rel="noopener">IBAMA</a>, <a href="https://www.gov.br/icmbio/pt-br/acesso-a-informacao/dados-abertos" target="_blank" rel="noopener">ICMBio</a>, <a href="https://www.gov.br/ana/pt-br/acesso-a-informacao/dados-abertos" target="_blank" rel="noopener">ANA</a>, <a href="https://www.gov.br/anm/pt-br/acesso-a-informacao/dados-abertos" target="_blank" rel="noopener">ANM</a>, <a href="https://www.gov.br/incra/pt-br/acesso-a-informacao/dados-abertos" target="_blank" rel="noopener">INCRA</a>, <a href="https://www.gov.br/dnit/pt-br/acesso-a-informacao/dados-abertos" target="_blank" rel="noopener">DNIT</a>, <a href="https://www.gov.br/antt/pt-br/acesso-a-informacao/dados-abertos" target="_blank" rel="noopener">ANTT</a>, <a href="https://www.gov.br/fnde/pt-br/acesso-a-informacao/dados-abertos" target="_blank" rel="noopener">FNDE</a>, <a href="https://www.gov.br/mec/pt-br/acesso-a-informacao/dados-abertos" target="_blank" rel="noopener">MEC</a>, <a href="https://www.gov.br/saude/pt-br/acesso-a-informacao/dados-abertos" target="_blank" rel="noopener">Ministério da Saúde</a> e <a href="https://www.gov.br/cidades/pt-br/acesso-a-informacao/dados-abertos" target="_blank" rel="noopener">SNIS/Cidades</a>. Os arquivos desses órgãos ficam no dados.gov.br, que bloqueou o robô; só entram no site depois de conferir o download direto. IBGE, TSE, ANEEL, INEP e CGU responderam de novo.</li>' +
        '</ul><h4>Novas fontes que responderam (3ª rodada, 25/12/2026)</h4><ul>' +
        '<li><a href="https://apisidra.ibge.gov.br/" target="_blank" rel="noopener">IBGE — API do SIDRA</a> — tabelas de população, PIB, agropecuária e outros indicadores por município do TO, em JSON; respondeu.</li>' +
        '<li><a href="https://servicodados.ibge.gov.br/api/v3/malhas/estados/TO" target="_blank" rel="noopener">IBGE — API de malhas</a> — contornos oficiais do Estado e dos municípios do TO (GeoJSON); respondeu.</li>' +
        '<li><a href="https://servicodados.ibge.gov.br/api/v2/censos/nomes/" target="_blank" rel="noopener">IBGE — API de nomes</a> — frequência de nomes no Censo, filtrada pelo TO; respondeu.</li>' +
        '<li><a href="https://servicodados.ibge.gov.br/api/v3/agregados" target="_blank" rel="noopener">IBGE — API de agregados</a> — catálogo de pesquisas e indicadores do IBGE por município; respondeu.</li>' +
        '<li><a href="https://api.bcb.gov.br/dados/serie/" target="_blank" rel="noopener">Banco Central — API do SGS</a> — séries oficiais de inflação, juros, câmbio e crédito, em JSON; respondeu.</li>' +
        '<li><a href="https://olinda.bcb.gov.br/olinda/servico/" target="_blank" rel="noopener">Banco Central — Olinda (PTAX)</a> — cotações oficiais de câmbio e outras séries; respondeu.</li>' +
        '<li><a href="https://dadosabertos.bcb.gov.br/" target="_blank" rel="noopener">Banco Central — Dados Abertos (CKAN)</a> — catálogo de dados do BCB com API pública; respondeu.</li>' +
        '<li><a href="https://www.tesourotransparente.gov.br/ckan/" target="_blank" rel="noopener">Tesouro Transparente — CKAN</a> — catálogo de dados da dívida, do orçamento e das contas públicas; respondeu.</li>' +
        '<li><a href="https://comexstat.mdic.gov.br/" target="_blank" rel="noopener">Comex Stat (MDIC)</a> — exportações e importações por município e produto; respondeu.</li>' +
        '<li><a href="https://www.gov.br/mdic/pt-br/acesso-a-informacao/dados-abertos" target="_blank" rel="noopener">MDIC — Dados Abertos</a> — comércio exterior, indústria e propriedade intelectual; respondeu.</li>' +
        '<li><a href="https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos" target="_blank" rel="noopener">ANP — Dados Abertos</a> — combustíveis, royalties e fiscalização do petróleo; respondeu.</li>' +
        '<li><a href="https://www.gov.br/anac/pt-br/acesso-a-informacao/dados-abertos" target="_blank" rel="noopener">ANAC — Dados Abertos</a> — aviação civil (aeroportos, voos, passageiros), com catálogo em sistemas.anac.gov.br/dadosabertos; respondeu.</li>' +
        '<li><a href="https://www.dpu.def.br/transparencia" target="_blank" rel="noopener">Defensoria Pública da União (DPU)</a> — despesas, contratos, licitações e folha da Defensoria federal; respondeu.</li>' +
        '<li><a href="https://www.ipeadata.gov.br/api/odata4" target="_blank" rel="noopener">IPEA — API do Ipeadata</a> — séries econômicas e sociais do Estado e dos municípios; respondeu.</li>' +
        '<li><a href="https://www.gov.br/conab/pt-br" target="_blank" rel="noopener">CONAB</a> — safras, estoques e preços agrícolas; respondeu.</li>' +
        '<li><a href="https://www.gov.br/cemaden/pt-br" target="_blank" rel="noopener">Cemaden</a> — alertas e dados de desastres naturais; respondeu.</li>' +
        '<li><a href="https://www.gov.br/florestal/pt-br/assuntos/sistema-nacional-de-informacoes-florestais" target="_blank" rel="noopener">SNIF / Serviço Florestal Brasileiro</a> — inventário florestal e dados de manejo; respondeu.</li>' +
        '<li><a href="https://www.gov.br/dnocs/pt-br" target="_blank" rel="noopener">DNOCS</a> — obras, açudes e programas do Departamento Nacional de Obras Contra as Secas; respondeu.</li>' +
        '<li><a href="https://www.gov.br/trabalho-e-emprego/pt-br/acesso-a-informacao/dados-abertos" target="_blank" rel="noopener">MTE — Dados Abertos</a> — emprego e trabalho (CAGED e RAIS); respondeu.</li>' +
        '<li><a href="https://www.gov.br/previdencia/pt-br/acesso-a-informacao/dados-abertos" target="_blank" rel="noopener">Ministério da Previdência — Dados Abertos</a> — benefícios e arrecadação previdenciária; respondeu.</li>' +
        '<li><a href="https://justica-em-numeros.cnj.jus.br/" target="_blank" rel="noopener">CNJ — Justiça em Números</a> — painel oficial de processos e despesas do Judiciário; respondeu.</li>' +
        '<li><a href="https://portal.inmet.gov.br/" target="_blank" rel="noopener">INMET</a> e <a href="https://apitempo.inmet.gov.br/estacoes/T" target="_blank" rel="noopener">API de estações</a> — clima e chuva nas estações do TO; responderam.</li>' +
        '<li><a href="https://www.snirh.gov.br/hidroweb/apresentacao" target="_blank" rel="noopener">ANA — HidroWeb / SNIRH</a> — série histórica de rios e chuvas; respondeu.</li>' +
        '<li><a href="https://dadosabertos.tse.jus.br/api/3/action/package_search?rows=1" target="_blank" rel="noopener">TSE — API do catálogo de dados abertos (CKAN)</a> — pacotes de eleições e candidaturas em JSON; respondeu.</li>' +
        '<li><a href="https://transparencia.bernardosayao.to.gov.br/" target="_blank" rel="noopener">Prefeitura de Bernardo Sayão</a> — portal de transparência com licitações, despesas, receitas e servidores; respondeu.</li>' +
        '<li><a href="https://transparencia.brasilandiadotocantins.to.gov.br/" target="_blank" rel="noopener">Prefeitura de Brasilândia do Tocantins</a> — portal de transparência com licitações, contratos, folha, diárias, despesas, receitas, servidores e dados abertos; respondeu.</li>' +
        '<li><a href="https://transparencia.buritidotocantins.to.gov.br/" target="_blank" rel="noopener">Prefeitura de Buriti do Tocantins</a> — portal de transparência com licitações, contratos, folha, diárias, despesas, receitas, servidores e dados abertos; respondeu.</li>' +
        '<li><a href="https://transparencia.carrascobonito.to.gov.br/" target="_blank" rel="noopener">Prefeitura de Carrasco Bonito</a> — portal de transparência com licitações, contratos, folha, diárias, despesas, receitas, servidores e dados abertos; respondeu.</li>' +
        '<li><a href="https://transparencia.chapadadanatividade.to.gov.br/" target="_blank" rel="noopener">Prefeitura de Chapada da Natividade</a> — portal de transparência com licitações, contratos, folha, diárias, despesas, receitas, servidores e dados abertos; respondeu.</li>' +
        '<li><a href="https://transparencia.figueiropolis.to.gov.br/" target="_blank" rel="noopener">Prefeitura de Figueirópolis</a> — portal de transparência com licitações, contratos, folha, diárias, despesas, receitas, servidores e dados abertos; respondeu.</li>' +
        '<li><a href="https://transparencia.itacaja.to.gov.br/" target="_blank" rel="noopener">Prefeitura de Itacajá</a> — portal de transparência com licitações, contratos, folha, diárias, despesas, receitas, servidores e dados abertos; respondeu.</li>' +
        '<li><a href="https://transparencia.lagoadotocantins.to.gov.br/" target="_blank" rel="noopener">Prefeitura de Lagoa do Tocantins</a> — portal de transparência com licitações, contratos, folha, diárias, despesas, receitas, servidores e dados abertos; respondeu.</li>' +
        '<li><a href="https://transparencia.portonacional.to.gov.br/" target="_blank" rel="noopener">Prefeitura de Porto Nacional</a> — portal de transparência (esic.portonacional.to.gov.br) com licitações, contratos, folha, diárias, despesas, receitas e servidores; respondeu.</li>' +
        '<li><a href="https://transparencia.pugmil.to.gov.br/" target="_blank" rel="noopener">Prefeitura de Pugmil</a> — portal de transparência com licitações, contratos, folha, diárias, despesas, receitas, servidores e dados abertos; respondeu.</li>' +
        '<li><a href="https://transparencia.riosono.to.gov.br/" target="_blank" rel="noopener">Prefeitura de Rio Sono</a> — portal de transparência com licitações, contratos, folha, diárias, despesas, receitas, servidores e dados abertos; respondeu.</li>' +
        '<li><a href="https://transparencia.sampaio.to.gov.br/" target="_blank" rel="noopener">Prefeitura de Sampaio</a> — portal de transparência com licitações, contratos, folha, diárias, despesas, receitas, servidores e dados abertos; respondeu.</li>' +
        '<li><a href="https://transparencia.tabocao.to.gov.br/" target="_blank" rel="noopener">Prefeitura de Tabocão</a> — portal de transparência com licitações, contratos, diárias, despesas, receitas, servidores e dados abertos; respondeu.</li>' +
        '<li><strong>Prefeituras com API NucleoGov confirmada (21)</strong> — mesmo sistema do Portal do Cidadão de Palmas, com API pública de contratos, licitações, folha, diárias e despesas: ' +
        '<a href="https://acessoainformacao.alvorada.to.gov.br/" target="_blank" rel="noopener">Alvorada</a>, ' +
        '<a href="https://acessoainformacao.araguacu.to.gov.br/" target="_blank" rel="noopener">Araguaçu</a>, ' +
        '<a href="https://acessoainformacao.brejinhodenazare.to.gov.br/" target="_blank" rel="noopener">Brejinho de Nazaré</a>, ' +
        '<a href="https://acessoainformacao.duere.to.gov.br/" target="_blank" rel="noopener">Dueré</a>, ' +
        '<a href="https://acessoainformacao.formosodoaraguaia.to.gov.br/" target="_blank" rel="noopener">Formoso do Araguaia</a>, ' +
        '<a href="https://acessoainformacao.goiatins.to.gov.br/" target="_blank" rel="noopener">Goiatins</a>, ' +
        '<a href="https://acessoainformacao.ipueiras.to.gov.br/" target="_blank" rel="noopener">Ipueiras</a>, ' +
        '<a href="https://acessoainformacao.itapiratins.to.gov.br/" target="_blank" rel="noopener">Itapiratins</a>, ' +
        '<a href="https://acessoainformacao.juarina.to.gov.br/" target="_blank" rel="noopener">Juarina</a>, ' +
        '<a href="https://acessoainformacao.natividade.to.gov.br/" target="_blank" rel="noopener">Natividade</a>, ' +
        '<a href="https://acessoainformacao.palmeiropolis.to.gov.br/" target="_blank" rel="noopener">Palmeirópolis</a>, ' +
        '<a href="https://acessoainformacao.parana.to.gov.br/" target="_blank" rel="noopener">Paranã</a>, ' +
        '<a href="https://acessoainformacao.pindoramadotocantins.to.gov.br/" target="_blank" rel="noopener">Pindorama do Tocantins</a>, ' +
        '<a href="https://acessoainformacao.sandolandia.to.gov.br/" target="_blank" rel="noopener">Sandolândia</a>, ' +
        '<a href="https://acessoainformacao.santaritadotocantins.to.gov.br/" target="_blank" rel="noopener">Santa Rita do Tocantins</a>, ' +
        '<a href="https://acessoainformacao.saomigueldotocantins.to.gov.br/" target="_blank" rel="noopener">São Miguel do Tocantins</a>, ' +
        '<a href="https://acessoainformacao.saovalerio.to.gov.br/" target="_blank" rel="noopener">São Valério</a>, ' +
        '<a href="https://acessoainformacao.sucupira.to.gov.br/" target="_blank" rel="noopener">Sucupira</a>, ' +
        '<a href="https://acessoainformacao.tupiratins.to.gov.br/" target="_blank" rel="noopener">Tupiratins</a>, ' +
        '<a href="https://acessoainformacao.wanderlandia.to.gov.br/" target="_blank" rel="noopener">Wanderlândia</a> e ' +
        '<a href="https://acessoainformacao.xambioa.to.gov.br/" target="_blank" rel="noopener">Xambioá</a>. A API respondeu em todas.</li>' +
        '<li><strong>Câmaras com API NucleoGov confirmada (15)</strong> — mesmo sistema do Portal do Cidadão de Palmas, com API pública de contratos, licitações, folha, diárias e despesas: ' +
        '<a href="https://acessoainformacao.araguacema.to.leg.br/" target="_blank" rel="noopener">Araguacema</a>, ' +
        '<a href="https://acessoainformacao.brejinhodenazare.to.leg.br/" target="_blank" rel="noopener">Brejinho de Nazaré</a>, ' +
        '<a href="https://acessoainformacao.cachoeirinha.to.leg.br/" target="_blank" rel="noopener">Cachoeirinha</a>, ' +
        '<a href="https://acessoainformacao.cariridotocantins.to.leg.br/" target="_blank" rel="noopener">Cariri do Tocantins</a>, ' +
        '<a href="https://acessoainformacao.figueiropolis.to.leg.br/" target="_blank" rel="noopener">Figueirópolis</a>, ' +
        '<a href="https://acessoainformacao.formosodoaraguaia.to.leg.br/" target="_blank" rel="noopener">Formoso do Araguaia</a>, ' +
        '<a href="https://acessoainformacao.ipueiras.to.leg.br/" target="_blank" rel="noopener">Ipueiras</a>, ' +
        '<a href="https://acessoainformacao.jaudotocantins.to.leg.br/" target="_blank" rel="noopener">Jaú do Tocantins</a>, ' +
        '<a href="https://acessoainformacao.palmeiropolis.to.leg.br/" target="_blank" rel="noopener">Palmeirópolis</a>, ' +
        '<a href="https://acessoainformacao.parana.to.leg.br/" target="_blank" rel="noopener">Paranã</a>, ' +
        '<a href="https://acessoainformacao.pontealtadotocantins.to.leg.br/" target="_blank" rel="noopener">Ponte Alta do Tocantins</a>, ' +
        '<a href="https://acessoainformacao.santaritadotocantins.to.leg.br/" target="_blank" rel="noopener">Santa Rita do Tocantins</a>, ' +
        '<a href="https://acessoainformacao.saomigueldotocantins.to.leg.br/" target="_blank" rel="noopener">São Miguel do Tocantins</a>, ' +
        '<a href="https://acessoainformacao.sucupira.to.leg.br/" target="_blank" rel="noopener">Sucupira</a> e ' +
        '<a href="https://acessoainformacao.tupiratins.to.leg.br/" target="_blank" rel="noopener">Tupiratins</a>. A API respondeu em todas.</li>' +
        '<li><strong>Portais de transparência em JavaScript que responderam (17)</strong> — a página inicial do portal abriu nas prefeituras de ' +
        '<a href="https://transparencia.abreulandia.to.gov.br/" target="_blank" rel="noopener">Abreulândia</a>, ' +
        '<a href="https://transparencia.araguacema.to.gov.br/" target="_blank" rel="noopener">Araguacema</a>, ' +
        '<a href="https://transparencia.arraias.to.gov.br/" target="_blank" rel="noopener">Arraias</a>, ' +
        '<a href="https://transparencia.barrolandia.to.gov.br/" target="_blank" rel="noopener">Barrolândia</a>, ' +
        '<a href="https://transparencia.caseara.to.gov.br/" target="_blank" rel="noopener">Caseara</a>, ' +
        '<a href="https://transparencia.conceicaodotocantins.to.gov.br/" target="_blank" rel="noopener">Conceição do Tocantins</a>, ' +
        '<a href="https://transparencia.cristalandia.to.gov.br/" target="_blank" rel="noopener">Cristalândia</a>, ' +
        '<a href="https://transparencia.fatima.to.gov.br/" target="_blank" rel="noopener">Fátima</a>, ' +
        '<a href="https://transparencia.guarai.to.gov.br/" target="_blank" rel="noopener">Guaraí</a>, ' +
        '<a href="https://transparencia.nazare.to.gov.br/" target="_blank" rel="noopener">Nazaré</a>, ' +
        '<a href="https://transparencia.novarosalandia.to.gov.br/" target="_blank" rel="noopener">Nova Rosalândia</a>, ' +
        '<a href="https://transparencia.novoacordo.to.gov.br/" target="_blank" rel="noopener">Novo Acordo</a>, ' +
        '<a href="https://transparencia.pedroafonso.to.gov.br/" target="_blank" rel="noopener">Pedro Afonso</a>, ' +
        '<a href="https://transparencia.presidentekennedy.to.gov.br/" target="_blank" rel="noopener">Presidente Kennedy</a>, ' +
        '<a href="https://transparencia.santaterezadotocantins.to.gov.br/" target="_blank" rel="noopener">Santa Tereza do Tocantins</a>, ' +
        '<a href="https://transparencia.silvanopolis.to.gov.br/" target="_blank" rel="noopener">Silvanópolis</a> e ' +
        '<a href="https://transparencia.tocantinopolis.to.gov.br/" target="_blank" rel="noopener">Tocantinópolis</a>. A coleta dos dados desses portais ainda precisa de conferência (as páginas carregam por JavaScript).</li>' +
        '</ul>' +
        '<h4>Bloquearam o robô (ficam como links de consulta)</h4><ul>' +
        '<li><a href="https://www.transparencia.to.gov.br/" target="_blank" rel="noopener">Portal da Transparência do TO</a> — não respondeu de fora do Brasil; os dados estaduais entram pelo Contas à Vista.</li>' +
        '<li><a href="https://dadosabertos.palmas.to.gov.br/" target="_blank" rel="noopener">Dados Abertos de Palmas</a> e <a href="http://integracao.palmas.to.gov.br/apirest/" target="_blank" rel="noopener">API antiga (integracao.palmas.to.gov.br)</a> — não responderam.</li>' +
        '<li><a href="https://diariooficial.to.gov.br/" target="_blank" rel="noopener">Diário Oficial do TO</a> — não respondeu.</li>' +
        '<li><a href="https://www.mpto.mp.br/transparencia" target="_blank" rel="noopener">Ministério Público do TO</a> e <a href="https://www.tjto.jus.br/transparencia" target="_blank" rel="noopener">Tribunal de Justiça do TO</a> — bloquearam o robô (403).</li>' +
        '<li><a href="https://dados.gov.br/" target="_blank" rel="noopener">dados.gov.br</a>, <a href="https://portaldatransparencia.gov.br/" target="_blank" rel="noopener">Portal da Transparência Federal</a> e <a href="https://api.portaldatransparencia.gov.br/" target="_blank" rel="noopener">sua API</a> — pedem chave de acesso.</li>' +
        '<li><a href="https://www.trt10.jus.br/" target="_blank" rel="noopener">TRT da 10ª Região</a> (403), <a href="https://www.anatel.gov.br/dadosabertos/" target="_blank" rel="noopener">ANATEL</a> (403) e FUNAI (401) — bloquearam o robô.</li>' +
        '<li>Naturatins, ATR-TO, Jucetins, Tocantins Parcerias, SSP-TO e Receita Federal (CNPJ) — não responderam (tempo esgotado). A API nova do DATASUS recusou a conexão; os dados de saúde ficam como link.</li>' +
        '<li>Na 3ª rodada: CAPES, SICAR, Embrapa e UFNT (tempo esgotado); OpenDataSUS e BNDES (conexão recusada); Codevasf e Caixa (403); TST (202); CNJ, TRF1, STJ, MPF, ANS, ANVISA, MAPA e AGU (página não encontrada nos endereços testados); SEFAZ-TO, PGE-TO, CGE-TO, SEPLAN-TO, SESAU-TO, SEDUC-TO, PM-TO, Bombeiros-TO, FAPT, Ruraltins, Adapec, Itertins, ATR-TO, Procon-TO e Casa Civil do TO (tempo esgotado); portal de Recursolândia (serviço indisponível).</li>' +
        '<li>Na 5ª rodada: IBGE (páginas), SIDRA e Mapas do IBGE (403), data.worldbank.org, IADB, data.oecd.org, oecd.org, data.unicef.org, undp.org, ilostat.ilo.org, cepal.org, datahub.itu.int, eiti.org, opengovpartnership.org e mercosur.int (403); ANEEL (antigo), SALIC e data.gov.in, e-gov.go.jp e datos.gob.mx (403); UNESCO, UNESCO Brasil, UNODC Dados, data.paho.org, Planalto (conexão encerrada), dadosabertos.cnj.jus.br e dados.mj.gov.br (endereço não encontrado); ANTAQ, Ministério das Comunicações, Ministério do Esporte, MJ e SENASP (falha de SSL); data.gov.au (503), datos.gob.ar (502) e MDIC Balança Comercial (endereço não encontrado).</li>' +
        '</ul></div>' +
        (fontes && fontes.categorias && fontes.categorias.length ?
          '<div class="panel"><h3>Catálogo de fontes oficiais: ' + n(fontes.total) + ' fontes em ' + n(fontes.categorias.length) + ' categorias</h3>' +
          '<p>' + esc(fontes.nota || '') + '</p>' +
          fontes.categorias.map(function (c) {
            var itens = c.itens || [];
            return '<details class="fonte-cat"><summary>' + esc(c.nome) + ' — ' + n(itens.length) + '</summary><ul>' +
              itens.map(function (it) {
                return '<li><a href="' + esc(it.url) + '" target="_blank" rel="noopener">' + esc(it.nome) + '</a> — ' + esc(it.descricao) + '</li>';
              }).join('') + '</ul></details>';
          }).join('') + '</div>' : '') +
        '<div class="panel"><h3>Achou um erro?</h3><p>' +
        (meta && meta.repo ? '<a href="' + esc(meta.repo) + '/issues" target="_blank" rel="noopener">Abra uma correção no repositório do projeto</a>' : 'O canal de correção é o repositório do projeto no GitHub') +
        '. Se o órgão corrigir o registro, o número daqui muda na coleta seguinte.</p>';
      if (meta && meta.erros && meta.erros.length) {
        h += '<h3>Coletas com problema na última execução</h3><ul>' + meta.erros.map(function (e) {
          return '<li>' + esc(e.bloco) + ': ' + esc(e.erro) + '</li>';
        }).join('') + '</ul>';
      }
      if (meta && meta.fontes && meta.fontes.length) {
        h += '<h3>Lista de fontes cadastradas</h3><ul>' + meta.fontes.map(function (f) {
          return '<li><a href="' + esc(f.url) + '" target="_blank" rel="noopener">' + esc(f.nome) + '</a> — ' + esc(f.descricao) + '</li>';
        }).join('') + '</ul>';
      }
      h += '</div></section>';
      return h;
    });
  }

  // ------------------------------------------------------------------ municípios e câmaras do interior (NucleoGov)
  function paginaMunicipios() {
    return get('nucleogov.json').then(function (d) {
      var t = d.totais;
      var h = '<section><span class="eye">Interior do Tocantins</span><h2>Municípios e câmaras do interior</h2>' +
        '<p class="lead">Prefeituras e câmaras do Tocantins que usam o mesmo sistema do Portal do Cidadão de Palmas (NucleoGov). O robô lê a API pública de cada portal e mostra o que está publicado: despesas, diárias, licitações, contratos, emendas, folha de pagamento e sanções. Quando o portal não publica nada na API, aparece "sem dados". <a href="#palmas">Palmas</a> e <a href="#camara">a Câmara de Palmas</a> têm abas próprias com mais detalhe.</p>';
      h += '<div class="cards">' +
        card('Portais lidos', n(t.portais), n(t.prefeituras) + ' prefeituras e ' + n(t.camaras) + ' câmaras', 'k-l') +
        card('Com dados publicados', n(t.com_dados), n(t.prefeituras_com_dados) + ' prefeituras e ' + n(t.camaras_com_dados) + ' câmaras', 'k-b') +
        card('Despesas empenhadas', compacto(t.despesas_empenhado), 'soma do que os portais publicaram: ' + brl(t.despesas_empenhado), 'k-h') +
        card('Diárias pagas', compacto(t.diarias_valor), 'soma do que os portais publicaram: ' + brl(t.diarias_valor), 'k-c') +
        '</div>';
      h += '<div class="filtros"><input type="search" id="f-mun" placeholder="Buscar município ou câmara" aria-label="Buscar município ou câmara"><select id="f-muntipo" aria-label="Tipo de portal"><option value="">Prefeituras e câmaras</option><option value="prefeitura">Só prefeituras</option><option value="camara">Só câmaras</option></select></div>' +
        '<p class="sem" id="f-munconta"></p><div id="lista-mun"></div>' +
        '<p class="fonte">Fonte: portais oficiais de acesso à informação das prefeituras e câmaras (sistema NucleoGov). Cada bloco linka o portal de origem. O robô não junta nomes nem corrige valores: mostra o que o portal informa. ' + esc(d.observacao || '') + '</p></section>';
      setTimeout(function () {
        var inp = el('f-mun'), sel = el('f-muntipo'), box = el('lista-mun'), conta = el('f-munconta');
        function tab(cols, linhas) {
          return '<div class="tabela-wrap"><table><thead><tr>' + cols.map(function (c) {
            return '<th' + (c.num ? ' class="num"' : '') + '>' + c.t + '</th>';
          }).join('') + '</tr></thead><tbody>' + linhas.map(function (x) {
            return '<tr>' + cols.map(function (c) {
              return '<td' + (c.num ? ' class="num"' : '') + '>' + c.f(x) + '</td>';
            }).join('') + '</tr>';
          }).join('') + '</tbody></table></div>';
        }
        function secao(titulo, corpo) {
          return corpo ? '<div class="panel"><h3>' + titulo + '</h3>' + corpo + '</div>' : '';
        }
        function secaoDespesas(p) {
          var x = p.despesas; if (!x) return '';
          var s = '<div class="cards">' +
            card('Empenhado', compacto(x.empenhado), brl(x.empenhado)) +
            card('Liquidado', compacto(x.liquidado), brl(x.liquidado)) +
            card('Pago', compacto(x.pago), brl(x.pago)) +
            card('Lançamentos', n(x.qtd), (x.periodo && x.periodo[0]) ? dataBR(x.periodo[0]) + ' a ' + dataBR(x.periodo[1]) : '') +
            '</div>';
          if (x.por_orgao && x.por_orgao.length) s += '<h4>Por órgão (empenhado)</h4>' + barras(x.por_orgao, 'orgao', 'valor', { limite: 10 });
          if (x.maiores && x.maiores.length) s += '<h4>Maiores empenhos</h4>' + tab([
            { t: 'Data', f: function (r) { return esc(dataBR(r.data)); } },
            { t: 'Órgão', f: function (r) { return esc(r.orgao); } },
            { t: 'Fornecedor', f: function (r) { return esc(r.fornecedor); } },
            { t: 'Descrição', f: function (r) { return esc(r.descricao); } },
            { t: 'Valor', num: true, f: function (r) { return brl(r.valor); } }
          ], x.maiores);
          return secao('Despesas', s + fonte('Valores informados pelo portal oficial.', p.portal));
        }
        function secaoDiarias(p) {
          var x = p.diarias; if (!x) return '';
          var s = '<div class="cards">' +
            card('Total de diárias', compacto(x.valor), brl(x.valor)) +
            card('Lançamentos', n(x.qtd), (x.periodo && x.periodo[0]) ? dataBR(x.periodo[0]) + ' a ' + dataBR(x.periodo[1]) : '') +
            '</div>';
          if (x.por_orgao && x.por_orgao.length) s += '<h4>Por órgão</h4>' + barras(x.por_orgao, 'orgao', 'valor', { limite: 10 });
          if (x.maiores && x.maiores.length) s += '<h4>Maiores diárias</h4>' + tab([
            { t: 'Início', f: function (r) { return esc(dataBR(r.inicio)); } },
            { t: 'Favorecido', f: function (r) { return esc(r.favorecido) + (r.cargo ? '<br><span class="pill">' + esc(r.cargo) + '</span>' : ''); } },
            { t: 'Destino', f: function (r) { return esc(r.destino); } },
            { t: 'Valor', num: true, f: function (r) { return brl(r.valor); } }
          ], x.maiores);
          return secao('Diárias', s + fonte('Valores informados pelo portal oficial.', p.portal));
        }
        function secaoLicitacoes(p) {
          var x = p.licitacoes; if (!x) return '';
          var s = '<div class="cards">' +
            card('Licitações', n(x.qtd), 'processos publicados', 'k-l') +
            card('Valor estimado', compacto(x.estimado), brl(x.estimado)) +
            card('Valor homologado', compacto(x.homologado), brl(x.homologado), 'k-h') +
            '</div>';
          if (x.por_modalidade && x.por_modalidade.length) s += '<h4>Por modalidade (quantidade)</h4>' + barras(x.por_modalidade, 'nome', 'valor', { limite: 8, moeda: false });
          if (x.itens && x.itens.length) s += '<h4>Últimas licitações</h4>' + tab([
            { t: 'Data', f: function (r) { return esc(dataBR(r.data)); } },
            { t: 'Número', f: function (r) { return esc(r.numero); } },
            { t: 'Modalidade', f: function (r) { return esc(r.modalidade); } },
            { t: 'Situação', f: function (r) { return esc(r.situacao); } },
            { t: 'Objeto', f: function (r) { return esc(r.objeto); } },
            { t: 'Estimado', num: true, f: function (r) { return brl(r.estimado); } },
            { t: 'Homologado', num: true, f: function (r) { return brl(r.homologado); } }
          ], x.itens);
          return secao('Licitações', s + fonte('Dados informados pelo portal oficial.', p.portal));
        }
        function secaoContratos(p) {
          var x = p.contratos; if (!x) return '';
          var s = '<div class="cards">' +
            card('Contratos', n(x.qtd), 'valor total: ' + brl(x.valor), 'k-l') +
            card('Aditivos', n(x.aditivos_qtd), 'valor: ' + brl(x.aditivos_valor)) +
            card('Distratos', n(x.distratos_qtd), 'contratos encerrados por acordo') +
            '</div>';
          if (x.top_fornecedores && x.top_fornecedores.length) s += '<h4>Maiores fornecedores</h4>' + barras(x.top_fornecedores, 'nome', 'valor', { limite: 10 });
          if (x.itens && x.itens.length) s += '<h4>Maiores contratos</h4>' + tab([
            { t: 'Ano', f: function (r) { return esc(r.ano); } },
            { t: 'Número', f: function (r) { return esc(r.numero); } },
            { t: 'Órgão', f: function (r) { return esc(r.orgao); } },
            { t: 'Objeto', f: function (r) { return esc(r.objeto); } },
            { t: 'Contratado', f: function (r) { return esc(r.contratado); } },
            { t: 'Situação', f: function (r) { return esc(r.situacao); } },
            { t: 'Valor', num: true, f: function (r) { return brl(r.valor); } }
          ], x.itens);
          return secao('Contratos', s + fonte('Dados informados pelo portal oficial.', p.portal));
        }
        function secaoEmendas(p) {
          var x = p.emendas; if (!x) return '';
          var s = '';
          if (!x.qtd) {
            if (!x.declaracoes) return '';
            s = '<p class="sem">O portal declarou que não há emendas parlamentares no período consultado.</p>';
          } else {
            s = '<div class="cards">' +
              card('Emendas', n(x.qtd), 'com autoria indicada', 'k-l') +
              card('Previsto', compacto(x.previsto), brl(x.previsto)) +
              card('Recebido (realizado)', compacto(x.realizado), brl(x.realizado), 'k-h') +
              '</div>';
            if (x.por_ano && x.por_ano.length) s += '<h4>Por ano</h4>' + tab([
              { t: 'Ano', f: function (r) { return esc(r.ano); } },
              { t: 'Emendas', num: true, f: function (r) { return n(r.qtd); } },
              { t: 'Previsto', num: true, f: function (r) { return brl(r.previsto); } },
              { t: 'Recebido', num: true, f: function (r) { return brl(r.realizado); } }
            ], x.por_ano);
            if (x.itens && x.itens.length) s += '<h4>Emendas listadas</h4>' + tab([
              { t: 'Ano', f: function (r) { return esc(r.ano); } },
              { t: 'Esfera', f: function (r) { return esc(r.esfera); } },
              { t: 'Autoria', f: function (r) { return esc(r.autoria) + (r.partido ? ' <span class="pill">' + esc(r.partido) + '</span>' : ''); } },
              { t: 'Objeto', f: function (r) { return esc(r.objeto); } },
              { t: 'Previsto', num: true, f: function (r) { return brl(r.previsto); } },
              { t: 'Recebido', num: true, f: function (r) { return brl(r.realizado); } }
            ], x.itens);
          }
          return secao('Emendas parlamentares', s + fonte('Dados informados pelo portal oficial.', p.portal));
        }
        function secaoFolha(p) {
          var x = p.folha; if (!x) return '';
          var s = '<div class="cards">' +
            card('Pessoas na folha', n(x.pessoas), (x.periodo ? 'mês de ' + esc(x.periodo) : '') + ' · ' + n(x.linhas) + ' linhas', 'k-l') +
            card('Bruto', compacto(x.bruto), x.valores_informados ? brl(x.bruto) : 'o portal não informou os valores') +
            card('Líquido', compacto(x.liquido), x.valores_informados ? brl(x.liquido) : 'o portal não informou os valores', 'k-h') +
            '</div>';
          if (!x.valores_informados) s += '<p class="sem">O portal publica os nomes, cargos e lotação, mas não informa os valores de salário nesta API.</p>';
          if (x.por_orgao && x.por_orgao.length && x.valores_informados) s += '<h4>Por órgão (bruto)</h4>' + barras(x.por_orgao, 'nome', 'valor', { limite: 10 });
          if (x.top_pessoas && x.top_pessoas.length) s += '<h4>Maiores salários brutos</h4>' + tab([
            { t: 'Nome', f: function (r) { return esc(r.nome); } },
            { t: 'Cargo', f: function (r) { return esc(r.cargo); } },
            { t: 'Órgão / lotação', f: function (r) { return esc(r.orgao || r.lotacao || ''); } },
            { t: 'Bruto', num: true, f: function (r) { return brl(r.bruto); } },
            { t: 'Líquido', num: true, f: function (r) { return brl(r.liquido); } }
          ], x.top_pessoas);
          return secao('Folha de pagamento', s + fonte('Folha publicada pelo portal oficial, no mês mais recente que ele informa.', p.portal));
        }
        function secaoSancoes(p) {
          var x = p.sancoes; if (!x) return '';
          var s = '';
          if (!x.qtd) {
            if (!x.declaracoes) return '';
            s = '<p class="sem">O portal declarou que não há empresas sancionadas no período consultado.</p>';
          } else {
            s = '<div class="cards">' + card('Sanções aplicadas', n(x.qtd), 'empresas punidas pelo município ou pela câmara', 'k-l') + '</div>' +
              tab([
                { t: 'Empresa', f: function (r) { return esc(r.nome) + (r.cnpj ? '<br><span class="pill">' + esc(r.cnpj) + '</span>' : ''); } },
                { t: 'Sanção', f: function (r) { return esc(r.sancao); } },
                { t: 'Início', f: function (r) { return esc(dataBR(r.inicio)); } },
                { t: 'Término', f: function (r) { return esc(dataBR(r.termino)); } },
                { t: 'Descrição', f: function (r) { return esc(r.descricao); } }
              ], x.itens);
          }
          return secao('Sanções administrativas', s + fonte('Dados informados pelo portal oficial.', p.portal));
        }
        function portalHtml(p) {
          var titulo = (p.tipo === 'prefeitura' ? 'Prefeitura de ' : 'Câmara de ') + esc(p.nome);
          var tags = [];
          if (p.despesas) tags.push('despesas');
          if (p.diarias) tags.push('diárias');
          if (p.licitacoes) tags.push('licitações');
          if (p.contratos) tags.push('contratos');
          if (p.emendas && p.emendas.qtd) tags.push('emendas');
          if (p.folha) tags.push('folha');
          if (p.sancoes && p.sancoes.qtd) tags.push('sanções');
          var corpo = secaoDespesas(p) + secaoDiarias(p) + secaoLicitacoes(p) + secaoContratos(p) + secaoEmendas(p) + secaoFolha(p) + secaoSancoes(p);
          if (!corpo) {
            corpo = '<p class="sem">O portal não publicou dados destes módulos na API pública. Consulte o portal oficial.</p>' +
              joinDecl(p);
          }
          if (p.erros && p.erros.length) {
            corpo += '<p class="sem"><span class="pill alerta">Falhou nesta coleta</span> ' + esc(p.erros.join(', ')) + '. O robô tenta de novo na próxima coleta.</p>';
          }
          return '<details class="panel"><summary>' + titulo +
            ' <span class="pill">' + (p.tipo === 'prefeitura' ? 'Prefeitura' : 'Câmara') + '</span>' +
            tags.map(function (t) { return ' <span class="pill">' + t + '</span>'; }).join('') + '</summary>' +
            '<p class="fonte"><a href="' + esc(p.portal) + '" target="_blank" rel="noopener">Abrir o portal oficial</a></p>' + corpo + '</details>';
        }
        function joinDecl(p) {
          var s = '';
          if (p.emendas && p.emendas.declaracoes && !p.emendas.qtd) s += '<p class="sem">Emendas: o portal declarou que não há emendas no período.</p>';
          if (p.sancoes && p.sancoes.declaracoes && !p.sancoes.qtd) s += '<p class="sem">Sanções: o portal declarou que não há empresas sancionadas no período.</p>';
          return s;
        }
        function desenhar() {
          var tk = tokens(inp.value || ''), tipo = sel.value;
          var arr = d.portais.filter(function (p) {
            if (tipo && p.tipo !== tipo) return false;
            if (!tk.length) return true;
            var s = norm((p.tipo === 'prefeitura' ? 'prefeitura ' : 'camara ') + p.nome);
            for (var i = 0; i < tk.length; i++) { if (s.indexOf(tk[i]) < 0) return false; }
            return true;
          });
          conta.textContent = arr.length === d.portais.length ? d.portais.length + ' portais' : arr.length + ' de ' + d.portais.length + ' portais';
          box.innerHTML = arr.map(portalHtml).join('') || '<p class="sem">Nenhum portal encontrado com esse nome.</p>';
        }
        inp.addEventListener('input', desenhar); sel.addEventListener('change', desenhar); desenhar();
      }, 0);
      return h;
    });
  }

  var ROTAS = {
    'inicio': paginaInicio,
    'emendas-to': paginaEmendasTo,
    'emendas-palmas': paginaEmendasPalmas,
    'estado': paginaEstado,
    'palmas': paginaPalmas,
    'municipios': paginaMunicipios,
    'camara': paginaCamara,
    'aleto': paginaAleto,
    'promessas': paginaPromessas,
    'salarios': paginaSalarios,
    'tce': paginaTce,
    'buscar': paginaBuscar,
    'fontes': paginaFontes
  };

  function render() {
    var rota = (location.hash || '#inicio').slice(1);
    var nome = PAGINAS.some(function (p) { return p[0] === rota; }) ? rota : 'inicio';
    marcarMenu(nome);
    var conteudo = el('conteudo');
    conteudo.innerHTML = '<p class="carregando">Carregando…</p>';
    Promise.resolve().then(function () { return ROTAS[nome](); }).then(function (html) {
      conteudo.innerHTML = html;
    }).catch(function (err) {
      conteudo.innerHTML = '<div class="aviso">Não foi possível carregar os dados: ' + esc(err.message) +
        '. Tente de novo em alguns segundos.</div>';
      console.error(err);
    });
  }

  function preencherTopo() {
    get('to_despesas.json').then(function (d) {
      el('hero-valor').textContent = brl(d.totais.empenhado);
      el('hero-nota').textContent = n(d.totais.qtd) + ' lançamentos de ' + dataBR(d.totais.periodo[0]) + ' a ' + dataBR(d.totais.periodo[1]) +
        '. Valor empenhado (reservado). Soma feita pelo site a partir do Portal da Transparência do TO.';
    }).catch(function () { el('hero-valor').textContent = 'sem dados'; });
    Promise.all([get('to_emendas.json'), get('camara_proposicoes.json'), get('aleto.json'), get('to_diarias.json')]).then(function (r) {
      var st = [
        { k: '', v: n(r[0].totais.qtd), t: 'emendas federais para o TO' },
        { k: 'k-l', v: n(r[1].totais.qtd), t: 'proposições da Câmara de Palmas (2025–2026)' },
        { k: 'k-h', v: n(r[2].totais.qtd), t: 'proposições da Assembleia do TO (2025–2026)' },
        { k: 'k-c', v: compacto(r[3].totais.valor), t: 'diárias pagas pelo Estado' }
      ];
      el('hero-stats').innerHTML = st.map(function (x) {
        return '<div class="stat ' + x.k + '"><b>' + x.v + '</b><span>' + x.t + '</span></div>';
      }).join('');
    }).catch(function () { /* segue sem stats */ });
  }

  function iniciar() {
    ligarTemas();
    montarMenu();
    preencherTopo();
    get('meta.json').then(function (m) {
      meta = m;
      if (m.repo) {
        var lc = el('link-correcao');
        lc.href = m.repo + '/issues';
        lc.hidden = false;
        el('sem-correcao').hidden = true;
      }
      var dt = new Date(m.gerado_em);
      el('atualizado').textContent = 'Dados coletados em ' + dt.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Araguaina' }) +
        '. O robô coleta 1 ou 2 vezes por dia, em horários sorteados, com pelo menos 4 horas de intervalo. Se a coleta falhar, tenta de novo depois de 3 a 5 horas.';
      if (m.erros && m.erros.length) {
        var av = el('aviso-fonte');
        av.hidden = false;
        av.textContent = 'Atenção: a coleta de hoje teve problema em: ' + m.erros.map(function (e) { return e.bloco; }).join(', ') + '. Veja "Fontes e método".';
      }
    }).catch(function () { /* segue sem meta */ });
    window.addEventListener('hashchange', render);
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
