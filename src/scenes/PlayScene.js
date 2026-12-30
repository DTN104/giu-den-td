import Phaser from 'phaser';
import { drawShot, drawStatus } from './combatEffects.js';
import Hud from '../Hud.js';
import { towerFrame } from '../towerArt.js';
import { animateIsland } from './island.js';
import { WIDTH, HEIGHT, project, pickCell, cellOutline, rangeOutline } from './projection.js';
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
import { TILE, COLS, ROWS, TOWERS, TOWER_GROUPS } from '../rules/data.js';

const EFFECT_DEPTH = HEIGHT + 10;
const ENEMY_SIZE = { wisp: 37, runner: 38, swarm: 33, armored: 47, boss: 67 };
// Hai đầu đường nằm trong cổng và cửa đền trên tranh nền.
// Chỉ giới hạn vị trí vẽ, giữ nguyên tọa độ chiến đấu trên toàn đường đi.
const PORTAL_X = 30;
const DOOR_X = 882;
const drawX = (x) => Phaser.Math.Clamp(x, PORTAL_X, DOOR_X);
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
    this.add.image(0, 0, 'island').setOrigin(0).setDisplaySize(WIDTH, HEIGHT);
    if (!this.reducedMotion) animateIsland(this);
    this.shadows = this.add.graphics().setDepth(3);
    this.grid = this.add.graphics().setDepth(2).setVisible(false);
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        if (PATH_CELLS.has(`${c},${r}`)) continue;
        const points = cellOutline(c, r);
        this.grid.fillStyle(0x0c483f, 0.14).fillPoints(points, true);
        this.grid.lineStyle(1, 0xdbffe9, 0.5).strokePoints(points, true);
      }
    }
    this.rangeGfx = this.add.graphics().setDepth(4);
    this.hpGfx = this.add.graphics().setDepth(EFFECT_DEPTH);
    this.ghost = this.add
      .image(0, 0, 'pieces', 'lantern')
      .setOrigin(0.5, 0.84)
      .setDepth(EFFECT_DEPTH + 1)
      .setAlpha(0.8)
      .setVisible(false);
    this.hud = new Hud(this);
    this.bindInput();
    this.ready = true;
  }

  light(x, y, size, tint) {
    return this.add.image(x, y, 'glow').setTint(tint).setDisplaySize(size, size).setBlendMode('ADD');
  }

  cellAt(pointer) {
    return pickCell(pointer.worldX, pointer.worldY);
  }

  // Khi không xây, người chơi có thể bấm cả thân tháp nhô lên hàng sau.
  towerAt(pointer, cell) {
    const towers = this.state.towers;
    const base = towers.find((t) => t.c === cell?.c && t.r === cell?.r);
    if (base || this.buildType) return base;
    let front;
    for (const t of towers) {
      const sprite = this.towerSprites.get(t.id);
      if (sprite?.getBounds().contains(pointer.worldX, pointer.worldY) && (!front || t.y > front.y)) front = t;
    }
    return front;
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
      const type = TOWER_GROUPS[this.hud.group].types[Number(e.key) - 1];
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
      if (pointer.rightButtonDown()) return this.cancel();
      const existing = this.towerAt(pointer, cell);
      if (!cell && !existing) return;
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
    const p = project(x, y, 18);
    const puff = this.light(p.x, p.y, scale * 22 * p.scale, tint).setDepth(EFFECT_DEPTH + 2);
    this.tweens.add({
      targets: puff,
      scale: scale * p.scale * 1.35,
      alpha: 0,
      duration: 260,
      onComplete: () => puff.destroy(),
    });
  }

  ripple(x, y, radius, color) {
    const ring = this.add.graphics().setDepth(5);
    this.tweens.addCounter({
      from: 0.12,
      to: 1,
      duration: 320,
      ease: 'Quad.Out',
      onUpdate: (tween) => {
        const t = tween.getValue();
        const points = rangeOutline(x, y, radius * t);
        ring
          .clear()
          .fillStyle(color, 0.25 * (1 - t))
          .fillPoints(points, true);
        ring.lineStyle(2, color, 1 - t).strokePoints(points, true);
      },
      onComplete: () => ring.destroy(),
    });
  }

  playEvents() {
    const events = this.state.events;
    const stride = Math.max(1, Math.ceil(events.length / 40));
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      if (e.type === 'leak') this.pop(DOOR_X, e.y, 0xff4052, 2);
      if (i % stride) continue;
      switch (e.type) {
        case 'shot':
          drawShot(this, e, drawX);
          break;
        case 'splash':
          this.ripple(drawX(e.x), e.y, e.radius, e.kind === 'fire' ? 0xff521b : 0xffa24a);
          break;
        case 'pulse':
          this.ripple(e.x, e.y, e.range, 0xffe9a0);
          if (e.level > 1 && !this.reducedMotion) this.ripple(e.x, e.y, e.range * 0.65, 0x86efff);
          break;
        case 'die':
          this.pop(drawX(e.x), e.y, DIE_COLORS[e.enemy], e.enemy === 'boss' ? 2 : 0.8);
          break;
      }
    }
    events.length = 0;
  }

  shadow(p, width, height) {
    const size = width * p.scale;
    // Mặt trời ở phía trên bên phải. Bóng xiên về phía trước trái và đậm ở chân.
    const offset = height * p.scale;
    for (let i = 4; i > 0; i--) {
      this.shadows
        .fillStyle(0x102331, 0.06)
        .fillEllipse(p.x - i * offset * 0.13, p.y + i * offset * 0.085, size * (1 + i * 0.025), size * 0.43);
    }
    this.shadows.fillStyle(0x0b1627, 0.36).fillEllipse(p.x, p.y + 1, size, size * 0.4);
  }

  syncTower(tower) {
    const p = project(tower.x, tower.y);
    this.shadow(p, 40 + (tower.level - 1) * 2, 47 + (tower.level - 1) * 3);
    let icon = this.towerSprites.get(tower.id);
    if (!icon) {
      icon = this.add.image(p.x, p.y, 'pieces', tower.type).setOrigin(0.5, 0.84).setDepth(p.y);
      this.towerSprites.set(tower.id, icon);
    }
    if (icon.level !== tower.level) {
      icon.level = tower.level;
      icon.setFrame(towerFrame(tower.type, tower.level));
      const height = 51 + 3 * (tower.level - 1);
      const size = Math.min(height / icon.height, 51 / icon.width) * p.scale;
      this.tweens.killTweensOf(icon);
      icon.setScale(size);
      if (!this.reducedMotion) {
        icon.setScale(size * 0.7);
        this.tweens.add({ targets: icon, scale: size, ease: 'Back.Out', duration: 210 });
      }
    }
    for (let i = 1; i < tower.level; i++) {
      const dx = (i - tower.level / 2) * 8;
      this.hpGfx.fillStyle(0x482500).fillCircle(p.x + dx, p.y + 5, 3.5);
      this.hpGfx.fillStyle(0xffe47a).fillCircle(p.x + dx, p.y + 5, 2.5);
    }
  }

  syncEnemy(enemy) {
    let sprite = this.enemySprites.get(enemy.id);
    if (!sprite) {
      sprite = this.add.image(0, 0, 'pieces', enemy.type).setOrigin(0.5, 0.88);
      this.enemySprites.set(enemy.id, sprite);
    }
    const x = drawX(enemy.x);
    const visible = Phaser.Math.Clamp(1 - Math.abs(enemy.x - x) / TILE, 0, 1);
    sprite.setVisible(visible > 0);
    if (!visible) return;
    const p = project(x, enemy.y);
    const flying = enemy.type === 'wisp' || enemy.type === 'swarm';
    const phase = flying ? this.state.time * 4 + enemy.id : enemy.progress / 6;
    const bob = this.reducedMotion ? 0 : flying ? 3 * Math.sin(phase) : Math.abs(Math.sin(phase)) * 3;
    const z = (flying ? 8 : 0) + bob;
    const size = ENEMY_SIZE[enemy.type] * (0.55 + 0.45 * visible);
    this.shadow(p, size * (flying ? 0.58 : 0.78), size * 0.64 + z);
    sprite
      .setPosition(p.x, p.y - z * p.scale)
      .setDepth(p.y + 0.01)
      .setAlpha(visible)
      .setScale((size * p.scale) / Math.max(sprite.width, sprite.height));
    drawStatus(this.hpGfx, enemy, p, this.state.time, this.reducedMotion);
    if (this.state.time < enemy.freezeUntil) sprite.setTint(0x6ceaff);
    else if (this.state.time < enemy.slowUntil) sprite.setTint(0x91caff);
    else sprite.clearTint();
    if (enemy.hp < enemy.maxHp) {
      const w = (enemy.radius * 2 + 5) * p.scale;
      const left = p.x - w / 2;
      const y = sprite.y - sprite.displayHeight * sprite.originY - 5;
      this.hpGfx.fillStyle(0x000000, 0.72).fillRoundedRect(left - 1, y - 1, w + 2, 5, 2);
      this.hpGfx
        .fillStyle(enemy.type === 'boss' ? 0xff5a6e : 0x7be07b)
        .fillRect(left, y, (w * enemy.hp) / enemy.maxHp, 3);
    }
  }

  syncSprites() {
    this.shadows.clear();
    this.hpGfx.clear();
    const active = new Set();
    for (const tower of this.state.towers) {
      active.add(tower.id);
      this.syncTower(tower);
    }
    for (const enemy of this.state.enemies) {
      active.add(enemy.id);
      this.syncEnemy(enemy);
    }
    for (const sprites of [this.towerSprites, this.enemySprites]) {
      for (const [id, sprite] of sprites) {
        if (active.has(id)) continue;
        this.tweens.killTweensOf(sprite);
        sprite.destroy();
        sprites.delete(id);
      }
    }
  }

  drawOverlay() {
    const g = this.rangeGfx.clear();
    this.grid.setVisible(!!this.buildType);
    this.ghost.setVisible(false);
    const tower = this.selectedTower();
    const cell = tower || (this.buildType && this.hover);
    if (!cell) return;
    const { c, r } = cell;
    if (!tower && this.state.towers.some((t) => t.c === c && t.r === r)) return;
    const color = tower ? 0xffdf81 : canPlace(this.state, c, r) ? 0x9affce : 0xff5a6e;
    const outline = cellOutline(c, r, 1);
    g.fillStyle(color, 0.26).fillPoints(outline, true);
    g.lineStyle(2, color, 0.98).strokePoints(outline, true);
    const x = (c + 0.5) * TILE,
      y = (r + 0.5) * TILE;
    const range = tower ? towerStats(tower).range : TOWERS[this.buildType].range;
    const points = rangeOutline(x, y, range);
    g.fillStyle(color, 0.14).fillPoints(points, true);
    g.lineStyle(1.5, color, 0.85).strokePoints(points, true);
    if (!tower) {
      const p = project(x, y);
      this.ghost.setFrame(this.buildType).setPosition(p.x, p.y).setVisible(true);
      this.ghost.setScale((51 * p.scale) / this.ghost.height);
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
    // Tua nhanh bằng cách chạy thêm bước mô phỏng. Giờ xây luôn chạy theo giây thật.
    const dt = Math.min(delta, 50) / 1000;
    for (let i = 0; i < this.speed; i++) {
      step(this.state, dt);
      if (this.state.phase !== 'wave') break;
    }
    this.playEvents();
    this.syncSprites();
    this.drawOverlay();
    this.hud.refresh();
    if (this.state.phase === 'won' || this.state.phase === 'lost') this.finish();
  }
}
