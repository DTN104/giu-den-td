// Toàn bộ số liệu cân bằng nằm ở đây. Không import Phaser.

export const TILE = 48;
export const COLS = 20;
export const ROWS = 10;

// Đường đi của ma, tính theo ô (cột, hàng). Vào từ mép trái, đền ở cuối.
export const WAYPOINTS = [[-1, 1], [4, 1], [4, 6], [9, 6], [9, 2], [14, 2], [14, 7], [19, 7]];

export const START_GOLD = 150;
export const START_LIVES = 20;
export const SELL_REFUND = 0.7;
export const BUILD_SECONDS = 12;
export const HP_GROWTH = 1.16;
export const BOUNTY_GROWTH = 1.04;

// Cấp tháp: hệ số sát thương, tầm bắn, và giá nâng cấp tính theo giá gốc.
export const LEVELS = [
  { damage: 1, range: 1, cost: 0 },
  { damage: 1.6, range: 1.08, cost: 0.8 },
  { damage: 2.3, range: 1.16, cost: 1.2 },
];

export const TOWER_ORDER = ['lantern', 'drum', 'bell', 'bow'];

export const TOWERS = {
  lantern: { name: 'Đèn lồng', role: 'Bắn nhanh, giá rẻ', cost: 50, damage: 8, rate: 1.25, range: 130 },
  drum: { name: 'Trống', role: 'Nổ lan, trị bầy đàn', cost: 90, damage: 10, rate: 0.6, range: 110, splash: 52 },
  bell: { name: 'Chuông', role: 'Làm chậm cả vùng', cost: 70, damage: 2, rate: 1, range: 105, pulse: true, slow: 0.5, slowFor: 1.5 },
  bow: { name: 'Cung thần', role: 'Tầm xa, xuyên giáp', cost: 120, damage: 40, rate: 0.4, range: 210, pierce: true },
};

// armor: trừ thẳng vào mỗi phát bắn (tối thiểu còn 1), trừ khi tháp xuyên giáp.
export const ENEMIES = {
  wisp: { name: 'Ma trơi', hp: 30, speed: 55, bounty: 5, leak: 1, armor: 0, radius: 11 },
  runner: { name: 'Ma chạy', hp: 18, speed: 105, bounty: 4, leak: 1, armor: 0, radius: 9 },
  swarm: { name: 'Ma con', hp: 10, speed: 70, bounty: 2, leak: 1, armor: 0, radius: 7 },
  armored: { name: 'Ma giáp', hp: 90, speed: 40, bounty: 10, leak: 2, armor: 5, radius: 13 },
  boss: { name: 'Quỷ vương', hp: 600, speed: 30, bounty: 60, leak: 5, armor: 2, radius: 19 },
};

export const TARGET_MODES = ['first', 'strongest', 'closest'];
export const TARGET_LABELS = { first: 'Đi đầu', strongest: 'Trâu nhất', closest: 'Gần nhất' };

// Mỗi đợt là dữ liệu: các nhóm ra lần lượt, mỗi nhóm có nhịp riêng (giây).
// Nhịp: tăng dần, xen đợt dễ thở sau mỗi đợt căng. Loại ma mới ra một mình trước khi trộn.
export const WAVES = [
  { groups: [{ type: 'wisp', count: 8, spacing: 1.0 }] },
  { groups: [{ type: 'wisp', count: 12, spacing: 0.8 }] },
  { groups: [{ type: 'runner', count: 10, spacing: 0.6 }] },
  { groups: [{ type: 'wisp', count: 10, spacing: 0.8 }, { type: 'runner', count: 8, spacing: 0.5 }] },
  { groups: [{ type: 'swarm', count: 24, spacing: 0.3 }] },
  { groups: [{ type: 'wisp', count: 14, spacing: 0.7 }, { type: 'swarm', count: 16, spacing: 0.3 }] },
  { groups: [{ type: 'armored', count: 6, spacing: 1.6 }] },
  { groups: [{ type: 'runner', count: 16, spacing: 0.45 }] },
  { groups: [{ type: 'armored', count: 8, spacing: 1.4 }, { type: 'wisp', count: 14, spacing: 0.6 }] },
  { groups: [{ type: 'boss', count: 1, spacing: 1 }, { type: 'swarm', count: 20, spacing: 0.3 }] },
  { groups: [{ type: 'runner', count: 20, spacing: 0.4 }, { type: 'armored', count: 6, spacing: 1.3 }] },
  { groups: [{ type: 'swarm', count: 40, spacing: 0.22 }] },
  { groups: [{ type: 'armored', count: 14, spacing: 1.0 }] },
  { groups: [{ type: 'wisp', count: 20, spacing: 0.5 }, { type: 'runner', count: 20, spacing: 0.4 }, { type: 'armored', count: 10, spacing: 1.0 }] },
  { groups: [{ type: 'boss', count: 3, spacing: 6 }, { type: 'swarm', count: 30, spacing: 0.25 }] },
];

export function clearBonus(waveIndex) {
  return 20 + 5 * (waveIndex + 1);
}
