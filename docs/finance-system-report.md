# Relatório do sistema financeiro

## O que foi implementado

O OtaChange agora tem um módulo financeiro separado do banco principal da aplicação. Ele usa a mesma autenticação do site para identificar o usuário, mas grava os dados financeiros no banco MongoDB `KrakenFinanceDB`.

O fluxo de compra e troca da página não grava mais saldo no navegador nem usa o estado local como fonte de verdade. Ao confirmar uma operação, o frontend envia uma mutação GraphQL autenticada. O backend valida a operação, grava a transação e recarrega a carteira a partir do MongoDB.

## Estrutura financeira

- `FinanceAsset`: cadastro da moeda, preço em micros, total cunhado, max supply e revisão.
- `FinanceAccount`: saldo de cada usuário por moeda, armazenado em unidades inteiras de 1/10.000.
- `FinanceLedgerEntry`: registro imutável de cada cunhagem ou swap.
- `FinanceIdempotency`: impede que um duplo clique ou repetição de requisição execute a mesma operação duas vezes.
- `FinanceSequence`: sequência global e último hash da cadeia do ledger.

Os valores financeiros não usam `float` para persistência. Uma moeda com quatro casas decimais é armazenada como unidades inteiras; por exemplo, `1,2345` vira `12345`. Isso elimina erros binários de arredondamento e mantém o limite de 1 bilhão verificável.

## Segurança contra alterações

Cada lançamento contém:

1. uma sequência única;
2. o hash do lançamento anterior;
3. os lançamentos contábeis de débito e crédito;
4. um HMAC-SHA256 calculado com `FINANCE_LEDGER_HMAC_SECRET`.

Assim, uma alteração direta no MongoDB quebra a cadeia e também falha na validação do HMAC sem o segredo externo ao banco. O segredo não deve ser salvo no MongoDB, versionado no Git ou exposto ao frontend.

As operações de saldo, supply, preço, ledger e idempotência são executadas na mesma transação MongoDB. O Mongo local foi configurado com replica set para habilitar transações multi-documento.

Isso protege contra adulteração acidental ou invasão limitada ao banco. Não transforma o sistema em uma blockchain pública: quem obtiver simultaneamente o servidor da aplicação e o segredo operacional ainda poderá agir como o servidor. Para produção, o segredo deve ficar em um secret manager, com backups, auditoria e acesso mínimo.

## Regras aplicadas

- máximo de 4 casas decimais;
- máximo de 1.000.000.000 unidades por operação;
- limite de max supply por moeda;
- saldo nunca pode ficar negativo;
- OTK é cunhado pelo fluxo de compra;
- trocas entre OTK e as demais moedas são registradas como `SWAP`;
- a venda não reduz o total supply já cunhado;
- o preço é atualizado dentro da mesma transação conforme a pressão de compra/venda;
- a moeda e a quantidade são validadas novamente no backend, mesmo que o frontend já tenha validado.

## Banco separado

O banco financeiro é independente do `KrakenDB`. Isso reduz o acoplamento e permite no futuro transformar o módulo em um serviço separado sem alterar o modelo de autenticação do site. A autenticação continua integrada para o usuário: o token do site identifica a conta, enquanto a autorização financeira é feita no resolver financeiro.

## Arquivos principais

- `backend/src/plugins/finance-db.ts`: conexão com o banco financeiro.
- `backend/src/graphql/modules/finance/model.ts`: modelos e índices.
- `backend/src/graphql/modules/finance/service.ts`: regras, transações e ledger.
- `backend/src/graphql/modules/finance/schema.ts`: contrato GraphQL.
- `backend/src/graphql/modules/finance/resolver.ts`: autenticação e entrada da API.
- `frontend/src/app/(main)/exchange/page.tsx`: integração da tela com a API financeira.
- `backend/src/docker/development/docker-compose.yml`: replica set local do MongoDB.

## Configuração necessária

No ambiente do backend, definir um segredo aleatório com pelo menos 32 caracteres:

```env
FINANCE_LEDGER_HMAC_SECRET=um-segredo-aleatorio-longo-e-fora-do-banco
FINANCE_MONGODB_DB_NAME=KrakenFinanceDB
```

Em produção, também é necessário usar TLS, autenticação do MongoDB, permissões mínimas, backups criptografados e rotação controlada do segredo. A rotação precisa ser planejada para preservar a verificação de lançamentos antigos.

## Verificações executadas

- TypeScript do backend: aprovado.
- TypeScript do frontend: aprovado com `tsc --noEmit`.
- ESLint da página OtaChange: sem erros; há apenas um warning já emitido pelo uso do `watch()` do React Hook Form.

## Próxima etapa recomendada

Antes de liberar para usuários reais, criar testes de integração com MongoDB para concorrência, idempotência, saldo insuficiente, max supply, reprocessamento de requisição e verificação completa da cadeia HMAC. Depois, adicionar uma rotina administrativa somente leitura para auditar a cadeia e exportar os lançamentos.
