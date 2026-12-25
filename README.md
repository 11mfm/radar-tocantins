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
| Prefeitura de Palmas | Despesas (movimentos), diárias, licitações | Portal da Transparência da Prefeitura |
| Promessas e fórum | O que cada vereador/deputado propôs e a situação oficial; fórum online (recados guardados no Supabase; leitura e escrita sem conta) | Nexlegis, SAPL ALETO, Supabase |
| Salários e verbas | Subsídio de governador, vice, deputados, prefeito, vice e vereadores; folha real da Câmara (vereadores e equipe de cada gabinete); verba de gabinete; partido de cada um | Leis, decretos, Manual do Parlamentar e portal da Câmara (NucleoGov) |
| Buscar | Busca em todos os dados sem IA: ranking por relevância, correção de digitação, respostas rápidas com os números oficiais, filtros por tipo, sugestões e pesquisas relacionadas | Todos os JSON do site |
| Fontes e método | Fontes, limites, regra da agenda e canal de correção | — |

Cada número tem link para a fonte oficial. Somas e agrupamentos feitos pelo site são identificados como cálculo
próprio. O site não dá nota nem opinião.

## Agenda do robô

- O GitHub Actions dispara o fluxo **a cada hora** (`cron: '17 * * * *'`).
- `coleta/agenda.py` decide se é hora de coletar: sorteia **1 ou 2 horários por dia**, com **mínimo de 4 horas**
  entre uma coleta e a seguinte. O estado fica em `.github/agenda.json`, versionado no repositório.
- Se a coleta falhar, o robô agenda nova tentativa para **3 a 5 horas** depois.
- Execução manual (`workflow_dispatch`) roda na hora e não mexe no sorteio.
- Se a coleta falhar ou faltar arquivo, o site **não publica** e fica com a última versão boa.

Testar a agenda localmente:

```bash
RADAR_AGENDA_ARQUIVO=/tmp/agenda.json python3 coleta/agenda.py decidir --agora 2026-12-24T08:20
RADAR_AGENDA_ARQUIVO=/tmp/agenda.json python3 coleta/agenda.py concluir falha --agora 2026-12-24T08:40
```

## Arquivos

- `coleta/coletar.py` — coletor em Python, sem dependências externas. Grava `site/dados/*.json`.
- `site/dados/quemresolve.json` — contatos, partido, comissões, redes e temas dos vereadores de Palmas, dos deputados estaduais e federais do TO, eleitos de 2026 no TO e fontes oficiais dos textos "Entenda" (coletado de quemresolve.org).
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

Blocos: `to` (Governo do TO), `palmas` (Prefeitura), `camara` (Câmara: SAPL + Nexlegis), `camara_folha` (folha da Câmara), `aleto` (Assembleia), `quemresolve` (contatos, comissões e eleitos do TO).
`salarios.json` é regravado em toda execução.

## Publicar no GitHub Pages

1. Crie um repositório público e envie estes arquivos.
2. Settings → Pages → Source: **GitHub Actions**.
3. Em Actions, rode "Atualizar e publicar o Radar TO" uma vez (`Run workflow`) ou aguarde o sorteio da agenda.
4. Opcional: Settings → Pages → Custom domain para usar um domínio próprio.

## Busca nos dados (sem IA)

O site não tem mais chat nem IA. A busca é local, no próprio navegador, e procura em todos os JSON do site:
proposições da Câmara e da ALETO, emendas (TO e Palmas), despesas, diárias, licitações, salários, folha da Câmara,
contatos, comissões, temas, eleitos de 2026, guias e as seções do site (mais de 20 mil registros).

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
- **Filtros e ordenação**: filtrar por tipo (Câmara, Assembleia, Emendas, Despesas, Diárias, Licitações,
  Salários e folha, Contatos e comissões, Eleitos 2026, Guia, Seções do site) e ordenar por relevância ou mais
  recentes; "Mostrar mais resultados" amplia a lista.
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

## Mais fontes oficiais testadas (candidatas ao banco)

Teste feito pelo robô em 25/12/2026, sem chave e com o mesmo cliente HTTP da coleta. Nenhuma delas ainda entra nos números
publicados; a lista também aparece na aba **Fontes e método**.

**Responderam e podem ser usadas:**

- TCE-TO (transparencia.tceto.tc.br): folha de servidores e membros, quadro de servidores, cargos comissionados, licitações, contratos, convênios e obras do Tribunal.
- Portal do Cidadão de Palmas (acessoainformacao.palmas.to.gov.br): emendas estaduais recebidas, contratos, licitações, dispensas, sanções, servidores e padrão remuneratório.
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

**Bloquearam ou não responderam:** transparencia.to.gov.br, dadosabertos.palmas.to.gov.br, integracao.palmas.to.gov.br
(API antiga da Prefeitura), diariooficial.to.gov.br, MPTO e TJTO (403), dados.gov.br e API do Portal da Transparência
Federal (pedem chave), SIOPS e www.to.gov.br (tempo esgotado).

## Limites conhecidos

- O Portal da Transparência do TO e o site do governo bloqueiam acesso automatizado de fora do Brasil. Por isso
  os dados estaduais são lidos pelo espelho público Contas à Vista TO, que mantém o link da fonte oficial em cada linha.
- O portal da Prefeitura de Palmas entrega as despesas pelos movimentos publicados no período vigente
  (na coleta de 23/12/2026: 01/12 a 21/12/2026).
- O SAPL da Câmara de Palmas tem proposições até 2024; 2025–2026 vêm do Nexlegis.
- O Nexlegis não informa o partido dos vereadores no cadastro; o site mostra a sigla quando a biografia oficial cita. Para os 24 vereadores em exercício, partido, comissões e contatos vêm do Quem Resolve? (dados do portal oficial da Câmara, outubro de 2026).
- Quem Resolve?: é uma iniciativa cívica independente (fonte secundária). Os dados vêm dos portais oficiais (Câmara de Palmas, ALETO, Câmara dos Deputados e TSE) e cada parlamentar tem o link do perfil oficial; quando divergir, vale a fonte oficial.
- Emendas de deputados estaduais ainda não são coletadas (TransfereTO/SEPLAN não respondeu ao robô).
- Salários: o site mostra o subsídio fixado em lei/decreto e, para a Câmara de Palmas, a folha real do portal
  oficial (NucleoGov): subsídio dos vereadores e equipe de cada gabinete. A folha do Estado bloqueia robô; a da
  ALETO exige captcha; a da Prefeitura (portaldatransparencia.palmas.to.gov.br) não respondeu.
- Verba indenizatória da ALETO está em PDF; a Codap dos vereadores fica no Prodata (bloqueou o robô, 403).
- Fórum: os recados ficam na tabela `forum_recados` do Supabase e qualquer pessoa lê e escreve sem conta; o site não edita nem apaga (a remoção é feita pelo painel do Supabase).
- Sites que não responderam ao robô (timeout): transparencia.to.gov.br, portaldatransparencia.palmas.to.gov.br,
  dadosabertos.palmas.to.gov.br, diariooficial.palmas.to.gov.br e legislativo.palmas.to.gov.br.
  Portal da Transparência Federal e Atricon (radar de terceiros): captcha/403; ficam como links. Previpalmas: sem
  dados abertos coletados.
- Valor previsto não é valor pago. Empenhado é reserva; liquidado é serviço entregue; pago é dinheiro que saiu.
- Dado ausente não é falta: se o portal não registrou, o site não acusa.
- O Contas à Vista limita cada consulta a 200 mil linhas; o coletor baixa 2026 em quatro trimestres.

## Correção de erros

O link "Abra uma correção" do rodapé aponta para as issues do repositório. No GitHub Actions ele é preenchido
automaticamente (`RADAR_REPO`). Para uso local, rode com
`RADAR_REPO=https://github.com/SEU_USUARIO/SEU_REPO python3 coleta/coletar.py` ou edite o campo `repo` em
`site/dados/meta.json`.

Encontrou um número errado? Abra uma issue no repositório com o link da fonte e o número correto.
