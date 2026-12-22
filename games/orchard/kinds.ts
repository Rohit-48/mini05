/** Every tree in the orchard. Change a row, or add one, to change the game. */
export interface Kind {
  name: string; ripe: string; unripe: string; petal: string;
  /** Seconds from blossom to ripe. */ grow: number; /** Coins for each fruit. */ value: number;
  size: number; shape: 'round' | 'long' | 'pair';
  /** Leaf colours from shade to sun. */ tones: string[]; core: string; leaf: number;
  /** Tree width and height next to the peach tree. A negative width mirrors it. */ width: number; height: number;
}
export const KINDS: Kind[] = [
  { name: 'Peach', ripe: '#f0702e', unripe: '#9fb63f', petal: '#ffc4d6', grow: 20, value: 2, size: 0.1, shape: 'round', width: 1, height: 1, leaf: 0.36, core: '#153a22', tones: ['#0f3322', '#1f5229', '#3f7a2e', '#7da636', '#c6d45a', '#eef09a'] },
  { name: 'Cherry', ripe: '#e0183c', unripe: '#a8c45a', petal: '#ffe3ef', grow: 12, value: 1, size: 0.075, shape: 'pair', width: -0.92, height: 0.9, leaf: 0.3, core: '#8a4468', tones: ['#8a4468', '#b3658a', '#dc8fae', '#f3b4c9', '#ffd9e3', '#fff3f6'] },
  { name: 'Lemon', ripe: '#ffd91f', unripe: '#5f9a3a', petal: '#ffffff', grow: 28, value: 3, size: 0.09, shape: 'long', width: 0.95, height: 0.86, leaf: 0.33, core: '#0d3a30', tones: ['#0b332c', '#14503a', '#24754a', '#4a9f5a', '#8cc97a', '#d2efae'] },
  { name: 'Plum', ripe: '#7a3fb0', unripe: '#8fae5c', petal: '#f3e6ff', grow: 36, value: 4, size: 0.092, shape: 'round', width: -1.02, height: 0.96, leaf: 0.34, core: '#1d3a33', tones: ['#1a332f', '#2c5145', '#4d7a5a', '#86a873', '#bccf96', '#e8efc4'] },
  { name: 'Apple', ripe: '#cf1f24', unripe: '#8fc043', petal: '#fff0ea', grow: 45, value: 5, size: 0.115, shape: 'round', width: 0.97, height: 1.03, leaf: 0.34, core: '#2f3a14', tones: ['#26330f', '#4a5a18', '#7d8420', '#b9a02c', '#e6bf4a', '#ffe694'] },
];
/** Distance between trees. */
export const GAP = 10.5;
