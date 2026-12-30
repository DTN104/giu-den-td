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
export const BOUNTY_GROWTH = 1.02;
// Giáp dày dần theo đợt: tháp yếu nâng cấp không còn thay được tháp xuyên giáp, phá giáp.
export const ARMOR_GROWTH = 1.05;

// Cấp tháp: hệ số sát thương, tầm bắn, và giá nâng cấp tính theo giá gốc.
export const LEVELS = [
  { damage: 1, range: 1, cost: 0 },
  { damage: 1.6, range: 1.08, cost: 1.5 },
  { damage: 2.3, range: 1.16, cost: 2.5 },
];

export const TOWER_GROUPS = [
  { name: 'Cơ bản', types: ['lantern', 'drum', 'bell', 'bow'] },
  { name: 'Nguyên tố', types: ['storm', 'lotus', 'ice', 'fire'] },
  { name: 'Binh khí', types: ['fan', 'crossbow', 'cannon'] },
  { name: 'Linh thú', types: ['tiger', 'fox', 'dragon'] },
];
export const TOWER_ORDER = TOWER_GROUPS.flatMap((group) => group.types);

// skill là thông số riêng của kỹ năng tại từng cấp. Mô tả và chiến đấu cùng đọc một nguồn.
export const TOWERS = {
  lantern: {
    color: '#dc4327',
    name: 'Đèn lồng',
    role: 'Bắn nhanh',
    cost: 50,
    damage: 8,
    rate: 1.25,
    range: 130,
    skill: [1, 2, 3],
    describe: (n) => (n === 1 ? 'Bắn nhanh từng mục tiêu' : `Mỗi phát thứ 3 gây sát thương ×${n}`),
  },
  drum: {
    color: '#ed7530',
    name: 'Trống',
    role: 'Sát thương lan',
    cost: 90,
    damage: 10,
    rate: 0.6,
    range: 110,
    skill: [52, 66, 82],
    describe: (n) => `Nổ lan trong bán kính ${n}`,
  },
  bell: {
    color: '#ffc227',
    name: 'Chuông',
    role: 'Làm chậm',
    cost: 70,
    damage: 2,
    rate: 1,
    range: 105,
    pulse: true,
    slowFor: 1.5,
    skill: [50, 60, 70],
    describe: (n) => `Làm chậm cả vùng ${n}% trong 1,5 giây`,
  },
  bow: {
    color: '#19cbb5',
    name: 'Cung thần',
    role: 'Xuyên giáp',
    cost: 120,
    damage: 40,
    rate: 0.4,
    range: 210,
    pierce: true,
    skill: [0, 60, 120],
    describe: (n) => (n ? `Xuyên giáp, +${n}% sát thương lên ma có giáp` : 'Tầm xa, bỏ qua mọi giáp'),
  },

  storm: {
    color: '#b55aff',
    name: 'Tháp sét',
    role: 'Sét dây chuyền',
    cost: 110,
    damage: 11,
    rate: 0.85,
    range: 135,
    jump: 95,
    skill: [3, 4, 5],
    describe: (n) => `Sét truyền qua tối đa ${n} mục tiêu`,
  },
  lotus: {
    color: '#91ed4d',
    name: 'Sen độc',
    role: 'Trúng độc',
    cost: 80,
    damage: 5,
    rate: 0.9,
    range: 140,
    duration: 3,
    skill: [6, 11, 19],
    describe: (n) => `Độc gây ${n} sát thương/giây trong 3 giây`,
  },
  ice: {
    color: '#419df8',
    name: 'Tháp băng',
    role: 'Đóng băng',
    cost: 90,
    damage: 13,
    rate: 0.75,
    range: 130,
    skill: [0.55, 0.85, 1.15],
    describe: (n) => `Đóng băng ${n.toLocaleString('vi-VN')} giây, ngắn hơn với boss`,
  },
  fire: {
    color: '#ff4b13',
    name: 'Lò lửa',
    role: 'Thiêu đốt',
    cost: 120,
    damage: 11,
    rate: 0.7,
    range: 115,
    duration: 2,
    splash: 55,
    skill: [3, 6, 10],
    describe: (n) => `Đốt cả vùng, ${n} sát thương/giây trong 2 giây`,
  },

  fan: {
    color: '#44e7cf',
    name: 'Quạt gió',
    role: 'Đa mục tiêu',
    cost: 100,
    damage: 7,
    rate: 1.1,
    range: 125,
    skill: [3, 4, 5],
    describe: (n) => `Phóng gió vào tối đa ${n} ma cùng lúc`,
  },
  crossbow: {
    color: '#baeb49',
    name: 'Liên nỏ',
    role: 'Bắn dồn',
    cost: 80,
    damage: 5,
    rate: 2.5,
    range: 115,
    skill: [15, 25, 35],
    describe: (n) => `Bắn cùng ma +${n}% mỗi phát, tối đa 4 lần`,
  },
  cannon: {
    color: '#f49531',
    name: 'Đại pháo',
    role: 'Phá giáp',
    cost: 110,
    damage: 26,
    rate: 0.55,
    range: 165,
    duration: 4,
    skill: [2, 4, 6],
    describe: (n) => `Giảm ${n} giáp mục tiêu trong 4 giây`,
  },

  tiger: {
    color: '#ffd888',
    name: 'Bạch Hổ',
    role: 'Kết liễu',
    cost: 100,
    damage: 18,
    rate: 1,
    range: 95,
    skill: [12, 20, 28],
    describe: (n) => `Kết liễu khi máu ≤ ${n}% (boss nhận ×2)`,
  },
  fox: {
    color: '#ff5fa4',
    name: 'Linh Hồ',
    role: 'Đánh dấu',
    cost: 90,
    damage: 10,
    rate: 1.1,
    range: 145,
    duration: 3,
    skill: [20, 35, 50],
    describe: (n) => `Ma bị đánh dấu nhận thêm ${n}% trong 3 giây`,
  },
  dragon: {
    color: '#49fca8',
    name: 'Thanh Long',
    role: 'Săn boss',
    cost: 150,
    damage: 20,
    rate: 0.75,
    range: 170,
    pierce: true,
    skill: [3, 5, 7],
    describe: (n) => `Cộng ${n}% máu hiện tại, tối đa +200% sát thương`,
  },
};

export function skillText(type, level = 1) {
  const def = TOWERS[type];
  return def.describe(def.skill[level - 1]);
}

// armor: trừ thẳng vào mỗi phát bắn (tối thiểu còn 1), trừ khi tháp xuyên giáp.
export const ENEMIES = {
  wisp: { name: 'Ma trơi', hp: 30, speed: 55, bounty: 5, leak: 1, armor: 0, radius: 11 },
  runner: { name: 'Ma chạy', hp: 18, speed: 105, bounty: 4, leak: 1, armor: 0, radius: 9 },
  swarm: { name: 'Ma con', hp: 10, speed: 70, bounty: 2, leak: 1, armor: 0, radius: 7 },
  armored: { name: 'Ma giáp', hp: 90, speed: 40, bounty: 10, leak: 2, armor: 5, radius: 13 },
  boss: { name: 'Quỷ vương', hp: 800, speed: 30, bounty: 60, leak: 5, armor: 2, radius: 19 },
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
  { groups: [{ type: 'wisp', count: 16, spacing: 0.7 }, { type: 'swarm', count: 20, spacing: 0.3 }] },
  { groups: [{ type: 'armored', count: 6, spacing: 1.6 }] },
  { groups: [{ type: 'runner', count: 22, spacing: 0.4 }] },
  { groups: [{ type: 'armored', count: 5, spacing: 1.6 }, { type: 'wisp', count: 14, spacing: 0.6 }] },
  { groups: [{ type: 'boss', count: 1, spacing: 1 }, { type: 'swarm', count: 20, spacing: 0.3 }] },
  { groups: [{ type: 'runner', count: 20, spacing: 0.4 }, { type: 'armored', count: 6, spacing: 1.3 }] },
  { groups: [{ type: 'swarm', count: 40, spacing: 0.22 }] },
  { groups: [{ type: 'armored', count: 10, spacing: 1.2 }] },
  { groups: [{ type: 'wisp', count: 16, spacing: 0.5 }, { type: 'runner', count: 24, spacing: 0.3 }, { type: 'armored', count: 8, spacing: 1.0 }] },
  { groups: [{ type: 'boss', count: 3, spacing: 6 }, { type: 'swarm', count: 30, spacing: 0.25 }] },
];

export function clearBonus(waveIndex) {
  return 20 + 5 * (waveIndex + 1);
}
