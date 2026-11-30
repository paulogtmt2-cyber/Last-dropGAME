# Integração de modelos 3D (contrato para quem busca os recursos)

Nada externo está registrado. Enquanto `assets/manifest.json` tiver `"assets": []`, o jogo não mostra personagem nem construções (não há substitutos geométricos).

## Onde colocar
- Personagem: `assets/models/characters/<id>.glb`
- Construções/props: `assets/models/buildings/<id>.glb`, `assets/models/props/<id>.glb`
- Todos devem ser **GLB** com texturas embutidas.

## Entrada no `assets/manifest.json` (campo `assets`)
```json
{
  "id": "character-main",
  "kind": "character",
  "path": "assets/models/characters/character-main.glb",
  "source": "https://URL-DA-PAGINA-DO-MODELO",
  "license": { "name": "CC0 1.0", "url": "https://URL-DO-TEXTO-DA-LICENCA", "author": "Nome", "verifiedOn": "2026-12-01" },
  "sizeKB": 4200,
  "status": "NO_PROJETO",
  "yawOffsetDeg": 180,
  "referenceSpeeds": { "walk": 1.4, "run": 4.0, "crouch": 1.0 },
  "outfits": [ { "id": "azul", "label": "Azul", "materials": { "Roupa": [0.15, 0.3, 0.7] } } ],
  "scale": null,
  "animations": { "idle": "NomeExato", "walk": "NomeExato", "run": "NomeExato", "jump": "NomeExato" }
}
```
Sem `source`, `license.name`, `license.url`, `license.verifiedOn`, `sizeKB` ou com `status` diferente de `NO_PROJETO`/`SELECIONADO`, o recurso é **ignorado** e listado em "invalid" no diagnóstico. A licença deve permitir uso em jogo publicado e redistribuição no repositório público; rejeitar CC-BY-NC/ND.

## Campos extras (v0.0.4)
- Personagem: `referenceSpeeds:{walk,run,crouch}` (m/s do clipe; evita deslizamento dos pés), `outfits:[{id,label,materials:{NomeDoMaterial:[r,g,b]}}]` (roupas por cor de material; aparecem no guarda-roupa do lobby), clipes `Crouch` e `Land` opcionais.
- Construções: `colliders` aceita `{type:'circle',x,z,r}`, `{type:'box',x,z,w,d,yawDeg}` e `{type:'wall',x1,z1,x2,z2,t}` (metros, locais); `group` liga/desliga colisores. `doors:[{id,x,z,r,node,openYawDeg,group}]` cria portas interativas: o nó `node` gira e o colisor do `group` libera a passagem.
- Texturas: `kind:"texture"` com `set` (`grass|dirt|rock|bark|wood|concrete`) e `maps:{albedo,normal,orm}`.

## Personagem
- Humano de proporção real, esqueleto único, **animações embutidas** de repouso, caminhada, corrida e salto. Os nomes são reconhecidos por padrão (`idle|stand`, `walk`, `run|jog|sprint`, `jump`); use `animations` para nomes diferentes.
- A altura é normalizada para 1,75 m e os pés apoiados em y = 0. `yawOffsetDeg` padrão = 180 (convenção do glTF no Babylon, ainda não confirmada com um modelo real). Se o personagem andar de costas, use 0.
- Orçamento: ≤ 25 mil triângulos, texturas ≤ 1024 px (≤ 2048 só para Ultra), arquivo ≤ 6 MB.

## Construções (casas exploráveis)
Registrar `kind: "building"` e posicionar em `data/clareira.json`:
```json
{ "schema": 1, "placements": [ { "asset": "building-cottage-stone", "x": 12, "z": -40, "yawDeg": 90, "scale": 1 } ] }
```
Colisão: no manifesto, `"colliders": [ { "x": 0, "z": 0, "r": 3.2 } ]` (círculos locais em metros). Interiores precisam estar modelados no próprio GLB e ter porta aberta ou sem folha (portas interativas ainda não existem). X = leste, Z = norte.

## Verificação
Abra `explore.html`, configurações → **Copiar diagnóstico**: o campo `character` informa as animações encontradas e `registry` lista itens válidos, inválidos e pendentes. O carregamento de GLB **não foi testado com um modelo real** até esta versão.
