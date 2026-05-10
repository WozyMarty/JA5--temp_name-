# VIGI-IA - Sistema de Monitoramento Inteligente de Equipamentos

## Visao Geral

O VIGI-IA e um assistente virtual inteligente dedicado ao monitoramento de equipamentos refrigerados e infraestrutura de supermercados. O sistema opera de forma unificada atraves de uma interface web e mensageria via WhatsApp, contando com controle rigoroso de acesso, alertas proativos em tempo real e analise avancada de intencoes via Inteligencia Artificial.

---

## Componentes da Arquitetura

O projeto esta dividido em tres ramificacoes principais:
1. **Backend (Node.js)**: Microsservico central responsavel por expor a API REST, orquestrar o banco de dados (SQLite), manter a ponte de conexao com a API do WhatsApp e prover os dados em tempo real via WebSockets.
2. **Motor IA (Python)**: Microsservico Flask responsavel pela camada cognitivo-comportamental (VigiBIA), processando a linguagem natural e as regras avancadas de contexto de telemetria.
3. **Orquestrador (C++ WxWidgets)**: Interface grafica nativa de desktop desenvolvida para inicializar, ler fluxos de dados e terminar a arvore de processos dos microsservicos simultaneamente.

---

## Pre-requisitos do Sistema

Certifique-se de que a maquina hospedeira possui as seguintes dependencias configuradas no PATH do sistema:

| Dependencia | Versao Minima | Comando de Verificacao |
|-------------|---------------|------------------------|
| Node.js     | v18.0.0+      | `node --version`       |
| NPM         | v9.0.0+       | `npm --version`        |
| Python      | v3.10.0+      | `python --version`     |
| GCC / MinGW | Atualizado    | `g++ --version`        |

---

## Instrucoes de Implantacao

### 1. Configuracao do Backend Node.js

```bash
cd backend
npm install
copy .env.example .env
```

Edite o arquivo `backend/.env` recem-criado com suas configuracoes organizacionais e chaves criptograficas:

```env
# Gere um hash seguro utilizando: node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
JWT_SECRET=INSERIR_CHAVE_CRIPTOGRAFICA
WHATSAPP_ENABLED=true
COMPANY_NAME=Nome da Empresa Ltda
```

### 2. Configuracao do Motor Python

```bash
cd python_ia
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
```

### 3. Compilacao do Orquestrador Desktop (Launcher)

Na raiz do repositorio do projeto, execute a compilacao vinculando as bibliotecas do framework WxWidgets:

```bash
g++ launcher.cpp `wx-config --cxxflags --libs` -o VIGI_Launcher.exe -mwindows
```

---

## Procedimento de Inicializacao

Visando a facilidade operacional, a execucao do sistema foi consolidada em um unico ponto de controle:

1. Execute o arquivo binario compilado `VIGI_Launcher.exe`.
2. Clique no botao **Start** para iniciar as rotinas de inicializacao dos servidores Node.js e Python.
3. Os logs e streams de saida serao redirecionados e exibidos diretamente nos terminais graficos da interface.
4. Se o modulo WhatsApp estiver habilitado, um QR Code sera renderizado na tela da esquerda.
5. Faca a leitura do QR Code atraves do aplicativo oficial do WhatsApp (Aparelhos Conectados > Conectar Aparelho).
6. Acesso do painel web disponivel em: **http://localhost:3000**

Para interromper a operacao, o botao **Stop** ou o encerramento da janela (Quit) fecharao todos os processos dependentes com seguranca.

---

## Gestao de Credenciais

As tabelas de usuarios iniciam com os seguintes perfis padronizados. Recomenda-se a alteracao imediata no primeiro uso.

| Perfil | E-mail | Senha Padrao | Escopo de Acesso |
|--------|--------|--------------|------------------|
| Administrador | admin@vigiai.com | Admin@2025! | Controle total do ecossistema |
| Operador | operador@vigiai.com | Operator@2025! | Visualizacao global e resolucao |
| Cliente | gerente@bompreco.com | Client@2025! | Isolamento aos proprios dados |

---

## Parametros de Comunicacao via WhatsApp

### Autorizacao de Numeros

Como medida de seguranca, o bot do WhatsApp respondera estritamente aos numeros previamente autorizados. O cadastro deve ser realizado no modulo Administrativo Web.
Formato de Insercao: `{DDI}{DDD}{Numero}` (Exemplo: 5511999990001, sem caracteres especiais).

### Tabela de Comandos

O processamento cognitivo atende a instrucoes de linguagem natural e comandos diretos:

| Sintaxe | Resultado |
|---------|-----------|
| `ajuda`, `menu` | Retorna as diretrizes de interacao e exemplos de comandos. |
| `status geral` | Retorna matriz situacional de todos os ativos autorizados para o cliente. |
| `alertas ativos` | Traz estatisticas de problemas que demandam manutencao ou atencao. |

Restricao a Grupos: Para evitar saturacao de mensagens, em ambientes coletivos (grupos), o sistema exige a mencao direta ao bot (`@VIGI`) ou a utilizacao de sentencas iniciadas com `VIGI,` para validar o engajamento.

---

## Mapeamento de Diretorios

```text
VIGI-IA/
|-- backend/                 # Logica de negocios Node.js
|   |-- src/
|   |   |-- config/          # Modulos de comunicacao (Database)
|   |   |-- middleware/      # Camada de seguranca e interceptacao (JWT, Limiter)
|   |   |-- routes/          # Definicao estrutural da API REST
|   |   |-- services/        # Orquestracao de dados e comunicacao remota
|   |-- sessions/            # Tokens temporarios de sessao WWeb.js
|   |-- data/                # Armazenamento SQLite persistente
|
|-- python_ia/               # Modulo AI Flask
|   |-- app.py               # Rotas e endpoint de previsoes WSGI
|   |-- vigi_bot.py          # Bibliotecas NLP e processamento de intenções
|
|-- frontend/                # Interfaces publicas (HTML/CSS/JS)
|
|-- launcher.cpp             # Orquestrador WxWidgets 
|-- VIGI_Launcher.exe        # Interface compilada
```

---

## ❓ Solução de Problemas

**Servidor não inicia:**
```bash
# Verifique se o .env existe
ls backend/.env

# Verifique dependências
cd backend && npm install
```

**WhatsApp não conecta:**
- Delete a pasta `backend/sessions/` e reinicie para gerar novo QR Code
- Verifique se o Chrome/Chromium está instalado
- Certifique-se que `WHATSAPP_ENABLED=true` no `.env`

---

## Topologia de Seguranca

- **Sessoes Restritas**: Utilizacao de Access Tokens HMAC SHA-256 e politica de Refresh Tokens armazenados em HTTPOnly Cookies.
- **Criptografia de Repouso**: Senhas de usuarios e tokens sofrem hashing bcrypt irreversivel no banco de dados.
- **Protecao Contra Abuso**: Camada Rate Limit impedindo ataques de forca bruta em rotas sensiveis.
- **Multitenancy**: Consultas estruturadas com injeccao forcada de `client_id` para coibicao tecnica de vazamento inter-clientes.
- **Saneamento de Memoria**: A interface C++ utiliza rastreio PID (`taskkill /F /T`) para aniquilacao recursiva da arvore de execucao e liberacao de portas TCP.

---


