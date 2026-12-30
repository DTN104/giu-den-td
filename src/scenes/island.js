import Phaser from 'phaser';

// Vị trí trên tranh island.webp, theo hệ tọa độ khung nhìn 960 × 480.
const lamps = [
  [211, 141],
  [292, 252],
  [421, 343],
  [510, 93],
  [605, 181],
  [727, 295],
];
const falls = [
  [165, 416, 24],
  [383, 406, 12],
  [686, 407, 17],
];

export function animateIsland(scene) {
  const rnd = new Phaser.Math.RandomDataGenerator(['island']);
  const lights = [
    [125, 97, 0xa248ff, 80],
    [860, 309, 0xffac37, 77],
    ...lamps.map(([x, y]) => [x, y, 0xffac35, 54]),
  ];
  for (const [x, y, color, size] of lights) {
    const glow = scene.light(x, y, size, color).setAlpha(0.22);
    scene.tweens.add({
      targets: glow,
      alpha: 0.55,
      duration: rnd.between(950, 2200),
      yoyo: true,
      repeat: -1,
      ease: 'Sine.InOut',
    });
  }

  // Các vệt sáng rơi nhanh dần và tan ở chân thác.
  for (const [x, y, width] of falls) {
    for (let i = 0; i < 12; i++) {
      const start = x + rnd.between(-width / 2, width / 2);
      const glint = scene.light(start, y, 3, 0x95eaff).setAlpha(0);
      scene.tweens.add({
        targets: glint,
        x: start + (x < 480 ? -4 : 4),
        y: 482,
        scaleY: 0.6,
        alpha: { value: 0.68, ease: 'Sine.InOut' },
        duration: rnd.between(650, 1000),
        delay: rnd.between(0, 1200),
        ease: 'Quad.In',
        repeat: -1,
      });
    }
  }

  // Cánh hoa gần máy quay rơi qua phía trước nhân vật, cánh ở xa nằm sau.
  for (let i = 0; i < 30; i++) {
    const [x, y] = rnd.pick([
      [83, 8],
      [62, 238],
      [864, 192],
    ]);
    const size = rnd.realInRange(0.55, 1.4);
    const petal = scene.add
      .ellipse(x + rnd.between(-60, 60), y + rnd.between(-22, 22), 5 * size, 2 * size, 0xffaecb)
      .setDepth(size > 1 ? 520 : 1)
      .setAlpha(0);
    const startX = petal.x,
      startY = petal.y;
    scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: rnd.between(4200, 7800) / size,
      delay: rnd.between(0, 5500),
      repeat: -1,
      onUpdate(tween) {
        const t = tween.getValue();
        petal
          .setPosition(startX + 105 * t + 15 * Math.sin(11 * t), startY + 112 * t - 6 * Math.sin(15 * t))
          .setRotation(7 * t + i)
          .setAlpha(0.85 * Math.sin(Math.PI * t));
      },
    });
  }
}
