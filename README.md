<div align="center">
  <img src="assets/banner.png" alt="Dozamigos Launcher" width="520" />

  <p>
    <a href="https://github.com/luanwolf/DozamigosLauncher/releases/latest"><img alt="Versão" src="https://img.shields.io/github/v/release/luanwolf/DozamigosLauncher?label=vers%C3%A3o&color=a855f7&style=flat-square" /></a>
    <img alt="Plataforma" src="https://img.shields.io/badge/Windows-Tauri-2b3140?style=flat-square&logo=windows&logoColor=white" />
    <a href="LICENSE"><img alt="Licença" src="https://img.shields.io/badge/licença-GPL--3.0-2b3140?style=flat-square" /></a>
  </p>
</div>

Launcher em português pra Fortnite: Battle Royale, Salve o Mundo (STW) e a biblioteca da Epic na mesma janela. Serve pra trocar de conta, conferir a loja, resgatar lhama e ver alerta de missão sem abrir cinco sites e o jogo.

Feito por **Heyash**.

![Prévia do launcher](assets/preview.jpg)

## Começando

1. Baixe o instalador `.exe` na [página de releases](https://github.com/luanwolf/DozamigosLauncher/releases/latest).
2. Instale e abra o launcher.
3. Na primeira vez, uma tela de boas-vindas pede sua conta Epic e a pasta onde o Fortnite está instalado. Feito isso, você já cai na home.

> [!TIP]
> Atualização automática: ao abrir, o launcher consulta a última release no GitHub, avisa se tem versão nova e instala quando você confirmar. Depois é só reiniciar.

## O que dá pra fazer

### Battle Royale

| Recurso | Detalhe |
| --- | --- |
| Loja de itens | Fundos de raridade, prévia em vídeo, áudio das músicas e emotes, estilos com rolagem, tag “Só até hoje” e exportação da loja em imagem |
| Ofertas especiais | Promoções em dinheiro real da Epic e da PSN |
| Vestiário | Categorias em dropdown, aba Mascote, prévia em vídeo e exportação em imagem (popup com Abrir imagem) |
| Festival Invernal | O que tem em cada presente do chalé e abertura automática, sem entrar no jogo. Detalhes [abaixo](#festival-invernal) |
| Elementais | Tracker das 70 variantes da temporada, com coroa nos dominados e álbum exportado em imagem. Detalhes [abaixo](#elementais) |
| Estatísticas e XP | Suas stats de BR e o XP ganho na temporada |
| Extras | Mapa atual, status dos servidores, vazamentos (por dia, com prévia e exportação), compra de V-Bucks e apoiar um criador |

### Festival Invernal

![Festival Invernal](assets/festival-invernal.jpg)

Em _Battle Royale → Festival Invernal_ aparecem todos os presentes do chalé com o item que vem em cada um. O que você já abriu ganha a marca **Obtido**, e o topo mostra quantos presentes faltam, quantas chaves você tem e quando o evento acaba.

- **Abrir presentes:** gasta as chaves que você tem, direto pelo launcher.
- **Abrir presentes automaticamente?** Com a opção ligada, o launcher confere as contas de hora em hora e usa as chaves que tiverem, começando pelas skins.
- **Abriu um presente no jogo?** Marque o item manualmente no launcher para ele contar como obtido.

### Elementais

![Elementais](assets/elementais.jpg)

A página _Battle Royale → Elementais_ é um tracker manual: o launcher não consulta a sua conta, quem marca é você.

- São as **70 variantes** da temporada (Normal, Dourado, Quack, Gelatina, Galáxia, Gema, Holográfica e as outras), cada uma com o fundo da sua variante.
- Embaixo de cada card tem **Tenho** e **Dominado**. Dominados ganham uma coroa no canto.
- Os filtros mostram só os extraídos, só os dominados ou só os que faltam, e separam por raridade e variante. A busca acha pelo nome.
- As marcações ficam salvas neste PC, separadas por conta. Sem conta logada, vão para uma coleção local.
- **Exportar Elementais** gera o álbum em `.webp`. Com o filtro em _Só os que faltam_, a imagem mostra só os que faltam, com borda vermelha, para mandar pros amigos.
- Os nomes e descrições em português ficam em `src/lib/data/elementais.json` e podem ser corrigidos por lá.

### Salve o Mundo (STW)

- **Alertas de missão** com as recompensas da rotação atual (carregam com a conta logada).
- **Lhamas grátis** com resgate automático: o launcher varre as contas de hora em hora (no horário UTC) e resgata para todo mundo que deixou a opção ligada, com histórico dos itens recebidos.
- **Loja do STW** (incluindo lhamas com Fichas Raio-X) e **missões diárias**.
- **Auto-kick**: sai da missão na hora, resgata as recompensas, transfere materiais e convida seus amigos quando a missão acaba.
- Ferramentas extras: **Recursos** (grade, PL da conta, busca e exportação em imagem) e Boosts de XP.

### Notificações do Windows

Com a opção ligada em _Ajustes_, o launcher avisa no Windows (mesmo visual dos toasts nativos) quando:

- há **V-Bucks** nas missões do STW ou a rotação de alertas muda;
- as **missões diárias** resetam;
- aparecem ou são resgatadas **lhamas grátis**;
- a **loja do BR** atualiza.

### Conta e Epic Games

- Várias contas cadastradas, com troca rápida. O login de todas acontece quando o app abre, então trocar de aba não faz você esperar de novo.
- Apelido, tags e o que aparece na barra (V-Bucks, Tickets de Raio-X, Ouro) em Configurações → Customização.
- Perfil, lista de amigos e ajustes num lugar só.
- Autenticação: gera tokens de acesso, exchange codes e device auths.
- Biblioteca da Epic: baixe, atualize e inicie seus jogos. A zona Epic / Steam abre nos jogos grátis da semana.
- Jogos grátis da Epic (resgatar abre a página no Epic Games Launcher) e promoções com 100% de desconto na Steam, com aviso opcional.
- Cache horário dos dados gerais (elementais, vestiário, jogos grátis…); loja e lhamas seguem os crons próprios.

## Dicas do dia a dia

- **Trocar de conta:** pelo topo da janela. Para cadastrar outra, vá em _Conta → Conta_ e siga o login da Epic.
- **Jogar:** botão _Iniciar jogo_ no topo. O caminho da instalação você muda em _Ajustes_.
- **Exportar loja, vestiário, Elementais ou Recursos:** abra a página, clique em _Exportar_ e espere a barra de progresso. O `.webp` fica em `%APPDATA%\dozamigos-launcher\exports`, e o botão _Abrir imagem_ aparece ao lado assim que termina.
- **Versão instalada:** aparece abaixo do ícone do GitHub na barra lateral (`v0.2.9` nesta release).
- **Abrir com o Windows:** ligue em _Ajustes_. Com _Iniciar minimizado_ junto, o launcher abre direto no ícone da bandeja.
- **Resgate automático de lhamas:** ligue em _STW → Lhamas grátis_. A varredura roda mesmo com o app minimizado.

> [!IMPORTANT]
> Achou um bug? Clique no ícone de inseto na barra lateral, acima do GitHub: ele abre uma
> [issue](https://github.com/luanwolf/DozamigosLauncher/issues) já com a sua versão. Conte os passos e mande um print.
> Se puder, ligue **Logs de depuração** em _Ajustes_ e cole os logs (F12 → Console).
> Quanto mais detalhe, mais rápido sai o conserto.

## Desenvolvimento

<details>
<summary>Rodar e compilar o projeto</summary>

### Pré-requisitos

1. **Bun**
   - Windows: `powershell -c "irm bun.sh/install.ps1 | iex"`
   - Linux e macOS: `curl -fsSL https://bun.sh/install | bash`
2. **Tauri** — siga o [guia oficial de pré-requisitos](https://v2.tauri.app/start/prerequisites).

### Rodando

```sh
bun install
bun run tauri:dev
```

Sem o Bun, com Node instalado: `npm install` e `npm run tauri:dev:npm`.

O perfil de dev usa o identificador `com.dozamigos-launcher.dev` e uma pasta própria no AppData, então ele
roda ao lado da versão instalada sem misturar contas nem configurações.

### Gerando o instalador

```sh
bun run tauri:build
```

O instalador NSIS sai em `src-tauri/target/release/bundle/nsis/`. As artes do instalador e o banner deste
README são gerados a partir de `src-tauri/icons/icon.png` por `src-tauri/installer/build-images.ps1` e `scripts/build-banner.ps1`. Rode os scripts
de novo sempre que o ícone ou a marca mudar.

### Atualização automática

O app consulta `https://github.com/luanwolf/DozamigosLauncher/releases/latest/download/latest.json` ao iniciar
(só em build de release; o `tauri:dev` não instala update). Builds de release precisam da variável
`TAURI_SIGNING_PRIVATE_KEY` com a chave privada correspondente ao `pubkey` de `src-tauri/tauri.conf.json`.
O GitHub Actions lê essa chave do secret de mesmo nome e publica o instalador assinado, a assinatura e o
`latest.json` na release — é esse arquivo que o updater usa.

</details>

## Créditos

O Dozamigos Launcher é construído em cima do [Spitfire Launcher](https://github.com/bur4ky/spitfire-launcher),
do [Burak (bur4ky)](https://github.com/bur4ky). Toda a base original é mérito dele; aqui ela ganhou interface
em português, páginas novas e um monte de ajuste para o nosso jeito de jogar. Valeu, Burak!

## Licença

GNU General Public License v3.0. Os detalhes estão em [LICENSE](LICENSE).
