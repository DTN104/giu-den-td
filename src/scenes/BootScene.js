import Phaser from 'phaser';
import gardenUrl from '../art/garden.webp';
import spiritsUrl from '../art/spirits.webp';

// [x, y, rộng, cao] trên tấm hình 1448 × 1086. Cùng một hình cho bản đồ và thanh điều khiển.
const FRAMES = {
  lantern: [54, 6, 273, 355],
  drum: [396, 22, 297, 339],
  bell: [745, 0, 317, 361],
  bow: [1125, 6, 292, 355],
  wisp: [56, 368, 270, 334],
  runner: [372, 372, 343, 332],
  swarm: [716, 439, 375, 220],
  armored: [1092, 365, 338, 335],
  boss: [0, 706, 372, 377],
  coin: [390, 747, 295, 300],
  heart: [720, 751, 334, 293],
  temple: [1070, 703, 378, 374],
};

export default class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload() {
    this.load.image('garden', gardenUrl);
    this.load.image('spirits', spiritsUrl);
  }

  create() {
    // Thu nhỏ một lần ở chất lượng cao trước khi GPU vẽ các hình nhỏ đang di chuyển.
    const source = this.textures.get('spirits').getSourceImage();
    const sheet = this.textures.createCanvas('pieces', 512, 512);
    const brush = sheet.getContext();
    brush.imageSmoothingQuality = 'high';
    const urls = {};
    Object.entries(FRAMES).forEach(([name, bounds], index) => {
      const x = (index % 4) * 128 + 2;
      const y = Math.floor(index / 4) * 128 + 2;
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
