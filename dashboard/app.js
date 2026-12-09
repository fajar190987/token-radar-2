// Token Radar dashboard: board, filters, detail view, live tokens, method.
// Reads window.RADAR from ../data.js. No fetch, no network, no framework.
(function () {
  'use strict';
  var D = window.RADAR;
  if (!D) { document.body.innerHTML = '<p style="padding:20px">No data: data.js did not load.</p>'; return; }

  var $ = function (id) { return document.getElementById(id); };
  var rows = D.rows, live = D.live;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function usd(n) {
    if (n == null) return '—';
    if (n >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }
  function pct(n) {
    if (n == null) return '<span class="flat">—</span>';
    var c = n > 0 ? 'up' : n < 0 ? 'down' : 'flat';
    var s = (n > 0 ? '+' : '') + n.toFixed(1) + '%';
    return '<span class="' + c + '">' + s + '</span>';
  }
  function age(a) { return a == null ? '—' : a >= 365 ? (a / 365).toFixed(1) + 'y' : a + 'd'; }

  var state = { tab: 'board', sort: 'rank', dir: 1, q: '', cat: '', chain: '', minTvl: 0, watchOnly: false, sel: null };

  // ---- header stats -------------------------------------------------------
  $('stats').innerHTML = [
    ['<b>' + rows.length + '</b> <span>ranked</span>', ''],
    ['<b>' + D.watchlist_size + '</b> <span>watchlist</span>', ''],
    ['<b>' + D.early_size + '</b> <span>early (below floor)</span>', ''],
    ['<b>' + live.length + '</b> <span>live tokens set aside</span>', ''],
    ['<b>$' + (D.floor_usd / 1e6) + 'M</b> <span>watchlist floor</span>', ''],
    ['<b>' + esc(D.as_of) + '</b> <span>snapshot</span>', ''],
  ].map(function (p) { return '<span class="stat">' + p[0] + '</span>'; }).join('');

  // ---- filter options -----------------------------------------------------
  var cats = [], chains = [];
  rows.forEach(function (r) {
    if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
    r.chains.forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
  });
  cats.sort(); chains.sort();
  cats.forEach(function (c) { $('cat').appendChild(new Option(c, c)); });
  chains.forEach(function (c) { $('chain').appendChild(new Option(c, c)); });
  $('srcLine').textContent = 'Source: ' + D.source + ' · model ' + D.model_version + ' · overall peer multiple ' + D.overall_multiple + '×.';

  // ---- tabs ---------------------------------------------------------------
  function showTab(tab) {
    state.tab = tab;
    ['board', 'live', 'method'].forEach(function (t) {
      $('tab-' + t).hidden = t !== tab;
    });
    document.querySelectorAll('#tabs button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === tab);
    });
    if (tab === 'live') renderLive();
    if (tab === 'method') renderPeers();
  }
  document.querySelectorAll('#tabs button').forEach(function (b) {
    b.addEventListener('click', function () { showTab(b.getAttribute('data-tab')); });
  });

  // ---- board --------------------------------------------------------------
  function filtered() {
    var q = state.q.trim().toLowerCase();
    return rows.filter(function (r) {
      if (state.watchOnly && !r.watchlist) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (r.tvl_usd < state.minTvl) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }
  function cmp(a, b) {
    var k = state.sort, va = a[k], vb = b[k];
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    if (typeof va === 'string') return va.localeCompare(vb);
    return va - vb;
  }
  function renderBoard() {
    var list = filtered().slice().sort(function (a, b) { return cmp(a, b) * state.dir; });
    $('count').innerHTML = 'Showing <b>' + list.length + '</b> of ' + rows.length + ' ranked protocols';
    var html = list.map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '"' + (state.sel === r.slug ? ' class="sel"' : '') + '>' +
        '<td class="rank">' + r.rank + '</td>' +
        '<td class="name">' + esc(r.name) + (r.watchlist ? '<span class="wl">WATCHLIST</span>' : '') +
          '<span class="sub2">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td>' + esc(r.chains.slice(0, 2).join(', ') || '—') + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '') + '</td>' +
        '<td class="num">' + usd(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + age(r.age_days) + '</td>' +
        '<td class="num"><b>' + usd(r.implied_value_usd) + '</b></td>' +
        '<td class="num">' + r.peer_multiple.toFixed(2) + '×</td></tr>';
    }).join('');
    $('rows').innerHTML = html || '<tr><td colspan="9" style="text-align:center;color:var(--muted)">No protocols match these filters.</td></tr>';
    document.querySelectorAll('#rows tr[data-slug]').forEach(function (tr) {
      tr.addEventListener('click', function () { select(tr.getAttribute('data-slug')); });
    });
  }
  document.querySelectorAll('#board thead th[data-sort]').forEach(function (th) {
    th.addEventListener('click', function () {
      var k = th.getAttribute('data-sort');
      if (state.sort === k) state.dir = -state.dir;
      else { state.sort = k; state.dir = k === 'rank' || k === 'name' ? 1 : -1; }
      renderBoard();
    });
  });
  $('q').addEventListener('input', function (e) { state.q = e.target.value; renderBoard(); });
  $('cat').addEventListener('change', function (e) { state.cat = e.target.value; renderBoard(); });
  $('chain').addEventListener('change', function (e) { state.chain = e.target.value; renderBoard(); });
  $('minTvl').addEventListener('change', function (e) { state.minTvl = +e.target.value; renderBoard(); });
  $('watchOnly').addEventListener('change', function (e) { state.watchOnly = e.target.checked; renderBoard(); });
  $('reset').addEventListener('click', function () {
    state.q = ''; state.cat = ''; state.chain = ''; state.minTvl = 0; state.watchOnly = false;
    $('q').value = ''; $('cat').value = ''; $('chain').value = ''; $('minTvl').value = '0'; $('watchOnly').checked = false;
    renderBoard();
  });

  // ---- detail -------------------------------------------------------------
  function select(slug) {
    var r = null;
    for (var i = 0; i < rows.length; i++) if (rows[i].slug === slug) { r = rows[i]; break; }
    if (!r) return;
    state.sel = slug;
    var d = $('detail');
    var steps = (r.farm_steps || []).map(function (s) {
      var m = s.match(/^(.*?) Cost: (.*?)\. Time: (.*?)\.?$/);
      if (!m) return '<li>' + esc(s) + '</li>';
      return '<li>' + esc(m[1]) + '<br><span class="cost">' + esc(m[2]) + '</span><span class="time">' + esc(m[3]) + '</span></li>';
    }).join('');
    d.innerHTML =
      '<h2>' + esc(r.name) + (r.watchlist ? '<span class="wl">WATCHLIST</span>' : '') + '</h2>' +
      '<p class="meta">#' + r.rank + ' · ' + esc(r.slug) + ' · ' + esc(r.category || 'no category') + ' · ' +
      esc(r.chains.join(', ') || '—') + ' · tracked since ' + esc(r.listed_at || 'unknown') + ' · records no token</p>' +
      '<h3>Implied value — how it is built</h3>' +
      '<div class="calc">' +
      '<div><span>TVL</span><b>' + usd(r.tvl_usd) + '</b></div>' +
      '<div><span>Peer multiple (' + (r.peer_count ? r.peer_count + ' peers' : 'fallback') + ')</span><b>× ' + r.peer_multiple.toFixed(2) + '</b></div>' +
      '<div><span>Growth ×</span><b>' + r.growth_multiplier.toFixed(2) + '</b></div>' +
      '<div><span>Maturity ×</span><b>' + r.maturity_multiplier.toFixed(2) + '</b></div>' +
      '<div><span>Chain ×</span><b>' + r.chain_multiplier.toFixed(2) + '</b></div>' +
      '<div><span>Implied value</span><b class="big">' + usd(r.implied_value_usd) + '</b></div>' +
      '</div>' +
      '<h3>Farm plan — 7 steps</h3><ol class="steps">' + steps + '</ol>' +
      '<p class="note">“Records no token” means the DefiLlama record carries none — never that the protocol has none. ' +
      'The implied value is this entry\u2019s own claim, not a promise of a launch.</p>';
    d.hidden = false;
    renderBoard();
    // Instant jump (not smooth): a screenshot taken right after load must show the panel.
    d.scrollIntoView({ behavior: 'auto', block: 'start' });
  }

  // ---- live view ----------------------------------------------------------
  function renderLive() {
    $('liverows').innerHTML = live.map(function (p, i) {
      return '<tr><td class="num">' + (i + 1) + '</td>' +
        '<td class="name">' + esc(p.name) + '<span class="sub2">' + esc(p.slug) + '</span></td>' +
        '<td>' + esc(p.category || '—') + '</td>' +
        '<td>' + esc(p.chains.slice(0, 2).join(', ') || '—') + '</td>' +
        '<td class="num">' + usd(p.tvl_usd) + '</td>' +
        '<td class="num"><b>' + usd(p.mcap_usd) + '</b></td>' +
        '<td class="num">' + (p.mcap_per_tvl == null ? '—' : p.mcap_per_tvl.toFixed(2) + '×') + '</td>' +
        '<td class="num">' + pct(p.change_7d) + '</td></tr>';
    }).join('');
  }

  // ---- method view --------------------------------------------------------
  function renderPeers() {
    $('peerrows').innerHTML = D.peers.map(function (p) {
      return '<tr><td>' + esc(p.category) + '</td><td class="num">' + p.peers + '</td><td class="num">' + p.median_multiple.toFixed(3) + '×</td></tr>';
    }).join('');
    $('fallbackNote').textContent = 'Categories with fewer than ' + D.model.min_peers + ' live peers fall back to the all-category median of ' +
      D.overall_multiple + '×. Multiples are clamped to [' + D.model.multiple_floor + ', ' + D.model.multiple_cap + '].';
  }

  // ---- deep links: #tab=live|method, #detail=<slug>, #cat=<name>, #watchlist=1, #q=<text>
  (function hash() {
    var h = location.hash.replace(/^#/, '');
    if (!h) return;
    var parts = h.split('&'), kv = {};
    parts.forEach(function (p) { var i = p.indexOf('='); if (i > 0) kv[p.slice(0, i)] = decodeURIComponent(p.slice(i + 1)); });
    if (kv.tab) showTab(kv.tab);
    if (kv.cat) { state.cat = kv.cat; $('cat').value = kv.cat; }
    if (kv.watchlist === '1') { state.watchOnly = true; $('watchOnly').checked = true; }
    if (kv.q) { state.q = kv.q; $('q').value = kv.q; }
    renderBoard();
    if (kv.detail) select(kv.detail);
  })();

  renderBoard();
})();
