# Radar TO — o que o governo do Tocantins e a Prefeitura de Palmas fazem

Site cidadão que mostra, só com dados oficiais, o que o Governo do Tocantins e a Prefeitura de Palmas
gastam, recebem e contratam, e o que a Câmara de Palmas propõe. Feito no espírito do guia
"Como criar o Radar da sua cidade".

## O que o site mostra

| Aba | Conteúdo | Fonte |
|---|---|---|
| Emendas para o Tocantins | Emendas parlamentares federais destinadas ao TO (autor, área, tipo, valores, 2014–2026) | Portal da Transparência Federal, via Contas à Vista TO |
| Emendas para Palmas | Emendas recebidas pela Prefeitura (federal, estadual e municipal) | Portal da Transparência da Prefeitura de Palmas |
| Governo do Tocantins | Despesas 2026 por órgão/área/fornecedor, diárias, licitações | Portal da Transparência do TO, PNCP |
| Prefeitura de Palmas | Despesas (movimentos), diárias, licitações | Portal da Transparência da Prefeitura |
| Câmara de Palmas | Vereadores e proposições (2022–2024), agrupadas por tipo | SAPL da Câmara Municipal |

Cada número tem link para a fonte oficial. Somas e agrupamentos feitos pelo site são identificados
como cálculo próprio. O site não dá nota nem opinião.

## Arquivos

- `coleta/coletar.py` — coletor em Python, sem dependências externas. Grava `site/dados/*.json`.
- `site/` — site estático (HTML + CSS + JS puro), sem build. Lê os JSON de `site/dados/`.
- `.github/workflows/atualizar.yml` — robô diário: coleta, confere os arquivos e publica no GitHub Pages.
  Se a coleta falhar, não publica e o site fica com a última versão boa.

## Rodar localmente

```bash
python3 coleta/coletar.py              # coleta tudo (leva alguns minutos)
python3 coleta/coletar.py palmas       # coleta só um bloco: to | palmas | camara
python3 -m http.server 3000 --directory site
# abra http://localhost:3000
```

## Publicar no GitHub Pages

1. Crie um repositório público e envie estes arquivos.
2. Settings → Pages → Source: **GitHub Actions**.
3. Em Actions, rode "Atualizar e publicar o Radar TO" uma vez (`Run workflow`) ou aguarde o horário diário.
4. Opcional: Settings → Pages → Custom domain para usar um domínio próprio.

## Limites conhecidos

- O Portal da Transparência do TO (`transparencia.to.gov.br`) e o site do governo bloqueiam
  acesso automatizado de fora do Brasil. Por isso os dados estaduais são lidos pelo espelho
  público Contas à Vista TO, que mantém o link da fonte oficial em cada linha.
- O portal da Prefeitura de Palmas entrega as despesas pelos movimentos publicados no período
  vigente (na coleta de 23/12/2026: 01/12 a 21/12/2026).
- O SAPL da Câmara de Palmas tem proposições até 2024. O site avisa isso.
- Valor previsto não é valor pago. Empenhado é reserva; liquidado é serviço entregue; pago é dinheiro que saiu.
- Dado ausente não é falta: se o portal não registrou, o site não acusa.
- O Contas à Vista limita cada consulta a 200 mil linhas; o coletor baixa 2026 em quatro trimestres.

## Correção de erros

O link "Abra uma correção" do rodapé aponta para as issues do repositório. No GitHub Actions ele
é preenchido automaticamente (`RADAR_REPO`). Para uso local, rode com
`RADAR_REPO=https://github.com/SEU_USUARIO/SEU_REPO python3 coleta/coletar.py` ou edite o campo
`repo` em `site/dados/meta.json`.

Encontrou um número errado? Abra uma issue no repositório com o link da fonte e o número correto.
