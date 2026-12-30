// Xuất dữ liệu đợt ma thành spec cho td_curve_check.py của skill tower-defense.
// `npm run --silent curve > waves.json` rồi chạy python3 <skill>/scripts/td_curve_check.py waves.json
import { WAVES, ENEMIES, TOWERS, START_GOLD, BOUNTY_GROWTH, clearBonus } from '../src/rules/data.js';
import { enemyHp, enemyArmor } from '../src/rules/sim.js';

const ref = TOWERS.lantern;
const refDamage = ref.damage;

const spec = {
  start_gold: START_GOLD,
  tower: { cost: ref.cost, dps: ref.damage * ref.rate },
  // Quãng đường (px) mà tuyến phòng thủ điển hình phủ được; cùng đơn vị với speed (px/s).
  kill_zone: 700,
  efficiency: 0.6,
  waves: WAVES.map((wave, index) => ({
    clear_bonus: clearBonus(index),
    groups: wave.groups.map((g) => {
      const def = ENEMIES[g.type];
      return {
        hp: enemyHp(g.type, index),
        count: g.count,
        speed: def.speed,
        spacing: g.spacing,
        bounty: Math.round(def.bounty * BOUNTY_GROWTH ** index),
        // Giáp trừ thẳng, quy về tỉ lệ so với tháp tham chiếu.
        armor: process.argv.includes("--countered") ? 0 : Math.min(0.9, enemyArmor(g.type, index) / refDamage),
      };
    }),
  })),
};

console.log(JSON.stringify(spec, null, 2));
