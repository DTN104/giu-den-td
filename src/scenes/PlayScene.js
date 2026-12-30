import Phaser from 'phaser';
import Hud from '../Hud.js';
import {
  createGame,
  step,
  callWave,
  placeTower,
  canPlace,
  upgradeTower,
  sellTower,
  cycleTargeting,
  towerStats,
  PATH_CELLS,
} from '../rules/sim.js';
import { TILE, COLS, ROWS, TOWERS, TOWER_ORDER } from '../rules/data.js';

const WIDTH = COLS * TILE;
const HEIGHT = ROWS * TILE;
const ENEMY_SIZE = { wisp: 41, runner: 35, swarm: 33, armored: 48, boss: 70 };
// Hai đầu đường nằm trong cổng và cửa đền trên tranh nền.
// Chỉ giới hạn vị trí vẽ, giữ nguyên tọa độ chiến đấu trên toàn đường đi.
const PORTAL_X = 50;
const DOOR_X = 888;
const drawX = (x) => Phaser.Math.Clamp(x, PORTAL_X, DOOR_X);
const SHOT_COLORS = { lantern: 0xffd56a, drum: 0xffa24a, bow: 0x7ff0e0 };
const DIE_COLORS = { wisp: 0xbfeaf5, runner: 0xd9f06a, swarm: 0xc79bff, armored: 0xaab6cc, boss: 0xff5a6e };

export default class PlayScene extends Phaser.Scene {
  constructor() {
    super('play');
  }

  init() {
    this.state = createGame();
    this.speed = 1;
    this.buildType = null;
    this.selectedId = null;
    this.hover = null;
    this.ended = false;
    this.canRestart = false;
    this.ready = false;
    this.paused = false;
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.towerSprites = new Map();
    this.enemySprites = new Map();
  }

  create() {
    this.input.mouse?.disableContextMenu();
    this.tweens.resumeAll();
    // Giữ tọa độ mô phỏng theo ô, dùng khung vẽ độ phân giải gấp đôi.
    this.cameras.main.setZoom(2).centerOn(WIDTH / 2, HEIGHT / 2);
    this.add.image(0, 0, 'garden').setOrigin(0).setDisplaySize(WIDTH, HEIGHT);
    this.shadows = this.add.graphics().setDepth(3);
    if (!this.reducedMotion) {
      const rnd = new Phaser.Math.RandomDataGenerator(['forest']);
      // Ánh sáng ở cổng, cửa đền và các đèn đá.
      const lights = [
        [51, 73, 0x9944ff, 85],
        [888, 350, 0xff9a26, 80],
        ...[
          [164, 114],
          [267, 251],
          [410, 347],
          [507, 69],
          [647, 161],
          [748, 302],
          [46, 358],
        ].map(([x, y]) => [x, y, 0xffac35, 57]),
      ];
      for (const [x, y, color, size] of lights) {
        const glow = this.light(x, y, size, color).setAlpha(0.22);
        this.tweens.add({
          targets: glow,
          alpha: 0.58,
          duration: rnd.between(950, 2200),
          yoyo: true,
          repeat: -1,
          ease: 'Sine.InOut',
        });
      }
      for (let i = 0; i < 38; i++) {
        const x = rnd.between(5, COLS * TILE - 5),
          y = rnd.between(18, ROWS * TILE);
        const spark = this.light(x, y, rnd.between(6, 15), 0xffec69).setAlpha(0);
        this.tweens.add({
          targets: spark,
          x: x + rnd.between(-10, 10),
          y: y - 14,
          alpha: 1,
          ease: 'Sine.InOut',
          duration: rnd.between(1200, 3000),
          delay: rnd.between(0, 1800),
          yoyo: true,
          repeat: -1,
        });
      }
    }

    this.grid = this.add.graphics().setDepth(2).setVisible(false);
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        if (PATH_CELLS.has(`${c},${r}`)) continue;
        const x = c * TILE + 2,
          y = r * TILE + 2;
        this.grid.fillStyle(0x43c289, 0.065).fillRoundedRect(x, y, TILE - 4, TILE - 4, 5);
        this.grid.lineStyle(0.9, 0xb6ffe1, 0.33).strokeRoundedRect(x, y, TILE - 4, TILE - 4, 5);
      }
    }
    this.rangeGfx = this.add.graphics().setDepth(4);
    this.hpGfx = this.add.graphics().setDepth(7);
    this.ghost = this.add.image(0, 0, 'pieces', 'lantern').setDepth(8).setAlpha(0.8).setVisible(false);
    this.hud = new Hud(this);
    this.bindInput();
    this.ready = true;
  }

  light(x, y, size, tint) {
    return this.add.image(x, y, 'glow').setTint(tint).setDisplaySize(size, size).setBlendMode('ADD');
  }

  cellAt(pointer) {
    const c = Math.floor(pointer.worldX / TILE);
    const r = Math.floor(pointer.worldY / TILE);
    return c >= 0 && c < COLS && r >= 0 && r < ROWS ? { c, r } : null;
  }

  selectedTower() {
    return this.state?.towers.find((t) => t.id === this.selectedId) ?? null;
  }

  cancel() {
    this.selectedId = null;
    this.buildType = null;
    this.hud.message = '';
  }

  bindInput() {
    const keydown = (e) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.code === 'Space' && e.target instanceof HTMLButtonElement) return;
      if (this.paused) {
        if (e.code === 'KeyP' || (this.ended && e.code === 'Space')) this.hud.resume();
        return;
      }
      const type = TOWER_ORDER[Number(e.key) - 1];
      if (type) this.toggleBuild(type);
      switch (e.code) {
        case 'Escape':
          this.cancel();
          break;
        case 'Space':
          e.preventDefault();
          this.doCallWave();
          break;
        case 'KeyP':
          this.hud.open('pause');
          break;
        case 'KeyF':
          this.cycleSpeed();
          break;
        case 'KeyU':
          this.doUpgrade();
          break;
        case 'KeyX':
          this.doSell();
          break;
        case 'KeyT':
          this.doCycleMode();
          break;
      }
    };
    document.addEventListener('keydown', keydown);
    this.events.once('shutdown', () => document.removeEventListener('keydown', keydown));

    this.input.on('gameout', () => {
      this.hover = null;
    });
    this.input.on('pointermove', (pointer) => {
      if (!this.paused) this.hover = this.cellAt(pointer);
    });
    this.input.on('pointerdown', (pointer) => {
      if (this.paused) return;
      const cell = this.cellAt(pointer);
      this.hover = cell;
      if (!cell) return;
      if (pointer.rightButtonDown()) return this.cancel();
      const existing = this.state.towers.find((t) => t.c === cell.c && t.r === cell.r);
      if (existing) {
        this.cancel();
        this.selectedId = existing.id;
      } else if (this.buildType) {
        const tower = placeTower(this.state, this.buildType, cell.c, cell.r);
        if (tower) {
          this.hud.message = '';
          this.pop(tower.x, tower.y, 0x8fe3c4, 0.9);
          if (this.state.gold < TOWERS[this.buildType].cost) this.buildType = null;
          if (pointer.wasTouch) this.hover = null;
        } else {
          this.hud.message = 'Không thể xây trên đường đi.';
          this.time.delayedCall(1500, () => {
            this.hud.message = '';
          });
        }
      } else this.cancel();
    });
  }

  toggleBuild(type) {
    if (this.ended) return;
    this.hud.message = '';
    this.selectedId = null;
    if (this.buildType === type) this.buildType = null;
    else if (this.state.gold >= TOWERS[type].cost) this.buildType = type;
  }

  cycleSpeed() {
    this.speed = this.speed === 3 ? 1 : this.speed + 1;
  }

  doCallWave() {
    callWave(this.state);
  }

  doUpgrade() {
    const tower = this.selectedTower();
    if (tower && upgradeTower(this.state, tower)) this.pop(tower.x, tower.y, 0xffd56a, 1.1);
  }

  doSell() {
    const tower = this.selectedTower();
    if (tower && sellTower(this.state, tower)) this.selectedId = null;
  }

  doCycleMode() {
    const tower = this.selectedTower();
    if (tower && !TOWERS[tower.type].pulse) cycleTargeting(tower);
  }

  // ---------- Hiệu ứng ----------

  pop(x, y, tint, scale) {
    if (this.reducedMotion) return;
    const puff = this.light(x, y, scale * 22, tint).setDepth(9);
    this.tweens.add({
      targets: puff,
      scale: scale * 1.5,
      alpha: 0,
      duration: 260,
      onComplete: () => puff.destroy(),
    });
  }

  playEvents() {
    const events = this.state.events;
    // Khi tua nhanh có thể dồn nhiều sự kiện: chỉ vẽ một phần để không ngợp.
    const stride = events.length > 40 ? Math.ceil(events.length / 40) : 1;
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      if (e.type === 'leak') {
        this.pop(drawX(e.x), e.y, 0xff4052, 2);
        continue;
      }
      if (i % stride) continue;
      if (e.type === 'shot') {
        const color = SHOT_COLORS[e.kind];
        const x = drawX(e.x2);
        const shot = this.add.graphics().setDepth(8);
        shot.lineStyle(5, color, 0.32).lineBetween(e.x1, e.y1 - 5, x, e.y2);
        shot.lineStyle(1.6, color).lineBetween(e.x1, e.y1 - 5, x, e.y2);
        const hit = this.light(x, e.y2, 36, color).setDepth(9);
        this.tweens.add({
          targets: [shot, hit],
          alpha: 0,
          duration: e.kind === 'bow' ? 220 : 155,
          onComplete: () => {
            shot.destroy();
            hit.destroy();
          },
        });
      } else if (e.type === 'splash') {
        const ring = this.add.circle(drawX(e.x), e.y, e.radius, 0xffa24a, 0.35).setDepth(9).setScale(0.3);
        this.tweens.add({ targets: ring, scale: 1, alpha: 0, duration: 240, onComplete: () => ring.destroy() });
      } else if (e.type === 'pulse') {
        const ring = this.add
          .circle(e.x, e.y, e.range, 0xffe9a0, 0.1)
          .setStrokeStyle(2, 0xffe9a0, 0.8)
          .setDepth(4)
          .setScale(0.2);
        this.tweens.add({ targets: ring, scale: 1, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
      } else if (e.type === 'die') {
        this.pop(drawX(e.x), e.y, DIE_COLORS[e.enemy] ?? 0xffffff, e.enemy === 'boss' ? 2 : 0.8);
      }
    }
    events.length = 0;
  }

  syncSprites() {
    const s = this.state;

    this.shadows.clear().fillStyle(0x06111e, 0.38);
    const towerIds = new Set();
    for (const tower of s.towers) {
      towerIds.add(tower.id);
      this.shadows.fillEllipse(tower.x, tower.y + 14, 47, 17);
      if (!this.towerSprites.has(tower.id)) {
        const icon = this.add.image(tower.x, Math.max(24, tower.y - 3), 'pieces', tower.type).setDepth(5);
        const scale = 48 / icon.height;
        icon.setScale(scale);
        if (!this.reducedMotion) {
          icon.setScale(scale * 0.65);
          this.tweens.add({ targets: icon, scale, ease: 'Back.Out', duration: 200 });
        }
        this.towerSprites.set(tower.id, icon);
      }
    }
    for (const [id, sprite] of this.towerSprites) {
      if (!towerIds.has(id)) {
        sprite.destroy();
        this.towerSprites.delete(id);
      }
    }

    const enemyIds = new Set();
    this.hpGfx.clear();
    for (const enemy of s.enemies) {
      enemyIds.add(enemy.id);
      let sprite = this.enemySprites.get(enemy.id);
      if (!sprite) {
        sprite = this.add.image(0, 0, 'pieces', enemy.type).setDepth(6);
        this.enemySprites.set(enemy.id, sprite);
      }
      const x = drawX(enemy.x);
      const visible = Phaser.Math.Clamp(1 - Math.abs(enemy.x - x) / TILE, 0, 1);
      sprite.setVisible(visible > 0);
      if (!visible) continue;
      sprite
        .setAlpha(visible)
        .setScale(((0.45 + visible * 0.55) * ENEMY_SIZE[enemy.type]) / Math.max(sprite.width, sprite.height));
      const float = this.reducedMotion ? 0 : Math.sin(s.time * 5 + enemy.id * 2) * 2;
      this.shadows.fillEllipse(x, enemy.y + enemy.radius, sprite.displayWidth * 0.8, enemy.radius * 0.8);
      sprite.setPosition(x, enemy.y - 4 + float);
      if (s.time < enemy.slowUntil) sprite.setTint(0x7aa8ff);
      else sprite.clearTint();
      if (enemy.hp < enemy.maxHp) {
        const w = enemy.radius * 2 + 4;
        const left = sprite.x - w / 2;
        const y = enemy.y - sprite.displayHeight / 2 - 11 + float;
        this.hpGfx.fillStyle(0x000000, 0.7).fillRect(left - 1, y - 1, w + 2, 5);
        this.hpGfx
          .fillStyle(enemy.type === 'boss' ? 0xff5a6e : 0x7be07b, 1)
          .fillRect(left, y, w * Math.max(0, enemy.hp / enemy.maxHp), 3);
      }
    }
    for (const [id, sprite] of this.enemySprites) {
      if (!enemyIds.has(id)) {
        sprite.destroy();
        this.enemySprites.delete(id);
      }
    }

    // Chấm cấp độ dưới chân tháp.
    for (const tower of s.towers) {
      for (let i = 0; i < tower.level - 1; i++) {
        this.hpGfx.fillStyle(0xffd56a, 1).fillCircle(tower.x - 5 + i * 10, tower.y + 21, 3);
      }
    }
  }

  drawOverlay() {
    const g = this.rangeGfx;
    g.clear();
    this.grid.setVisible(!!this.buildType);
    this.ghost.setVisible(false);

    const selected = this.selectedTower();
    if (selected) {
      g.lineStyle(2, 0xffdb76, 0.95).strokeRect(selected.c * TILE + 1, selected.r * TILE + 1, TILE - 2, TILE - 2);
      g.fillStyle(0xffffff, 0.08).fillCircle(selected.x, selected.y, towerStats(selected).range);
      g.lineStyle(1.5, 0xffffff, 0.5).strokeCircle(selected.x, selected.y, towerStats(selected).range);
    }

    if (this.buildType && this.hover) {
      const { c, r } = this.hover;
      if (this.state.towers.some((t) => t.c === c && t.r === r)) return;
      const ok = canPlace(this.state, c, r);
      const color = ok ? 0x8affcd : 0xff5a6e;
      const x = (c + 0.5) * TILE;
      const y = (r + 0.5) * TILE;
      g.fillStyle(color, 0.26).fillRoundedRect(c * TILE + 1, r * TILE + 1, TILE - 2, TILE - 2, 5);
      g.lineStyle(2, color, 0.95).strokeRoundedRect(c * TILE + 1, r * TILE + 1, TILE - 2, TILE - 2, 5);
      g.fillStyle(color, 0.08).fillCircle(x, y, TOWERS[this.buildType].range);
      g.lineStyle(1.5, color, 0.6).strokeCircle(x, y, TOWERS[this.buildType].range);
      this.ghost
        .setFrame(this.buildType)
        .setPosition(x, Math.max(24, y - 3))
        .setVisible(true);
      this.ghost.setScale(48 / this.ghost.height);
    }
  }

  finish() {
    this.ended = true;
    this.cancel();
    this.hud.open(this.state.phase);
    this.time.delayedCall(700, () => {
      this.canRestart = true;
      this.hud.enableRestart();
    });
  }

  update(_time, delta) {
    if (this.paused) return;
    // Tua nhanh bằng cách chạy thêm bước mô phỏng.
    const dt = Math.min(delta, 50) / 1000;
    for (let i = 0; i < this.speed; i++) step(this.state, dt);
    this.playEvents();
    this.syncSprites();
    this.drawOverlay();
    this.hud.refresh();
    if (this.state.phase === 'won' || this.state.phase === 'lost') this.finish();
  }
}
