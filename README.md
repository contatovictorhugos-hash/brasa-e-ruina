# BRASA & RUÍNA V3 (HD-2D Procedural Roguelike)

Roguelike de ação **HD-2D / 2.5D** em **Three.js + Vite** com **masmorras procedurais ramificadas por seed**, arena 3D real, iluminação dinâmica de tochas, sombras suaves, pós-processamento Bloom (`UnrealBloomPass`), sprites pixel art 16-bit nítidos (`NearestFilter`) e progressão permanente (**Altar das Almas**).

## Novidades da V3
- **Masmorras procedurais únicas por partida:** cada descida gera uma **seed** própria e um grafo ramificado de **9 salas por andar** (`Combate`, `Elite`, `Tesouro`, `Santuário`, `Desafio` e `Chefe`), com **mapa do andar** ao vivo ao lado do minimapa.
- **8 arquiteturas procedurais de sala:** *Salão dos Pilares*, *Corredor em Cruz*, *Fosso de Brasa*, *Câmara das Estacas*, *Bastião Gêmeo*, *Claustro Circular*, *Galeria dos Braseiros* e *Ruína Quebrada*.
- **Portas 3D interativas:** arcos de pedra com barras vermelhas durante o combate que se abrem em portais luminosos com rótulos projetados (`← TESOURO`, `↑ CHEFE`, `→ SANTUÁRIO`) ao limpar a sala.
- **3 perigos ambientais:** poças de lava/vazio (que podem ser atravessadas com `Passo Fantasma`), armadilhas de estacas 3D com aviso e **Cristais Voláteis** explosivos em reação em cadeia.
- **Salas especiais:** *Câmara do Tesouro* (Baú de Relíquia) e *Santuário das Cinzas* (Fogueira curativa + **Mercador das Cinzas**).
- **Altar das Almas (meta-progressão):** banco permanente de Almas salvo em `localStorage` com 6 melhorias permanentes.
- **3º Chefe:** **Colosso de Obsidiana** (esmagamento vulcânico, cruz de magma e investidas sísmicas), rotacionando com *Arconte das Cinzas* e *Tecelão do Abismo*.
- **20 Relíquias** (4 novas na V3: *Bolsa do Andarilho*, *Passo Flamejante*, *Cristalizador* e *Matador de Chefes*).

## Armas Iniciais
- **Lâmina das Cinzas** — Equilibrada, corte giratório 360° e `Lâmina Lunar` (RMB).
- **Martelo da Forja** — Pesado, tremor ígneo de alto recuo e `Onda Sísmica` (RMB).
- **Adagas do Vazio** — Rápida, +16% crítico e `Lâminas Gêmeas` (RMB).

## Controles
- `WASD` / Setas: Mover
- `LMB` / `J`: Combo de 3 golpes
- `RMB` / `K`: Ataque Especial (25 Energia)
- `Espaço` / `Shift`: Passo Fantasma (avanço invulnerável)
- `Q`: Nova de Chamas · `E`: Lanças Espectrais · `R`: Suprema
- `F`: Interagir (Baú, Fogueira, Mercador)
- `P` / `Esc`: Pausa · `M`: Som · `✦`: Bloom · `◎`: Controles de toque

## Executar localmente
```bash
npm install
npm run dev
```
Acesse `http://localhost:8765`. Build de produção:
```bash
npm run build
```
