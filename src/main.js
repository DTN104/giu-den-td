import Phaser from 'phaser';
import BootScene from './scenes/BootScene.js';
import PlayScene from './scenes/PlayScene.js';

import { COLS, ROWS, TILE } from './rules/data.js';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 2 * COLS * TILE,
  height: 2 * ROWS * TILE,
  backgroundColor: '#0b1210',
  antialias: true,
  scale: { mode: Phaser.Scale.NONE },
  scene: [BootScene, PlayScene],
});

// Chỉ có ở bản dev, để playtest đọc trạng thái. Không lọt vào bản build.
if (import.meta.env.DEV) {
  window.game = game;
  window.render_game_to_text = () => {
    const play = game.scene.getScene('play');
    const state = play?.state;
    if (!state || !play.ready) return JSON.stringify({ phase: 'loading' });
    const selected = play.selectedTower();
    return JSON.stringify({
      phase: state.phase,
      gold: state.gold,
      lives: state.lives,
      wave: state.waveIndex + 1,
      towers: state.towers.length,
      hasEnemies: state.enemies.length > 0,
      kills: state.kills,
      speed: play.speed,
      paused: play.paused,
      build: play.buildType ?? '',
      selected: selected ? selected.type : '',
      selectedLevel: selected ? selected.level : 0,
      selectedMode: selected ? selected.mode : '',
      canRestart: !!play.canRestart,
    });
  };
}
