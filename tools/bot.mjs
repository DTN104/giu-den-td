// Chơi thử không cần trình duyệt, để chỉnh cân bằng: `npm run bot`.
import {
  createGame, step, callWave, placeTower, upgradeTower, upgradeCost, canPlace, PATH, PATH_LENGTH,
  cellCenter,
} from '../src/rules/sim.js';
import { COLS, ROWS, TOWERS, WAVES } from '../src/rules/data.js';

// Điểm mẫu dọc đường đi, để chấm ô nào phủ được nhiều đường nhất.
const samples = [];
for (let i = 1; i < PATH.length; i++) {
  const a = PATH[i - 1];
  const b = PATH[i];
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 12);
  for (let k = 0; k < n; k++) samples.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
}

function bestCell(game, type) {
  let best = null;
  let bestScore = -1;
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (!canPlace(game, c, r)) continue;
      const p = cellCenter(c, r);
      const score = samples.filter((s) => Math.hypot(s.x - p.x, s.y - p.y) <= TOWERS[type].range).length;
      if (score > bestScore) {
        best = [c, r];
        bestScore = score;
      }
    }
  }
  return best;
}

// Cùng đội hình và vị trí, chỉ đổi thứ tự nâng cấp để đo hiệu quả của cấp 3.
const lineup = [
  ['storm', 8, 4], ['crossbow', 10, 4], ['bell', 3, 2], ['drum', 2, 2],
  ['dragon', 6, 4], ['bow', 6, 3], ['fox', 7, 4], ['bow', 7, 3],
  ['bell', 5, 5], ['dragon', 11, 4], ['bell', 8, 5],
];

function playLineup(game, upgradeOrder) {
  const towers = game.towers;
  while (towers.length < lineup.length) {
    if (!placeTower(game, ...lineup[towers.length])) return;
  }
  const upgrades = towers.reduce((sum, t) => sum + t.level - 1, 0);
  for (const index of upgradeOrder.slice(upgrades)) {
    if (!upgradeTower(game, towers[index])) break;
  }
}

const STRATEGIES = {
  level2Only(game) {
    playLineup(game, [2, 8, 10, 3, 0, 5, 7, 4, 9, 6, 1]);
  },
  level3Focus(game) {
    playLineup(game, [2, 3, 3, 5, 5, 8, 4, 9, 6, 1]);
  },
  // Chỉ xây một loại tháp rẻ: phải thua, nếu không thì các loại ma khắc chế vô dụng.
  lanternOnly(game) {
    for (;;) {
      const cell = bestCell(game, 'lantern');
      if (!cell || !placeTower(game, 'lantern', ...cell)) break;
    }
  },
  // Xây hỗn hợp rồi nâng cấp: lối chơi "hợp lý" của người mới.
  mixed(game, plan = ['lantern', 'lantern', 'drum', 'bell', 'lantern', 'bow', 'drum', 'bow', 'bell', 'bow']) {
    for (;;) {
      if (game.towers.length < plan.length) {
        const type = plan[game.towers.length];
        if (!placeTower(game, type, ...bestCell(game, type))) break;
        continue;
      }
      const upgradable = game.towers.filter((t) => upgradeCost(t) !== null)
        .sort((a, b) => upgradeCost(a) - upgradeCost(b));
      if (upgradable.length) {
        if (!upgradeTower(game, upgradable[0])) break;
        continue;
      }
      const type = game.towers.length % 2 ? 'bow' : 'drum';
      if (!placeTower(game, type, ...bestCell(game, type))) break;
    }
  },
  // Kết hợp mười tháp mới với Chuông làm chậm cả vùng.
  newTowers(game) {
    STRATEGIES.mixed(game, [
      'storm', 'crossbow', 'lotus', 'fox', 'dragon', 'fan', 'cannon', 'ice', 'fire', 'tiger', 'bell',
    ]);
  },
  // Chỉ xây Cung thần: phải thua, nếu không thì một loại tháp gánh cả ván.
  bowOnly(game) {
    for (;;) {
      const cell = bestCell(game, 'bow');
      if (!cell || !placeTower(game, 'bow', ...cell)) break;
    }
  },
  // Xây đủ vai trò: dọn đám đông, làm chậm, phá giáp, săn boss.
  counters(game) {
    STRATEGIES.mixed(game, [
      'lantern', 'lantern', 'lantern', 'drum', 'bell', 'drum', 'cannon', 'bow', 'fox', 'bow', 'dragon', 'bell',
      'dragon', 'bow', 'dragon',
    ]);
  },
  // Không làm gì: mốc thấp nhất.
  idle() {},
};

for (const [name, spend] of Object.entries(STRATEGIES)) {
  const game = createGame();
  const log = [];
  let lastWave = -1;
  let livesAtStart = game.lives;
  for (let i = 0; i < 60 * 3600 && game.phase !== 'won' && game.phase !== 'lost'; i++) {
    if (game.phase === 'build') {
      if (lastWave >= 0) log.push(`${lastWave + 1}:${livesAtStart - game.lives ? `-${livesAtStart - game.lives}` : 'ok'}`);
      spend(game);
      lastWave = game.waveIndex;
      livesAtStart = game.lives;
      callWave(game);
    }
    step(game, 1 / 60);
  }
  console.log(`${name.padEnd(12)} ${game.phase.padEnd(5)} wave ${Math.min(game.waveIndex + 1, WAVES.length)}/${WAVES.length}`
    + `  lives ${game.lives}  towers ${game.towers.length}  gold ${game.gold}  kills ${game.kills}  leaks ${game.leaks}`
    + `  time ${Math.round(game.time)}s\n             ${log.join(' ')}`);
}
console.log(`path length ${PATH_LENGTH}px`);
