import test from 'node:test';
import assert from 'node:assert/strict';
import { COLS, ROWS, TILE } from '../rules/data.js';
import { cellCenter, PATH } from '../rules/sim.js';
import { pickCell, project, rangeOutline } from './projection.js';

test('every projected tile can be selected at its center and near all four corners', () => {
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const { x, y } = cellCenter(c, r);
      for (const dx of [-23, 0, 23])
        for (const dy of [-23, 0, 23]) {
          const point = project(x + dx, y + dy);
          assert.deepEqual(pickCell(point.x, point.y), { c, r });
        }
    }
  }
});

test('sky, sides and cliffs are outside the board', () => {
  for (const [x, y] of [
    [480, 50],
    [5, 120],
    [951, 210],
    [827, 90],
    [480, 420],
  ]) {
    assert.equal(pickCell(x, y), null);
  }
});

test('the six turns stay aligned with the painted road', () => {
  const bends = [
    [276, 107],
    [237, 299],
    [456, 299],
    [460, 138],
    [650, 138],
    [678, 339],
  ];
  PATH.slice(1, -1).forEach(({ x, y }, i) => {
    const p = project(x, y);
    assert.ok(Math.hypot(p.x - bends[i][0], p.y - bends[i][1]) < 6);
  });
});

test('height offsets and range follow the depth of the ground', () => {
  const x = (COLS * TILE) / 2;
  const far = project(x, 24),
    near = project(x, 456);
  assert.ok(far.scale < near.scale);
  assert.ok(project(x, 456, 30).y < near.y);
  const ring = rangeOutline(x, 240, 130);
  assert.deepEqual(ring[0], project(x + 130, 240));
  assert.deepEqual(ring[20], project(x, 370));
});
