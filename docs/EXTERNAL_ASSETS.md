# Recursos 3D externos necessários (lista para o ChatGPT buscar)

Nenhum recurso está registrado. **Não inventar URLs, arquivos ou licenças:** cada item só entra em `assets/manifest.json` depois que a pessoa abre a página de origem, lê a licença e cola a URL da página e o texto/URL da licença (campos obrigatórios em `docs/ASSET_INTEGRATION.md`).

**Licenças aceitas:** CC0 1.0; CC-BY 4.0 (com atribuição em `CREDITS.md`); MIT/Apache-2.0 (código/dados). **Rejeitadas:** CC-BY-NC, CC-BY-ND, "uso pessoal", licenças sem texto claro, modelos extraídos de jogos. Todo item precisa permitir uso em jogo publicado e estar num repositório **público**.
**Fontes candidatas (nada verificado):** Poly Haven, ambientCG, Quaternius, Sketchfab (licença por modelo, exige conta), OpenGameArt; Mixamo só serve para animações em FBX (conversão para GLB sem instalação local não resolvida; usar apenas se o item chegar como GLB e os termos da Adobe permitirem). Estilo exigido: **semirrealista consistente** (acervos estilizados/low-poly de brinquedo são rejeitados).
**Formato geral:** GLB 2.0, texturas embutidas (JPG/PNG), escala em metros, +Y para cima, origem no chão. Triângulos = LOD mais detalhado. Caminho dentro do repositório entre parênteses.

| # | Recurso e finalidade | Limite de arquivo | Triângulos | Texturas | Animações / exigências | Caminho | Entrada no manifesto |
|---|---|---|---|---|---|---|---|
| 1 | **Personagem principal** (humano semirrealista, roupas detalhadas, proporção real) — jogador e lobby | 6 MB | ≤ 25.000 | albedo+normal+ORM ≤ 1024² (2048² só para Ultra) | Esqueleto humanoide ≤ 65 ossos. Clipes: **Idle, Walk, Run, Jump, Crouch, Land** (nomes contendo essas palavras). Loops sem salto; Land de ~0,4 s | `assets/models/characters/character-main.glb` | `kind:"character"`, `animations`, `referenceSpeeds` (m/s do clipe: walk≈1,4, run≈4,0, crouch≈1,0), `yawOffsetDeg`, `outfits:[{id,label,materials:{NomeMaterial:[r,g,b]}}]` |
| 2 | Personagem alternativo (seleção no lobby) | 6 MB | ≤ 25.000 | idem | mesmo conjunto de clipes e esqueleto compatível | `assets/models/characters/character-alt-01.glb` | idem, `id:"character-alt-01"` |
| 3 | **Casa térrea de pedra** com interior mobiliado e porta (Clareira Rubi) | 3 MB | ≤ 15.000 (exterior+interior) | ≤ 1024² | Folha da porta = nó separado (ex.: `Door_Main`) com pivô na dobradiça; telhado, janelas, 2–4 cômodos | `assets/models/buildings/cottage-stone.glb` | `kind:"building"`, `colliders` (paredes com vão), `doors:[{id,x,z,r,node,openYawDeg,group}]` |
| 4 | **Sobrado** (2 pavimentos, escada, janelas, telhado) | 5 MB | ≤ 25.000 | ≤ 1024² | portas separadas; escada caminhável (rampa invisível não suportada: usar piso plano por pavimento — escadas navegáveis são **pendência de código**) | `assets/models/buildings/townhouse.glb` | idem |
| 5 | **Celeiro/casa de fazenda** | 3 MB | ≤ 12.000 | ≤ 1024² | porta grande dupla (nós separados) | `assets/models/buildings/barn.glb` | idem |
| 6 | **Comércio pequeno** (balcão, prateleiras) | 4 MB | ≤ 18.000 | ≤ 1024² | porta de vidro/madeira separada | `assets/models/buildings/shop.glb` | idem |
| 7 | **Galpão** | 3 MB | ≤ 10.000 | ≤ 1024² | portão separado | `assets/models/buildings/warehouse.glb` | idem |
| 8 | **Móveis e decoração** (cama, mesa, cadeira, armário, fogão, sofá, estante, abajur) | 2 MB o pacote (cada ≤ 300 KB) | ≤ 2.000 cada | ≤ 512² (atlas compartilhado) | sem animação | `assets/models/props/furniture-*.glb` | `kind:"prop"`, `groundOffset` se necessário |
| 9 | **Vegetação em GLB** (carvalho, pinheiro, coqueiro, arbustos) — substitui a procedural | 1,5 MB cada | LOD0 ≤ 3.000; LOD1 ≤ 800 | atlas ≤ 1024², cartões com alfa permitidos | sem animação (vento é aplicado por código quando o material suporta) | `assets/models/vegetation/*.glb` | `kind:"vegetation"` |
| 10 | **Rochas e penhascos** | 2 MB o pacote | ≤ 2.000 cada | ≤ 1024² | — | `assets/models/props/rocks-*.glb` | `kind:"prop"` |
| 11 | **Conjuntos de textura PBR**: `grass`, `dirt`, `rock`, `bark`, `wood`, `concrete` | 1,5 MB por conjunto | — | albedo + normal + ORM (R=oclusão, G=rugosidade, B=metálico) 1024² (2048² opcional) JPG/PNG; tileáveis | — | `assets/textures/<set>/albedo.jpg`, `normal.jpg`, `orm.jpg` | `kind:"texture"`, `set:"rock"`, `path` = albedo, `maps:{albedo,normal,orm}` (hoje só `bark` e `rock` são consumidos pelo código) |
| 12 | **Ponte de pedra** para o vau do rio | 2 MB | ≤ 6.000 | ≤ 1024² | — | `assets/models/props/stone-bridge.glb` | `kind:"prop"`, `colliders` (guarda-corpos), posicionar em `data/clareira.json` |

**Não necessários agora:** áudio (efeitos, ambiente e música do lobby são gerados em código, sem licença); ícones e interface (próprios); veículos estáticos e HDRI de céu (reservados para regiões futuras; o céu atual é procedural).
**Exemplo completo de entrada de personagem** em `docs/ASSET_INTEGRATION.md`.
