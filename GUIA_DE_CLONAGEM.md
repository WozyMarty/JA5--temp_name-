# Guia de Clonagem e Configuração do Projeto

Este guia descreve o passo a passo seguro para clonar este repositório do zero e configurar todos os microserviços localmente sem falhas. Isso garante que o Backend, a IA em Python, o Frontend e o Launcher em C++ funcionem corretamente na máquina de qualquer novo desenvolvedor.

## 📋 Pré-requisitos

Certifique-se de ter as seguintes ferramentas instaladas em sua máquina antes de prosseguir:

- **[Git](https://git-scm.com/)**: Para clonar o código.
- **[Node.js](https://nodejs.org/)**: (Versão 16 ou superior) Para rodar o Backend e o Frontend.
- **[Python](https://www.python.org/)**: (Versão 3.8 ou superior) Para o módulo de IA.
- **Compilador C++**: (Ex: GCC/MinGW, MSVC) Para compilar o `launcher.cpp`.

---

##  Passo 1: Clonar o Repositório

Abra o seu terminal (Git Bash, PowerShell ou Prompt de Comando) e execute o comando abaixo (lembre-se de substituir o link pela URL real do seu repositório remoto):

```bash
# Clonar o repositório
git clone https://github.com/SEU_USUARIO/SEU_REPOSITORIO.git

# Acessar a pasta raiz do projeto
cd SEU_REPOSITORIO
```

> **Nota:** Como pastas grandes (como `node_modules` e `venv`) não sobem para o GitHub devido ao arquivo `.gitignore`, você terá um ambiente limpo e precisará instalar as dependências de cada módulo localmente seguindo os próximos passos.

---

##  Passo 2: Configurar o Backend (Node.js)

O backend requer a instalação de pacotes npm e a configuração de chaves de ambiente.

```bash
# Entre na pasta do backend
cd backend

# Instale todas as dependências Node
npm install

# Crie seu arquivo de variáveis de ambiente a partir do exemplo
cp .env.example .env

# MUITO IMPORTANTE: Abra o arquivo `.env` recém-criado em seu editor 
# e preencha as senhas, chaves de API e URLs do banco de dados.
```

---

##  Passo 3: Configurar a Inteligência Artificial (Python)

A parte de IA em Python necessita de um ambiente virtual isolado para evitar conflitos de versão com outras bibliotecas globais do seu computador.

```bash
# Volte para a raiz e acesse a pasta da IA
cd ../python_ia

# Crie um ambiente virtual local chamado "venv"
python -m venv venv

# Ative o ambiente virtual
# No Windows (PowerShell/CMD):
.\venv\Scripts\activate
# No Linux/Mac:
source venv/bin/activate

# Instale as dependências (certifique-se de ter um requirements.txt)
pip install -r requirements.txt
```

---

##  Passo 4: Configurar o Frontend

A configuração varia conforme a estrutura do frontend. Se ele possuir um arquivo `package.json`:

```bash
# Volte para a raiz e acesse o frontend
cd ../frontend

# Instale as dependências do painel
npm install
```
*(Se o Frontend for composto apenas por arquivos `.html`, `.css` e `.js` puros - sem pacotes npm -, você pode ignorar o passo de `npm install`.)*

---

## ⚙️ Passo 5: Compilar o Launcher (C++)

Como ignoramos o arquivo executável final no GitHub para poupar espaço de hospedagem e focar no código-fonte, será necessário compilá-lo em sua máquina.

```bash
# Volte para a pasta raiz
cd ..

# Crie e acesse uma pasta de build para manter organizado
mkdir build
cd build

# Compile o launcher.cpp e linke junto com o ícone
# (OBS: Adapte este comando baseando-se nas bibliotecas como WxWidgets ou threads que você utiliza)
g++ ../launcher.cpp resource.o -o VIGI_Launcher_cpp.exe
```

> **🔥 Dica de Ouro (Erro de DLL no Windows Explorer):**
> Se ao clicar duas vezes no `.exe` pelo Windows Explorer aparecer um erro como _"Ponto de entrada não encontrado... _ZNSt15basic..."_, significa que o Windows carregou uma versão antiga do C++ de outro programa. Para corrigir, copie os arquivos `libstdc++-6.dll`, `libgcc_s_seh-1.dll` e `libwinpthread-1.dll` da pasta `C:\msys64\mingw64\bin` para dentro da mesma pasta do seu executável.

---

##  Resumo para Inicialização

Após finalizar essas instalações uma única vez, o dia a dia do desenvolvimento consistirá em iniciar os servidores:

1. **Backend:** Em um terminal, entre na pasta `backend` e rode `npm run dev` (ou `node src/server.js`).
2. **Python IA:** Em um segundo terminal, entre na pasta `python_ia`, ative o venv (`.\venv\Scripts\activate`) e rode o script principal (ex: `python app.py`).
3. **Frontend:** Abra a interface principal ou inicialize seu servidor frontend.
4. **Sistema Completo:** Você também pode utilizar o seu Launcher em C++ compilado para orquestrar os microsserviços do painel VIGI-IA.
