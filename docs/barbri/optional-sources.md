# Fontes opcionais BARBRI — LinkedIn / Reddit

## Entrega verificada

- LinkedIn operacional no projeto **EIC / team**, `BfxBOtXhPSNLHItt`, não Personal.
- Workflow ativo: `JHvt16MK0gAVOBPL` — https://eicagency.app.n8n.cloud/workflow/JHvt16MK0gAVOBPL
- Família única a cada 3 horas UTC (`0 0 */3 * * *`), 90 dias completos, encerrando ontem UTC. LinkedIn reporta dias em UTC.
- Credenciais gerenciadas: `LI Ads Puller - V2` (`iYDLSjQu1t96we4c`) e `EIC Team Supabase Postgres 2026-08` (`rKcovog2xFgGE2Cm`). Nenhum segredo foi lido/exportado.

| Marca | Conta validada por GET oficial | Tabela | Linhas verificadas |
|---|---|---|---:|
| Bar Review | `515630511` — BAR Review, BARBRI | `barbri_barreview_linkedin` | 241 |
| PE | `511378312` — BARBRI Professional Education | `barbri_pe_linkedin` | 668 |
| CLS | `506550385` — Center for Legal Studies | `barbri_cls_linkedin` | 50 |

Duas execuções completas idênticas e reconciliadas: `258209` e `258210`, janela 2026-09-19 a 2026-12-17. Spend / impressões / cliques coincidem API → tabela (tolerância numérica 0,000001 para spend). CLS não possui linhas após 2026-10-13 nessa resposta: não inferir que há campanha nova ou gasto zero por indisponibilidade.

RLS habilitado nas três tabelas; `anon` e `authenticated` sem SELECT; `service_role` autorizado. PK `(campaign_id,date)`. Todas as colunas comuns estão presentes. Substituição transacional da janela/conta somente após resposta válida e normalização completa, inclusive resposta legitimamente vazia; campanha paginada em blocos de 1000; analytics falha fechado ao atingir 15000 resultados. Nenhuma operação de escrita nos provedores; somente GET oficial. O workflow permanente não tem webhook.

## Semântica — não confundir receita e conversões

- `spend`: `costInLocalCurrency`; ajustes numéricos negativos oficiais preservados. Omissão de spend normalizada como zero somente em linha com impressões e cliques explicitamente zero (conversão tardia).
- `leads`: **somente `oneClickLeads`** (formulários LinkedIn); não é total de todas as conversões de site.
- `conversions`: `externalWebsiteConversions`; não somado a leads.
- `conversion_value`: `conversionValueInLocalCurrency`, nulo quando omitido; **não receita de compras**.
- `purchases`, `purchase_value`, `checkouts`: **null**, pois não há regra de compra/checkout canônica validada. Nunca substituir por zero nem por conversões genéricas. Falta esse mapeamento para preencher compras PE ou receita Bar Review.
- `product`: CLS por nome literal da campanha, priorizando Advanced Paralegal, Legal Nurse e Paralegal; demais `Other`. Trata-se de classificação por nome, não de metadado nativo de produto.

## Reddit — acesso ausente, não implementado

Inventário completo paginado: 639 workflows (7 páginas, incluindo ativos/inativos/arquivados) e 132 metadados de credenciais (2 páginas, incluindo credenciais sem workflow). Duas abordagens diferentes: referências/URLs de workflows e catálogo de credenciais. Nenhuma credencial/referência Reddit reutilizável, nem variável de acesso Reddit disponível.

Faltam autenticação Ads API já autorizada para **Bar Review** (ID de anunciante desconhecido) e **AdaptiBarMBE**, e confirmação dos respectivos IDs. Não houve novo pedido OAuth, criação fictícia de credencial, collector ou tabela Reddit. Sem acesso não foi possível verificar campos oficiais de receita de conversão: **nenhuma receita inventada**. Representar como fonte indisponível, não gasto/receita zero.

## Evidências e reprodução

Evidência secret-free: `/opt/data/tmp/barbri-build/optional-result.json`. Probes temporários foram desativados/excluídos com GET posterior 404. QA de privilégios: execução `258212`.

Arquivos próprios:
- `scripts/barbri/optional-deploy.py`: construção/deploy controlado, somente projeto EIC, proteção contra novo deploy duplicado quando evidence já registra workflow.
- `scripts/barbri/optional-normalize.cjs`: normalização compartilhada com o Code node.
- `scripts/barbri/optional-normalize.test.cjs`: testes reais RED→GREEN, incluindo omissão de spend e ajuste oficial `-2E-16`.
- `supabase/barbri-optional-linkedin.sql`: tabelas/RLS e função transacional restrita.

Teste: `node --test scripts/barbri/optional-normalize.test.cjs`.
Sem alterações em `src`, commit, push, anúncios ou produção do frontend. A integração do dashboard fica com o agente principal.
