# Kraken Web

## Infraestrutura de produção

Este documento registra a configuração feita para publicar o Kraken usando Docker, AWS e GitHub Actions.

### Arquitetura final

```text
GitHub Actions
    │ constrói as imagens
    ▼
Amazon ECR
    │ a EC2 baixa as imagens durante o deploy
    ▼
EC2 Ubuntu
    ├── Caddy: HTTPS e reverse proxy
    ├── Frontend Next.js
    └── Backend Fastify/GraphQL

GitHub Actions também envia o Compose e o Caddyfile para a EC2 e inicia o deploy.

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

### 6. Segredos no Parameter Store

Foi criado no AWS Systems Manager Parameter Store o parâmetro:

```text
/kraken/production/env
```

O parâmetro usa:

- nível Standard;
- tipo `SecureString`;
- chave KMS `alias/aws/ssm`.

Ele armazena as variáveis protegidas do backend. A `KrakenEC2Role` recebeu permissão para ler e descriptografar esse parâmetro.

## O que foi configurado no GitHub

### Variável do repositório

```text
PUBLIC_GRAPHQL_URL=https://api.krakenmangas.org/graphql
```

Essa variável é pública e é incorporada ao build do frontend.

Também foi criada a variável:

```text
EC2_INSTANCE_ID=i-xxxxxxxxxxxxxxxxx
```

Ela identifica a instância gerenciada pelo AWS Systems Manager.

Não é necessário armazenar chave SSH privada no GitHub. O acesso administrativo por SSH continua restrito ao seu IP no Security Group, enquanto o deploy automático usa o Systems Manager.

O GitHub Actions assume diretamente a Role `KrakenGitHubActionsECRRole` usando OIDC. Não são usadas access keys da AWS.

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
6. cria as tags `latest` e com o SHA do commit;
7. envia um comando à EC2 pelo AWS Systems Manager;
8. grava `docker-compose.production.yml` e `Caddyfile` na EC2;
9. busca o ambiente criptografado no Parameter Store;
10. executa `docker compose pull` e `docker compose up -d`;
11. remove o arquivo temporário de ambiente depois da inicialização.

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

O arquivo `.env.production` não é armazenado no repositório nem enviado manualmente. O workflow o cria temporariamente na EC2 a partir do Parameter Store e o remove depois que os containers são iniciados.

## Próximos passos antes da publicação

1. Confirmar que o workflow terminou com sucesso e que os containers estão em execução na EC2.
2. Configurar no provedor do domínio:

   ```text
   krakenmangas.org     → Elastic IP da EC2
   api.krakenmangas.org → Elastic IP da EC2
   ```

3. Verificar o SES e testar e-mails de recuperação e 2FA.
4. Testar login, perfil, uploads, scans e permissões.

O deploy pode ser repetido com um novo `git push` para a branch `main`. O GitHub Actions reconstrói as imagens, publica as novas versões e atualiza a EC2 automaticamente.

Para iniciar a produção depois dessas etapas:

```bash
docker compose -f docker-compose.production.yml --env-file .env.production pull
docker compose -f docker-compose.production.yml --env-file .env.production up -d
```
+
## Detalhamento operacional

### Por que cada serviço existe

**GitHub** é a fonte do código e o ponto de disparo do deploy. Um push na branch `main` inicia o workflow.

**GitHub Actions** constrói as imagens no runner do GitHub. A EC2 não precisa compilar Next.js, `argon2` ou dependências nativas.

**Amazon ECR** armazena as imagens privadas `kraken-backend` e `kraken-frontend`. Cada execução publica as tags `latest` e o SHA do commit. Um `Image Index` exibido pelo ECR pode agrupar a imagem real e metadados de proveniência; isso não significa três aplicações diferentes.

**EC2** executa apenas Docker, Caddy, frontend e backend. MongoDB e S3 ficam fora da instância.

**Caddy** é o único container público. Ele recebe as portas 80 e 443 e encaminha:

```text
https://krakenmangas.org     → frontend:3000
https://api.krakenmangas.org → backend:5000
```

**MongoDB Atlas** hospeda `KrakenDB` e `KrakenFinanceDB`. A EC2 não executa MongoDB.

**S3** armazena imagens de perfil e capas. O bucket é privado e o backend acessa os objetos pela IAM Role.

### Matriz de permissões

A `KrakenEC2Role` possui:

- `KrakenMediaAccess`: `s3:PutObject`, `s3:GetObject` e `s3:DeleteObject` no bucket `kraken-media`;
- `KrakenECRPullPolicy`: autenticação e download das imagens do ECR;
- `KrakenProductionParameterAccess`: leitura e descriptografia do parâmetro `/kraken/production/env`.

A `KrakenGitHubActionsECRRole` possui `KrakenECRPushPolicy`, limitada aos repositórios `kraken-backend` e `kraken-frontend`.

### OIDC do GitHub

O GitHub não usa access keys permanentes. O runner recebe um token OIDC temporário e assume `KrakenGitHubActionsECRRole`.

O provedor é:

```text
https://token.actions.githubusercontent.com
Audience: sts.amazonaws.com
```

O subject confirmado pelo workflow é:

```text
repo:rguedesdev@135191180/kraken-web@1169789152:ref:refs/heads/main
```

### Segredos

O parâmetro do SSM é:

```text
/kraken/production/env
```

Ele é um `SecureString` Standard usando `alias/aws/ssm`. O workflow busca o conteúdo temporariamente na EC2, usa-o para iniciar o Compose e remove o arquivo depois.

Não são usadas access keys do S3 ou da AWS no backend.

## Ambientes

### Desenvolvimento fora do Docker

O backend usa `backend/.env`. Para o MongoDB local em Docker:

```env
MONGODB_URI=mongodb://127.0.0.1:27018/?replicaSet=rs0&directConnection=true
```

Essa URI serve quando o backend roda diretamente na máquina. Dentro de um container, `127.0.0.1` aponta para o próprio container.

### Compose local

Arquivos:

```text
docker-compose.local.yml
Caddyfile.local
.env.compose.local
backend/.env
```

Comando:

```bash
docker compose -f docker-compose.local.yml \
  --env-file .env.compose.local up -d --build
```

### Produção

O frontend recebe `PUBLIC_GRAPHQL_URL` como variável do GitHub durante o build. O backend recebe as variáveis protegidas do Parameter Store durante o deploy.

A EC2 recebe apenas:

```text
docker-compose.production.yml
Caddyfile
imagens do ECR
```

O código-fonte e o `.env.production` não são armazenados na EC2 como parte do deploy.

## Ciclo completo do deploy

1. Fazer alterações e testar localmente.
2. Criar commit e enviar para `main`.
3. O GitHub Actions assume a Role AWS via OIDC.
4. O backend e o frontend são construídos.
5. As imagens são publicadas no ECR.
6. O workflow envia o deploy à EC2 pelo Systems Manager.
7. O Compose e o Caddyfile são gravados na EC2 pelo comando remoto.
8. A EC2 lê `/kraken/production/env`.
9. A EC2 autentica no ECR.
10. O Compose executa `pull` e `up -d`.
11. O ambiente temporário é removido.

## Variáveis e credenciais do GitHub

Variável:

```text
PUBLIC_GRAPHQL_URL=https://api.krakenmangas.org/graphql
EC2_INSTANCE_ID=i-xxxxxxxxxxxxxxxxx
```

## Operação

Ver containers na EC2:

```bash
docker ps
docker compose -f ~/kraken-deploy/docker-compose.production.yml ps
```

Ver espaço:

```bash
df -h
docker system df
```

Não execute `docker system prune` em produção sem revisar os recursos que serão removidos.

Um novo deploy é iniciado por:

```bash
git push origin main
```

Para rollback, use a tag SHA de uma imagem estável por meio de `IMAGE_TAG` no ambiente de produção.

## Segurança operacional

- Nunca commitar `.env`, `.env.production` ou chaves privadas.
- Nunca usar `aws configure` na EC2.
- Não abrir as portas 3000, 5000 ou 27017.
- Manter o bucket S3 privado.
- Autorizar no Atlas somente os IPs necessários.
- Não imprimir o parâmetro do SSM no terminal.
- Rotacionar qualquer segredo que tenha sido exposto.
- Remover a etapa temporária `Inspect OIDC claims` do workflow depois de confirmar o pipeline.

## Pendências

- Apontar `krakenmangas.org` e `api.krakenmangas.org` para o Elastic IP.
- Confirmar os certificados HTTPS do Caddy.
- Testar SES, recuperação de senha e 2FA.
- Testar login, perfil, uploads, scans, comentários e permissões administrativas.

## TG-FileStreamBot em produção

O `TG-FileStreamBot` é publicado separadamente no ECR como:

```text
343918153186.dkr.ecr.us-east-1.amazonaws.com/kraken-filestream
```

O domínio público do streaming é `files.krakenmangas.org`. O Caddy encaminha esse domínio para o serviço interno `tg-filestream:8080`.

O backend usa `TG_FILESTREAM_INTERNAL_URL=http://tg-filestream:8080` para upload e exclusão. Os links gerados pelo bot usam `TG_FILESTREAM_PUBLIC_URL=https://files.krakenmangas.org`.

O mesmo `TG_FILESTREAM_UPLOAD_TOKEN` deve ser compartilhado pelo backend e pelo bot. O serviço não publica a porta 8080 diretamente na internet.
