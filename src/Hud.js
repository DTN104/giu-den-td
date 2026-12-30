import { TOWERS, TOWER_ORDER, TARGET_LABELS, WAVES } from './rules/data.js';
import { waveSummary, earlyBonus, upgradeCost, sellValue, towerStats } from './rules/sim.js';

const $ = (selector) => document.querySelector(selector);
const roles = { lantern: 'Bắn nhanh', drum: 'Sát thương lan', bell: 'Làm chậm', bow: 'Xuyên giáp' };
const tints = ['#d644265c', '#f678274d', '#ffc22740', '#22dac448'];
const set = (selector, text) => {
  const el = $(selector);
  if (el.textContent !== String(text)) el.textContent = text;
};

export default class Hud {
  constructor(play) {
    this.play = play;
    this.icons = play.registry.get('icons');
    this.dialog = $('dialog');
    const events = new AbortController();
    const listen = (node, event, fn) => node.addEventListener(event, fn, { signal: events.signal });
    const click = (selector, fn) => listen($(selector), 'click', fn);
    play.events.once('shutdown', () => {
      events.abort();
      this.dialog.close();
    });
    for (const el of document.querySelectorAll('[data-icon]')) el.src = this.icons[el.dataset.icon];
    set('#total', '/ ' + WAVES.length);
    set('#waves', WAVES.length);
    $('#segments').innerHTML = '<i></i>'.repeat(WAVES.length);
    $('#shop').innerHTML = TOWER_ORDER.map((type, i) => {
      const { name, cost, role } = TOWERS[type];
      return `<button class="tower" style="--tint:${tints[i]}" aria-label="${name}, ${cost} vàng, ${role}">
        <img src="${this.icons[type]}" alt="">
        <span><strong>${name}</strong><small>${roles[type]}</small><span class="price"><img src="${this.icons.coin}" alt="Vàng">${cost}</span></span>
        <kbd>${i + 1}</kbd></button>`;
    }).join('');
    this.cards = [...document.querySelectorAll('.tower')];
    this.cards.forEach((card, i) => {
      listen(card, 'click', () => play.toggleBuild(TOWER_ORDER[i]));
      listen(card, 'pointerenter', (e) => {
        if (e.pointerType === 'mouse') this.hover = TOWER_ORDER[i];
      });
      listen(card, 'pointerleave', () => {
        this.hover = null;
      });
    });

    click('#speed', () => play.cycleSpeed());
    click('#start', () => play.doCallWave());
    click('#upgrade', () => play.doUpgrade());
    click('#mode', () => play.doCycleMode());
    click('#sell', () => play.doSell());
    click('#close', () => play.cancel());
    click('#cancel', () => play.cancel());
    click('#help', () => this.open('help'));
    click('#pause', () => this.open('pause'));
    click('#resume', () => this.resume());
    listen(this.dialog, 'cancel', (e) => {
      e.preventDefault();
      if (!play.ended) this.resume();
    });
    // Sau khi bấm chuột, phím cách vẫn dùng để gọi đợt.
    listen($('#arena'), 'click', (e) => {
      if (e.detail > 0) e.target.closest('button')?.blur();
    });
    this.refresh();
  }

  open(kind) {
    const p = this.play,
      s = p.state;
    p.paused = true;
    p.hover = null;
    this.hover = null;
    p.tweens.pauseAll();
    set('#heading', { pause: 'Tạm dừng', help: 'Cách chơi', won: 'Đền bình yên!', lost: 'Đền thất thủ' }[kind]);
    $('#instructions').hidden = kind !== 'help';
    $('#summary').hidden = kind === 'help';
    set(
      '#summary',
      (kind === 'won' ? 'Còn ' + s.lives + ' mạng' : 'Đợt ' + (s.waveIndex + 1) + '/' + WAVES.length) +
        ' · Đã hạ ' +
        s.kills +
        ' ma',
    );
    set('#resume', p.ended ? 'Chơi lại' : 'Tiếp tục');
    $('#resume').disabled = p.ended;
    this.dialog.showModal();
    this.dialog.scrollTop = 0;
  }

  resume() {
    const p = this.play;
    if (p.ended) {
      if (p.canRestart) p.scene.restart();
      return;
    }
    this.dialog.close();
    p.paused = false;
    p.tweens.resumeAll();
  }

  enableRestart() {
    $('#resume').disabled = false;
  }

  refresh() {
    const p = this.play,
      s = p.state;
    const selected = p.selectedTower();
    const remaining = s.spawnQueue.length + s.enemies.length;
    const bonus = earlyBonus(s);
    const signature = [
      s.gold,
      s.lives,
      s.phase,
      s.waveIndex,
      bonus,
      remaining,
      p.speed,
      p.buildType,
      selected?.id,
      selected?.level,
      selected?.mode,
      this.hover,
      this.message,
    ].join('|');
    if (this.last === signature) return;
    this.last = signature;
    set('#gold', s.gold);
    set('#lives', s.lives);
    set('#wave', Math.min(s.waveIndex + 1, WAVES.length));
    Array.from($('#segments').children).forEach((el, i) => el.classList.toggle('lit', i <= s.waveIndex));
    set('#speed b', p.speed + '×');
    $('#speed').classList.toggle('active', p.speed > 1);
    const active = s.phase === 'wave';
    const index = s.waveIndex + Number(active);
    if (this.previewIndex !== index || this.active !== active) {
      this.previewIndex = index;
      this.active = active;
      const groups = waveSummary(index);
      $('#preview').innerHTML = !groups.length
        ? 'Đợt cuối'
        : (active ? 'Đợt sau' : 'Sắp tới') +
          groups.map((g) => `<span><img src="${this.icons[g.type]}" alt="">${g.count} ${g.name}</span>`).join('');
    }

    $('#shop').hidden = !!selected;
    $('#inspect').hidden = !selected;
    $('#cancel').hidden = !p.buildType;
    if (selected) this.inspect(selected);
    else
      this.cards.forEach((card, i) => {
        const type = TOWER_ORDER[i];
        card.disabled = s.gold < TOWERS[type].cost;
        card.setAttribute('aria-pressed', String(p.buildType === type));
      });

    let hint = 'Đặt tháp cạnh đường để chặn ma vào đền.';
    if (selected) hint = TOWERS[selected.type].role;
    else if (this.hover && !p.buildType) {
      const def = TOWERS[this.hover];
      hint = def.role + ' · Sát thương ' + def.damage + ' · Tầm ' + def.range;
    } else if (p.buildType) hint = TOWERS[p.buildType].name + ' · Chọn ô sáng để xây.';
    else if (s.towers.length) hint = 'Chọn tháp đã xây để nâng cấp hoặc bán.';
    set('#hint', this.message || hint);
    $('#start').disabled = active;
    $('#start svg').toggleAttribute('hidden', active);
    set('#start strong span', active ? 'Đợt ' + (s.waveIndex + 1) : bonus ? 'Gọi sớm' : 'Bắt đầu');
    set(
      '#start small',
      active ? 'Còn ' + remaining + ' ma' : bonus ? '+' + bonus + ' vàng · Tự gọi sau ' + bonus + 's' : 'Space',
    );
    $('#start small').classList.toggle('shortcut', !active && !bonus);
  }

  inspect(tower) {
    const def = TOWERS[tower.type],
      stats = towerStats(tower);
    const cost = upgradeCost(tower);
    if ($('#portrait').src !== this.icons[tower.type]) $('#portrait').src = this.icons[tower.type];
    set('#name', def.name + ' · Cấp ' + tower.level);
    set(
      '#details',
      `Sát thương ${+stats.damage.toFixed(1)} · ${stats.rate}/giây\nTầm bắn ${Math.round(stats.range)}`,
    );
    set('#upgrade strong', cost === null ? 'Tối đa' : cost + ' vàng');
    $('#upgrade').disabled = cost === null || this.play.state.gold < cost;
    set('#sell strong', '+' + sellValue(tower) + ' vàng');
    set('#mode strong', def.pulse ? 'Cả vùng' : TARGET_LABELS[tower.mode]);
    $('#mode').disabled = !!def.pulse;
  }
}
