const LEVELS = [
  {
    title: "Level 1",
    words: ["BRICK", "CLOUD", "GHOST", "MINT", "WAVE", "FROG", "JUMP", "KITE", "ZEBRA", "DUSK", "YARN"]
  },
  {
    title: "Level 2",
    words: ["BLOOM", "CRISP", "FLAME", "SHORE", "QUILT", "VIXEN", "MANGO", "DREAM", "PLUCK", "HAT"]
  },
  {
    title: "Level 3",
    words: ["RIVER", "STONE", "MAGIC", "PEACH", "GLASS", "FROST", "CHAIR", "BLADE", "WOUND", "SKY"]
  }
];

const WORDS = LEVELS.flatMap((level) => level.words);
