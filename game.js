const svg = document.querySelector("#board");
const edgeLayer = document.querySelector("#edgeLayer");
const selectionLayer = document.querySelector("#selectionLayer");
const nodeLayer = document.querySelector("#nodeLayer");
const currentWordEl = document.querySelector("#currentWord");
const messageEl = document.querySelector("#message");
const lettersLeftEl = document.querySelector("#lettersLeft");
const wordsFoundEl = document.querySelector("#wordsFound");
const wordListEl = document.querySelector("#wordList");
const newGameBtn = document.querySelector("#newGame");
const nextLevelBtn = document.querySelector("#nextLevel");
const levelProgressEl = document.querySelector("#levelProgress");
const levelTitleEl = document.querySelector("#levelTitle");
const phoneScreenEl = document.querySelector(".phone-screen");
const startGameBtn = document.querySelector("#startGame");
const homeButton = document.querySelector("#homeButton");
const levelCompleteEl = document.querySelector("#levelComplete");
const completeTitleEl = document.querySelector("#completeTitle");
const retryLevelBtn = document.querySelector("#retryLevel");
const continueLevelBtn = document.querySelector("#continueLevel");

const SVG_NS = "http://www.w3.org/2000/svg";
const CENTER = { x: 360, y: 360 };
const NODE_RADIUS = 28;
const BOARD_RADIUS = 300;
const MIN_NODE_GAP = NODE_RADIUS * 2 + 18;
const MAX_EDGE_DISTANCE = 118;
const MAX_NODE_DEGREE = 6;
const GAME_LEVELS = typeof LEVELS !== "undefined" ? LEVELS : [{ title: "Level 1", words: WORDS }];
const WORD_SET = new Set(WORDS);
const PREFIX_SET = new Set();

WORDS.forEach((word) => {
  for (let i = 1; i <= word.length; i += 1) {
    PREFIX_SET.add(word.slice(0, i));
  }
});

let nodes = [];
let edges = [];
let selected = [];
let isSelecting = false;
let foundCount = 0;
let foundWords = new Set();
let levelPlan = [];
let networkIsAnimating = false;
let messageTimer = null;
let currentLevelIndex = 0;
let currentLevelWords = [...GAME_LEVELS[currentLevelIndex].words];

function getNodeCount() {
  return currentLevelWords.join("").length;
}

function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function makeSvgEl(name, attrs = {}) {
  const el = document.createElementNS(SVG_NS, name);
  Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
  return el;
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function createBoard() {
  hideLevelComplete();
  networkIsAnimating = false;
  foundCount = 0;
  foundWords = new Set();
  levelPlan = [];
  selected = [];
  isSelecting = false;
  currentLevelWords = [...GAME_LEVELS[currentLevelIndex].words];
  levelTitleEl.textContent = GAME_LEVELS[currentLevelIndex].title;
  applyLevelTheme();

  for (let attempt = 0; attempt < 32; attempt += 1) {
    if (buildBoardAttempt()) {
      renderWordBank();
      render();
      setMessage("Drag through connected letters.", "");
      return;
    }
  }

  nodes = [];
  edges = [];
  renderWordBank();
  render();
  setMessage("Could not build this level. Tap restart.", "bad");
}

function applyLevelTheme() {
  document.body.classList.remove("theme-level-1", "theme-level-2", "theme-level-3");
  document.body.classList.add(`theme-level-${currentLevelIndex + 1}`);
}

function buildBoardAttempt() {
  levelPlan = [];
  selected = [];
  const nodeCount = getNodeCount();
  const positions = shuffle(buildChaoticRadialPositions(nodeCount));
  nodes = Array.from({ length: nodeCount }, (_, id) => {
    const position = positions[id];
    return {
      id,
      uid: id,
      letter: "",
      x: position.x,
      y: position.y,
      vx: 0,
      vy: 0
    };
  });

  resolveOverlaps();
  buildPlanarGraph();
  if (!planEntireLevel()) return false;
  buildPlanarGraph();
  return levelPlan.length === currentLevelWords.length && nodes.every((node) => node.letter);
}

function planEntireLevel() {
  for (let attempt = 0; attempt < 240; attempt += 1) {
    const used = new Set();
    const assignments = new Map();
    const words = shuffle(currentLevelWords);
    let complete = true;

    for (const word of words) {
      const path = findConnectedPath(word.length, used);
      if (!path) {
        complete = false;
        break;
      }
      path.forEach((id) => used.add(id));
      assignments.set(word, path.map((id) => nodes[id].uid));
    }

    if (!complete || used.size !== nodes.length) continue;

    levelPlan = currentLevelWords.map((word) => ({ word, pathUids: assignments.get(word) }));
    levelPlan.forEach(({ word, pathUids }) => {
      pathUids.forEach((uid, index) => {
        const node = nodes.find((candidate) => candidate.uid === uid);
        node.letter = word[index];
      });
    });

    edges = [];
    addPlannedWordEdges();
    if (!hasUniquePlannedPaths()) {
      levelPlan = [];
      continue;
    }
    return true;
  }

  return false;
}

function findConnectedPath(length, blocked = new Set()) {
  const adjacency = new Map(nodes.map((node) => [node.id, []]));
  edges.forEach((edge) => {
    adjacency.get(edge.from)?.push(edge.to);
    adjacency.get(edge.to)?.push(edge.from);
  });

  function walk(id, path) {
    if (path.length === length) return path;
    for (const next of shuffle(adjacency.get(id) || [])) {
      if (blocked.has(next) || path.includes(next)) continue;
      const result = walk(next, [...path, next]);
      if (result) return result;
    }
    return null;
  }

  for (const node of shuffle(nodes)) {
    if (blocked.has(node.id)) continue;
    const path = walk(node.id, [node.id]);
    if (path) return path;
  }
  return null;
}

function buildChaoticRadialPositions(count) {
  const rings = [
    { radius: 0, amount: 1, jitter: 0 },
    { radius: 78, amount: 6, jitter: 3 },
    { radius: 142, amount: 10, jitter: 4 },
    { radius: 206, amount: 14, jitter: 4 },
    { radius: 270, amount: 17, jitter: 2 }
  ];
  const positions = [];

  rings.forEach((ring, ringIndex) => {
    if (positions.length >= count) return;
    const offset = Math.random() * Math.PI * 2;

    for (let i = 0; i < ring.amount && positions.length < count; i += 1) {
      const angle = offset + (i / ring.amount) * Math.PI * 2 + (Math.random() - 0.5) * 0.045;
      const radius = Math.max(0, ring.radius + (Math.random() - 0.5) * ring.jitter);
      positions.push({
        ring: ringIndex,
        x: CENTER.x + Math.cos(angle) * radius,
        y: CENTER.y + Math.sin(angle) * radius
      });
    }
  });

  return positions;
}

function relaxLayout(steps = 120, anchor = CENTER) {
  for (let step = 0; step < steps; step += 1) {
    nodes.forEach((node) => {
      const dx = anchor.x - node.x;
      const dy = anchor.y - node.y;
      const radius = Math.hypot(dx, dy) || 1;
      node.vx += (dx / radius) * 0.05;
      node.vy += (dy / radius) * 0.05;
    });

    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const a = nodes[i];
        const b = nodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const gap = Math.hypot(dx, dy) || 1;
        if (gap >= MIN_NODE_GAP) continue;
        const push = (MIN_NODE_GAP - gap) * 0.11;
        const ux = dx / gap;
        const uy = dy / gap;
        a.vx -= ux * push;
        a.vy -= uy * push;
        b.vx += ux * push;
        b.vy += uy * push;
      }
    }

    nodes.forEach((node) => {
      node.vx *= 0.82;
      node.vy *= 0.82;
      node.x += node.vx;
      node.y += node.vy;
      keepInsideBoard(node);
    });
  }
  resolveOverlaps();
}

function keepInsideBoard(node) {
  const dx = node.x - CENTER.x;
  const dy = node.y - CENTER.y;
  const radius = Math.hypot(dx, dy) || 1;
  const limit = BOARD_RADIUS - NODE_RADIUS;
  if (radius <= limit) return;
  node.x = CENTER.x + (dx / radius) * limit;
  node.y = CENTER.y + (dy / radius) * limit;
}

function resolveOverlaps() {
  for (let step = 0; step < 32; step += 1) {
    let changed = false;
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const a = nodes[i];
        const b = nodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const gap = Math.hypot(dx, dy) || 1;
        if (gap >= MIN_NODE_GAP) continue;
        changed = true;
        const push = (MIN_NODE_GAP - gap) / 2;
        const ux = dx / gap;
        const uy = dy / gap;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        keepInsideBoard(a);
        keepInsideBoard(b);
      }
    }
    if (!changed) return;
  }
}

function buildPlanarGraph() {
  edges = [];
  const candidates = [];
  const allCandidates = [];

  nodes.forEach((node) => {
    nodes.forEach((other) => {
      if (other.id <= node.id) return;
      const length = distance(node, other);
      allCandidates.push({ from: node.id, to: other.id, length });
      if (length <= MAX_EDGE_DISTANCE) {
        candidates.push({ from: node.id, to: other.id, length });
      }
    });
  });

  addPlannedWordEdges();
  addConnectivitySkeleton(allCandidates);

  candidates.sort((a, b) => a.length - b.length);
  candidates.forEach((candidate) => {
    if (degreeOf(candidate.from) >= MAX_NODE_DEGREE || degreeOf(candidate.to) >= MAX_NODE_DEGREE) return;
    addOptionalEdge(candidate.from, candidate.to);
  });

  ensureMinimumDegree(candidates);
  ensureGraphConnected(allCandidates);
}

function addPlannedWordEdges() {
  if (!levelPlan.length) return;
  const idByUid = new Map(nodes.map((node) => [node.uid, node.id]));

  levelPlan.forEach(({ pathUids }) => {
    const activeIds = pathUids.map((uid) => idByUid.get(uid));
    if (activeIds.some((id) => id === undefined)) return;
    for (let i = 0; i < activeIds.length - 1; i += 1) {
      addRequiredEdge(activeIds[i], activeIds[i + 1]);
    }
  });
}

function addRequiredEdge(a, b) {
  if (a === b || areNeighbors(a, b) || !nodes[a] || !nodes[b]) return false;
  edges.push({ from: Math.min(a, b), to: Math.max(a, b), required: true });
  return true;
}

function addConnectivitySkeleton(candidates) {
  const parent = nodes.map((node) => node.id);

  function find(id) {
    while (parent[id] !== id) {
      parent[id] = parent[parent[id]];
      id = parent[id];
    }
    return id;
  }

  function union(a, b) {
    const rootA = find(a);
    const rootB = find(b);
    if (rootA === rootB) return false;
    parent[rootB] = rootA;
    return true;
  }

  edges.forEach((edge) => union(edge.from, edge.to));

  candidates
    .sort((a, b) => a.length - b.length)
    .forEach((candidate) => {
      if (find(candidate.from) === find(candidate.to)) return;
      if (addOptionalEdge(candidate.from, candidate.to, Infinity)) {
        union(candidate.from, candidate.to);
      }
    });
}

function ensureGraphConnected(candidates) {
  while (true) {
    const components = getConnectedComponents();
    if (components.length <= 1) return true;

    const componentByNode = new Map();
    components.forEach((component, index) => {
      component.forEach((id) => componentByNode.set(id, index));
    });

    const bridge = candidates
      .filter((candidate) => componentByNode.get(candidate.from) !== componentByNode.get(candidate.to))
      .sort((a, b) => a.length - b.length)
      .find((candidate) => addOptionalEdge(candidate.from, candidate.to, Infinity));

    if (!bridge) return false;
  }
}

function getConnectedComponents() {
  const adjacency = new Map(nodes.map((node) => [node.id, []]));
  edges.forEach((edge) => {
    adjacency.get(edge.from)?.push(edge.to);
    adjacency.get(edge.to)?.push(edge.from);
  });

  const visited = new Set();
  const components = [];
  nodes.forEach((node) => {
    if (visited.has(node.id)) return;
    const component = [];
    const stack = [node.id];
    visited.add(node.id);

    while (stack.length) {
      const id = stack.pop();
      component.push(id);
      for (const next of adjacency.get(id) || []) {
        if (visited.has(next)) continue;
        visited.add(next);
        stack.push(next);
      }
    }
    components.push(component);
  });
  return components;
}

function ensureMinimumDegree(candidates) {
  nodes.forEach((node) => {
    for (const candidate of candidates.filter((item) => item.from === node.id || item.to === node.id)) {
      if (degreeOf(node.id) >= 2) break;
      addOptionalEdge(candidate.from, candidate.to);
    }
  });
}

function addOptionalEdge(a, b, maxDistance = MAX_EDGE_DISTANCE) {
  if (!addEdge(a, b, maxDistance)) return false;
  if (levelPlan.length && hasAmbiguousPlannedPath()) {
    edges.pop();
    return false;
  }
  return true;
}

function hasAmbiguousPlannedPath() {
  const activeUids = new Set(nodes.map((node) => node.uid));
  return levelPlan.some(({ word, pathUids }) => {
    if (!pathUids.every((uid) => activeUids.has(uid))) return false;
    return countPathsForWord(word, 2) > 1;
  });
}

function hasUniquePlannedPaths() {
  const activeUids = new Set(nodes.map((node) => node.uid));
  return levelPlan.every(({ word, pathUids }) => {
    if (!pathUids.every((uid) => activeUids.has(uid))) return true;
    return countPathsForWord(word, 2) === 1;
  });
}

function countPathsForWord(word, limit = 2) {
  const adjacency = new Map(nodes.map((node) => [node.id, []]));
  edges.forEach((edge) => {
    adjacency.get(edge.from)?.push(edge.to);
    adjacency.get(edge.to)?.push(edge.from);
  });
  let count = 0;

  function walk(id, index, used) {
    if (count >= limit) return;
    if (index === word.length - 1) {
      count += 1;
      return;
    }

    for (const next of adjacency.get(id) || []) {
      if (used.has(next) || nodes[next]?.letter !== word[index + 1]) continue;
      used.add(next);
      walk(next, index + 1, used);
      used.delete(next);
      if (count >= limit) return;
    }
  }

  nodes.forEach((node) => {
    if (node.letter !== word[0] || count >= limit) return;
    walk(node.id, 0, new Set([node.id]));
  });
  return count;
}

function addEdge(a, b, maxDistance = MAX_EDGE_DISTANCE) {
  if (a === b || areNeighbors(a, b)) return false;
  const nodeA = nodes[a];
  const nodeB = nodes[b];
  if (!nodeA || !nodeB || distance(nodeA, nodeB) > maxDistance) return false;
  if (!canAddEdge(a, b)) return false;
  edges.push({ from: Math.min(a, b), to: Math.max(a, b) });
  return true;
}

function areNeighbors(a, b) {
  return edges.some((edge) => (edge.from === a && edge.to === b) || (edge.from === b && edge.to === a));
}

function degreeOf(id) {
  return edges.filter((edge) => edge.from === id || edge.to === id).length;
}

function canAddEdge(a, b) {
  const nodeA = nodes[a];
  const nodeB = nodes[b];
  if (linePassesThroughNode(nodeA, nodeB, a, b)) return false;
  return edges.every((edge) => {
    if (edge.from === a || edge.to === a || edge.from === b || edge.to === b) return true;
    return !segmentsIntersect(nodeA, nodeB, nodes[edge.from], nodes[edge.to]);
  });
}

function linePassesThroughNode(a, b, fromId, toId) {
  return nodes.some((node) => {
    if (node.id === fromId || node.id === toId) return false;
    return pointToSegmentDistance(node, a, b) < NODE_RADIUS + 5;
  });
}

function pointToSegmentDistance(point, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return distance(point, a);
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared));
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
}

function orientation(a, b, c) {
  const value = (b.y - a.y) * (c.x - b.x) - (b.x - a.x) * (c.y - b.y);
  if (Math.abs(value) < 0.001) return 0;
  return value > 0 ? 1 : 2;
}

function onSegment(a, b, c) {
  return (
    b.x <= Math.max(a.x, c.x) &&
    b.x >= Math.min(a.x, c.x) &&
    b.y <= Math.max(a.y, c.y) &&
    b.y >= Math.min(a.y, c.y)
  );
}

function segmentsIntersect(a, b, c, d) {
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);

  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(a, c, b)) return true;
  if (o2 === 0 && onSegment(a, d, b)) return true;
  if (o3 === 0 && onSegment(c, a, d)) return true;
  if (o4 === 0 && onSegment(c, b, d)) return true;
  return false;
}

function findPlayableWords(limit = 40) {
  const found = [];
  const seen = new Set();
  const adjacency = new Map(nodes.map((node) => [node.id, []]));
  edges.forEach((edge) => {
    adjacency.get(edge.from)?.push(edge.to);
    adjacency.get(edge.to)?.push(edge.from);
  });

  function walk(id, word, used, path) {
    if (!PREFIX_SET.has(word)) return;
    if (word.length >= 3 && WORD_SET.has(word) && !seen.has(word)) {
      seen.add(word);
      found.push({ word, path: [...path] });
      if (found.length >= limit) return;
    }

    if (word.length >= 6 || found.length >= limit) return;
    for (const nextId of adjacency.get(id) || []) {
      if (used.has(nextId)) continue;
      const next = nodes[nextId];
      used.add(nextId);
      walk(nextId, word + next.letter, used, [...path, nextId]);
      used.delete(nextId);
    }
  }

  nodes.forEach((node) => walk(node.id, node.letter, new Set([node.id]), [node.id]));
  return found;
}

function ensurePlayableWord(anchor = CENTER) {
  if (nodes.length < 3 || findPlayableWords(40).some(({ path }) => canRemovePathAndFullyClear(path))) return true;

  const candidates = wordsThatCanKeepFullClear(new Set());
  for (const word of candidates) {
    const snapshot = nodes.map((node) => ({ ...node }));
    const path = chooseNodesForWord(word, anchor);
    if (!path) continue;

    movePathIntoLocalChain(path);
    buildPlanarGraph();

    const repaired = findPlayableWords(80).some((item) => (
      item.word === word &&
      item.path.length === path.length &&
      item.path.every((id, index) => id === path[index]) &&
      canRemovePathAndFullyClear(item.path)
    ));

    if (repaired) return true;
    nodes = snapshot;
    buildPlanarGraph();
  }

  return false;
}

function chooseWordAvailableByLetters() {
  const words = shuffle(wordsThatCanKeepFullClear(new Set()));
  return words.find((word) => canSpellWithLetters(word));
}

function canSpellWithLetters(word) {
  const counts = new Map();
  nodes.forEach((node) => counts.set(node.letter, (counts.get(node.letter) || 0) + 1));
  return word.split("").every((letter) => {
    const count = counts.get(letter) || 0;
    counts.set(letter, count - 1);
    return count > 0;
  });
}

function canSpellAfterRemoving(idsToRemove) {
  const remainingCount = nodes.length - idsToRemove.size;
  if (remainingCount === 0) return true;
  if (remainingCount < 3) return false;
  return wordsThatCanKeepFullClear(idsToRemove).length > 0;
}

function wordsThatCanKeepFullClear(idsToRemove) {
  const counts = new Map();
  nodes.forEach((node) => {
    if (!idsToRemove.has(node.id)) {
      counts.set(node.letter, (counts.get(node.letter) || 0) + 1);
    }
  });

  return currentLevelWords.filter((word) => canTakeWordFromCounts(word, counts) && canFullyPartition(takeWordFromCounts(word, counts)));
}

function canTakeWordFromCounts(word, counts) {
  const copy = new Map(counts);
  return word.split("").every((letter) => {
    const count = copy.get(letter) || 0;
    copy.set(letter, count - 1);
    return count > 0;
  });
}

function takeWordFromCounts(word, counts) {
  const copy = new Map(counts);
  word.split("").forEach((letter) => copy.set(letter, (copy.get(letter) || 0) - 1));
  return copy;
}

function canFullyPartition(counts, memo = new Map()) {
  const total = [...counts.values()].reduce((sum, count) => sum + Math.max(0, count), 0);
  if (total === 0) return true;
  if (total < 3) return false;

  const key = [...counts.entries()]
    .filter(([, count]) => count > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([letter, count]) => `${letter}${count}`)
    .join("");
  if (memo.has(key)) return memo.get(key);

  const firstLetter = [...counts.entries()].find(([, count]) => count > 0)?.[0];
  const candidates = currentLevelWords.filter((word) => word.includes(firstLetter) && canTakeWordFromCounts(word, counts));

  const result = candidates.some((word) => canFullyPartition(takeWordFromCounts(word, counts), memo));
  memo.set(key, result);
  return result;
}

function chooseNodesForWord(word, anchor) {
  const used = new Set();
  const path = [];
  word.split("").forEach((letter) => {
    const node = nodes
      .filter((candidate) => candidate.letter === letter && !used.has(candidate.id))
      .sort((a, b) => distance(a, anchor) - distance(b, anchor))[0];
    if (node) {
      used.add(node.id);
      path.push(node.id);
    }
  });
  return path.length === word.length ? path : null;
}

function movePathIntoLocalChain(path) {
  const center = path.reduce((sum, id) => ({ x: sum.x + nodes[id].x, y: sum.y + nodes[id].y }), { x: 0, y: 0 });
  center.x /= path.length;
  center.y /= path.length;
  const angle = Math.atan2(center.y - CENTER.y, center.x - CENTER.x) + Math.PI / 2;
  const middle = (path.length - 1) / 2;

  path.forEach((id, index) => {
    const node = nodes[id];
    const offset = (index - middle) * MIN_NODE_GAP;
    node.x = node.x * 0.18 + (center.x + Math.cos(angle) * offset) * 0.82;
    node.y = node.y * 0.18 + (center.y + Math.sin(angle) * offset) * 0.82;
    keepInsideBoard(node);
  });
  resolveOverlaps();
}

function rebuildAfterRemoval(removedNodes) {
  const startNodes = nodes.map((node, index) => ({ ...node, id: index }));
  const anchor = getGapCenter(removedNodes);
  buildPlanarGraph();
  const springEdges = edges.map((edge) => ({ ...edge }));
  closeLocalGap(anchor, springEdges, removedNodes.length);
  buildPlanarGraph();
  const targetNodes = nodes.map((node) => ({ ...node }));
  const targetEdges = edges.map((edge) => ({ ...edge }));
  const waveDelays = computeGraphWaveDelays(anchor, targetEdges);

  nodes = startNodes;
  edges = targetEdges;
  animateToNodes(targetNodes, targetEdges, waveDelays, anchor);
}

function computeGraphWaveDelays(anchor, targetEdges) {
  const adjacency = new Map(nodes.map((node) => [node.id, []]));
  targetEdges.forEach((edge) => {
    adjacency.get(edge.from)?.push(edge.to);
    adjacency.get(edge.to)?.push(edge.from);
  });

  const sources = [...nodes]
    .sort((a, b) => distance(a, anchor) - distance(b, anchor))
    .slice(0, Math.min(3, nodes.length))
    .map((node) => node.id);
  const hops = new Map(sources.map((id) => [id, 0]));
  const queue = [...sources];

  while (queue.length) {
    const id = queue.shift();
    for (const next of adjacency.get(id) || []) {
      if (hops.has(next)) continue;
      hops.set(next, hops.get(id) + 1);
      queue.push(next);
    }
  }

  return nodes.map((node) => Math.min(450, (hops.get(node.id) || 0) * 90));
}

function closeLocalGap(anchor, springEdges, removedCount) {
  const originals = nodes.map((node) => ({ ...node }));
  const influenceRadius = 290;
  const magneticRadius = 245;
  const magneticGap = MIN_NODE_GAP + 6;
  const maxMove = Math.min(136, 106 + removedCount * 5);
  const vacancyNodeIds = new Set(
    [...nodes]
      .sort((a, b) => distance(a, anchor) - distance(b, anchor))
      .slice(0, Math.min(nodes.length, Math.max(8, removedCount * 2 + 2)))
      .map((node) => node.id)
  );

  for (let step = 0; step < 180; step += 1) {
    nodes.forEach((node) => {
      const original = originals[node.id];
      const dx = anchor.x - node.x;
      const dy = anchor.y - node.y;
      const gapDistance = Math.hypot(dx, dy) || 1;
      const influence = Math.max(0, 1 - distance(original, anchor) / influenceRadius);
      if (influence <= 0) return;

      const pull = 0.42 * influence * influence;
      node.vx += (dx / gapDistance) * pull;
      node.vy += (dy / gapDistance) * pull;

      if (vacancyNodeIds.has(node.id)) {
        const vacancyPull = 0.68 * Math.pow(influence, 1.3);
        node.vx += (dx / gapDistance) * vacancyPull;
        node.vy += (dy / gapDistance) * vacancyPull;
      }
    });

    springEdges.forEach((edge) => {
      const a = nodes[edge.from];
      const b = nodes[edge.to];
      if (!a || !b) return;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const gap = Math.hypot(dx, dy) || 1;
      const influenceA = Math.max(0, 1 - distance(originals[a.id], anchor) / influenceRadius);
      const influenceB = Math.max(0, 1 - distance(originals[b.id], anchor) / influenceRadius);
      const influence = Math.max(influenceA, influenceB);
      if (influence <= 0) return;

      const desiredGap = Math.max(MIN_NODE_GAP + 4, Math.min(84, distance(originals[a.id], originals[b.id])));
      const spring = (gap - desiredGap) * 0.045 * influence;
      const ux = dx / gap;
      const uy = dy / gap;
      a.vx += ux * spring * Math.max(influenceA, 0.22);
      a.vy += uy * spring * Math.max(influenceA, 0.22);
      b.vx -= ux * spring * Math.max(influenceB, 0.22);
      b.vy -= uy * spring * Math.max(influenceB, 0.22);
    });

    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const a = nodes[i];
        const b = nodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const gap = Math.hypot(dx, dy) || 1;
        const aInfluence = Math.max(0, 1 - distance(originals[a.id], anchor) / influenceRadius);
        const bInfluence = Math.max(0, 1 - distance(originals[b.id], anchor) / influenceRadius);
        const ux = dx / gap;
        const uy = dy / gap;
        const sharedInfluence = Math.min(1, Math.max(aInfluence, bInfluence));
        if (sharedInfluence <= 0) continue;

        if (gap < MIN_NODE_GAP) {
          const push = (MIN_NODE_GAP - gap) * 0.095;
          const aMove = aInfluence > 0 ? 1 : 0.08;
          const bMove = bInfluence > 0 ? 1 : 0.08;
          a.vx -= ux * push * aMove;
          a.vy -= uy * push * aMove;
          b.vx += ux * push * bMove;
          b.vy += uy * push * bMove;
          continue;
        }

        if (gap <= magneticRadius && gap > magneticGap) {
          const rangeFade = 1 - (gap - magneticGap) / (magneticRadius - magneticGap);
          const magnet = (gap - magneticGap) * 0.02 * sharedInfluence * rangeFade;
          const aMove = Math.max(aInfluence, 0.12);
          const bMove = Math.max(bInfluence, 0.12);
          a.vx += ux * magnet * aMove;
          a.vy += uy * magnet * aMove;
          b.vx -= ux * magnet * bMove;
          b.vy -= uy * magnet * bMove;
        }
      }
    }

    nodes.forEach((node) => {
      const original = originals[node.id];
      const influence = Math.max(0, 1 - distance(original, anchor) / influenceRadius);
      if (influence <= 0) {
        node.vx = 0;
        node.vy = 0;
        node.x = original.x;
        node.y = original.y;
        return;
      }

      const anchorStrength = (1 - influence) * 0.034;
      node.vx += (original.x - node.x) * anchorStrength;
      node.vy += (original.y - node.y) * anchorStrength;

      const originalRadius = distance(original, CENTER);
      if (originalRadius > 170) {
        const dx = node.x - CENTER.x;
        const dy = node.y - CENTER.y;
        const currentRadius = Math.hypot(dx, dy) || 1;
        const surfaceStrength = Math.min(1, (originalRadius - 170) / 90);
        const surfacePull = (originalRadius - currentRadius) * 0.032 * surfaceStrength;
        node.vx += (dx / currentRadius) * surfacePull;
        node.vy += (dy / currentRadius) * surfacePull;
      }

      node.vx *= 0.89;
      node.vy *= 0.89;
      node.x += node.vx;
      node.y += node.vy;

      const moved = distance(node, original);
      const limit = maxMove * influence;
      if (moved > limit) {
        node.x = original.x + ((node.x - original.x) / moved) * limit;
        node.y = original.y + ((node.y - original.y) / moved) * limit;
      }
      keepInsideBoard(node);
    });
  }

  resolveLocalOverlaps(anchor, originals, influenceRadius);
}

function resolveLocalOverlaps(anchor, originals, influenceRadius) {
  for (let step = 0; step < 18; step += 1) {
    let changed = false;
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const a = nodes[i];
        const b = nodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const gap = Math.hypot(dx, dy) || 1;
        if (gap >= MIN_NODE_GAP) continue;

        changed = true;
        const aInfluence = Math.max(0, 1 - distance(originals[a.id], anchor) / influenceRadius);
        const bInfluence = Math.max(0, 1 - distance(originals[b.id], anchor) / influenceRadius);
        const total = aInfluence + bInfluence || 1;
        const push = (MIN_NODE_GAP - gap) / 2;
        const ux = dx / gap;
        const uy = dy / gap;
        a.x -= ux * push * (bInfluence / total || 0.5);
        a.y -= uy * push * (bInfluence / total || 0.5);
        b.x += ux * push * (aInfluence / total || 0.5);
        b.y += uy * push * (aInfluence / total || 0.5);
        keepInsideBoard(a);
        keepInsideBoard(b);
      }
    }
    if (!changed) return;
  }
}

function getGapCenter(removedNodes) {
  if (!removedNodes.length) return CENTER;
  return {
    x: removedNodes.reduce((sum, node) => sum + node.x, 0) / removedNodes.length,
    y: removedNodes.reduce((sum, node) => sum + node.y, 0) / removedNodes.length
  };
}

function animateToNodes(targetNodes, targetEdges, waveDelays, waveOrigin) {
  const startNodes = nodes.map((node) => ({ ...node }));
  const duration = 1750;
  const startedAt = performance.now();
  networkIsAnimating = true;
  edges = targetEdges;

  function tick(now) {
    const elapsed = now - startedAt;
    nodes = startNodes.map((node, index) => ({
      ...node,
      ...interpolateWaterMotion(node, targetNodes[index], elapsed, duration, waveDelays[index], waveOrigin)
    }));
    edges = targetEdges;
    render();
    if (elapsed < duration) {
      requestAnimationFrame(tick);
      return;
    }
    nodes = targetNodes;
    edges = targetEdges;
    networkIsAnimating = false;
    render();
  }

  requestAnimationFrame(tick);
}

function interpolateWaterMotion(start, target, elapsed, duration, waveDelay = 0, waveOrigin = CENTER) {
  const travel = Math.hypot(target.x - start.x, target.y - start.y);
  const delay = Math.min(520, waveDelay + travel * 0.45);
  const progress = Math.max(0, Math.min(1, (elapsed - delay) / (duration - delay)));
  if (elapsed >= duration) return { x: target.x, y: target.y };

  const damping = Math.exp(-3.15 * progress);
  const springWave = Math.cos(progress * 14.2);
  const springPosition = Math.max(0, Math.min(1.34, 1 - damping * springWave));
  const settleProgress = Math.max(0, Math.min(1, (progress - 0.68) / 0.32));
  const settleEase = settleProgress * settleProgress * (3 - 2 * settleProgress);
  const eased = springPosition * (1 - settleEase) + settleEase;
  const dx = target.x - start.x;
  const dy = target.y - start.y;
  const travelLength = Math.hypot(dx, dy) || 1;
  const arcDirection = start.uid % 2 === 0 ? 1 : -1;
  const arcEnvelope = Math.sin(Math.PI * progress) ** 2;
  const arc = arcEnvelope * Math.min(18, travel * 0.28) * arcDirection;

  const pulseProgress = Math.max(0, Math.min(1, (elapsed - waveDelay) / 480));
  const pulseStrength = Math.max(2.5, 9 - waveDelay * 0.014);
  const pulse = Math.sin(Math.PI * pulseProgress) * Math.exp(-0.9 * pulseProgress) * pulseStrength;
  const originDx = waveOrigin.x - start.x;
  const originDy = waveOrigin.y - start.y;
  const originLength = Math.hypot(originDx, originDy) || 1;
  return {
    x: start.x + dx * eased + (-dy / travelLength) * arc + (originDx / originLength) * pulse,
    y: start.y + dy * eased + (dx / travelLength) * arc + (originDy / originLength) * pulse
  };
}

function render() {
  edgeLayer.replaceChildren();
  selectionLayer.replaceChildren();
  nodeLayer.replaceChildren();

  edges.forEach((edge) => {
    const a = nodes[edge.from];
    const b = nodes[edge.to];
    if (!a || !b) return;
    edgeLayer.appendChild(makeSvgEl("line", {
      class: "edge",
      "data-from": edge.from,
      "data-to": edge.to,
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y
    }));
  });

  renderSelectionPath();

  const activeId = selected[selected.length - 1];
  const activeNode = nodes[activeId];

  nodes.forEach((node) => {
    const isSelected = selected.includes(node.id);
    const isActive = activeId === node.id;
    const isPushed = activeNode && !isActive && areNeighbors(activeId, node.id);
    const group = makeSvgEl("g", {
      class: ["node", isSelected ? "selected" : "", isActive ? "active" : "", isPushed ? "neighbor-pushed" : ""].filter(Boolean).join(" "),
      transform: `translate(${node.x} ${node.y})`,
      "data-id": node.id
    });
    if (isActive) {
      group.appendChild(makeSvgEl("circle", { class: "pulse-ring", r: NODE_RADIUS }));
    }
    const visual = makeSvgEl("g", { class: "node-visual" });
    if (isPushed) {
      const dx = node.x - activeNode.x;
      const dy = node.y - activeNode.y;
      const length = Math.hypot(dx, dy) || 1;
      visual.style.setProperty("--push-x", `${(dx / length) * 6}px`);
      visual.style.setProperty("--push-y", `${(dy / length) * 6}px`);
    }
    visual.appendChild(makeSvgEl("circle", { r: NODE_RADIUS }));
    const label = makeSvgEl("text", { y: "1" });
    label.textContent = node.letter;
    visual.appendChild(label);
    group.appendChild(visual);
    nodeLayer.appendChild(group);
  });

  lettersLeftEl.textContent = nodes.length;
  wordsFoundEl.textContent = `${foundCount}/${levelPlan.length || currentLevelWords.length}`;
  const totalWords = levelPlan.length || currentLevelWords.length;
  levelProgressEl.style.width = `${totalWords ? (foundCount / totalWords) * 100 : 0}%`;
}

function renderSelectionPath() {
  for (let i = 0; i < selected.length - 1; i += 1) {
    const a = nodes[selected[i]];
    const b = nodes[selected[i + 1]];
    if (!a || !b) continue;
    selectionLayer.appendChild(makeSvgEl("line", {
      class: "edge path",
      "data-from": selected[i],
      "data-to": selected[i + 1],
      style: `--flow-delay: ${i * 42}ms`,
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y
    }));
  }
}

function renderWordBank(justFoundWord = "") {
  wordListEl.replaceChildren();
  levelPlan.forEach(({ word }) => {
    const item = document.createElement("li");
    item.textContent = word;
    item.dataset.word = word;
    if (foundWords.has(word)) item.classList.add("found");
    if (word === justFoundWord) item.classList.add("just-found");
    wordListEl.appendChild(item);
  });
}

function canRemovePathAndFullyClear(path) {
  const idsToRemove = new Set(path);
  const counts = new Map();
  nodes.forEach((node) => {
    if (!idsToRemove.has(node.id)) {
      counts.set(node.letter, (counts.get(node.letter) || 0) + 1);
    }
  });
  return canFullyPartition(counts);
}

function updateCurrentWord() {
  const word = selected.map((id) => nodes[id]?.letter).join("");
  currentWordEl.textContent = word || "-";
}

function setMessage(text, tone) {
  messageEl.textContent = text;
  messageEl.className = `message show ${tone || ""}`.trim();
  window.clearTimeout(messageTimer);
  messageTimer = window.setTimeout(() => {
    messageEl.className = `message ${tone || ""}`.trim();
  }, tone ? 1700 : 1200);
}

function selectNode(id) {
  if (!nodes[id]) return;
  const last = selected[selected.length - 1];

  if (selected.includes(id)) {
    if (selected.length > 1 && selected[selected.length - 2] === id) {
      selected.pop();
    }
    updateCurrentWord();
    render();
    return;
  }

  if (last !== undefined && !areNeighbors(last, id)) return;
  selected.push(id);
  updateCurrentWord();
  render();
}

function nodeIdFromEvent(event) {
  const target = event.target.closest?.(".node");
  return target ? Number(target.dataset.id) : null;
}

function nodeIdFromPoint(event) {
  const point = event.touches?.[0] || event;
  const element = document.elementFromPoint(point.clientX, point.clientY);
  const target = element?.closest?.(".node");
  return target ? Number(target.dataset.id) : null;
}

function startSelection(event) {
  const id = nodeIdFromEvent(event);
  if (id === null) return;
  event.preventDefault();
  selected = [];
  isSelecting = true;
  selectNode(id);
}

function moveSelection(event) {
  if (!isSelecting) return;
  event.preventDefault();
  const id = nodeIdFromPoint(event);
  if (id !== null) selectNode(id);
}

function finishSelection() {
  if (!isSelecting) return;
  isSelecting = false;
  const word = selected.map((id) => nodes[id]?.letter).join("");

  if (word.length < 3) {
    selected = [];
    updateCurrentWord();
    render();
    setMessage("Use at least three letters.", "bad");
    return;
  }

  if (!WORD_SET.has(word)) {
    selected = [];
    updateCurrentWord();
    render();
    setMessage(`${word} is not in this prototype dictionary.`, "bad");
    return;
  }

  const selectedUids = selected.map((id) => nodes[id]?.uid);
  const planned = levelPlan.find((entry) => (
    entry.word === word &&
    entry.pathUids.length === selectedUids.length &&
    entry.pathUids.every((uid, index) => uid === selectedUids[index])
  ));

  if (!planned) {
    selected = [];
    updateCurrentWord();
    render();
    setMessage(`${word} is valid, but this route is not part of the level plan.`, "bad");
    return;
  }

  const idsToRemove = new Set(selected);
  if (!canSpellAfterRemoving(idsToRemove) || !canRemovePathAndFullyClear(selected)) {
    selected = [];
    updateCurrentWord();
    render();
    setMessage(`${word} would leave no possible word. Try another route.`, "bad");
    return;
  }

  networkIsAnimating = true;
  playSuccessFeedback(word, () => removeWord(word));
}

function playSuccessFeedback(word, done) {
  selected.forEach((id, index) => {
    window.setTimeout(() => {
      const nodeEl = nodeLayer.querySelector(`.node[data-id="${id}"]`);
      if (nodeEl) nodeEl.classList.add("success-wave");
    }, index * 55);
  });

  window.setTimeout(() => {
    emitSuccessParticles(selected);
  }, Math.max(90, selected.length * 55));

  window.setTimeout(done, selected.length * 55 + 280);
}

function emitSuccessParticles(path) {
  path.forEach((id, pathIndex) => {
    const node = nodes[id];
    if (!node) return;
    const count = pathIndex % 2 === 0 ? 2 : 1;
    for (let i = 0; i < count; i += 1) {
      const angle = ((pathIndex * 1.7 + i * 2.6) % (Math.PI * 2));
      const particle = makeSvgEl("circle", {
        class: "energy-particle",
        cx: node.x,
        cy: node.y,
        r: 4
      });
      particle.style.setProperty("--dx", `${Math.cos(angle) * (22 + i * 8)}px`);
      particle.style.setProperty("--dy", `${Math.sin(angle) * (22 + i * 8)}px`);
      particle.style.setProperty("--particle-delay", `${pathIndex * 18}ms`);
      selectionLayer.appendChild(particle);
      particle.addEventListener("animationend", () => particle.remove(), { once: true });
    }
  });
}

function removeWord(word) {
  foundWords.add(word);
  foundCount += 1;
  renderWordBank(word);
  const idsToRemove = new Set(selected);
  const removedNodes = selected.map((id) => nodes.find((node) => node.id === id)).filter(Boolean);
  animateFoundWord(word, removedNodes);
  const wordCenter = getGapCenter(removedNodes);
  let releaseX = wordCenter.x - CENTER.x;
  let releaseY = wordCenter.y - CENTER.y;
  let releaseLength = Math.hypot(releaseX, releaseY);
  if (releaseLength < 1) {
    const angle = ((selected[0] || 0) / Math.max(1, nodes.length)) * Math.PI * 2;
    releaseX = Math.cos(angle);
    releaseY = Math.sin(angle);
    releaseLength = 1;
  }
  releaseX /= releaseLength;
  releaseY /= releaseLength;
  const perpendicular = { x: -releaseY, y: releaseX };
  const middle = (selected.length - 1) / 2;

  nodeLayer.querySelectorAll(".node").forEach((nodeEl) => {
    const id = Number(nodeEl.dataset.id);
    if (idsToRemove.has(id)) {
      const node = nodes[id];
      const selectedIndex = selected.indexOf(id);
      const spread = (selectedIndex - middle) * 5;
      nodeEl.style.setProperty("--start-x", `${node.x}px`);
      nodeEl.style.setProperty("--start-y", `${node.y}px`);
      nodeEl.style.setProperty("--release-x", `${node.x + releaseX * 48 + perpendicular.x * spread}px`);
      nodeEl.style.setProperty("--release-y", `${node.y + releaseY * 48 + perpendicular.y * spread}px`);
      nodeEl.classList.add("removing");
    }
  });

  edgeLayer.querySelectorAll(".edge").forEach((edgeEl) => {
    const from = Number(edgeEl.dataset.from);
    const to = Number(edgeEl.dataset.to);
    if (idsToRemove.has(from) || idsToRemove.has(to)) edgeEl.classList.add("breaking");
  });
  selectionLayer.querySelectorAll(".edge").forEach((edgeEl) => edgeEl.classList.add("breaking"));

  setMessage(`${word} found. The network is tightening.`, "good");

  window.setTimeout(() => {
    nodes = nodes
      .filter((node) => !idsToRemove.has(node.id))
      .map((node, index) => ({ ...node, id: index, vx: 0, vy: 0 }));
    selected = [];
    updateCurrentWord();

    if (nodes.length < 3) {
      nodes = [];
      edges = [];
      networkIsAnimating = false;
      renderWordBank();
      render();
      setMessage(`${GAME_LEVELS[currentLevelIndex].title} cleared.`, "good");
      window.setTimeout(showLevelComplete, 420);
      return;
    }

    rebuildAfterRemoval(removedNodes);
    window.setTimeout(() => renderWordBank(), 560);
  }, 500);
}

function animateFoundWord(word, sourceNodes = []) {
  const target = wordListEl.querySelector(`[data-word="${word}"]`);
  if (!target) return;

  const boardRect = svg.getBoundingClientRect();
  const source = getGapCenter(sourceNodes);
  const targetRect = target.getBoundingClientRect();
  const fly = document.createElement("div");
  fly.className = "found-fly";
  fly.textContent = word;
  fly.style.setProperty("--from-x", `${boardRect.left + (source.x / 720) * boardRect.width}px`);
  fly.style.setProperty("--from-y", `${boardRect.top + (source.y / 720) * boardRect.height}px`);
  fly.style.setProperty("--to-x", `${targetRect.left + targetRect.width / 2}px`);
  fly.style.setProperty("--to-y", `${targetRect.top + targetRect.height / 2}px`);
  document.body.appendChild(fly);
  fly.addEventListener("animationend", () => fly.remove(), { once: true });
}

svg.addEventListener("pointerdown", startSelection);
svg.addEventListener("pointermove", moveSelection);
window.addEventListener("pointerup", finishSelection);
newGameBtn.addEventListener("click", createBoard);
nextLevelBtn.addEventListener("click", () => {
  currentLevelIndex = (currentLevelIndex + 1) % GAME_LEVELS.length;
  createBoard();
});
function showStartScreen() {
  phoneScreenEl.classList.remove("is-starting", "has-started");
  hideLevelComplete();
}

function playStartIntro() {
  if (phoneScreenEl.classList.contains("is-starting")) return;
  phoneScreenEl.classList.add("is-starting");
  window.setTimeout(() => {
    phoneScreenEl.classList.add("has-started");
    phoneScreenEl.classList.remove("is-starting");
  }, 1200);
}

startGameBtn.addEventListener("click", playStartIntro);
homeButton.addEventListener("click", showStartScreen);
retryLevelBtn.addEventListener("click", createBoard);
continueLevelBtn.addEventListener("click", () => {
  currentLevelIndex = (currentLevelIndex + 1) % GAME_LEVELS.length;
  createBoard();
});

function showLevelComplete() {
  completeTitleEl.textContent = `${GAME_LEVELS[currentLevelIndex].title} complete`;
  levelCompleteEl.hidden = false;
}

function hideLevelComplete() {
  levelCompleteEl.hidden = true;
}

createBoard();
