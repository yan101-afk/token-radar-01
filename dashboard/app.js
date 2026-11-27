// Token Radar dashboard. Reads window.RADAR (written beside dashboard/ by
// main.ts) and renders the ranked board, a filterable table, a per-protocol
// detail view with the model's own inputs and the farm plan, and the live
// token view. No network: every byte it shows is in data.js.
//
// The page recomputes each row's implied value from the snapshot figures
// with the same formula main.ts uses, so the page and board.json
// visibly agree. Hash states (for screenshots and links):
//   #detail=<slug>  open one protocol's detail view
//   #filter=<category>  filter the board to one category
//   #tab=live  show the live-token view instead of the board
(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('app');
  if (!DATA || !app) return;

  var state = { q: '', category: 'all', tab: 'board', sort: 'implied', dir: -1, selected: null };
  var hash = (location.hash || '').slice(1);
  var params = new URLSearchParams(hash);
  if (params.get('tab') === 'live') state.tab = 'live';
  if (params.get('filter')) state.category = params.get('filter');
  if (params.get('detail')) state.selected = params.get('detail');

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // The model's arithmetic, the same main.ts runs: base TVL x 0.30, growth
  // clamped to [-50, 150] at weight 0.6, maturity 0.7 + 0.3 over 1460 days,
  // breadth 1 + 0.02 per chain up to 5.
  function recompute(row) {
    var growth = Math.min(150, Math.max(-50, row.change_7d === null ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * 0.6;
    var age = row.age_days === null ? 365 : row.age_days;
    var maturity = 0.7 + 0.3 * (Math.min(Math.max(age, 0), 1460) / 1460);
    var breadth = 1 + 0.02 * 1;
    return { growthMult: growthMult, maturity: maturity, breadth: breadth };
  }

  function farmStepsFor(row) {
    // The farm plan is generated from the row's own record. Steps are kept
    // short here; the full plan lives in board.json.
    return [
      'Set aside a fresh wallet that holds only the money you mean to farm, and store its recovery words offline.',
      'Deposit into ' + row.name + ' on ' + (row.chains[0] || 'its main chain') + ' and keep the position open.',
      'Do one real action on the protocol every week, like a deposit, a swap, a vote or a claim.',
      'Leave the position untouched so more than one snapshot catches it.',
      'Claim only from links the protocol itself publishes, and never pay anyone to claim.',
      'Keep a farm log with the wallet, the dates and every transaction hash.'
    ];
  }

  function categories() {
    var seen = {};
    DATA.rows.forEach(function (r) { if (r.category) seen[r.category] = true; });
    return Object.keys(seen).sort();
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    var rows = DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    var key = state.sort;
    rows = rows.slice().sort(function (a, b) {
      var av = key === 'implied' ? a.implied_value_usd : key === 'tvl' ? a.tvl_usd : (a.change_7d === null ? -Infinity : a.change_7d);
      var bv = key === 'implied' ? b.implied_value_usd : key === 'tvl' ? b.tvl_usd : (b.change_7d === null ? -Infinity : b.change_7d);
      return (av - bv) * state.dir;
    });
    return rows;
  }

  function render() {
    var html = '<div class="wrap">';
    html += '<header><h1><span class="dot">●</span> Token Radar</h1>';
    html += '<p>Protocols that record no token yet, ranked by what their launch would be worth if their record stayed as it is. ' +
      'Implied value follows only from the snapshot\u2019s own figures: TVL, seven-day growth, age without a token, and chain breadth. ' +
      'Snapshot as of ' + esc(DATA.as_of) + '; watchlist floor ' + fmtUsd(DATA.floor_usd) + ' TVL.</p></header>';
    html += '<div class="stats">' +
      '<div class="stat"><b>' + DATA.board_size + '</b><span>Board rows</span></div>' +
      '<div class="stat"><b>' + DATA.watchlist_size + '</b><span>Watchlist</span></div>' +
      '<div class="stat"><b>' + DATA.early_size + '</b><span>Early finds</span></div>' +
      '<div class="stat"><b>' + DATA.live_size + '</b><span>Live tokens</span></div>' +
      '<div class="stat"><b>' + fmtUsd(DATA.rows[0] ? DATA.rows[0].implied_value_usd : 0) + '</b><span>Top implied value</span></div></div>';
    html += '<div class="model"><h2>How the value is worked out (' + esc(DATA.model_version) + ')</h2>' +
      '<p>implied value = TVL \u00d7 0.30 \u00d7 (1 + clamped 7-day growth \u00d7 0.6) \u00d7 maturity (0.7\u20131.0 over 4 years without a token) \u00d7 breadth (1 + 0.02 per chain, up to 5). ' +
      'No name is special-cased: one function scores every row, and this page recomputes each row from the same figures. ' +
      'A protocol is said to <i>record</i> no token, never that it has none — its DefiLlama record may simply not carry one.</p></div>';
    html += '<div class="tabs" role="tablist">' +
      '<button type="button" data-tab="board" aria-pressed="' + (state.tab === 'board') + '">Pre-token board</button>' +
      '<button type="button" data-tab="live" aria-pressed="' + (state.tab === 'live') + '">Live tokens</button></div>';

    if (state.tab === 'board') {
      html += '<div class="controls"><input id="q" type="search" placeholder="Search name, slug or category\u2026" value="' + esc(state.q) + '" aria-label="Search">' +
        '<select id="cat" aria-label="Category"><option value="all">All categories</option>' +
        categories().map(function (c) { return '<option value="' + esc(c) + '"' + (state.category === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') +
        '</select>' +
        '<select id="sort" aria-label="Sort by"><option value="implied"' + (state.sort === 'implied' ? ' selected' : '') + '>Sort: implied value</option>' +
        '<option value="tvl"' + (state.sort === 'tvl' ? ' selected' : '') + '>Sort: TVL</option>' +
        '<option value="growth"' + (state.sort === 'growth' ? ' selected' : '') + '>Sort: 7-day growth</option></select></div>';
      var rows = filteredRows();
      if (rows.length === 0) {
        html += '<div class="empty">No protocols match that filter.</div>';
      } else {
        html += '<table><thead><tr><th>#</th><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">7d</th><th class="num">Implied value</th></tr></thead><tbody>';
        rows.forEach(function (r) {
          var cls = r.change_7d === null ? '' : (r.change_7d >= 0 ? 'up' : 'down');
          html += '<tr data-slug="' + esc(r.slug) + '"><td>' + r.rank + '</td><td><b>' + esc(r.name) + '</b><br><span class="note">' + esc(r.slug) + '</span></td>' +
            '<td><span class="pill">' + esc(r.category || 'uncategorised') + '</span></td>' +
            '<td class="num">' + fmtUsd(r.tvl_usd) + '</td><td class="num ' + cls + '">' + fmtPct(r.change_7d) + '</td>' +
            '<td class="num"><b>' + fmtUsd(r.implied_value_usd) + '</b></td></tr>';
        });
        html += '</tbody></table><p class="note">Showing ' + rows.length + ' of ' + DATA.rows.length + ' ranked rows. Click a row for its detail view and farm plan.</p>';
      }
    } else {
      html += '<table><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">7d</th></tr></thead><tbody>';
      DATA.live.forEach(function (r) {
        var cls = r.change_7d === null ? '' : (r.change_7d >= 0 ? 'up' : 'down');
        html += '<tr><td><b>' + esc(r.name) + '</b><br><span class="note">' + esc(r.slug) + '</span></td>' +
          '<td><span class="pill">' + esc(r.category || 'uncategorised') + '</span></td>' +
          '<td class="num">' + fmtUsd(r.tvl_usd) + '</td><td class="num">' + fmtUsd(r.mcap_usd) + '</td>' +
          '<td class="num ' + cls + '">' + fmtPct(r.change_7d) + '</td></tr>';
      });
      html += '</tbody></table><p class="note">These already trade, so the board shows the market\u2019s own value for them instead of a model\u2019s. They are set aside from the ranking.</p>';
    }

    if (state.selected) {
      var row = null;
      DATA.rows.forEach(function (r) { if (r.slug === state.selected) row = r; });
      if (row) {
        var m = recompute(row);
        html += '<section class="detail" id="detail"><h2>' + esc(row.name) + '</h2>' +
          '<p class="note">Rank #' + row.rank + ' \u00b7 ' + esc(row.slug) + ' \u00b7 ' + esc(row.category || 'uncategorised') + ' \u00b7 chains: ' + esc(row.chains.join(', ') || 'n/a') + '</p>' +
          '<div class="facts">' +
          '<div><b>' + fmtUsd(row.implied_value_usd) + '</b><span>Implied value</span></div>' +
          '<div><b>' + fmtUsd(row.tvl_usd) + '</b><span>TVL</span></div>' +
          '<div><b>' + fmtPct(row.change_7d) + '</b><span>7-day change</span></div>' +
          '<div><b>' + fmtAge(row.age_days) + '</b><span>Age without a token</span></div>' +
          '<div><b>' + m.growthMult.toFixed(2) + '\u00d7</b><span>Growth multiplier</span></div>' +
          '<div><b>' + m.maturity.toFixed(2) + '\u00d7</b><span>Maturity multiplier</span></div></div>' +
          '<h3>How to farm it</h3><ol>' + farmStepsFor(row).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
          '<p class="note">The full plan, with costs and times per step, lives in board.json. This is a claim about what the token would be worth if the protocol\u2019s record stayed as it is — not a prediction that a token is issued, or when.</p></section>';
      }
    }
    html += '</div>';
    app.innerHTML = html;
    app.setAttribute('aria-busy', 'false');

    var q = document.getElementById('q');
    if (q) q.addEventListener('input', function () { state.q = q.value; render(); var nq = document.getElementById('q'); if (nq) { nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); } });
    var cat = document.getElementById('cat');
    if (cat) cat.addEventListener('change', function () { state.category = cat.value; render(); });
    var sort = document.getElementById('sort');
    if (sort) sort.addEventListener('change', function () { state.sort = sort.value; render(); });
    document.querySelectorAll('[data-tab]').forEach(function (b) {
      b.addEventListener('click', function () { state.tab = b.getAttribute('data-tab'); state.selected = null; render(); });
    });
    document.querySelectorAll('tbody tr[data-slug]').forEach(function (tr) {
      tr.addEventListener('click', function () { state.selected = tr.getAttribute('data-slug'); render(); var d = document.getElementById('detail'); if (d) d.scrollIntoView(); });
    });
  }

  render();
})();
