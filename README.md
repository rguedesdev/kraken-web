# Kraken Web

## Infraestrutura de produção

Este documento registra a configuração feita para publicar o Kraken usando Docker, AWS e GitHub Actions.

### Arquitetura final

```text
GitHub Actions
    │ constrói as imagens
    ▼
Amazon ECR
    │ a EC2 baixa as imagens
    ▼
EC2 Ubuntu
    ├── Caddy: HTTPS e reverse proxy
    ├── Frontend Next.js
    └── Backend Fastify/GraphQL

MongoDB Atlas → KrakenDB e KrakenFinanceDB
Amazon S3     → imagens de perfil e capas
```

A EC2 não clona o código-fonte nem executa o build das aplicações. Ela recebe as imagens prontas do ECR e executa o Compose de produção.

## O que foi configurado na AWS

### 1. Bucket de mídia

Foi criado o bucket S3:

```text
kraken-media
```

Configurações escolhidas:

- região `us-east-1`;
- bucket de propósito geral;
- namespace regional da conta;
- ACLs desabilitadas;
- todo acesso público bloqueado;
- versionamento desativado;
- criptografia padrão SSE-S3;
- classe de armazenamento Standard.

O bucket é privado. O backend acessa os objetos por IAM e entrega as imagens pela API.

### 2. Permissão do S3

Foi criada a política `KrakenMediaAccess`, permitindo ao backend:

- `s3:PutObject`;
- `s3:GetObject`;
- `s3:DeleteObject`.

Essa política foi associada ao perfil IAM `KrakenEC2Role`.

### 3. EC2

Foi criada uma instância EC2 Ubuntu na região `us-east-1`, com:

- Docker;
- Docker Compose;
- Git;
- Elastic IP;
- volume raiz gp3 criptografado;
- perfil IAM `KrakenEC2Role`.

O Security Group permite:

```text
SSH   22  → IP administrativo autorizado
HTTP  80  → Internet
HTTPS 443 → Internet
```

As portas `3000`, `5000` e `27017` não devem ser abertas publicamente.

### 4. Acesso do GitHub Actions à AWS

Foi criado um provedor IAM OpenID Connect:

```text
https://token.actions.githubusercontent.com
```

Com audiência:

```text
sts.amazonaws.com
```

Também foi criada a Role:

```text
KrakenGitHubActionsECRRole
```

Ela só pode ser assumida pelo repositório `rguedesdev/kraken-web` na branch `main`.

A política inline `KrakenECRPushPolicy` permite publicar somente nos repositórios ECR do backend e frontend.

### 5. Repositórios ECR

Foram criados dois repositórios privados:

```text
kraken-backend
kraken-frontend
```

As imagens usam criptografia AES-256 e tags mutáveis, pois a tag `latest` é atualizada pelo workflow.

Também foi adicionada à `KrakenEC2Role` a política `KrakenECRPullPolicy`, que permite à EC2 baixar as imagens desses dois repositórios.

## O que foi configurado no GitHub

### Variável do repositório

```text
PUBLIC_GRAPHQL_URL=https://api.krakenmangas.org/graphql
```

Essa variável é pública e é incorporada ao build do frontend.

### Secret do repositório

```text
AWS_GITHUB_ACTIONS_ROLE_ARN
```

Valor:

```text
arn:aws:iam::343918153186:role/KrakenGitHubActionsECRRole
```

O ARN é usado pelo GitHub Actions para assumir a Role via OIDC. Nenhuma access key da AWS é armazenada no GitHub.

### Workflow

Arquivo:

```text
.github/workflows/publish-images.yml
```

Ele executa na branch `main` e:

1. baixa o código durante o job do GitHub;
2. autentica na AWS via OIDC;
3. constrói a imagem do backend;
4. constrói a imagem do frontend;
5. publica ambas no ECR;
6. cria as tags `latest` e com o SHA do commit.

O código-fonte não é enviado para a EC2.

## Docker Compose

### Desenvolvimento local

Arquivos:

```text
docker-compose.local.yml
Caddyfile.local
.env.compose.local
```

O Compose local usa o `backend/.env`, armazenamento local para uploads e publica o frontend em `localhost`.

### Produção

Arquivos:

```text
docker-compose.production.yml
Caddyfile
.env.production
```

O Compose de produção usa as imagens do ECR:

```text
343918153186.dkr.ecr.us-east-1.amazonaws.com/kraken-backend
343918153186.dkr.ecr.us-east-1.amazonaws.com/kraken-frontend
```

O Caddy recebe o tráfego nas portas 80 e 443, encaminha o domínio principal ao frontend, encaminha o subdomínio da API ao backend e gerencia os certificados HTTPS.

O arquivo `.env.production` contém segredos e nunca deve ser commitado.

## Próximos passos antes da publicação

1. Confirmar que o workflow terminou com sucesso e que as duas imagens aparecem no ECR.
2. Instalar o AWS CLI na EC2.
3. Fazer login da EC2 no ECR usando a `KrakenEC2Role`.
4. Colocar na EC2 apenas `docker-compose.production.yml`, `Caddyfile` e `.env.production`.
5. Configurar o `.env.production` com a URI do MongoDB Atlas, bucket S3 e domínios reais.
6. Configurar no provedor do domínio:

   ```text
   krakenmangas.org     → Elastic IP da EC2
   api.krakenmangas.org → Elastic IP da EC2
   ```

7. Verificar o SES e testar e-mails de recuperação e 2FA.
8. Executar o Compose de produção e testar login, perfil, uploads, scans e permissões.

Para iniciar a produção depois dessas etapas:

```bash
docker compose -f docker-compose.production.yml --env-file .env.production pull
docker compose -f docker-compose.production.yml --env-file .env.production up -d
```
