/**
 * 25 distinct single-color level themes for Stack Ball 3D.
 * Each level uses ONE solid vibrant breakable tile color paired with
 * dark obsidian hazard tiles and a complementary background gradient.
 */
export const TOTAL_LEVELS = 25;

export const PALETTES = [
  // 1 - Coral Pop
  { name: 'Coral Pop', tileColor: '#ff5e7e', bgTop: '#ffd1dc', bgMid: '#ffb6c1', bgBottom: '#ff8fab', ball: '#00f5d4', ballEmissive: '#00bfa5', pole: '#fff5f7', accent: '#ff5e7e' },
  // 2 - Electric Cyan
  { name: 'Electric Cyan', tileColor: '#00c8ff', bgTop: '#c2f0ff', bgMid: '#8fd3f4', bgBottom: '#4facfe', ball: '#ff2e93', ballEmissive: '#c2185b', pole: '#f0fbff', accent: '#00a8e8' },
  // 3 - Solar Gold
  { name: 'Solar Gold', tileColor: '#ffb703', bgTop: '#fff1b8', bgMid: '#ffd166', bgBottom: '#f79d65', ball: '#7209b7', ballEmissive: '#480ca8', pole: '#fffbeb', accent: '#f48c06' },
  // 4 - Neon Mint
  { name: 'Neon Mint', tileColor: '#06d6a0', bgTop: '#c8fff0', bgMid: '#7bf1a8', bgBottom: '#38b6ff', ball: '#ff4d6d', ballEmissive: '#c9184a', pole: '#f2fffb', accent: '#06d6a0' },
  // 5 - Vivid Violet
  { name: 'Vivid Violet', tileColor: '#8338ec', bgTop: '#e0c3fc', bgMid: '#b892ff', bgBottom: '#7209b7', ball: '#ffe600', ballEmissive: '#ffaa00', pole: '#f7f2ff', accent: '#8338ec' },
  // 6 - Tangerine Blast
  { name: 'Tangerine Blast', tileColor: '#ff6d00', bgTop: '#ffe0b5', bgMid: '#ffad60', bgBottom: '#ff595e', ball: '#00e5ff', ballEmissive: '#0097a7', pole: '#fff6ee', accent: '#ff6d00' },
  // 7 - Bubblegum Pink
  { name: 'Bubblegum Pink', tileColor: '#ff3fa4', bgTop: '#ffc6ff', bgMid: '#ff8fab', bgBottom: '#c77dff', ball: '#38ef7d', ballEmissive: '#11998e', pole: '#fff0f8', accent: '#ff3fa4' },
  // 8 - Cobalt Wave
  { name: 'Cobalt Wave', tileColor: '#3a86ff', bgTop: '#cfe2ff', bgMid: '#8ecae6', bgBottom: '#4361ee', ball: '#ffbe0b', ballEmissive: '#fb8500', pole: '#f2f7ff', accent: '#3a86ff' },
  // 9 - Lime Zest
  { name: 'Lime Zest', tileColor: '#80ed99', bgTop: '#e9ffdb', bgMid: '#b7e4c7', bgBottom: '#52b788', ball: '#ff006e', ballEmissive: '#b5179e', pole: '#f6fff8', accent: '#40c057' },
  // 10 - Crimson Rush
  { name: 'Crimson Rush', tileColor: '#ef233c', bgTop: '#ffd6da', bgMid: '#ff8fa3', bgBottom: '#c9184a', ball: '#00f5d4', ballEmissive: '#00a896', pole: '#fff2f4', accent: '#ef233c' },
  // 11 - Turquoise Tide
  { name: 'Turquoise Tide', tileColor: '#00bbf9', bgTop: '#ccf2ff', bgMid: '#72efdd', bgBottom: '#48bfe3', ball: '#ff5400', ballEmissive: '#e85d04', pole: '#f0fdff', accent: '#00bbf9' },
  // 12 - Orchid Glow
  { name: 'Orchid Glow', tileColor: '#c77dff', bgTop: '#f3d5ff', bgMid: '#e0aaff', bgBottom: '#9d4edd', ball: '#ffea00', ballEmissive: '#ffb703', pole: '#faf2ff', accent: '#9d4edd' },
  // 13 - Peach Sorbet
  { name: 'Peach Sorbet', tileColor: '#ff758f', bgTop: '#ffe5ec', bgMid: '#ffb3c6', bgBottom: '#fb6f92', ball: '#4cc9f0', ballEmissive: '#4361ee', pole: '#fff5f8', accent: '#ff758f' },
  // 14 - Emerald Spark
  { name: 'Emerald Spark', tileColor: '#10b981', bgTop: '#d1fae5', bgMid: '#6ee7b7', bgBottom: '#059669', ball: '#ff6b6b', ballEmissive: '#e63946', pole: '#f0fdf7', accent: '#10b981' },
  // 15 - Indigo Pulse
  { name: 'Indigo Pulse', tileColor: '#5e60ce', bgTop: '#d8dcff', bgMid: '#a0a4ff', bgBottom: '#480ca8', ball: '#00f5d4', ballEmissive: '#00bbf9', pole: '#f3f4ff', accent: '#5e60ce' },
  // 16 - Lemon Fizz
  { name: 'Lemon Fizz', tileColor: '#ffd60a', bgTop: '#fff9cc', bgMid: '#ffe66d', bgBottom: '#ff9f1c', ball: '#3a0ca3', ballEmissive: '#7209b7', pole: '#fffdf0', accent: '#f59f00' },
  // 17 - Magenta Flash
  { name: 'Magenta Flash', tileColor: '#f72585', bgTop: '#ffd0e8', bgMid: '#ff70a6', bgBottom: '#b5179e', ball: '#4cc9f0', ballEmissive: '#00bbf9', pole: '#fff0f7', accent: '#f72585' },
  // 18 - Sky Periwinkle
  { name: 'Sky Periwinkle', tileColor: '#4cc9f0', bgTop: '#e0f7ff', bgMid: '#90e0ef', bgBottom: '#4895ef', ball: '#ff4d6d', ballEmissive: '#d90429', pole: '#f2fcff', accent: '#4895ef' },
  // 19 - Sunset Vermilion
  { name: 'Sunset Vermilion', tileColor: '#ff5400', bgTop: '#ffe3d3', bgMid: '#ff9e6d', bgBottom: '#e63946', ball: '#80ffdb', ballEmissive: '#06d6a0', pole: '#fff5f0', accent: '#ff5400' },
  // 20 - Jade Breeze
  { name: 'Jade Breeze', tileColor: '#2ec4b6', bgTop: '#cbf3f0', bgMid: '#80ed99', bgBottom: '#00a896', ball: '#ff9f1c', ballEmissive: '#f77f00', pole: '#f0fffe', accent: '#2ec4b6' },
  // 21 - Amethyst Dream
  { name: 'Amethyst Dream', tileColor: '#9b5de5', bgTop: '#eadcff', bgMid: '#c8b6ff', bgBottom: '#7b2cbf', ball: '#fee440', ballEmissive: '#f48c06', pole: '#f8f2ff', accent: '#9b5de5' },
  // 22 - Berry Rose
  { name: 'Berry Rose', tileColor: '#e63946', bgTop: '#ffe0e3', bgMid: '#ff85a1', bgBottom: '#9d0208', ball: '#00f5d4', ballEmissive: '#00bbf9', pole: '#fff3f4', accent: '#e63946' },
  // 23 - Azure Depth
  { name: 'Azure Depth', tileColor: '#0077b6', bgTop: '#caf0f8', bgMid: '#90e0ef', bgBottom: '#023e8a', ball: '#ffbe0b', ballEmissive: '#fb8500', pole: '#f0faff', accent: '#0077b6' },
  // 24 - Spring Chartreuse
  { name: 'Spring Chartreuse', tileColor: '#70e000', bgTop: '#e8ffcc', bgMid: '#b5e48c', bgBottom: '#38b000', ball: '#ff006e', ballEmissive: '#c9184a', pole: '#f6ffed', accent: '#38b000' },
  // 25 - Hyper Plasma
  { name: 'Hyper Plasma', tileColor: '#ff007f', bgTop: '#ffd6ec', bgMid: '#c77dff', bgBottom: '#3a0ca3', ball: '#00f5d4', ballEmissive: '#00e5ff', pole: '#fff0f9', accent: '#ff007f' },
];

export function getPaletteForLevel(level) {
  return PALETTES[(Math.max(1, level) - 1) % PALETTES.length];
}
