/* Subnet Pulse — read-only dashboard. Data comes from data/subnets.json. */

export function formatNum(n, digits = 0) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '—';
  return Number(n).toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

export function formatTao(n) {
  const v = Number(n) || 0;
  if (Math.abs(v) >= 1_000_000) return formatNum(v / 1_000_000, 2) + 'M';
  if (Math.abs(v) >= 1_000) return formatNum(v / 1_000, 1) + 'K';
  return formatNum(v, 2);
}

export function formatPrice(n) {
  const v = Number(n) || 0;
  if (v === 0) return '—';
  if (v < 0.001) return v.toFixed(6);
  if (v < 1) return v.toFixed(4);
  return v.toFixed(3);
}

export function topBy(subnets, key, count = 12) {
  return [...subnets].filter(s => s.netuid !== 0).sort((a, b) => b[key] - a[key]).slice(0, count);
}

export function sortSubnets(subnets, key, dir) {
  const mul = dir === 'asc' ? 1 : -1;
  return [...subnets].sort((a, b) => (Number(a[key]) - Number(b[key])) * mul);
}

export function computeKpis(data) {
  const subnets = data.subnets || [];
  const nonRoot = subnets.filter(s => s.netuid !== 0);
  const prices = nonRoot.map(s => s.price_tao).filter(p => p > 0).sort((a, b) => a - b);
  const median = prices.length ? prices[Math.floor(prices.length / 2)] : 0;
  const newest = nonRoot.reduce((m, s) => Math.max(m, s.registered_at || 0), 0);
  return {
    count: subnets.length,
    nonRoot: nonRoot.length,
    totalStake: data.totals?.stake_tao || subnets.reduce((a, s) => a + s.stake_tao, 0),
    totalVolume: data.totals?.volume_tao || subnets.reduce((a, s) => a + s.volume_tao, 0),
    medianPrice: median,
    newestBlock: newest,
  };
}

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text) node.textContent = text;
  return node;
}

function renderKpis(data) {
  const k = computeKpis(data);
  const items = [
    ['Active subnets', formatNum(k.count), `root #0 + ${formatNum(k.nonRoot)} subnets`],
    ['Total stake', formatTao(k.totalStake) + ' TAO', 'SubtensorModule.SubnetTAO'],
    ['Total volume', formatTao(k.totalVolume) + ' TAO', 'SubtensorModule.SubnetVolume'],
    ['Median alpha price', formatPrice(k.medianPrice) + ' TAO', 'non-root subnets, > 0'],
  ];
  const root = document.getElementById('kpis');
  root.replaceChildren();
  for (const [label, value, sub] of items) {
    const card = el('div', { class: 'kpi' });
    card.append(el('div', { class: 'label' }, label), el('div', { class: 'value' }, value), el('div', { class: 'sub' }, sub));
    root.append(card);
  }
}

function renderBars(targetId, rows, key, extraClass = '') {
  const root = document.getElementById(targetId);
  root.replaceChildren();
  const max = Math.max(...rows.map(r => Number(r[key]) || 0), 1);
  for (const s of rows) {
    const row = el('div', { class: 'bar-row ' + extraClass });
    const track = el('div', { class: 'bar-track' });
    const fill = el('div', { class: 'bar-fill' });
    fill.style.width = Math.max(2, (Number(s[key]) / max) * 100).toFixed(2) + '%';
    track.append(fill);
    row.append(el('span', { class: 'bar-label' }, '#' + s.netuid), track, el('span', { class: 'bar-value' }, formatTao(s[key])));
    root.append(row);
  }
}

let state = { data: null, filter: '', sortKey: 'stake_tao', sortDir: 'desc' };

function renderTable() {
  const tbody = document.getElementById('tbody');
  if (!state.data) return;
  let rows = state.data.subnets || [];
  if (state.filter) rows = rows.filter(s => String(s.netuid).includes(state.filter));
  rows = sortSubnets(rows, state.sortKey, state.sortDir);
  tbody.replaceChildren();
  for (const s of rows) {
    const tr = el('tr');
    const cells = [
      '#' + s.netuid,
      formatNum(s.stake_tao, 2),
      formatNum(s.volume_tao, 2),
      formatPrice(s.price_tao),
      formatNum(s.tempo),
      formatNum(s.max_validators),
      formatNum(s.burn_tao, 4),
      formatNum(s.immunity_period),
    ];
    for (const c of cells) tr.append(el('td', {}, c));
    tbody.append(tr);
  }
}

function render(data) {
  state.data = data;
  document.getElementById('block-meta').textContent = 'block ' + formatNum(data.block);
  document.getElementById('time-meta').textContent = 'snapshot ' + (data.fetched_at || '—');
  renderKpis(data);
  renderBars('chart-stake', topBy(data.subnets, 'stake_tao'), 'stake_tao');
  renderBars('chart-volume', topBy(data.subnets, 'volume_tao'), 'volume_tao', 'volume');
  renderTable();
}

async function load() {
  const btn = document.getElementById('reload');
  btn.disabled = true;
  try {
    const res = await fetch('data/subnets.json?ts=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    render(await res.json());
  } catch (e) {
    document.getElementById('block-meta').textContent = 'failed to load snapshot: ' + e.message;
  } finally {
    btn.disabled = false;
  }
}

if (typeof document !== 'undefined') {
  document.getElementById('reload').addEventListener('click', load);
  document.getElementById('filter').addEventListener('input', e => {
    state.filter = e.target.value.trim().replace(/^#/, '');
    renderTable();
  });
  for (const th of document.querySelectorAll('th[data-sort]')) {
    th.addEventListener('click', () => {
      const key = th.getAttribute('data-sort');
      if (state.sortKey === key) state.sortDir = state.sortDir === 'desc' ? 'asc' : 'desc';
      else { state.sortKey = key; state.sortDir = 'desc'; }
      renderTable();
    });
  }
  load();
}
