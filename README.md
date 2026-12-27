# BRASA & RUÍNA (HD-2D)

Roguelike de ação **HD-2D / 2.5D** em **Three.js + Vite**: arena 3D real com iluminação dinâmica de tochas, sombras suaves, pós-processamento Bloom (`UnrealBloomPass`), efeitos de combate em 3D e sprites pixel art 16-bit nítidos (`NearestFilter`) como *billboards*.

## Destaques HD-2D
- **Arena 3D real:** piso em pedra com medalhão rúnico, paredes extrudadas, estandartes suspensos, pilares esculpidos multi-nível com sombras (`PCFSoftShadowMap`) e urnas destrutíveis.
- **Iluminação e pós-processamento:** braseiros com `PointLight` oscilante, luz de lanterna acoplada ao herói, névoa atmosférica (`FogExp2`) e **Bloom HDR** alternável no HUD (`✦`).
- **Mira 3D precisa:** *raycasting* no plano do chão para o retículo e ataques direcionais.
- **Overlay pixel projetado:** números de dano, barras de vida e setas direcionais fora da tela projetados do espaço 3D para máxima nitidez.

## Armas Iniciais
- **Lâmina das Cinzas** — Equilibrada, corte giratório 360° e `Lâmina Lunar` (RMB).
- **Martelo da Forja** — Pesado, tremor ígneo de alto recuo e `Onda Sísmica` (RMB).
- **Adagas do Vazio** — Rápida, +16% crítico e `Lâminas Gêmeas` (RMB).

## Controles
- `WASD` / Setas: Mover
- `LMB` / `J`: Combo de 3 golpes
- `RMB` / `K`: Ataque Especial (25 Energia)
- `Espaço` / `Shift`: Passo Fantasma (avanço invulnerável)
- `Q`: Nova de Chamas
- `E`: Lanças Espectrais
- `R`: Julgamento das Cinzas (Suprema)
- `P` / `Esc`: Pausa · `M`: Som · `✦`: Bloom · `◎`: Controles de toque

## Inimigos e Chefes
- 7 inimigos únicos + mini-slime + inimigos Elite (*Ígneo* e *Sombrio*)
- Chefes rotativos a cada 3 ondas: **Arconte das Cinzas** e **Tecelão do Abismo**
- 16 relíquias divididas em *Comum*, *Rara* e *Lendária*

## Executar localmente
```bash
npm install
npm run dev
```
Depois acesse `http://localhost:8765`. Para gerar o build de produção:
```bash
npm run build
```
