# ARQUIVO MORTO // v2.04

> Jogo web narrativo de investigação em estilo terminal retrô / ARG.  
> Você acessou um servidor antigo e desativado. O que resta são fragmentos de um incidente que alguém tentou apagar.

![Status](https://img.shields.io/badge/status-concluído-4af626?style=flat-square)
![Versão](https://img.shields.io/badge/versão-v2.04-e0a800?style=flat-square)
![Licença](https://img.shields.io/badge/licença-MIT-blue?style=flat-square)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)

---

## 🎮 Sobre o Jogo

**Arquivo Morto** é um jogo curto de investigação, mistério e puzzle de arquivos, inspirado em obras como *Her Story* e *Hypnospace Outlaw*, com estética de terminal governamental abandonado (CRT, scanlines, verde fósforo).

Você assume o papel de um **analista anônimo** que consegue acesso a um servidor inativo. Seu objetivo é navegar por pastas, pesquisar palavras-chave, descobrir senhas escondidas nos textos e desbloquear o dossiê final para desvendar o que aconteceu no **Incidente Setor 4**.

- **Gênero:** Investigação / Mistério / Puzzle de Arquivos
- **Idioma:** Português do Brasil (PT-BR)
- **Duração:** ~10 a 20 minutos
- **Plataforma:** Navegador (desktop e mobile)
- **Dependências:** Nenhuma (HTML5, CSS3 e JavaScript puro)

---

## ✨ Funcionalidades

- 🗂️ **Diretório de arquivos** com status `[ABERTO]`, `[LIDO]` e `[BLOQUEADO]`
- 🔎 **Busca inteligente** por ID, título ou palavra-chave (revela arquivos ocultos)
- 🎯 **Filtros e ordenação** por status, classificação e data/ID
- 🖍️ **Destaque da busca** dentro do documento com contagem de ocorrências
- 🔐 **Sistema de senhas** com dica opcional e feedback visual de acesso negado
- ⏳ **Cooldown de 30s** após 3 tentativas erradas (persistido no `localStorage`)
- 🧩 **Trechos corrompidos** em documentos confidenciais, estabilizados ao buscar a palavra-chave correta
- 🖊️ **Bloco de notas** com salvamento automático
- 📌 **Pistas fixadas** a partir da seleção de trechos do documento
- ⌨️ **Efeito de máquina de escrever** opcional (com botão “Pular animação”)
- 🕒 **Linha do tempo do analista** (log de eventos)
- 📱 **Layout mobile com abas** (Diretório / Documento / Notas)
- ♿ **Acessibilidade:** navegação por teclado, `aria-live`, alto contraste e respeito a `prefers-reduced-motion`
- 💾 **Persistência em `localStorage`** (progresso, notas, pistas, preferências)
- 📤📥 **Exportar / Importar progresso** em JSON local
- 🔄 **Botão de resetar investigação**
- 🔊 **Bipes de terminal** via `AudioContext` (sem arquivos de áudio externos)
- 🖼️ **Favicon inline** em SVG (sem requisições extras / sem erro 404)

---

## 🛠️ Stack e Restrições Técnicas

- **HTML5**
- **CSS3** (variáveis CSS, Grid, animações, `prefers-reduced-motion`)
- **JavaScript puro (ES6+ Vanilla)** — sem frameworks, sem bibliotecas, sem backend
- **Sem APIs externas** ou serviços pagos
- **Persistência:** `localStorage`
- **Execução:** local via **Live Server** (VS Code) ou qualquer servidor HTTP estático

---

## 📁 Estrutura do Projeto

```text
arquivo-morto/
├── index.html          # Estrutura da interface (boot, header, painéis, modal de log)
├── style.css           # Estilização retrô/terminal (dark mode, scanlines, glow, responsivo)
├── app.js              # Lógica: fetch do JSON, busca, senhas, localStorage, áudio, efeitos
├── README.md           # Documentação do projeto
├── LICENSE             # Licença MIT
└── data/
    └── casos.json      # Banco de dados narrativo (pastas, documentos, senhas e pistas)
```

---

## ▶️ Como Executar

### Opção 1 — Live Server (recomendado)

1. Instale a extensão **Live Server** no VS Code.
2. Abra a pasta `arquivo-morto/` no VS Code (`File → Open Folder...`).
3. Clique com o botão direito em `index.html` → **Open with Live Server**.
4. O jogo abrirá em `http://127.0.0.1:5500/index.html`.

### Opção 2 — Python (sem VS Code)

Dentro da pasta `arquivo-morto/`, execute:

```bash
python -m http.server 5500
```

Depois abra `http://localhost:5500` no navegador.

> ⚠️ **Não abra o `index.html` diretamente via `file://`** — o `fetch('./data/casos.json')` será bloqueado por CORS.

### Opção 3 — GitHub Pages

1. Faça push do projeto para um repositório no GitHub.
2. Vá em **Settings → Pages**.
3. Em **Source**, selecione a branch `main` e a pasta `/ (root)`.
4. Salve e aguarde alguns segundos. O jogo estará disponível em `https://<seu-usuario>.github.io/<nome-do-repo>/`.

---

## 🕹️ Como Jogar

1. Clique em **ACESSAR SERVIDOR** na tela de boot.
2. No painel esquerdo, clique em um arquivo para lê-lo.
3. Anote códigos, datas e nomes no **bloco de notas** (ou selecione trechos e clique em **⌖ FIXAR PISTA**).
4. Use as pistas encontradas para:
   - **Desbloquear** arquivos `[BLOQUEADO]` digitando a senha correta.
   - **Revelar** arquivos ocultos digitando o **ID** ou uma **palavra-chave** na barra de busca.
5. Estabilize trechos corrompidos em documentos `CONFIDENCIAL` buscando a palavra-chave indicada.
6. Leia o **DOSSIE-FINAL** para concluir a investigação.

### Dicas

- Use os **filtros** (`STATUS`, `CLASSIF.`, `ORDEM`) para organizar a lista.
- O contador no topo mostra quantos arquivos já foram desbloqueados.
- O botão **▤ LOG DO ANALISTA** mostra a linha do tempo dos eventos.
- Em telas pequenas, use as **abas** (Diretório / Documento / Notas).
- O botão **◐ ALTO CONTRASTE** melhora a legibilidade em ambientes claros.
- O botão **⌨ MÁQ. ESCREVER** liga/desliga a animação de digitação.

---

## 🔐 Soluções (SPOILER)

> ⚠️ **Não leia esta seção se quiser descobrir por conta própria.**

<details>
<summary>Clique para revelar as respostas</summary>

| Arquivo | Senha | Onde está a pista |
|---|---|---|
| **LOG-042** | `4092` | Número do crachá de Marta citado no `REL-001` |
| **AUD-003** | `7741` | Código de auditoria revelado no `LOG-042` (busque `auditoria` para estabilizar) |
| **CAM-005** | `1304` | Data da reunião `13/04` no `EMAIL-009` (formato DDMM) |
| **DOSSIE-FINAL** (oculto) | `88-13-04` | Chave-mestra revelada na `AUD-003` (busque `chave-mestra`) |

**Para revelar o arquivo oculto:** digite na barra de busca `espelho`, `protocolo cinza` ou `dossie final` — o `DOSSIE-FINAL` aparece na lista. Alternativamente, busque pelo ID `DOSSIE-FINAL`.

**Ordem narrativa sugerida:**  
`REL-001` → `LOG-042` → `MEM-017` → `AUD-003` → `EMAIL-009` → `CAM-005` → `INC-002` → buscar "espelho" → `DOSSIE-FINAL`.

</details>

---

## ⚙️ Personalização

### Adicionar novos arquivos

Edite `data/casos.json` e adicione um objeto ao array `arquivos`:

```json
{
  "id": "REL-002",
  "titulo": "Novo Relatório",
  "data": "16/04/2024",
  "autor": "Segurança Patrimonial",
  "classificacao": "RESTRITO",
  "status_inicial": "aberto",
  "oculto_na_lista": false,
  "senha": null,
  "dica": null,
  "palavras_chave": ["palavra-chave"],
  "trechos_corrompidos": [
    { "texto": "trecho real", "palavra_chave": "palavra que revela" }
  ],
  "conteudo": "Texto completo do relatório..."
}
```

- `status_inicial`: `"aberto"` ou `"bloqueado"`
- `oculto_na_lista`: `true` para arquivos que só aparecem ao buscar por ID ou palavra-chave
- `senha`: `null` se o arquivo estiver aberto
- `trechos_corrompidos` (opcional): trechos que aparecem embaralhados até o jogador buscar a `palavra_chave`

### Ajustar cooldown e tentativas

Em `app.js`, altere as constantes no topo:

```javascript
const COOLDOWN_MS = 30000; // tempo de cooldown em ms
const MAX_ATTEMPTS = 3;    // tentativas antes do cooldown
```

### Alterar cores / tema

Edite as variáveis em `style.css`:

```css
:root {
  --bg:        #0a0c0d;
  --panel:     #111518;
  --border:    #242d33;
  --text:      #c8d6c2;
  --green:     #4af626;
  --amber:     #e0a800;
  --red:       #ff3b3b;
}
```

---

## ♿ Acessibilidade

- Navegação completa na lista de arquivos via `Tab`, `Enter`, `Espaço` e `Setas ↑/↓`
- Regiões `aria-live` anunciam eventos (acesso negado, desbloqueio, cooldown)
- Botão de **alto contraste** na subbarra
- Respeito a `prefers-reduced-motion`: desativa scanlines, tremor e máquina de escrever
- Foco visível em todos os controles interativos

---

## 🌐 Compatibilidade

- Chrome / Edge / Firefox / Safari (versões modernas)
- Desktop e mobile
- Não requer internet após o carregamento inicial
- Funciona em GitHub Pages, Live Server ou qualquer servidor estático

---

## 🧪 Checklist de Testes

- [x] Boot screen aparece e botão “Acessar Servidor” funciona
- [x] Arquivos abertos aparecem com `[ABERTO]` e viram `[LIDO]` após leitura
- [x] Senha errada 3x ativa cooldown de 30s (persistido ao recarregar)
- [x] Busca por `espelho` revela o `DOSSIE-FINAL`
- [x] Destaque de busca mostra contagem de ocorrências
- [x] Trechos corrompidos são estabilizados ao buscar a palavra-chave
- [x] Fixar pista funciona e persiste em `localStorage`
- [x] Exportar/Importar progresso em JSON funciona
- [x] Resetar investigação limpa tudo
- [x] Em <900px de largura, abas mobile aparecem e funcionam
- [x] Alto contraste e máquina de escrever podem ser alternados
- [x] Console do navegador não mostra erros 404 (favicon incluído)

---

## 📜 Licença

Este projeto está licenciado sob a **MIT License**. Veja o arquivo [LICENSE](./LICENSE) para mais detalhes.

---

## 🙏 Créditos

- **Design e desenvolvimento:** projeto original
- **Inspiração:** *Her Story*, *Hypnospace Outlaw*, terminais antigos e estética CRT
- **Fontes:** `Courier New` (nativa do sistema)
- **Sem dependências externas**

---

## 📌 Observações

- Todos os dados são fictícios e existem apenas para fins narrativos.
- O jogo funciona 100% offline após o carregamento.
- O progresso fica salvo apenas no navegador local (`localStorage`).
- Nenhum dado é enviado para servidores externos.