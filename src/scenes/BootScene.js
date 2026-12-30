import Phaser from 'phaser';
import islandUrl from '../art/island.webp';
import spiritsUrl from '../art/miniatures.webp';
import upgradesUrl from '../art/upgrades.webp';
import elementsUrl from '../art/elements.webp';
import guardiansUrl from '../art/guardians.webp';
import { towerFrame } from '../towerArt.js';

// [x, y, rộng, cao] trên tấm hình 1448 × 1086. Cùng một hình cho bản đồ và thanh điều khiển.
const FRAMES = {
  lantern: [75, 22, 236, 320],
  drum: [408, 32, 263, 316],
  bell: [762, 23, 278, 324],
  bow: [1134, 26, 254, 318],
  wisp: [68, 387, 248, 280],
  runner: [392, 390, 302, 286],
  swarm: [734, 434, 321, 207],
  armored: [1107, 390, 295, 280],
  boss: [51, 714, 283, 312],
  coin: [415, 742, 250, 255],
  heart: [751, 751, 273, 247],
  temple: [1103, 707, 310, 323],
};

// Hàng trên là cấp 2, hàng dưới là cấp 3 trong upgrades.webp (1774 × 887).
const UPGRADES = {
  [towerFrame('lantern', 2)]: [63, 1, 333, 423],
  [towerFrame('drum', 2)]: [485, 8, 348, 416],
  [towerFrame('bell', 2)]: [914, 1, 388, 419],
  [towerFrame('bow', 2)]: [1370, 8, 371, 415],
  [towerFrame('lantern', 3)]: [19, 429, 411, 458],
  [towerFrame('drum', 3)]: [461, 440, 407, 447],
  [towerFrame('bell', 3)]: [882, 422, 450, 465],
  [towerFrame('bow', 3)]: [1350, 426, 420, 461],
};

// Mỗi cột là một tháp, mỗi hàng là một cấp. Các ô có khoảng đệm khác nhau.
function towerFrames(types, rows) {
  return Object.fromEntries(
    rows.flatMap((bounds, i) => types.map((type, j) => [towerFrame(type, i + 1), bounds[j]])),
  );
}

const ELEMENTS = towerFrames(
  ['storm', 'lotus', 'ice', 'fire', 'fan'],
  [
    [
      [86, 0, 234, 280],
      [387, 13, 238, 267],
      [696, 0, 227, 278],
      [995, 4, 229, 274],
      [1274, 22, 281, 258],
    ],
    [
      [71, 282, 264, 306],
      [357, 288, 298, 298],
      [675, 282, 270, 305],
      [986, 280, 244, 307],
      [1255, 290, 319, 298],
    ],
    [
      [45, 591, 301, 364],
      [349, 591, 311, 364],
      [663, 591, 283, 364],
      [956, 591, 282, 364],
      [1243, 591, 355, 364],
    ],
  ],
);

const GUARDIANS = towerFrames(
  ['crossbow', 'cannon', 'tiger', 'fox', 'dragon'],
  [
    [
      [57, 20, 252, 260],
      [376, 8, 258, 272],
      [688, 0, 226, 279],
      [974, 1, 260, 279],
      [1320, 0, 252, 276],
    ],
    [
      [49, 289, 271, 292],
      [351, 285, 300, 295],
      [664, 282, 273, 296],
      [944, 282, 317, 298],
      [1299, 277, 287, 302],
    ],
    [
      [18, 587, 314, 372],
      [337, 585, 310, 374],
      [648, 580, 297, 379],
      [948, 582, 328, 377],
      [1281, 580, 327, 379],
    ],
  ],
);

const atlases = [
  ['spirits', spiritsUrl, FRAMES],
  ['upgrades', upgradesUrl, UPGRADES],
  ['elements', elementsUrl, ELEMENTS],
  ['guardians', guardiansUrl, GUARDIANS],
];

export default class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload() {
    this.load.image('island', islandUrl);
    for (const [name, url] of atlases) this.load.image(name, url);
  }

  create() {
    // Thu nhỏ một lần ở chất lượng cao trước khi GPU vẽ các hình nhỏ đang di chuyển.
    const frames = atlases.flatMap(([key, , atlas]) => {
      const source = this.textures.get(key).getSourceImage();
      return Object.entries(atlas).map(([name, bounds]) => ({ source, name, bounds }));
    });
    const sheet = this.textures.createCanvas('pieces', 1024, Math.ceil(frames.length / 8) * 128);
    const brush = sheet.getContext();
    brush.imageSmoothingQuality = 'high';
    const urls = {};
    frames.forEach(({ source, name, bounds }, index) => {
      const x = (index % 8) * 128 + 2;
      const y = Math.floor(index / 8) * 128 + 2;
      const scale = 124 / Math.max(bounds[2], bounds[3]);
      const w = Math.round(bounds[2] * scale);
      const h = Math.round(bounds[3] * scale);
      brush.drawImage(source, ...bounds, x, y, w, h);
      sheet.add(name, 0, x, y, w, h);
      urls[name] = this.textures.getBase64('pieces', name);
    });
    sheet.refresh();
    this.registry.set('icons', urls);

    const light = this.textures.createCanvas('glow', 64, 64);
    const ctx = light.getContext();
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, '#fff');
    gradient.addColorStop(0.14, '#ffffffaf');
    gradient.addColorStop(0.45, '#ffffff44');
    gradient.addColorStop(1, '#ffffff00');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
    light.refresh();
    this.scene.start('play');
  }
}
