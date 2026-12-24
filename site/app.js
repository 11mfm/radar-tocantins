/* Radar Tocantins — front-end sem dependências */
(function () {
  'use strict';

  var D = 'dados/';
  var cache = {};
  var meta = null;
  var INDICE = null;
  var RESUMO = null;
  var GEM_KEY = 'radar_gemini_chave';
  var GEM_MOD = 'radar_gemini_modelo';
  var OR_KEY = 'radar_openrouter_chave';
  var OR_MOD = 'radar_openrouter_modelo';
  var IA_PROV = 'radar_ia_provedor';
  var IA_URL_OR = 'https://openrouter.ai/api/v1/chat/completions';
  var IA_URL_GEM = 'https://generativelanguage.googleapis.com/v1beta/models/';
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
    ['promessas', 'Promessas e fórum'],
    ['salarios', 'Salários e verbas'],
    ['pergunte', 'Pergunte'],
    ['fontes', 'Fontes e método']
  ];

  function montarMenu() {
    var nav = el('menu');
    nav.innerHTML = PAGINAS.map(function (p) {
      return '<button type="button" data-rota="' + p[0] + '">' + p[1] + '</button>';
    }).join('');
    nav.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-rota]');
      if (b) { location.hash = '#' + b.dataset.rota; }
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
      get('salarios.json'), get('to_licitacoes.json'), get('palmas_licitacoes.json'), get('quemresolve.json').catch(function () { return null; })
    ]).then(function (r) {
      return { te: r[0], td: r[1], pe: r[2], pd: r[3], tdia: r[4], pdia: r[5], cam: r[6], al: r[7], sal: r[8], tl: r[9], pl: r[10], qr: r[11] };
    });
    return RESUMO;
  }
  function carregarIndice() {
    if (INDICE) return INDICE;
    INDICE = carregarResumo().then(function (d) {
      var idx = [];
      function add(kind, titulo, texto, url, extra) {
        idx.push({ k: kind, t: titulo, x: texto || '', u: url || '', s: norm(titulo + ' ' + (texto || '') + ' ' + (extra || '')) });
      }
      d.cam.itens.forEach(function (x) {
        add('Câmara de Palmas', x.tipo + ' nº ' + x.numero + '/' + x.ano + (x.autores.length ? ' — ' + x.autores.join(', ') : ''),
          (x.situacao ? 'Situação: ' + x.situacao + '. ' : '') + x.ementa, x.link, x.grupo + ' ' + x.ano);
      });
      d.al.itens.forEach(function (x) {
        add('Assembleia do TO', x.tipo + ' nº ' + x.numero + '/' + x.ano + (x.autores.length ? ' — ' + x.autores.join(', ') : ''),
          x.ementa, x.link, x.grupo + ' ' + x.ano);
      });
      (d.te.itens || []).forEach(function (x) {
        add('Emenda federal para o TO', x.autor + ' — ' + x.funcao + ' (' + x.ano + ')',
          x.acao + '. Empenhado ' + brl(x.empenhado) + ', pago ' + brl(x.pago) + '. ' + x.localidade, x.fonte, x.tipo + ' ' + x.localidade);
      });
      (d.pe.itens || []).forEach(function (x) {
        add('Emenda para Palmas', (x.autoria || 'Sem autoria') + ' — ' + (x.objeto || ''),
          'Previsto ' + brl(x.previsto) + ', recebido ' + brl(x.realizado) + '. ' + (x.funcao || '') + '. ' + (x.status || ''), x.link || '', x.esfera + ' ' + x.ano + ' ' + (x.partido || ''));
      });
      (d.td.maiores || []).slice(0, 100).forEach(function (x) {
        add('Despesa do Estado', x.orgao + ' — ' + x.favorecido, x.historico + ' (' + dataBR(x.data) + '). Empenhado ' + brl(x.empenhado), x.fonte || 'https://transparencia.to.gov.br/despesas', '');
      });
      (d.pd.maiores || []).slice(0, 100).forEach(function (x) {
        add('Despesa da Prefeitura', x.orgao + ' — ' + x.fornecedor, x.descricao + ' (' + dataBR(x.data) + '). ' + brl(x.valor), '', '');
      });
      (d.tdia.maiores || []).slice(0, 60).forEach(function (x) {
        add('Diária do Estado', x.orgao + ' — ' + x.destino, x.motivo + '. ' + dataBR(x.inicio) + ' a ' + dataBR(x.fim) + '. ' + brl(x.valor), '', '');
      });
      (d.pdia.maiores || []).slice(0, 60).forEach(function (x) {
        add('Diária da Prefeitura', x.orgao + ' — ' + x.destino, (x.favorecido || '') + '. ' + (x.descricao || '') + '. ' + brl(x.valor), '', '');
      });
      (d.tl.itens || []).slice(0, 80).forEach(function (x) {
        add('Licitação do Estado', x.numero + ' — ' + x.orgao, x.objeto + '. ' + x.situacao, '', '');
      });
      (d.pl.itens || []).slice(0, 80).forEach(function (x) {
        add('Licitação da Prefeitura', x.numero + ' — ' + x.orgao, x.objeto + '. ' + x.situacao, '', '');
      });
      (d.sal.cargos || []).forEach(function (x) {
        add('Salário e verba', x.cargo + ' — ' + x.nome,
          (x.subsidio != null ? 'Subsídio ' + brl(x.subsidio) + ' (' + x.base + '). ' : '') + x.gabinete, x.fonte, x.partido + ' ' + x.base);
      });
      if (d.qr) {
        [['Vereador(a) de Palmas', d.qr.vereadores_palmas], ['Deputado(a) estadual do TO', d.qr.deputados_estaduais], ['Deputado(a) federal do TO', d.qr.deputados_federais]].forEach(function (par) {
          var sec = par[1] || {};
          (sec.parlamentares || []).forEach(function (p) {
            var cont = (p.emails || []).concat(p.telefones || []).join(', ');
            add('Contatos e comissões', par[0] + ' — ' + p.nome + (p.partido ? ' (' + p.partido + ')' : ''),
              (p.comissoes && p.comissoes.length ? (p.cargo_comissao ? p.cargo_comissao + ': ' : '') + p.comissoes.join('; ') + '. ' : '') +
              (cont ? 'Contato: ' + cont + '. ' : '') + (p.perfil_oficial ? 'Perfil oficial no site da casa.' : ''),
              p.perfil_oficial || sec.url, 'quem resolve contatos comissoes');
          });
        });
        var e26 = d.qr.eleitos_2026 || {};
        (e26.deputados_estaduais || []).concat(e26.deputados_federais || [], e26.senadores || []).forEach(function (x) {
          add('Eleitos em 2026 no TO', x.nome + ' (' + x.partido + ')', 'Situação: ' + (x.situacao || 'eleito') + '.', x.contato_hoje || e26.url, 'eleito 2026 governador senador deputado');
        });
      }
      return idx;
    });
    return INDICE;
  }
  function buscarIndice(idx, q, max) {
    var tk = tokens(q);
    if (!tk.length) return [];
    var out = [];
    for (var i = 0; i < idx.length; i++) {
      var e = idx[i], sc = 0;
      for (var j = 0; j < tk.length; j++) { if (e.s.indexOf(tk[j]) >= 0) sc++; }
      if (sc) out.push({ e: e, sc: sc + (norm(e.t).indexOf(tk[0]) >= 0 ? 0.6 : 0) });
    }
    out.sort(function (a, b) { return b.sc - a.sc; });
    return out.slice(0, max || 10).map(function (x) { return x.e; });
  }
  function listaAchados(achados) {
    return '<ul class="res">' + achados.slice(0, 10).map(function (e) {
      return '<li><div class="kind">' + esc(e.k) + '</div><div class="t">' + esc(e.t) + '</div>' +
        (e.x ? '<div class="x">' + esc(e.x.length > 260 ? e.x.slice(0, 260) + '…' : e.x) + '</div>' : '') +
        (e.u ? '<a href="' + esc(e.u) + '" target="_blank" rel="noopener">abrir na fonte oficial</a>' : '') + '</li>';
    }).join('') + '</ul>';
  }
  function respostaLocal(q, d, achados) {
    var nq = norm(q), partes = [];
    if (/(salario|subsidio|ganha|ganham|remuneracao|verba|gabinete)/.test(nq)) {
      var cargos = (d.sal.cargos || []).filter(function (c) {
        var nc = norm(c.cargo);
        var querVice = /vice/.test(nq);
        if (/vereador/.test(nq) && /vereador/.test(nc)) return true;
        if (/deputad/.test(nq) && /deputad/.test(nc)) return true;
        if (/governador/.test(nq) && /governador/.test(nc)) return querVice ? /vice/.test(nc) : !/vice/.test(nc);
        if (/prefeito/.test(nq) && /prefeito/.test(nc)) return querVice ? /vice/.test(nc) : !/vice/.test(nc);
        return false;
      });
      if (cargos.length) {
        partes.push('<p>Salário e verba (valores fixados em lei ou decreto):</p><ul>' + cargos.map(function (c) {
          return '<li><strong>' + esc(c.cargo) + '</strong> — ' + esc(c.nome) + (c.partido ? ' (' + esc(c.partido) + ')' : '') + ': ' +
            (c.subsidio != null ? '<strong>' + brl(c.subsidio) + ' por mês</strong> (' + esc(c.base) + ')' : 'subsídio não localizado pelo site') +
            '. ' + esc(c.gabinete) + ' <a href="' + esc(c.fonte) + '" target="_blank" rel="noopener">fonte</a></li>';
        }).join('') + '</ul>');
      }
    }
    if (/emenda/.test(nq)) {
      if (/palmas/.test(nq)) partes.push('<p>Emendas para Palmas: <strong>' + n(d.pe.totais.qtd) + '</strong> emendas cadastradas; previsto ' + brl(d.pe.totais.previsto) + '; recebido ' + brl(d.pe.totais.realizado) + '.</p>');
      if (/tocantins|\bto\b|estado/.test(nq)) partes.push('<p>Emendas federais para o Tocantins: <strong>' + n(d.te.totais.qtd) + '</strong> emendas; empenhado ' + brl(d.te.totais.empenhado) + '; pago ' + brl(d.te.totais.pago) + '.</p>');
    }
    if (/(despesa|gasto|gastou|empenhado)/.test(nq)) {
      if (/palmas|prefeitura/.test(nq)) partes.push('<p>Despesas da Prefeitura de Palmas: ' + n(d.pd.totais.qtd) + ' movimentos; empenhado ' + brl(d.pd.totais.empenhado) + '; pago ' + brl(d.pd.totais.pago) + '.</p>');
      if (/tocantins|estado|governo/.test(nq)) partes.push('<p>Despesas do Governo do Tocantins em 2026: ' + n(d.td.totais.qtd) + ' lançamentos; empenhado ' + brl(d.td.totais.empenhado) + '; pago ' + brl(d.td.totais.pago) + '.</p>');
    }
    if (achados && achados.length) {
      partes.push('<p>Também encontrei ' + achados.length + ' trecho(s) com essas palavras nos dados:</p>' + listaAchados(achados));
    } else if (!partes.length) {
      partes.push('<p>Não encontrei essa informação nos dados que o site coleta. Tente o nome de uma pessoa, um órgão, um assunto (saúde, Educação, diárias, emendas) ou veja a aba Fontes e método para saber o que ainda não é coletado.</p>');
    }
    return partes.join('');
  }
  function montarContexto(q, d, achados) {
    var l = [];
    l.push('DATA DE REFERENCIA DOS DADOS: coleta de ' + (meta && meta.gerado_em ? dataBR(meta.gerado_em) : 'data recente') + '.');
    l.push('TOTAIS: Emendas federais para o TO: ' + n(d.te.totais.qtd) + ' emendas, empenhado ' + brl(d.te.totais.empenhado) + ', pago ' + brl(d.te.totais.pago) + '.');
    l.push('Despesas do Governo do TO em 2026: ' + n(d.td.totais.qtd) + ' lancamentos, empenhado ' + brl(d.td.totais.empenhado) + ', pago ' + brl(d.td.totais.pago) + '.');
    l.push('Emendas para Palmas: ' + n(d.pe.totais.qtd) + ', previsto ' + brl(d.pe.totais.previsto) + ', recebido ' + brl(d.pe.totais.realizado) + '.');
    l.push('Despesas da Prefeitura de Palmas: ' + n(d.pd.totais.qtd) + ' movimentos, empenhado ' + brl(d.pd.totais.empenhado) + ', pago ' + brl(d.pd.totais.pago) + '.');
    l.push('Proposicoes Câmara de Palmas 2025-2026: ' + n(d.cam.totais.qtd) + ' (' + d.cam.por_grupo.map(function (g) { return g.grupo + ': ' + g.qtd; }).join('; ') + ').');
    l.push('Proposicoes Assembleia do TO 2025-2026: ' + n(d.al.totais.qtd) + ' (' + d.al.por_grupo.map(function (g) { return g.grupo + ': ' + g.qtd; }).join('; ') + ').');
    l.push('SALARIOS E VERBAS (fixados em lei/decreto): ' + (d.sal.cargos || []).map(function (c) {
      return c.cargo + ' (' + c.nome + (c.partido ? ', ' + c.partido : '') + '): ' + (c.subsidio != null ? brl(c.subsidio) + ' por mes' : 'subsidio nao localizado') + '. ' + c.gabinete + ' Fonte: ' + c.fonte;
    }).join(' || '));
    l.push('LIMITES DO SITE: nao le PDFs completos nem processos; nao julga cumprimento de promessas; dados de 2026 sao parciais; dado ausente nao e falta.');
    if (d.qr) {
      var linhasQr = [];
      [['Vereador(a) de Palmas', d.qr.vereadores_palmas], ['Deputado(a) estadual do TO', d.qr.deputados_estaduais], ['Deputado(a) federal do TO', d.qr.deputados_federais]].forEach(function (par) {
        var sec = par[1] || {};
        (sec.parlamentares || []).forEach(function (p) {
          linhasQr.push(par[0] + ' ' + p.nome + (p.partido ? ' (' + p.partido + ')' : '') +
            ((p.comissoes || []).length ? '; comissoes: ' + p.comissoes.join(', ') : '') +
            ((p.emails || []).length ? '; email: ' + p.emails.join(', ') : '') +
            ((p.telefones || []).length ? '; telefone: ' + p.telefones.join(', ') : '') +
            (p.perfil_oficial ? '; perfil oficial: ' + p.perfil_oficial : ''));
        });
      });
      l.push('CONTATOS E COMISSOES (Quem Resolve?, dados dos portais oficiais): ' + linhasQr.join(' || '));
    }
    if (achados && achados.length) {
      l.push('TRECHOS RELACIONADOS A PERGUNTA:');
      achados.slice(0, 10).forEach(function (e) { l.push('- [' + e.k + '] ' + e.t + ' :: ' + (e.x || '').slice(0, 300) + (e.u ? ' :: ' + e.u : '')); });
    }
    return l.join('\n').slice(0, 9000);
  }
  function textoParaHtml(t) {
    var s = esc(t || '').trim();
    var blocks = s.split(/\n{2,}/).map(function (b) {
      b = b.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      var linhas = b.split('\n');
      if (/^\s*[-*•]\s+/.test(linhas[0])) {
        return '<ul>' + linhas.filter(function (x) { return /^\s*[-*•]\s+/.test(x); }).map(function (x) { return '<li>' + x.replace(/^\s*[-*•]\s+/, '') + '</li>'; }).join('') + '</ul>';
      }
      return '<p>' + linhas.join('<br>') + '</p>';
    }).join('');
    return blocks.replace(/https?:\/\/[^\s<)]+/g, function (u) { return '<a href="' + u + '" target="_blank" rel="noopener">' + u + '</a>'; });
  }
  function iaModeloPadrao(prov) { return prov === 'gemini' ? 'gemini-2.5-flash' : 'openrouter/free'; }
  function iaNome(prov) { return prov === 'gemini' ? 'Google Gemini' : 'OpenRouter'; }
  function iaCfgDe(prov) {
    try {
      var k = localStorage.getItem(prov === 'gemini' ? GEM_KEY : OR_KEY) || '';
      if (!k) return null;
      return { provedor: prov, chave: k, modelo: localStorage.getItem(prov === 'gemini' ? GEM_MOD : OR_MOD) || iaModeloPadrao(prov) };
    } catch (e) { return null; }
  }
  function iaProvedorAtivo() {
    try {
      var p = localStorage.getItem(IA_PROV);
      if (p === 'gemini' || p === 'openrouter') return p;
      if ((localStorage.getItem(GEM_KEY) || '') && !(localStorage.getItem(OR_KEY) || '')) return 'gemini';
      return 'openrouter';
    } catch (e) { return 'openrouter'; }
  }
  function iaCfg() { return iaCfgDe(iaProvedorAtivo()); }
  function iaErro(r, j) {
    var m = (j && j.error && (j.error.message || j.error)) || '';
    if (typeof m !== 'string') m = '';
    if (r.status === 401 || r.status === 403) return m || 'chave inválida ou sem permissão';
    if (r.status === 429) return 'limite de uso grátis atingido; tente de novo mais tarde';
    return m || ('erro ' + r.status);
  }
  function iaSistema() {
    return 'Você é o assistente do site Radar Tocantins. Responda em português do Brasil, de forma curta e direta, usando SOMENTE os dados fornecidos abaixo e o que estiver explícito sobre limites. Nunca invente números, nomes, datas ou valores. Quando um número aparecer nos dados, cite-o e inclua o link da fonte quando houver. Se os dados não tiverem a informação, diga que o site não coleta essa informação. Não dê nota, opinião ou acusação. Formate em texto simples, com listas quando ajudar.';
  }
  function perguntarOpenRouter(cfg, pergunta, contexto) {
    var headers = { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.chave, 'X-Title': 'Radar Tocantins' };
    try { if (location.origin && location.origin !== 'null') headers['HTTP-Referer'] = location.origin; } catch (e) { /* ok */ }
    var body = {
      model: cfg.modelo || 'openrouter/free',
      messages: [
        { role: 'system', content: iaSistema() },
        { role: 'user', content: 'Pergunta: ' + pergunta + '\n\nDADOS OFICIAIS (trechos do site):\n' + contexto }
      ],
      temperature: 0.2,
      max_tokens: 900
    };
    return fetch(IA_URL_OR, { method: 'POST', headers: headers, body: JSON.stringify(body) }).then(function (r) {
      return r.text().then(function (t) {
        var j = null; try { j = JSON.parse(t); } catch (e) { /* ok */ }
        if (!r.ok) throw new Error(iaErro(r, j));
        var m = j && j.choices && j.choices[0] && j.choices[0].message;
        var txt = m ? (typeof m.content === 'string' ? m.content : (Array.isArray(m.content) ? m.content.map(function (x) { return x && x.text || ''; }).join('') : '')) : '';
        txt = (txt || '').trim();
        if (!txt) throw new Error(j && j.error ? iaErro(r, j) : 'a IA não retornou texto');
        return txt;
      });
    });
  }
  function perguntarGemini(cfg, pergunta, contexto) {
    var url = IA_URL_GEM + encodeURIComponent(cfg.modelo) + ':generateContent?key=' + encodeURIComponent(cfg.chave);
    var body = {
      system_instruction: { parts: [{ text: iaSistema() }] },
      contents: [{ role: 'user', parts: [{ text: 'Pergunta: ' + pergunta + '\n\nDADOS OFICIAIS (trechos do site):\n' + contexto }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 900 }
    };
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok) throw new Error(iaErro(r, j));
        var p = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
        var txt = (p || []).map(function (x) { return x.text || ''; }).join('').trim();
        if (!txt) throw new Error('a IA não retornou texto');
        return txt;
      });
    });
  }
  function perguntarIA(pergunta, contexto) {
    var cfg = iaCfg();
    if (!cfg) return Promise.reject(new Error('sem chave'));
    return cfg.provedor === 'gemini' ? perguntarGemini(cfg, pergunta, contexto) : perguntarOpenRouter(cfg, pergunta, contexto);
  }

  // --------------------------------------------------------------- páginas
  function paginaInicio() {
    return carregarResumo().then(function (d) {
      var te = d.te, td = d.td, pe = d.pe, pd = d.pd, tdia = d.tdia, cam = d.cam, al = d.al, sal = d.sal;
      var h = '<section aria-labelledby="h-busca"><span class="eye">Comece por aqui</span>' +
        '<h2 id="h-busca">O que você procura?</h2>' +
        '<p class="sub">Digite o nome de um vereador, deputado, órgão, empresa ou assunto (saúde, Educação, diárias, emendas). A busca lê todos os dados do site e mostra o link da fonte.</p>' +
        '<label class="search" for="in-q"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
        '<input id="in-q" type="search" placeholder="Ex.: Rubens Uchôa, deputado Janad, emendas de Palmas, diárias" autocomplete="off" aria-label="Buscar nos dados"></label>' +
        '<ul class="chips" id="in-chips"><li class="chip">Rubens Uchôa</li><li class="chip">Janad Valcari</li><li class="chip">emendas para Palmas</li><li class="chip">diárias</li><li class="chip">salário governador</li></ul>' +
        '<div id="in-res" aria-live="polite"></div></section>';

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

      h += '<section><span class="eye">Quem manda e quanto custa</span><h2>Governo, Prefeitura, Assembleia e Câmara</h2>' +
        '<div class="cards">' + (sal.cargos || []).slice(0, 5).map(function (c) {
          return card(esc(c.cargo), c.subsidio != null ? brl(c.subsidio) : 'não localizado', esc(c.nome) + (c.partido ? ' · ' + esc(c.partido) : ''), 'k-o');
        }).join('') + '</div>' +
        '<p class="sub" style="margin-top:10px">Valores fixados em lei ou decreto. Verba de gabinete, cargos, limites e fontes estão na aba <a href="#salarios">Salários e verbas</a>.</p></section>';

      setTimeout(function () {
        var inp = el('in-q'), res = el('in-res');
        var t = null;
        function rodar() {
          var q = (inp.value || '').trim();
          if (tokens(q).length < 1) { res.innerHTML = ''; return; }
          res.innerHTML = '<p class="sem">Procurando…</p>';
          carregarIndice().then(function (idx) {
            if ((inp.value || '').trim() !== q) return;
            var achados = buscarIndice(idx, q, 10);
            res.innerHTML = achados.length
              ? '<p class="fonte">' + achados.length + ' resultado(s).</p>' + listaAchados(achados) +
                '<p class="fonte">Quer perguntar em linguagem natural? Use a aba <a href="#pergunte">Pergunte</a>.</p>'
              : '<p class="sem">Nada encontrado. Tente outras palavras.</p>';
          }).catch(function (e) { res.innerHTML = '<p class="sem">Não foi possível buscar: ' + esc(e.message) + '</p>'; });
        }
        inp.addEventListener('input', function () { clearTimeout(t); t = setTimeout(rodar, 250); });
        Array.prototype.forEach.call(document.querySelectorAll('#in-chips .chip'), function (c) {
          c.addEventListener('click', function () { inp.value = c.textContent; rodar(); });
        });
      }, 0);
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
    return Promise.all([get('salarios.json'), get('aleto.json').catch(function () { return null; }), get('camara_proposicoes.json').catch(function () { return null; }), get('camara_folha.json').catch(function () { return null; })]).then(function (r) {
      var s = r[0], al = r[1], cam = r[2], folha = r[3];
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
        '<li>A folha da Câmara de Palmas é coletada (seção acima). A folha da Prefeitura de Palmas (servidores do Executivo) fica em portaldatransparencia.palmas.to.gov.br/folhapagamento, que não respondeu ao robô.</li>' +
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

  function paginaPergunte() {
    var cfg = iaCfg();
    var prov = cfg ? cfg.provedor : iaProvedorAtivo();
    var mod = cfg ? cfg.modelo : iaModeloPadrao(prov);
    var h = '<section><span class="eye">Pergunte aos dados</span><h2>Pergunte o que quiser sobre os dados oficiais</h2>' +
      '<p class="sub">A busca abaixo procura, na hora, em todos os dados do site: emendas, despesas, diárias, licitações, proposições da Câmara e da Assembleia, salários e verbas. Ela mostra os trechos e os links das fontes, sem inventar.</p>' +
      '<div class="chat" id="chat">' +
      '<div class="msg bot"><div class="who">Radar Tocantins</div>Olá! Pergunte, por exemplo: “Quanto ganha o governador e quanto custa o gabinete dele?”, “O que o vereador Rubens Uchôa mais propôs em 2026?” ou “Quais foram as emendas para Palmas?”</div>' +
      '</div>' +
      '<form class="chatform" id="chat-form"><input id="chat-q" type="search" autocomplete="off" placeholder="Digite sua pergunta" aria-label="Sua pergunta"><button type="submit" id="chat-btn">Perguntar</button></form>' +
      '<ul class="chips" id="chat-ex"><li class="chip">Quanto ganha o governador e quanto custa o gabinete dele?</li><li class="chip">Qual o salário e a verba do deputado estadual?</li><li class="chip">O que o vereador Rubens Uchôa mais propôs em 2026?</li><li class="chip">Onde foram as emendas para Palmas?</li><li class="chip">Quais as maiores despesas do Estado em 2026?</li></ul>' +
      '<div class="ia-box" id="ia-box"><strong>Resposta com IA (opcional).</strong> Sem chave, a busca acima já responde com os dados e os links. Se quiser uma resposta escrita em linguagem natural, cole uma chave do OpenRouter (plano grátis) ou do Google Gemini. A chave fica somente neste navegador e é usada direto do seu navegador para o provedor; ela não vai para o servidor do site. A IA recebe só os trechos relacionados à sua pergunta; ela não lê os PDFs completos. <a href="https://openrouter.ai/keys" target="_blank" rel="noopener">Pegar uma chave no OpenRouter</a> · <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener">Google AI Studio</a>.' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;align-items:center">' +
      '<select id="ia-provedor" aria-label="Provedor de IA"><option value="openrouter"' + (prov === 'openrouter' ? ' selected' : '') + '>OpenRouter (grátis)</option><option value="gemini"' + (prov === 'gemini' ? ' selected' : '') + '>Google Gemini</option></select>' +
      '<input id="ia-chave" type="password" placeholder="Cole sua chave do OpenRouter" value="' + esc(cfg ? cfg.chave : '') + '" autocomplete="off">' +
      '<input id="ia-modelo" type="text" placeholder="Modelo" value="' + esc(mod) + '" autocomplete="off" aria-label="Modelo de IA" style="min-width:180px">' +
      '<span class="mute" id="ia-dica">Modelo openrouter/free escolhe um modelo grátis.</span>' +
      '<button class="btn" type="button" id="ia-salvar">Salvar neste navegador</button>' +
      '<button class="btn ghost" type="button" id="ia-apagar">Remover chave</button>' +
      '<span id="ia-status" class="mute">' + (cfg ? 'IA ativa com a sua chave.' : 'IA desligada (usa só a busca local).') + '</span></div></div>' +
      '<p class="fonte">Limites: esta área lê os totais e os textos publicados (ementas, objetos, históricos e os maiores lançamentos). Ela não lê os PDFs completos nem os processos administrativos. Dado ausente não é falta. Este site não dá nota nem opinião.</p></section>';
    setTimeout(ligarChat, 0);
    return h;
  }
  function ligarChat() {
    var form = el('chat-form');
    if (!form) return;
    var inp = el('chat-q'), btn = el('chat-btn'), chat = el('chat');
    var ocupado = false;
    function addBot(html, who) {
      var d = document.createElement('div');
      d.className = 'msg bot';
      d.innerHTML = '<div class="who">' + esc(who || 'Radar Tocantins') + '</div>' + html;
      chat.appendChild(d);
      return d;
    }
    function addUser(txt) {
      var d = document.createElement('div');
      d.className = 'msg user';
      d.textContent = txt;
      chat.appendChild(d);
    }
    function jogarScroll() { window.scrollTo(0, document.body.scrollHeight); }
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var q = (inp.value || '').trim();
      if (!q || ocupado) return;
      inp.value = '';
      addUser(q); jogarScroll();
      ocupado = true; btn.disabled = true;
      var bot = addBot('<p>Procurando nos dados…</p>');
      jogarScroll();
      responder(q, bot).then(function () { ocupado = false; btn.disabled = false; jogarScroll(); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('#chat-ex .chip'), function (c) {
      c.addEventListener('click', function () {
        inp.value = c.textContent;
        if (form.requestSubmit) form.requestSubmit(); else form.dispatchEvent(new Event('submit', { cancelable: true }));
      });
    });
    var salvar = el('ia-salvar'), apagar = el('ia-apagar'), status = el('ia-status');
    var selProv = el('ia-provedor'), inpChave = el('ia-chave'), inpMod = el('ia-modelo'), dica = el('ia-dica');
    function provedorSel() { return selProv && selProv.value === 'gemini' ? 'gemini' : 'openrouter'; }
    function aplicarProvedor() {
      var p = provedorSel();
      var c = iaCfgDe(p);
      if (inpChave) { inpChave.value = c ? c.chave : ''; inpChave.placeholder = 'Cole sua chave do ' + iaNome(p); }
      if (inpMod) inpMod.value = c ? c.modelo : iaModeloPadrao(p);
      if (dica) dica.textContent = p === 'gemini' ? 'Ex.: gemini-2.5-flash ou gemini-2.0-flash.' : 'Modelo openrouter/free escolhe um modelo grátis.';
      if (status) status.textContent = c ? ('IA ativa com a sua chave (' + iaNome(p) + ').') : 'IA desligada (usa só a busca local).';
    }
    if (selProv) selProv.addEventListener('change', aplicarProvedor);
    if (salvar) salvar.addEventListener('click', function () {
      var p = provedorSel();
      var k = (inpChave.value || '').trim();
      var m = (inpMod.value || '').trim() || iaModeloPadrao(p);
      var ck = p === 'gemini' ? GEM_KEY : OR_KEY, cm = p === 'gemini' ? GEM_MOD : OR_MOD;
      try {
        localStorage.setItem(IA_PROV, p);
        if (k) { localStorage.setItem(ck, k); localStorage.setItem(cm, m); status.textContent = 'IA ativa com a sua chave (' + iaNome(p) + ').'; }
        else { localStorage.removeItem(ck); status.textContent = 'IA desligada (usa só a busca local).'; }
      } catch (e) { status.textContent = 'Não foi possível salvar neste navegador.'; }
    });
    if (apagar) apagar.addEventListener('click', function () {
      var p = provedorSel();
      var ck = p === 'gemini' ? GEM_KEY : OR_KEY, cm = p === 'gemini' ? GEM_MOD : OR_MOD;
      try { localStorage.removeItem(ck); localStorage.removeItem(cm); } catch (e) { /* ok */ }
      if (inpChave) inpChave.value = '';
      status.textContent = 'Chave removida. IA desligada (usa só a busca local).';
    });
  }
  function responder(q, bot) {
    return Promise.all([carregarIndice(), carregarResumo()]).then(function (r) {
      var idx = r[0], d = r[1];
      var achados = buscarIndice(idx, q, 10);
      bot.innerHTML = '<div class="who">Radar Tocantins · busca nos dados</div>' + respostaLocal(q, d, achados);
      var cfg = iaCfg();
      if (!cfg) return;
      var ctx = montarContexto(q, d, achados);
      var nomeIa = 'IA (' + iaNome(cfg.provedor) + ' · usa a sua chave)';
      var b2 = document.createElement('div');
      b2.className = 'msg bot';
      b2.innerHTML = '<div class="who">' + esc(nomeIa) + '</div><p>Pensando…</p>';
      var chatEl = el('chat');
      if (chatEl) chatEl.appendChild(b2);
      return perguntarIA(q, ctx).then(function (txt) {
        b2.innerHTML = '<div class="who">' + esc(nomeIa) + '</div>' + textoParaHtml(txt) +
          '<p class="fonte">Resposta gerada por IA a partir dos dados do site. Confira no link da fonte. Se algo parecer estranho, abra uma correção.</p>';
      }).catch(function (err) {
        b2.innerHTML = '<div class="who">IA (' + esc(iaNome(cfg.provedor)) + ')</div><p>Não foi possível falar com a IA: ' + esc(err.message || err) + '. A resposta da busca local acima continua valendo.</p>';
      });
    }).catch(function (err) {
      bot.innerHTML = '<div class="who">Radar Tocantins</div><p>Não foi possível carregar os dados: ' + esc(err.message || err) + '.</p>';
    });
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
    return Promise.all([get('palmas_despesas.json'), get('palmas_diarias.json'), get('palmas_licitacoes.json')]).then(function (r) {
      var d = r[0], dia = r[1], lic = r[2];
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
      return h;
    });
  }

  function paginaFontes() {
    return get('meta.json').catch(function () { return null; }).then(function (m) {
      if (m) meta = m;
      var h = '<section><span class="eye">Transparência</span><h2>Fontes e método</h2>' +
        '<p class="sub">Este site só mostra dados publicados por órgãos públicos. Ele não dá nota, não aponta culpa e não usa notícia como fonte de número. Tudo sai do sistema oficial; nada é digitado à mão.</p>' +
        '<div class="panel"><h3>De onde vêm os dados</h3><ul>' +
        '<li><strong>Governo do Tocantins</strong>: Portal da Transparência do Tocantins (transparencia.to.gov.br), coletado por meio do espelho público Contas à Vista – Tocantins, que aponta o link oficial em cada linha.</li>' +
        '<li><strong>Emendas federais no Tocantins</strong>: Portal da Transparência Federal (via Contas à Vista).</li>' +
        '<li><strong>Prefeitura de Palmas</strong>: Portal da Transparência da Prefeitura (API pública NucleoGov): emendas parlamentares, despesas, diárias e licitações.</li>' +
        '<li><strong>Câmara de Palmas (2025–2026)</strong>: sistema legislativo Nexlegis (palmas.nexlegis.com.br), API pública: proposições, vereadores, fotos e presenças.</li>' +
        '<li><strong>Câmara de Palmas (2022–2024)</strong>: SAPL (sapl.palmas.to.leg.br), API pública.</li>' +
        '<li><strong>Folha de pagamento da Câmara de Palmas</strong>: portal oficial da Câmara (acessoainformacao.palmas.to.leg.br, sistema NucleoGov), API pública: subsídio dos vereadores, servidores e equipe de cada gabinete, mês a mês.</li>' +
        '<li><strong>Assembleia Legislativa do TO</strong>: página oficial de deputados (al.to.leg.br/perfil) e SAPL da ALETO (sapl.al.to.leg.br), API pública.</li>' +
        '<li><strong>Quem Resolve? (contatos, comissões e eleitos)</strong>: iniciativa cívica independente que reúne dados dos portais oficiais. O robô lê as páginas públicas do Tocantins: os 24 vereadores de Palmas, os 24 deputados estaduais, os 8 deputados federais, os eleitos de 2026 e os textos "Entenda". Cada parlamentar traz o link do perfil oficial; quando o Quem Resolve? divergir da fonte oficial, vale a fonte oficial.</li>' +
        '<li><strong>Salários e verbas</strong>: leis, decretos e o Manual do Parlamentar, com o link de cada norma. O site não coletou a folha nominal.</li></ul></div>' +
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
        '<li>Salários: o site mostra o subsídio fixado em lei/decreto e, para a Câmara de Palmas, a folha real publicada no portal (aba Salários). A folha do Estado bloqueia acesso automatizado; a da ALETO exige captcha; a da Prefeitura de Palmas (portaldatransparencia.palmas.to.gov.br/folhapagamento) não respondeu ao robô.</li>' +
        '<li>Verba indenizatória dos deputados estaduais está publicada só em PDF no site da ALETO; o site não lê esses PDFs.</li>' +
        '<li>Fórum: os recados ficam numa tabela do Supabase (banco de dados online) e qualquer pessoa lê e escreve sem conta. O site não edita nem apaga; a remoção de recado irregular é feita pelo painel do projeto no Supabase.</li>' +
        '<li>Sites que não responderam ao robô (tempo esgotado) e ficaram fora: transparencia.to.gov.br, portaldatransparencia.palmas.to.gov.br, dadosabertos.palmas.to.gov.br, diariooficial.palmas.to.gov.br e legislativo.palmas.to.gov.br (portal antigo da Câmara).</li>' +
        '<li>Portal da Transparência Federal (portaldatransparencia.gov.br/localidades/1721000-palmas): mostra captcha para robôs; a API oficial pede uma chave pedida por e-mail. O radar do Atricon (radardatransparencia.atricon.org.br) é de terceiros e bloqueou o robô (403). Ficaram como links de consulta.</li>' +
        '<li>Previpalmas (previpalmas.to.gov.br/transparencia): portal oficial da previdência municipal; não tem dados abertos coletados pelo robô.</li>' +
        '<li>Verba indenizatória/Codap dos vereadores: fica no sistema Prodata (prodata.palmas.to.gov.br), que bloqueou o robô (403).</li>' +
        '<li>Valor previsto de emenda não é valor pago. Empenhado é reserva; liquidado é serviço entregue; pago é dinheiro que saiu.</li>' +
        '<li>Dado ausente não é falta: se o portal não registrou algo, o site não acusa ninguém.</li></ul></div>' +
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

  var ROTAS = {
    'inicio': paginaInicio,
    'emendas-to': paginaEmendasTo,
    'emendas-palmas': paginaEmendasPalmas,
    'estado': paginaEstado,
    'palmas': paginaPalmas,
    'camara': paginaCamara,
    'aleto': paginaAleto,
    'promessas': paginaPromessas,
    'salarios': paginaSalarios,
    'pergunte': paginaPergunte,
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
