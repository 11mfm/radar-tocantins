# Radar Tocantins — o que o governo do TO, a Assembleia, a Prefeitura e a Câmara de Palmas fazem

Site cidadão que mostra, só com dados oficiais, o que o Governo do Tocantins, a Assembleia Legislativa (ALETO),
a Prefeitura de Palmas e a Câmara Municipal de Palmas gastam, recebem, contratam e propõem. Feito no espírito do
guia "Como criar o Radar da sua cidade" e com o visual e a estrutura inspirados no Radar PTlândia.

## O que o site mostra

| Aba | Conteúdo | Fonte |
|---|---|---|
| Início | Busca nos dados (digite e veja respostas rápidas, resultados e recomendações), divisão das proposições por grupo, visão geral | Todos os JSON do site |
| Câmara de Palmas | Proposições de 2025–2026, vereadores (foto, partido quando a biografia cita, e-mail), ranking e lista filtrável; SAPL 2022–2024; comissões, contatos, redes e temas dos 24 vereadores em exercício | Nexlegis (API pública), SAPL e Quem Resolve? |
| Assembleia do TO | 24 deputados estaduais (nome, partido, foto, contato) e proposições de 2025–2026; comissões, contatos e redes; 8 deputados federais do TO; eleitos de 2026 no TO | ALETO (página de deputados), SAPL da ALETO e Quem Resolve? |
| Emendas para o TO | Emendas parlamentares federais destinadas ao TO (autor, área, tipo, valores) | Portal da Transparência Federal, via Contas à Vista TO |
| Emendas para Palmas | Emendas recebidas pela Prefeitura (federal, estadual e municipal) | Portal da Transparência da Prefeitura |
| Governo do TO | Despesas 2026 por órgão/área/fornecedor, diárias, licitações | Portal da Transparência do TO, PNCP |
| Prefeitura de Palmas | Despesas (movimentos), diárias, licitações, contratos, aditivos, distratos e sanções administrativas | Portal do Cidadão da Prefeitura (NucleoGov) |
| TCE-TO | Contratos, licitações, diárias e quadro de servidores ativos do Tribunal de Contas do Estado | Portal da Transparência do TCE-TO (CSV público) |
| Municípios e câmaras do interior | Despesas, diárias, licitações, contratos, sanções, emendas e folha dos 41 portais NucleoGov confirmados (22 prefeituras e 19 câmaras); o que o portal não publica na API fica como "sem dados" | Portais de acesso à informação das prefeituras e câmaras (API pública NucleoGov) |
| Promessas e fórum | O que cada vereador/deputado propôs e a situação oficial; fórum online (recados guardados no Supabase; leitura e escrita sem conta) | Nexlegis, SAPL ALETO, Supabase |
| Salários e verbas | Subsídio de governador, vice, deputados, prefeito, vice e vereadores; folha real da Câmara (vereadores e equipe de cada gabinete); folha da Prefeitura (servidores municipais, mês mais recente); verba de gabinete; partido de cada um | Leis, decretos, Manual do Parlamentar, portal da Câmara e Portal do Cidadão da Prefeitura (NucleoGov) |
| Buscar | Busca em todos os dados sem IA: ranking por relevância, correção de digitação, respostas rápidas com os números oficiais, filtros por tipo, sugestões e pesquisas relacionadas | Todos os JSON do site |
| Fontes e método | Fontes, limites, regra da agenda e canal de correção | — |

Cada número tem link para a fonte oficial. Somas e agrupamentos feitos pelo site são identificados como cálculo
próprio. O site não dá nota nem opinião.

## Agenda do robô

- O GitHub Actions dispara o fluxo **a cada hora** (`cron: '17 * * * *'`).
- `coleta/agenda.py` decide se é hora de coletar: sorteia **1 ou 2 horários por dia**, com **mínimo de 4 horas**
  entre uma coleta e a seguinte. O estado fica em `.github/agenda.json`, versionado no repositório.
- O plano sorteado é gravado de volta no repositório logo após a decisão (`Salvar plano da agenda`), mesmo quando
  não é hora de coletar; sem isso cada disparo por hora sorteava um plano novo.
- Se a coleta falhar, o robô agenda nova tentativa para **3 a 5 horas** depois. A nova tentativa e a trava de
  coleta em curso passam para o dia seguinte quando o relógio vira a meia-noite. Uma coleta marcada como em curso
  por mais de 90 minutos é tratada como travada e não bloqueia as seguintes.
- Execução manual (`workflow_dispatch`) roda na hora e não mexe no sorteio.
- Se a coleta falhar, ou se a conferência não achar algum arquivo obrigatório, o site **não publica**, fica com a
  última versão boa e a agenda registra falha (nova tentativa em 3 a 5 horas).
- A coleta tem limite de **25 minutos** (`RADAR_PRAZO_MIN`, padrão 25), menor que o tempo máximo do job (40 min).
  Se um portal oficial parar de responder, o robô desiste do bloco, registra o erro, termina a coleta e deixa a
  agenda marcar falha; assim a execução não é cortada no meio pelo GitHub (o que impediria a nova tentativa).
  Na folha da Câmara (portal NucleoGov), se o portal não responde num mês, o robô não repete a busca nos 12 meses.
- `meta.json` guarda a data de cada arquivo de dados (`arquivos`) e se a coleta foi parcial (`parcial`).
- No topo do site, o botão **Verificar dados novos** busca o `meta.json` mais novo; quando há coleta nova, o site
  limpa o cache do navegador e recarrega os dados. Cada arquivo de dados é pedido com a data da coleta no
  endereço (`?v=...`), para o navegador não usar a cópia antiga. Se a última coleta tiver mais de 36 horas, o
  site mostra um aviso.

Testar a agenda localmente:

```bash
RADAR_AGENDA_ARQUIVO=/tmp/agenda.json python3 coleta/agenda.py decidir --agora 2026-12-24T08:20
RADAR_AGENDA_ARQUIVO=/tmp/agenda.json python3 coleta/agenda.py concluir falha --agora 2026-12-24T08:40
```

## Arquivos

- `coleta/coletar.py` — coletor em Python, sem dependências externas. Grava `site/dados/*.json`.
- `site/dados/quemresolve.json` — contatos, partido, comissões, redes e temas dos vereadores de Palmas, dos deputados estaduais e federais do TO, eleitos de 2026 no TO e fontes oficiais dos textos "Entenda" (coletado de quemresolve.org).
- `site/dados/tce_to.json` — contratos, licitações, diárias e servidores ativos do TCE-TO.
- `site/dados/palmas_contratos.json`, `site/dados/palmas_sancoes.json`, `site/dados/palmas_folha.json` — contratos, aditivos, distratos, sanções administrativas e folha da Prefeitura de Palmas (Portal do Cidadão).
- `site/dados/nucleogov.json` — resumo por portal dos 41 portais NucleoGov do interior (prefeituras e câmaras): despesas, diárias, licitações, contratos, sanções, emendas e folha, com os maiores itens e o link do portal.
- `site/dados/fontes.json` — catálogo de fontes oficiais conferidas (547 fontes em 18 categorias, sem repetição de município ou órgão); é a lista que o robô usa para achar os portais NucleoGov.
- Os quatro JSON novos são carregados sob demanda (aba ou busca), para o Início continuar leve.
- `coleta/agenda.py` — sorteio de horários, intervalo mínimo e nova tentativa após falha.
- `site/` — site estático (HTML + CSS + JS puro), sem build. Lê os JSON de `site/dados/`.
- `site/forum-config.js` — endereço e chave pública (publishable) do projeto Supabase usado pelo fórum.
- `.github/workflows/atualizar.yml` — robô: decide se coleta, coleta, confere os arquivos, publica no GitHub Pages
  e registra o resultado na agenda.

## Rodar localmente

```bash
python3 coleta/coletar.py              # coleta tudo (leva alguns minutos)
python3 coleta/coletar.py al to palmas camara   # coleta só alguns blocos
python3 -m http.server 3000 --directory site
# abra http://localhost:3000
```

Blocos: `to` (Governo do TO), `palmas` (Prefeitura), `palmas_portal` (Portal do Cidadão: contratos, sanções e folha), `camara` (Câmara: SAPL + Nexlegis), `camara_folha` (folha da Câmara), `aleto` (Assembleia), `tce` (TCE-TO), `quemresolve` (contatos, comissões e eleitos do TO), `nucleogov` (portais NucleoGov do interior: prefeituras e câmaras).
`salarios.json` é regravado em toda execução.

## Publicar no GitHub Pages

1. Crie um repositório público e envie estes arquivos.
2. Settings → Pages → Source: **GitHub Actions**.
3. Em Actions, rode "Atualizar e publicar o Radar TO" uma vez (`Run workflow`) ou aguarde o sorteio da agenda.
4. Opcional: Settings → Pages → Custom domain para usar um domínio próprio.

## Busca nos dados (sem IA)

O site não tem mais chat nem IA. A busca é local, no próprio navegador, e procura em todos os JSON do site:
proposições da Câmara e da ALETO, emendas (TO e Palmas), despesas, diárias, licitações, contratos e sanções de Palmas,
contratos, licitações, diárias e servidores do TCE-TO, salários, folha da Câmara e da Prefeitura, contatos, comissões,
temas, eleitos de 2026, guias e as seções do site (mais de 30 mil registros; os JSON novos entram quando a busca abre).

- **Ranking por relevância**: palavras do título pesam mais que as do texto; acentos e maiúsculas não importam;
  palavras com o mesmo sentido (ex.: salário/subsídio, gasto/despesa, diária/viagem) ajudam a ordenar; frases
  exatas ganham bônus.
- **Correção de digitação**: quando não há resultado, a busca testa palavras parecidas e mostra "Mostrando
  resultados para …".
- **Respostas rápidas**: para assuntos com totais (salário, emendas, despesas, diárias, licitações, proposições,
  folha da Câmara, eleitos de 2026, fornecedores) e para pessoas (vereador, deputado estadual ou federal), a busca
  mostra um cartão com os números oficiais, a fonte e o link da aba. Para temas (saúde, Educação, buraco/asfalto,
  etc.) mostra quem cuida do assunto nas comissões.
- **Sugestões ao digitar**: lista de pessoas, órgãos, temas, empresas e seções do site; funciona com o teclado
  (setas, Enter, Esc).
- **Filtros e ordenação**: filtrar por tipo (Câmara de Palmas, Assembleia do TO, Emendas, Despesas, Diárias,
  Licitações, TCE-TO, Municípios e câmaras, Contratos e sanções, Salários e folha, Contatos e comissões, Eleitos 2026, Guia, Seções do site) e ordenar por relevância ou mais
  recentes; "Mostrar mais resultados" amplia a lista.
- **Interior do Tocantins**: a busca lê o resumo de cada portal NucleoGov (despesas, diárias, licitações, contratos,
  emendas, folha e sanções) e os maiores itens de cada um (despesas, diárias, licitações, contratos, emendas,
  sanções e os maiores salários quando o portal informa valores).
- **Recomendações**: sem busca, a aba mostra blocos de sugestões (pessoas, dinheiro público, trabalho na Câmara e
  na Assembleia, quem manda e quanto custa, temas e guias do Quem Resolve?); com resultados, mostra "Pesquisas
  relacionadas" com base no que foi digitado.
- Nenhuma chave, conta ou serviço externo é usado. Nada do que é digitado sai do navegador.
- A busca lê os totais e os textos publicados (ementas, objetos, históricos, os maiores lançamentos e as listas
  completas de licitações) e também nomes de servidores da folha da Câmara e de pessoas citadas. Não lê PDFs
  completos nem processos administrativos. Dado ausente não é falta.

## Estilos e modo foco

O site tem 4 estilos visuais, escolhidos pela barra **Visual** no topo. A escolha fica guardada no navegador
(`localStorage`, chave `radar_tema`); sem escolha, vale o **Clássico**, que é o visual original.

| Estilo | O que muda |
|---|---|
| Clássico (padrão) | O visual original: papel branco, cartões arredondados, sombra leve e uma cor por tipo. |
| Modo foco | Fundo branco e tinta preta, letras maiores (18px), contornos fortes, sombras removidas e sem animação. As informações importantes ganham cor: números dos cartões, respostas rápidas (valores em amarelo), avisos, etiquetas e trechos marcados na busca. |
| Jornal | Papel sépia, letras com serifa (Georgia) e cartões retos, no estilo de jornal impresso. |
| Noturno | Fundo escuro e letras claras. |

Os estilos usam só CSS (`html[data-tema="..."]`) e o atributo é aplicado antes de a página pintar, para não piscar.
Nenhum estilo muda os dados, os textos ou as regras do site.

## Menu e organização

A barra **Menu** no topo tem três organizações, escolhidas em botões e guardadas no navegador (`localStorage`, chave
`radar_menu`):

- **Por assunto** (padrão): Visão geral, Dinheiro público, Quem decide e quanto custa, Participação e método.
- **Por poder**: Estado do Tocantins, Palmas, Serviços.
- **Lista**: todas as abas em linha.

## Mais fontes oficiais testadas (candidatas ao banco)

Teste feito pelo robô em 25/12/2026, em cinco rodadas, sem chave e com o mesmo cliente HTTP da coleta. **TCE-TO** e **Portal do Cidadão
de Palmas** já foram integrados à coleta e ao site (contratos, aditivos, distratos, sanções, folha da Prefeitura, licitações,
diárias e servidores do TCE); as demais ainda não entram nos números publicados. A lista também aparece na aba
**Fontes e método**.

**Já integradas:**

- TCE-TO (transparencia.tceto.tc.br): contratos, licitações, diárias e quadro de servidores ativos (CSV público). Folha de servidores e membros, cargos comissionados, convênios e obras ficam como links.
- Portal do Cidadão de Palmas (acessoainformacao.palmas.to.gov.br): contratos, aditivos, distratos, sanções administrativas e folha de pagamento dos servidores (API pública). Emendas estaduais recebidas, dispensas e padrão remuneratório ficam como links.

**Responderam e podem ser usadas nas próximas coletas:**
- Senado Federal — Dados Abertos (legis.senado.leg.br/dadosabertos): senadores do TO, votações, matérias e discursos (XML).
- Câmara dos Deputados — Dados Abertos (dadosabertos.camara.leg.br): API pública com deputados federais, proposições, discursos e cota parlamentar.
- TSE — Dados Abertos (dadosabertos.tse.jus.br): resultados de 2026, candidaturas, bens e prestação de contas.
- SICONFI / Tesouro Nacional (siconfi.tesouro.gov.br): receitas, despesas, dívida e contas anuais do Estado e dos municípios (RREO, RGF, DCA).
- Defensoria Pública do TO (portaldatransparencia.defensoria.to.def.br): despesas, licitações, contratos, convênios, diárias e folha.
- Previpalmas (previpalmas.to.gov.br/transparencia): pagamentos, diárias, contratos e folha do instituto de previdência.
- PNCP (pncp.gov.br): API pública de contratações de todos os entes; já usado pelo site por meio do Contas à Vista.
- INEP (gov.br/inep): Censo Escolar, IDEB e indicadores da educação.
- ANEEL (dadosabertos.aneel.gov.br): fiscalização e reclamações das distribuidoras de energia.
- CGU (gov.br/cgu): CEIS/CNEP, obras e despesas federais.
- IBGE — API de localidades (servicodados.ibge.gov.br): população e lista dos 139 municípios do TO (o site principal do IBGE bloqueou o robô).
- DATASUS (datasus.saude.gov.br): dados de saúde do TO e de Palmas.

**Novas fontes que responderam (2ª rodada, 25/12/2026):**
- CIGMA / SEMARH-TO (cigma.to.gov.br): dados ambientais do Estado — focos de queimadas, área queimada, desmatamento (DETER, PRODES e MapBiomas), CAR, autorização de exploração florestal e recursos hídricos; painéis com exportação CSV (ex.: ranking de desmatamento por município).
- Prefeitura de Araguaína (transparencia.araguaina.to.gov.br): diárias, despesas, licitações, obras e Dados Abertos e Estatísticas (plataforma Barco Digital, API própria em api-araguaina.barcodigital.com.br).
- Prefeitura de Gurupi (transparencia.gurupi.to.gov.br): despesas, diárias, licitações, contratos, folha e diário oficial.
- Câmaras de Araguaína, Gurupi e Paraíso do TO (acessoainformacao.*.to.leg.br): sistema NucleoGov, o mesmo do Portal do Cidadão de Palmas; API pública respondeu.
- Câmara de Porto Nacional (portonacional.to.leg.br): API pública Interlegis (processo legislativo, transparência, ouvidoria e /apidata).
- TRE-TO — Dados Abertos (dadosabertos-api.tre-to.jus.br): API pública com metadados e consulta de processos.
- IFTO — Portal de Dados Abertos (dados.ifto.edu.br, CKAN): docentes, cursos, disciplinas e setores.
- UFT — Transparência (uft.edu.br/transparencia): respondeu; a página de dados precisa de conferência.
- Defensoria Pública do TO — Dados Abertos (portaldatransparencia.defensoria.to.def.br): respondeu; a coleta dos arquivos precisa de conferência.
- PNCP — API pública direta (pncp.gov.br/api): consulta de contratações e órgãos respondeu sem chave.
- Compras.gov.br — API de Dados Abertos (dadosabertos.compras.gov.br): compras e contratos federais (SIASG), API REST pública.
- TCU — Dados Abertos (portal.tcu.gov.br/dados-abertos): respondeu; os downloads ficam no dados.gov.br, que bloqueou o robô.
- INPE — TerraBrasilis (terrabrasilis.dpi.inpe.br) e focos de queimadas em CSV (data.inpe.br/queimadas/dados-abertos).
- Páginas de dados abertos do Gov.br que responderam: IBAMA, ICMBio, ANA, ANM, INCRA, DNIT, ANTT, FNDE, MEC, Ministério da Saúde e SNIS/Cidades. Os arquivos ficam no dados.gov.br, que bloqueou o robô; só entram depois de conferir o download direto. IBGE, TSE, ANEEL, INEP e CGU responderam de novo.

**Novas fontes que responderam (3ª rodada, 25/12/2026) — 73 fontes:**

Nacionais e estaduais (24): IBGE SIDRA (apisidra.ibge.gov.br), IBGE Malhas, IBGE Nomes e IBGE Agregados
(servicodados.ibge.gov.br); Banco Central SGS (api.bcb.gov.br), Olinda/PTAX (olinda.bcb.gov.br) e Dados Abertos
(dadosabertos.bcb.gov.br); Tesouro Transparente (tesourotransparente.gov.br/ckan); Comex Stat (comexstat.mdic.gov.br);
MDIC, ANP, ANAC, MTE e Previdência (páginas de dados abertos no gov.br); DPU (dpu.def.br/transparencia);
IPEA/Ipeadata (ipeadata.gov.br/api/odata4); CONAB; Cemaden; SNIF/Serviço Florestal; DNOCS; CNJ Justiça em Números;
INMET (portal e API de estações); ANA HidroWeb/SNIRH; TSE API CKAN (dadosabertos.tse.jus.br/api/3/action).

Portais de transparência de prefeituras com conteúdo aberto (13): Bernardo Sayão, Brasilândia do Tocantins,
Buriti do Tocantins, Carrasco Bonito, Chapada da Natividade, Figueirópolis, Itacajá, Lagoa do Tocantins, Porto Nacional,
Pugmil, Rio Sono, Sampaio e Tabocão (transparencia.<municipio>.to.gov.br).

Prefeituras com API NucleoGov confirmada (21): Alvorada, Araguaçu, Brejinho de Nazaré, Dueré, Formoso do Araguaia,
Goiatins, Ipueiras, Itapiratins, Juarina, Natividade, Palmeirópolis, Paranã, Pindorama do Tocantins, Sandolândia,
Santa Rita do Tocantins, São Miguel do Tocantins, São Valério, Sucupira, Tupiratins, Wanderlândia e Xambioá
(acessoainformacao.<municipio>.to.gov.br).

Câmaras com API NucleoGov confirmada (15): Araguacema, Brejinho de Nazaré, Cachoeirinha, Cariri do Tocantins,
Figueirópolis, Formoso do Araguaia, Ipueiras, Jaú do Tocantins, Palmeirópolis, Paranã, Ponte Alta do Tocantins,
Santa Rita do Tocantins, São Miguel do Tocantins, Sucupira e Tupiratins (acessoainformacao.<municipio>.to.leg.br).

Portais de transparência em JavaScript que responderam, ainda sem conferir a rota de dados (17): Abreulândia,
Araguacema, Arraias, Barrolândia, Caseara, Conceição do Tocantins, Cristalândia, Fátima, Guaraí, Nazaré,
Nova Rosalândia, Novo Acordo, Pedro Afonso, Presidente Kennedy, Santa Tereza do Tocantins, Silvanópolis e
Tocantinópolis (transparencia.<municipio>.to.gov.br).

**Catálogo de fontes oficiais (5ª rodada, 25/12/2026) — 693 fontes em 19 categorias:**

O robô testou 1.567 endereços candidatos em cinco rodadas (municípios do TO, órgãos estaduais e nacionais,
organismos internacionais e portais de dados abertos de outros governos) e confirmou 693 fontes que responderam
HTTP 200 com conteúdo. A 5ª rodada testou 252 endereços novos e confirmou 128 fontes: 3 do Tocantins, 58 do
governo federal e do Legislativo, 53 organismos internacionais e 14 portais de dados abertos de governos de outros
países.

Revisão do catálogo em 27/12/2026: cada município e cada órgão aparece uma vez. Quando a mesma prefeitura ou
câmara tinha site oficial e portal de transparência, ficou só o portal que publica os dados (ou o site, quando não
há portal); a câmara que tem portal de transparência ou NucleoGov pode manter também o SAPL, que traz o processo
legislativo. Saíram **146 endereços repetidos**; o catálogo ficou com **547 fontes em 18 categorias**. A lista
completa, com link e descrição de cada fonte, fica em `site/dados/fontes.json` e é mostrada na aba
**Fontes e método**, agrupada por categoria. Portais que carregam os dados por JavaScript entram como fonte
oficial, mas a coleta automática dos números ainda precisa de conferência.

| Categoria | Fontes |
|---|---:|
| Tocantins — Estado e órgãos estaduais | 10 |
| Prefeituras do Tocantins — sites oficiais | 57 |
| Prefeituras — Portal do Cidadão / acesso à informação (NucleoGov) | 22 |
| Prefeituras — portais de transparência | 32 |
| Câmaras municipais do Tocantins — sites oficiais | 65 |
| Câmaras — acesso à informação (NucleoGov) | 19 |
| Câmaras — portais de transparência | 33 |
| Câmaras — SAPL (processo legislativo) | 39 |
| Governo federal — economia, finanças e estatísticas | 47 |
| Governo federal — transparência, controle e compras | 19 |
| Governo federal — saúde | 9 |
| Governo federal — educação, ciência e pesquisa | 18 |
| Governo federal — meio ambiente, clima e agricultura | 31 |
| Governo federal — infraestrutura, energia e transportes | 28 |
| Governo federal — trabalho, previdência, justiça e direitos | 34 |
| Legislativo, Justiça e eleições | 17 |
| Organismos internacionais e bancos multilaterais | 53 |
| Portais de dados abertos de governos no mundo | 14 |

Nesta 5ª rodada bloquearam ou não responderam: páginas do IBGE, SIDRA e Mapas do IBGE (403); Banco Mundial
(Dados), BID, OCDE (Dados e portal), UNICEF Dados, PNUD, ILOSTAT, CEPAL, UIT DataHub, EITI, OGP e Mercosul
(403); ANEEL (site antigo), SALIC, Data.gov.in, e-Gov Japão e Datos.gob.mx (403); UNESCO, UNESCO Brasil, UNODC
Dados, data.paho.org, Planalto, dadosabertos.cnj.jus.br e dados.mj.gov.br (conexão encerrada ou endereço não
encontrado); ANTAQ, Ministério das Comunicações, Ministério do Esporte, MJ e SENASP (falha de SSL); Data.gov.au
(503), Datos.gob.ar (502), e SAGI (página de login). Os organismos internacionais que bloquearam o robô ficam como
links de consulta manual; não são fontes de dado oficial coletado.

Nesta 4ª rodada também bloquearam ou não responderam: secretarias e órgãos do TO em `*.to.gov.br` (tempo
esgotado de fora do Brasil), TJ-TO, MP-TO e TRE-TO (403), CAPES, SICAR, BNDES, SIOPS, TabNet DATASUS, IDEB,
ENEM e FIES (tempo esgotado ou conexão recusada), PNCP API (403), TSE site e DivulgaCand (403), e os portais que
já constavam nas rodadas anteriores.

**Bloquearam ou não responderam:** transparencia.to.gov.br, dadosabertos.palmas.to.gov.br, integracao.palmas.to.gov.br
(API antiga da Prefeitura), diariooficial.to.gov.br, MPTO e TJTO (403), dados.gov.br e API do Portal da Transparência
Federal (pedem chave), SIOPS e www.to.gov.br (tempo esgotado). Na 2ª rodada: TRT da 10ª Região e ANATEL (403),
FUNAI (401), Naturatins, ATR-TO, Jucetins, Tocantins Parcerias, SSP-TO e Receita Federal/CNPJ (tempo esgotado),
API nova do DATASUS (conexão recusada). Na 3ª rodada: CAPES, SICAR, Embrapa e UFNT (tempo esgotado), OpenDataSUS e
BNDES (conexão recusada), Codevasf e Caixa (403), TST (202), CNJ/TRF1/STJ/MPF/ANS/ANVISA/MAPA/AGU (404 nos endereços
testados), SEFAZ-TO, PGE-TO, CGE-TO, SEPLAN-TO, SESAU-TO, SEDUC-TO, PM-TO, Bombeiros-TO, FAPT, Ruraltins, Adapec,
Itertins, ATR-TO, Procon-TO e Casa Civil do TO (tempo esgotado) e o portal de Recursolândia (serviço indisponível).

## Portais NucleoGov do interior (coleta integrada em 26/12/2026)

O bloco `nucleogov` lê a API pública de todos os 41 portais NucleoGov confirmados no catálogo de fontes
(`Prefeituras — Portal do Cidadão / acesso à informação` e `Câmaras — acesso à informação`): 22 prefeituras e
19 câmaras, a mesma API do Portal do Cidadão de Palmas (`POST /api/<módulo>`, com `acao=listar` e paginação por
`limit`). Para cada portal o robô coleta: despesas (empenhado, liquidado, pago, por órgão e maiores empenhos),
diárias, licitações, contratos (com aditivos e distratos), sanções administrativas, emendas parlamentares
(federal, estadual e municipal) e folha de pagamento do mês mais recente. Palmas reaproveita a folha já coletada
nas abas próprias. Resultado na coleta de 26/12/2026: 30 portais com dados publicados (22 prefeituras e 8 câmaras);
11 câmaras só declararam inexistência de sanções na API. Registros de "declaração de inexistência" (sanções, diárias,
contratos, licitações, emendas) são separados dos dados e não entram nas contas.

Observações da coleta: muitos portais publicam só parte dos módulos na API; 3 prefeituras têm despesas publicadas
(Palmas, Palmeirópolis, Formoso do Araguaia) e 4 câmaras também; a folha só tem valores informados em Cariri do
Tocantins (câmara), Palmas (prefeitura e câmara) e parcialmente em Formoso do Araguaia e Paranã (câmara);
em Palmeirópolis o portal publica a folha de dez/2022 sem valores. Emendas parlamentares existem em todas as
prefeituras (3 a 403 por portal) e em 1 câmara (Ponte Alta do Tocantins).

## Limites conhecidos

- O Portal da Transparência do TO e o site do governo bloqueiam acesso automatizado de fora do Brasil. Por isso
  os dados estaduais são lidos pelo espelho público Contas à Vista TO, que mantém o link da fonte oficial em cada linha.
- O portal da Prefeitura de Palmas entrega as despesas pelos movimentos publicados no período vigente
  (na coleta de 23/12/2026: 01/12 a 21/12/2026).
- O SAPL da Câmara de Palmas tem proposições até 2024; 2025–2026 vêm do Nexlegis.
- O Nexlegis não informa o partido dos vereadores no cadastro; o site mostra a sigla quando a biografia oficial cita. Para os 24 vereadores em exercício, partido, comissões e contatos vêm do Quem Resolve? (dados do portal oficial da Câmara, outubro de 2026).
- Quem Resolve?: é uma iniciativa cívica independente (fonte secundária). Os dados vêm dos portais oficiais (Câmara de Palmas, ALETO, Câmara dos Deputados e TSE) e cada parlamentar tem o link do perfil oficial; quando divergir, vale a fonte oficial.
- Emendas de deputados estaduais ainda não são coletadas (TransfereTO/SEPLAN não respondeu ao robô).
- Salários: o site mostra o subsídio fixado em lei/decreto, a folha real da Câmara de Palmas e a folha da Prefeitura
  (Portal do Cidadão, mês mais recente; a busca guarda os 150 maiores salários e o portal tem a lista completa).
  A folha do Estado bloqueia robô; a da ALETO exige captcha.
- Contratos da Prefeitura de Palmas: a soma total inclui valores exatamente como publicados no portal; alguns contratos
  antigos têm valores muito acima do usual (ex.: contrato 015/2019, R$ 201,9 bilhões; 003/2017, R$ 20,9 bilhões).
  O site não altera o valor oficial; mostra aviso na aba Palmas. Somas sem esses registros não são feitas.
- Contratos do TCE-TO: valores somados como publicados, sem correção. A hora das licitações vem malformada no CSV
  oficial e não é exibida. O CSV mistura UTF-8 e Latin-1; o coletor lê com substituição segura.
- Verba indenizatória da ALETO está em PDF; a Codap dos vereadores fica no Prodata (bloqueou o robô, 403).
- Fórum: os recados ficam na tabela `forum_recados` do Supabase e qualquer pessoa lê e escreve sem conta; o site não edita nem apaga (a remoção é feita pelo painel do Supabase).
- Sites que não responderam ao robô (timeout): transparencia.to.gov.br, portaldatransparencia.palmas.to.gov.br,
  dadosabertos.palmas.to.gov.br, diariooficial.palmas.to.gov.br e legislativo.palmas.to.gov.br.
  Portal da Transparência Federal e Atricon (radar de terceiros): captcha/403; ficam como links. Previpalmas: sem
  dados abertos coletados.
- Valor previsto não é valor pago. Empenhado é reserva; liquidado é serviço entregue; pago é dinheiro que saiu.
- Dado ausente não é falta: se o portal não registrou, o site não acusa.
- Contas à Vista limita cada consulta a 200 mil linhas; o coletor baixa 2026 em quatro trimestres.
- Portais NucleoGov do interior: o robô mostra o que cada portal publica na API, sem completar lacunas. Onde o portal
  não publica despesas, diárias, contratos ou folha, a aba mostra "sem dados". Alguns desses portais (ex.: Goiatins)
  publicam apenas a declaração de inexistência em contratos; outros não informam os valores de salário na folha.
  Órgãos sem nome na API aparecem como "Órgão <código>".

## Correção de erros

O link "Abra uma correção" do rodapé aponta para as issues do repositório. No GitHub Actions ele é preenchido
automaticamente (`RADAR_REPO`). Para uso local, rode com
`RADAR_REPO=https://github.com/SEU_USUARIO/SEU_REPO python3 coleta/coletar.py` ou edite o campo `repo` em
`site/dados/meta.json`.

Encontrou um número errado? Abra uma issue no repositório com o link da fonte e o número correto.
