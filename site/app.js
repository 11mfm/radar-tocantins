/* Radar Tocantins — front-end sem dependências */
(function () {
  'use strict';

  var D = 'dados/';
  var cache = {};
  var meta = null;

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

  function card(rotulo, numero, nota) {
    return '<div class="card"><p class="rotulo">' + rotulo + '</p><p class="numero">' + numero +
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

  // ------------------------------------------------------------------ menu
  var PAGINAS = [
    ['inicio', 'Início'],
    ['emendas-to', 'Emendas para o Tocantins'],
    ['emendas-palmas', 'Emendas para Palmas'],
    ['estado', 'Governo do Tocantins'],
    ['palmas', 'Prefeitura de Palmas'],
    ['camara', 'Câmara de Palmas'],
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

  // --------------------------------------------------------------- páginas
  function paginaInicio() {
    return Promise.all([
      get('to_emendas.json'), get('to_despesas.json'), get('to_diarias.json'), get('to_licitacoes.json'),
      get('palmas_emendas.json'), get('palmas_despesas.json'), get('palmas_diarias.json'), get('palmas_licitacoes.json'),
      get('camara.json')
    ]).then(function (r) {
      var te = r[0], td = r[1], tdi = r[2], tl = r[3], pe = r[4], pd = r[5], pdi = r[6], pl = r[7], cam = r[8];
      var ano = te.totais.ano_atual;
      var html = '<h2>Visão geral</h2>';
      html += '<p class="lead">Este painel mostra, com dados oficiais, o que o Governo do Tocantins e a Prefeitura de Palmas ' +
        'gastam, recebem e contratam. Todos os números são somas feitas a partir dos dados publicados pelos próprios órgãos. ' +
        'Cada tabela aponta para a fonte.</p>';

      html += '<h3>Governo do Tocantins</h3>';
      html += '<div class="cards">' +
        card('Emendas federais destinadas ao TO (' + esc(ano) + ')', compacto(te.totais.empenhado_ano_atual),
          n(te.totais.qtd_ano_atual) + ' emendas empenhadas no ano') +
        card('Despesas do Estado em 2026', compacto(td.totais.empenhado),
          n(td.totais.qtd) + ' lançamentos · pago ' + compacto(td.totais.pago)) +
        card('Diárias pagas pelo Estado', compacto(tdi.totais.valor),
          n(tdi.totais.qtd) + ' diárias no período de ' + esc(dataBR(tdi.totais.periodo[0])) + ' a ' + esc(dataBR(tdi.totais.periodo[1]))) +
        card('Licitações publicadas', n(tl.totais.qtd),
          'estimado ' + compacto(tl.totais.estimado)) +
        '</div>';

      html += '<h3>Prefeitura de Palmas</h3>';
      html += '<div class="cards">' +
        card('Emendas parlamentares para Palmas (' + esc(pe.totais.ano_atual) + ')', brl(pe.totais.previsto_ano_atual),
          n(pe.totais.qtd_ano_atual) + ' emendas · realizado ' + brl(pe.totais.realizado_ano_atual)) +
        card('Despesas da Prefeitura (movimentos)', compacto(pd.totais.empenhado),
          n(pd.totais.qtd) + ' empenhos, liquidações e pagamentos de ' + esc(dataBR(pd.totais.periodo[0])) + ' a ' + esc(dataBR(pd.totais.periodo[1]))) +
        card('Diárias da Prefeitura', compacto(pdi.totais.valor), n(pdi.totais.qtd) + ' diárias') +
        card('Licitações da Prefeitura', n(pl.totais.qtd), 'processos registrados no portal') +
        '</div>';

      html += '<h3>Câmara de Palmas</h3>';
      html += '<div class="cards">' +
        card('Vereadores ativos', n(cam.sap.ativos), n(cam.sap.qtd) + ' parlamentares cadastrados no SAPL') +
        card('Proposições registradas (2022–2024)', n(cam.materias.qtd), 'dados do SAPL da Câmara') +
        '</div>';
      html += '<p class="fonte">Os totais de emendas, despesas e diárias de cada órgão estão nas abas acima, com link para a fonte.</p>';
      return html;
    });
  }

  function paginaEmendasTo() {
    return get('to_emendas.json').then(function (d) {
      var h = '<h2>Emendas parlamentares destinadas ao Tocantins</h2>';
      h += '<p class="lead">Emenda parlamentar é dinheiro indicado por deputados federais, senadores ou bancadas que vai para ' +
        'o estado. Aqui aparecem as emendas federais destinadas ao Tocantins, com autor, área, valor empenhado, liquidado e pago. ' +
        'Empenhado é o valor reservado; pago é o que já saiu.</p>';
      var t = d.totais;
      h += '<div class="cards">' +
        card('Total empenhado (todos os anos)', compacto(t.empenhado), n(t.qtd) + ' emendas · ' + brl(t.empenhado)) +
        card('Empenhado em ' + esc(t.ano_atual), compacto(t.empenhado_ano_atual), n(t.qtd_ano_atual) + ' emendas no ano') +
        card('Liquidado (todos os anos)', compacto(t.liquidado), 'pago: ' + compacto(t.pago)) +
        '</div>';

      h += '<div class="duas">';
      h += '<div class="bloco"><h3>Para onde vão (por área)</h3>' + barras(d.por_funcao, 'nome', 'valor', { limite: 10 }) +
        fonte('Soma do valor empenhado por área (função de governo).') + '</div>';
      h += '<div class="bloco"><h3>Por tipo de emenda</h3>' + barras(d.por_tipo, 'nome', 'valor', { limite: 10 }) +
        fonte('Individual, bancada, comissão ou relator.') + '</div>';
      h += '</div>';

      h += '<div class="bloco"><h3>Quem indicou</h3>' +
        '<div class="tabela-wrap"><table><thead><tr><th>Autor</th><th class="num">Emendas</th><th class="num">Empenhado</th></tr></thead><tbody>' +
        d.por_autor.map(function (x) {
          return '<tr><td>' + esc(x.autor) + '</td><td class="num">' + n(x.qtd) + '</td><td class="num">' + brl(x.empenhado) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        fonte('Somas feitas por este site a partir das emendas listadas. A fonte oficial de cada emenda está no detalhe abaixo.') + '</div>';

      h += '<div class="bloco"><h3>Por ano</h3>' +
        '<div class="tabela-wrap" style="max-height:260px"><table><thead><tr><th>Ano</th><th class="num">Emendas</th><th class="num">Empenhado</th></tr></thead><tbody>' +
        d.por_ano.map(function (x) {
          return '<tr><td>' + esc(x.ano) + '</td><td class="num">' + n(x.qtd) + '</td><td class="num">' + brl(x.empenhado) + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';

      h += '<div class="bloco"><h3>Todas as emendas</h3>' +
        '<div class="filtros"><input type="search" id="f-em" placeholder="Buscar por autor, área, ação ou número" aria-label="Buscar emendas"><select id="f-ano" aria-label="Ano"><option value="">Todos os anos</option>' +
        d.por_ano.map(function (a) { return '<option value="' + esc(a.ano) + '">' + esc(a.ano) + '</option>'; }).join('') + '</select></div>' +
        '<div class="tabela-wrap" id="tab-em"></div>' +
        '<p class="fonte">Cada linha traz o link da fonte oficial. Fonte principal: Portal da Transparência Federal, via <a href="https://contasavista.com.br/to/emendas" target="_blank" rel="noopener">Contas à Vista – Tocantins</a>.</p></div>';

      setTimeout(function () {
        var inp = el('f-em'), sel = el('f-ano');
        function desenhar() {
          var q = (inp.value || '').toLowerCase(), ano = sel.value;
          var arr = d.itens.filter(function (x) {
            if (ano && String(x.ano) !== ano) return false;
            if (!q) return true;
            return (x.autor + ' ' + x.funcao + ' ' + x.subfuncao + ' ' + x.acao + ' ' + x.programa + ' ' + x.numero + ' ' + x.tipo).toLowerCase().indexOf(q) >= 0;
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
      var h = '<h2>Emendas parlamentares recebidas pela Prefeitura de Palmas</h2>';
      h += '<p class="lead">São as emendas indicadas por vereadores, deputados estaduais, deputados federais, senadores e bancadas ' +
        'para a Prefeitura de Palmas. O valor previsto é o que foi cadastrado; o realizado é o que a Prefeitura informa ter recebido.</p>';
      var t = d.totais;
      h += '<div class="cards">' +
        card('Previsto em ' + esc(t.ano_atual), brl(t.previsto_ano_atual), n(t.qtd_ano_atual) + ' emendas no ano') +
        card('Recebido em ' + esc(t.ano_atual), brl(t.realizado_ano_atual), 'valor realizado informado') +
        card('Todas as emendas', n(t.qtd), 'previsto ' + compacto(t.previsto) + ' · recebido ' + compacto(t.realizado)) +
        '</div>';

      h += '<div class="bloco"><h3>Por esfera</h3>' +
        '<div class="tabela-wrap" style="max-height:none"><table><thead><tr><th>Esfera</th><th class="num">Emendas</th><th class="num">Previsto</th><th class="num">Recebido</th></tr></thead><tbody>' +
        d.por_esfera.map(function (x) {
          return '<tr><td>' + esc(x.esfera) + '</td><td class="num">' + n(x.qtd) + '</td><td class="num">' + brl(x.previsto) + '</td><td class="num">' + brl(x.realizado) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        fonte('Fonte oficial: Portal da Transparência da Prefeitura de Palmas.', 'https://acessoainformacao.palmas.to.gov.br/cidadao/informacao/emendas_federais') + '</div>';

      h += '<div class="duas">';
      h += '<div class="bloco"><h3>Por área (previsto)</h3>' + barras(d.por_funcao, 'nome', 'valor', { limite: 10 }) + '</div>';
      h += '<div class="bloco"><h3>Situação informada</h3>' + barras(d.por_status, 'nome', 'valor', { limite: 10 }) + '</div>';
      h += '</div>';

      h += '<div class="bloco"><h3>Quem indicou</h3>' +
        '<div class="tabela-wrap"><table><thead><tr><th>Autoria</th><th>Esfera</th><th class="num">Emendas</th><th class="num">Previsto</th><th class="num">Recebido</th></tr></thead><tbody>' +
        d.por_autor.slice(0, 40).map(function (x) {
          return '<tr><td>' + esc(x.autor) + '</td><td>' + esc(x.esfera) + '</td><td class="num">' + n(x.qtd) + '</td><td class="num">' + brl(x.previsto) + '</td><td class="num">' + brl(x.realizado) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        fonte('Somas feitas por este site a partir da lista oficial de emendas.') + '</div>';

      h += '<div class="bloco"><h3>Todas as emendas</h3>' +
        '<div class="filtros"><input type="search" id="f-pem" placeholder="Buscar por autor, objeto, área ou número" aria-label="Buscar emendas"><select id="f-pesf" aria-label="Esfera"><option value="">Todas as esferas</option><option>Federal</option><option>Estadual</option><option>Municipal</option></select></div>' +
        '<div class="tabela-wrap" id="tab-pem"></div></div>';

      setTimeout(function () {
        var inp = el('f-pem'), sel = el('f-pesf');
        function desenhar() {
          var q = (inp.value || '').toLowerCase(), esf = sel.value;
          var arr = d.itens.filter(function (x) {
            if (esf && x.esfera !== esf) return false;
            if (!q) return true;
            return (x.autoria + ' ' + x.objeto + ' ' + x.funcao + ' ' + x.numero + ' ' + x.localidade + ' ' + x.partido).toLowerCase().indexOf(q) >= 0;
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
      var h = '<h2>Governo do Tocantins</h2>';
      h += '<p class="lead">Despesas, diárias e licitações do Poder Executivo estadual em 2026. O governador em dezembro de 2026 é ' +
        'Wanderlei Barbosa (mandato até 6 de janeiro de 2027); Vicentinho Júnior foi eleito para o mandato seguinte. ' +
        'Os dados são do Portal da Transparência do Tocantins.</p>';
      h += '<div class="cards">' +
        card('Empenhado em 2026', compacto(d.totais.empenhado), n(d.totais.qtd) + ' lançamentos · ' + esc(dataBR(d.totais.periodo[0])) + ' a ' + esc(dataBR(d.totais.periodo[1]))) +
        card('Liquidado em 2026', compacto(d.totais.liquidado), 'pago: ' + compacto(d.totais.pago)) +
        card('Diárias pagas', compacto(dia.totais.valor), n(dia.totais.qtd) + ' diárias') +
        card('Licitações', n(lic.totais.qtd), 'valor estimado ' + compacto(lic.totais.estimado)) +
        '</div>';

      h += '<div class="bloco"><h3>Para onde vão as despesas (por órgão)</h3>' + barras(d.por_orgao, 'orgao', 'empenhado', { limite: 15, mostrarQtd: true }) +
        fonte('Soma do valor empenhado por órgão em 2026. Fonte:', 'https://transparencia.to.gov.br/despesas') + '</div>';
      h += '<div class="duas">';
      h += '<div class="bloco"><h3>Por área</h3>' + barras(d.por_funcao, 'nome', 'valor', { limite: 10 }) + '</div>';
      h += '<div class="bloco"><h3>Por mês</h3>' + barras(d.por_mes, 'mes', 'empenhado', { limite: 12, moeda: true }) + '</div>';
      h += '</div>';

      h += '<div class="bloco"><h3>Maiores fornecedores</h3>' +
        '<div class="tabela-wrap"><table><thead><tr><th>Fornecedor</th><th class="num">Empenhado</th></tr></thead><tbody>' +
        d.top_favorecidos.map(function (x) { return '<tr><td>' + esc(x.nome) + '</td><td class="num">' + brl(x.valor) + '</td></tr>'; }).join('') +
        '</tbody></table></div>' + fonte('Soma do valor empenhado por favorecido em 2026.') + '</div>';

      h += '<div class="bloco"><h3>Maiores despesas</h3>' +
        '<div class="tabela-wrap"><table><thead><tr><th>Data</th><th>Órgão</th><th>Favorecido / objeto</th><th class="num">Empenhado</th></tr></thead><tbody>' +
        d.maiores.slice(0, 60).map(function (x) {
          return '<tr><td>' + esc(dataBR(x.data)) + '</td><td>' + esc(x.orgao) + '</td><td>' + esc(x.favorecido) + '<br><span class="pill">' + esc(x.historico) + '</span>' +
            '</td><td class="num">' + brl(x.empenhado) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        fonte('Fonte oficial:', 'https://transparencia.to.gov.br/despesas') + '</div>';

      h += '<div class="bloco"><h3>Diárias: quem viaja e quanto custa</h3>';
      h += '<p class="lead">Diária é o valor pago a servidores por viagem a trabalho. Os dados abaixo são do Portal da Transparência estadual.</p>';
      h += '<div class="cards">' + card('Total de diárias', compacto(dia.totais.valor), n(dia.totais.qtd) + ' diárias') + '</div>';
      h += '<div class="duas">';
      h += '<div><h3>Por órgão</h3>' + barras(dia.por_orgao, 'orgao', 'valor', { limite: 12, mostrarQtd: true }) + '</div>';
      h += '<div><h3>Por destino</h3>' + barras(dia.por_destino, 'destino', 'valor', { limite: 12 }) + '</div>';
      h += '</div>';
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

      h += '<div class="bloco"><h3>Licitações do Estado</h3>';
      h += '<div class="tabela-wrap"><table><thead><tr><th>Abertura</th><th>Número</th><th>Órgão</th><th>Objeto</th><th>Situação</th><th class="num">Estimado</th><th class="num">Homologado</th></tr></thead><tbody>' +
        lic.itens.slice(0, 80).map(function (x) {
          return '<tr><td>' + esc(dataBR(x.abertura)) + '</td><td>' + esc(x.numero) + '</td><td>' + esc(x.orgao) + '</td><td>' + esc(x.objeto) +
            '</td><td>' + esc(x.situacao) + '</td><td class="num">' + brl(x.estimado) + '</td><td class="num">' + (x.homologado ? brl(x.homologado) : '—') + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        fonte('Fonte: PNCP e Portal da Transparência do TO, via Contas à Vista.') + '</div>';
      return h;
    });
  }

  function paginaPalmas() {
    return Promise.all([get('palmas_despesas.json'), get('palmas_diarias.json'), get('palmas_licitacoes.json')]).then(function (r) {
      var d = r[0], dia = r[1], lic = r[2];
      var h = '<h2>Prefeitura de Palmas</h2>';
      h += '<p class="lead">Despesas, diárias e licitações da Prefeitura de Palmas. O prefeito é Eduardo Siqueira Campos (informação do próprio portal da Prefeitura). ' +
        'Os dados vêm do Portal da Transparência municipal e mostram os movimentos publicados no período de ' + esc(dataBR(d.totais.periodo[0])) + ' a ' + esc(dataBR(d.totais.periodo[1])) + '. ' +
        'As emendas recebidas pela Prefeitura estão na aba própria.</p>';
      h += '<div class="cards">' +
        card('Movimentos de empenho', compacto(d.totais.empenhado), n(d.totais.qtd) + ' lançamentos no período') +
        card('Movimentos de liquidação', compacto(d.totais.liquidado), 'pagamentos: ' + compacto(d.totais.pago)) +
        card('Diárias', compacto(dia.totais.valor), n(dia.totais.qtd) + ' diárias') +
        card('Licitações', n(lic.totais.qtd), 'processos registrados') +
        '</div>';

      h += '<div class="duas">';
      h += '<div class="bloco"><h3>Despesas por órgão</h3>' + barras(d.por_orgao, 'orgao', 'valor', { limite: 12, mostrarQtd: true }) + '</div>';
      h += '<div class="bloco"><h3>Maiores fornecedores</h3>' + barras(d.top_fornecedores, 'nome', 'valor', { limite: 12 }) + '</div>';
      h += '</div>';
      h += '<div class="duas">';
      h += '<div class="bloco"><h3>Por tipo de movimento</h3>' + barras(d.por_movimento, 'nome', 'valor', { limite: 8 }) + '</div>';
      h += '<div class="bloco"><h3>Por mês</h3>' + barras(d.por_mes, 'mes', 'valor', { limite: 14 }) + '</div>';
      h += '</div>';

      h += '<div class="bloco"><h3>Maiores despesas da Prefeitura</h3>' +
        '<div class="tabela-wrap"><table><thead><tr><th>Data</th><th>Órgão</th><th>Fornecedor / descrição</th><th class="num">Valor</th></tr></thead><tbody>' +
        d.maiores.slice(0, 60).map(function (x) {
          return '<tr><td>' + esc(dataBR(x.data)) + '</td><td>' + esc(x.orgao) + '</td><td>' + esc(x.fornecedor) + '<br><span class="pill">' + esc(x.descricao) + '</span>' +
            '</td><td class="num">' + brl(x.valor) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        fonte('Fonte oficial: Portal da Transparência de Palmas.', 'https://acessoainformacao.palmas.to.gov.br/cidadao/transparencia/sgdespesas') + '</div>';

      h += '<div class="bloco"><h3>Diárias da Prefeitura</h3>';
      h += '<div class="duas">';
      h += '<div><h4>Por órgão</h4>' + barras(dia.por_orgao, 'orgao', 'valor', { limite: 10, mostrarQtd: true }) + '</div>';
      h += '<div><h4>Por destino</h4>' + barras(dia.por_destino, 'destino', 'valor', { limite: 10 }) + '</div>';
      h += '</div>';
      h += '<h4>Maiores diárias</h4><div class="tabela-wrap"><table><thead><tr><th>Órgão</th><th>Servidor</th><th>Destino</th><th>Período</th><th>Motivo</th><th class="num">Valor</th></tr></thead><tbody>' +
        dia.maiores.slice(0, 50).map(function (x) {
          return '<tr><td>' + esc(x.orgao) + '</td><td>' + esc(x.favorecido) + '</td><td>' + esc(x.destino) + '</td><td>' + esc(dataBR(x.inicio)) + ' a ' + esc(dataBR(x.fim)) +
            '</td><td>' + esc(x.descricao) + '</td><td class="num">' + brl(x.valor) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        fonte('Nome, cargo e destino são dados públicos de diária. Fonte oficial:', 'https://acessoainformacao.palmas.to.gov.br/cidadao/transparencia/sgdiarias') + '</div>';

      h += '<div class="bloco"><h3>Licitações da Prefeitura</h3>' +
        '<div class="duas"><div><h4>Por modalidade</h4>' + barras(lic.por_modalidade, 'nome', 'valor', { limite: 8, moeda: false }) +
        '</div><div><h4>Por situação</h4>' + barras(lic.por_situacao, 'nome', 'valor', { limite: 8, moeda: false }) + '</div></div>' +
        '<div class="tabela-wrap"><table><thead><tr><th>Data</th><th>Número</th><th>Modalidade</th><th>Órgão</th><th>Objeto</th><th>Situação</th></tr></thead><tbody>' +
        lic.itens.slice(0, 80).map(function (x) {
          return '<tr><td>' + esc(dataBR(x.data)) + '</td><td>' + esc(x.numero) + '</td><td>' + esc(x.modalidade) + '</td><td>' + esc(x.orgao) +
            '</td><td>' + esc(x.objeto) + '</td><td>' + esc(x.situacao) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        fonte('Fonte oficial:', 'https://acessoainformacao.palmas.to.gov.br/cidadao/informacao/sglicitacoes') + '</div>';
      return h;
    });
  }

  function paginaCamara() {
    return get('camara.json').then(function (d) {
      var m = d.materias;
      var h = '<h2>Câmara Municipal de Palmas</h2>';
      h += '<p class="lead">O que os vereadores propõem. Os dados vêm do SAPL, o sistema de apoio ao processo legislativo da Câmara. ' +
        '<strong>Atenção:</strong> o SAPL de Palmas tem proposições registradas até 2024; propostas mais recentes podem estar em outro sistema da Câmara. ' +
        'Confira sempre o site oficial da Câmara.</p>';
      h += '<div class="cards">' +
        card('Vereadores cadastrados', n(d.sap.qtd), n(d.sap.ativos) + ' ativos no sistema') +
        card('Proposições (2022–2024)', n(m.qtd), 'soma dos anos disponíveis no SAPL') +
        card('Homenagens', n((m.por_grupo.find(function (g) { return g.grupo === 'Homenagem'; }) || {}).qtd || 0),
          'moções, votos de congratulações e de pesar') +
        card('Indicações', n((m.por_grupo.find(function (g) { return g.grupo === 'Indicação (pedido de melhoria)'; }) || {}).qtd || 0),
          'pedidos de melhoria ao Executivo') +
        '</div>';

      h += '<div class="duas">';
      h += '<div class="bloco"><h3>Proposições por grupo</h3>' + barras(m.por_grupo, 'grupo', 'qtd', { limite: 10, moeda: false }) +
        fonte('Regra usada por este site: Projeto de Lei + PDL + PR + PEC + MP = "Proposta de lei"; Voto de Congratulações, Voto de Pesar e Moção = "Homenagem"; Indicação = "Indicação (pedido de melhoria)"; Requerimento = "Requerimento (pedido ou cobrança)"; o resto = "Outros".') + '</div>';
      h += '<div class="bloco"><h3>Por tipo de documento</h3>' + barras(m.por_tipo, 'tipo', 'qtd', { limite: 10, moeda: false }) + '</div>';
      h += '</div>';

      h += '<div class="bloco"><h3>Vereadores</h3>' +
        '<div class="tabela-wrap"><table><thead><tr><th>Vereador</th><th>Partido</th><th>Ativo</th><th>Contato público</th></tr></thead><tbody>' +
        d.parlamentares.map(function (p) {
          return '<tr><td>' + esc(p.nome) + '</td><td>' + esc(p.partido || '—') + '</td><td>' + (p.ativo ? 'Sim' : 'Não') + '</td><td>' +
            (p.email ? '<a href="mailto:' + esc(p.email) + '">' + esc(p.email) + '</a>' : '') + (p.telefone ? ' · ' + esc(p.telefone) : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        fonte('Fonte oficial:', 'https://sapl.palmas.to.leg.br/parlamentar/') + '</div>';

      if (m.autores_2024 && m.autores_2024.length) {
        h += '<div class="bloco"><h3>Proposições por autor (todas as matérias de 2022–2024 com autoria de vereador)</h3>' +
          '<div class="tabela-wrap"><table><thead><tr><th>Vereador</th><th class="num">Proposições</th><th>Grupos</th></tr></thead><tbody>' +
          m.autores_2024.slice(0, 40).map(function (x) {
            var gs = Object.keys(x.por_grupo).map(function (k) { return k + ': ' + x.por_grupo[k]; }).join(' · ');
            return '<tr><td>' + esc(x.parlamentar) + '</td><td class="num">' + n(x.total) + '</td><td><span class="pill">' + esc(gs) + '</span></td></tr>';
          }).join('') + '</tbody></table></div>' +
          '<p class="fonte">Contagem feita por este site a partir das autorias registradas no SAPL.</p></div>';
      }

      h += '<div class="bloco"><h3>Proposições de 2024</h3>' +
        '<div class="filtros"><input type="search" id="f-cam" placeholder="Buscar por ementa, autor ou tipo" aria-label="Buscar proposições"><select id="f-grupo" aria-label="Grupo"><option value="">Todos os grupos</option>' +
        m.por_grupo.map(function (g) { return '<option>' + esc(g.grupo) + '</option>'; }).join('') + '</select></div>' +
        '<ul class="lista-proposicoes" id="lista-cam"></ul></div>';

      setTimeout(function () {
        var inp = el('f-cam'), sel = el('f-grupo');
        function desenhar() {
          var q = (inp.value || '').toLowerCase(), g = sel.value;
          var arr = d.itens_2024.filter(function (x) {
            if (g && x.grupo !== g) return false;
            if (!q) return true;
            return (x.ementa + ' ' + x.tipo + ' ' + (x.autores || []).join(' ') + ' ' + x.numero).toLowerCase().indexOf(q) >= 0;
          });
          el('lista-cam').innerHTML = arr.slice(0, 80).map(function (x) {
            return '<li><div class="meta">' + esc(x.tipo) + ' nº ' + esc(x.numero) + ' · ' + esc(dataBR(x.data)) + ' · ' + esc(x.grupo) +
              (x.autores && x.autores.length ? ' · ' + esc(x.autores.join(', ')) : '') + '</div><p>' + esc(x.ementa) +
              ' <a href="' + esc(x.link) + '" target="_blank" rel="noopener">ver no SAPL</a></p></li>';
          }).join('') + (arr.length > 80 ? '<li class="sem">Mostrando 80 de ' + n(arr.length) + '. Refine a busca.</li>' : '');
          if (!arr.length) el('lista-cam').innerHTML = '<li class="sem">Nada encontrado.</li>';
        }
        inp.addEventListener('input', desenhar); sel.addEventListener('change', desenhar); desenhar();
      }, 0);
      return h;
    });
  }

  function paginaFontes() {
    return get('meta.json').catch(function () { return null; }).then(function (m) {
    if (m) meta = m;
    var h = '<h2>Fontes e método</h2>';
    h += '<p class="lead">Este site só mostra dados publicados por órgãos públicos. Ele não dá nota, não aponta culpa e não usa notícia como fonte de número.</p>';
    h += '<h3>De onde vêm os dados</h3><ul>' +
      '<li><strong>Governo do Tocantins</strong>: Portal da Transparência do Tocantins (transparencia.to.gov.br), coletado por meio do espelho público Contas à Vista – Tocantins, que aponta o link oficial em cada linha.</li>' +
      '<li><strong>Emendas federais no Tocantins</strong>: Portal da Transparência Federal.</li>' +
      '<li><strong>Prefeitura de Palmas</strong>: Portal da Transparência da Prefeitura (API pública NucleoGov): emendas parlamentares, despesas, diárias e licitações.</li>' +
      '<li><strong>Câmara de Palmas</strong>: SAPL (sapl.palmas.to.leg.br), API pública.</li></ul>';
    h += '<h3>O que é soma feita por este site</h3>' +
      '<p>Somas e agrupamentos (por órgão, por área, por autor, por mês) são contas feitas por este site a partir das listas oficiais. ' +
      'Onde existe um total publicado pelo próprio órgão, ele é mostrado como publicado. Um número calculado nunca é apresentado como se fosse publicado pelo órgão.</p>';
    h += '<h3>Limites conhecidos</h3><ul>' +
      '<li>Os dados de 2026 são parciais: dependem do que cada portal já publicou na data da coleta.</li>' +
      '<li>O Contas à Vista entrega até 200 mil lançamentos por consulta. Para 2026, o site baixa o ano em quatro partes (um trimestre por vez).</li>' +
      '<li>O SAPL da Câmara de Palmas tem proposições até 2024. O site avisa isso na aba da Câmara.</li>' +
      '<li>Valor previsto de emenda não é valor pago. Empenhado é reserva; liquidado é serviço entregue; pago é dinheiro que saiu.</li>' +
      '<li>Dado ausente não é falta: se o portal não registrou algo, o site não acusa ninguém.</li></ul>';
    h += '<h3>Correções</h3><p>Encontrou um número errado? ' +
      (meta && meta.repo ? '<a href="' + esc(meta.repo) + '/issues" target="_blank" rel="noopener">Abra uma correção no repositório do projeto</a>' : 'O canal de correção é o repositório do projeto no GitHub') +
      '. O robô refaz a coleta todos os dias; se a coleta vier incompleta, o site mantém a última versão boa.</p>';
    if (meta && meta.erros && meta.erros.length) {
      h += '<h3>Coletas com problema na última execução</h3><ul>' + meta.erros.map(function (e) {
        return '<li>' + esc(e.bloco) + ': ' + esc(e.erro) + '</li>';
      }).join('') + '</ul>';
    }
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

  function iniciar() {
    montarMenu();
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
        '. O robô refaz a coleta todos os dias de madrugada.';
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
