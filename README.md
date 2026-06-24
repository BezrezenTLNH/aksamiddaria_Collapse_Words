# Word Web

A mobile-first word search puzzle game built entirely with vanilla HTML, CSS, and JavaScript. Letters are distributed across a connected network of nodes — players drag through adjacent nodes to spell hidden words and clear the board.

---

## Overview

The game is presented inside an iPhone mockup. Each level contains a set of words whose letters are distributed across every node on the board. Finding all words removes all nodes, completing the level. The board is procedurally generated for each new game.

---

## How to Play

1. Press **Start** on the opening screen.
2. **Drag** across connected letter nodes to spell a word.
3. The word must be at least 3 letters long, exist in the dictionary, and follow the pre-planned path for that level.
4. A correct word flies to the word bank, those nodes are removed, and the network closes the gap.
5. Find all words to complete the level.

---

## Game Mechanics

### Network Board

- Letters sit on **nodes** arranged in concentric rings inside a circular SVG board.
- Nodes are connected by **edges** (lines). A move is only valid between neighbouring nodes.
- The graph is **planar** — edges never cross each other or pass through other nodes.
- Each node has a maximum degree of 6.

### Board Generation

The board is generated procedurally before each game:

1. Nodes are placed on a radial grid (up to 5 rings) with slight random jitter.
2. A **physics simulation** (spring forces + repulsion) resolves overlaps and spreads nodes evenly.
3. A **level plan** is computed: every word is assigned a unique connected path across the nodes, covering all nodes exactly once. Up to 240 attempts are made to find a valid partition.
4. The planar graph is built on top of the planned paths, adding extra edges while keeping every planned word path **unambiguous** — each word has exactly one valid route.

### Word Validation

When a drag ends, the selected path is checked against four rules:

| Check | Failure message |
|---|---|
| Path length ≥ 3 | "Use at least three letters." |
| Word exists in the dictionary | "X is not in this prototype dictionary." |
| Path matches the planned route | "X is valid, but this route is not part of the level plan." |
| Removing these nodes still allows the rest of the board to be fully cleared | "X would leave no possible word. Try another route." |

### Removal & Animation

When a word is successfully found:

- Nodes pulse with a **success wave** animation and emit **particle effects**.
- The word label flies from the board to the word bank list.
- Found nodes are ejected off-screen.
- Remaining nodes run a **spring/wave physics animation** to close the gap, with a ripple delay spreading outward from the removal point.
- The network rebuilds a new planar graph around the updated layout.

### Level Completion

When all nodes are removed the level-complete card appears, offering **Restart** or **Continue** (advance to the next level).

---

## Levels

Levels are defined in `words.js`. There are 3 built-in levels:

| Level | Words |
|---|---|
| Level 1 | BRICK, CLOUD, GHOST, MINT, WAVE, FROG, JUMP, KITE, ZEBRA, DUSK, YARN |
| Level 2 | BLOOM, CRISP, FLAME, SHORE, QUILT, VIXEN, MANGO, DREAM, PLUCK, HAT |
| Level 3 | RIVER, STONE, MAGIC, PEACH, GLASS, FROST, CHAIR, BLADE, WOUND, SKY |

Each level applies a distinct CSS theme (`theme-level-1`, `theme-level-2`, `theme-level-3`).

---

## Controls

| Control | Action |
|---|---|
| ⌂ Home button | Return to the start screen |
| ↻ Restart button | Regenerate the current level |
| › Next button | Advance to the next level |
| Drag on board | Select a chain of connected letters |
| Release drag | Submit the selected word |

---

## Project Structure

```
index.html       — App shell, iPhone mockup, SVG board skeleton
styles.css       — All visual styles, themes, and CSS animations
game.js          — Game logic: board generation, graph building, interaction, animation
words.js         — Level definitions and word lists
assets/          — Background images and icons
```

---

## Technical Notes

- **No dependencies** — pure HTML5, CSS, and JavaScript.
- **SVG rendering** — the board, nodes, edges, and selection path are all drawn with inline SVG.
- **Liquid glass filter** — nodes use a multi-stage SVG `<filter>` (blur, specular lighting, merge) for a glass-like appearance.
- **Pointer & touch events** — input uses the Pointer Events API for unified mouse and touch handling.
- **Accessibility** — key UI regions use `aria-label`, live regions (`aria-live="polite"`), and screen-reader-only text for the current word and node count.
