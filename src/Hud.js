import { TOWERS, TOWER_GROUPS, skillText, TARGET_LABELS, WAVES } from './rules/data.js';
import { waveSummary, earlyBonus, upgradeCost, sellValue, towerStats } from './rules/sim.js';
import { towerFrame } from './towerArt.js';

const $ = (selector) => document.querySelector(selector);
const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const dps = (stats) => number.format(stats.damage * stats.rate);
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
    this.group = 0;
    $('#groups').innerHTML = TOWER_GROUPS.map(
      ({ name, types }) => `<button>${name}<small>${types.length}</small></button>`,
    ).join('');
    this.groups = [...document.querySelectorAll('#groups button')];
    this.groups.forEach((button, index) => {
      listen(button, 'click', () => {
        this.group = index;
        this.hover = null;
        play.cancel();
      });
    });
    $('#shop').innerHTML = TOWER_GROUPS.map(({ types }, group) =>
      types
        .map((type, i) => {
          const { name, cost, role, color } = TOWERS[type];
          return `<button class="tower${types.length % 2 && i === types.length - 1 ? ' wide' : ''}" data-type="${type}" data-group="${group}" style="--tint:${color}50" aria-label="${name}, ${cost} vàng, ${role}">
        <img src="${this.icons[type]}" alt="">
        <span><strong>${name}</strong><small>${role}</small><span class="price"><img src="${this.icons.coin}" alt="Vàng">${cost}</span></span>
        <kbd>${i + 1}</kbd></button>`;
        })
        .join(''),
    ).join('');
    this.cards = [...document.querySelectorAll('.tower')];
    this.cards.forEach((card) => {
      const type = card.dataset.type;
      listen(card, 'click', () => play.toggleBuild(type));
      listen(card, 'pointerenter', (e) => {
        if (e.pointerType === 'mouse') this.hover = type;
      });
      listen(card, 'pointerleave', () => {
        this.hover = null;
      });
    });
    listen($('#upgrade'), 'pointerenter', (e) => {
      if (e.pointerType === 'mouse') this.previewUpgrade = true;
    });
    listen($('#upgrade'), 'pointerleave', () => {
      this.previewUpgrade = false;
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
    if (!selected) this.previewUpgrade = false;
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
      this.group,
      this.previewUpgrade,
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
    this.groups.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === this.group));
    });
    if (selected) this.inspect(selected);
    else {
      $('#shop').style.setProperty('--count', TOWER_GROUPS[this.group].types.length);
      this.cards.forEach((card) => {
        const type = card.dataset.type;
        card.hidden = Number(card.dataset.group) !== this.group;
        card.disabled = s.gold < TOWERS[type].cost;
        card.setAttribute('aria-pressed', String(p.buildType === type));
      });
    }

    let hint = s.towers.length
      ? 'Chọn tháp đã xây để nâng cấp hoặc bán.'
      : 'Đặt tháp cạnh đường để chặn ma vào đền.';
    if (selected) {
      const preview = this.previewUpgrade && upgradeCost(selected) !== null;
      const level = selected.level + Number(preview);
      hint = (preview ? 'Cấp ' + level + ' · ' : '') + skillText(selected.type, level);
    } else if (p.buildType) hint = skillText(p.buildType);
    else if (this.hover) hint = skillText(this.hover);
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
    const maxed = cost === null;
    const nextStats = maxed ? null : towerStats({ ...tower, level: tower.level + 1 });
    const damageRate = nextStats ? `${dps(stats)} → ${dps(nextStats)}` : dps(stats);
    const portrait = this.icons[towerFrame(tower.type, tower.level)];
    if ($('#portrait').src !== portrait) $('#portrait').src = portrait;
    set('#name', def.name + ' · Cấp ' + tower.level);
    set(
      '#details',
      `Sát thương ${number.format(stats.damage)} · ${number.format(stats.rate)}/giây\nTầm ${Math.round(stats.range)} · DPS ${damageRate}`,
    );
    $('#upgrade').classList.toggle('final-upgrade', tower.level === 2);
    const next = $('#next-portrait');
    next.hidden = maxed;
    $('#upgrade kbd').hidden = maxed;
    if (!maxed) {
      const preview = this.icons[towerFrame(tower.type, tower.level + 1)];
      if (next.src !== preview) next.src = preview;
    }
    set('#upgrade-label', maxed ? 'Đã đạt' : 'Lên cấp ' + (tower.level + 1));
    set('#upgrade strong', maxed ? 'Cấp tối đa' : cost + ' vàng');
    $('#upgrade').disabled = cost === null || this.play.state.gold < cost;
    set('#sell strong', '+' + sellValue(tower) + ' vàng');
    set('#mode strong', def.pulse ? 'Cả vùng' : TARGET_LABELS[tower.mode]);
    $('#mode').disabled = !!def.pulse;
  }
}
