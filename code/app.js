const COINS = [
  { id: 'bitcoin',       symbol: 'BTC', name: 'Bitcoin',    icon: '₿',  color: '#F7931A', rank: 1 },
  { id: 'ethereum',      symbol: 'ETH', name: 'Ethereum',   icon: 'Ξ',  color: '#627EEA', rank: 2 },
  { id: 'tether',        symbol: 'USDT',name: 'Tether',     icon: '₮',  color: '#26A17B', rank: 3 },
  { id: 'binancecoin',   symbol: 'BNB', name: 'BNB',        icon: '◈',  color: '#F0B90B', rank: 4 },
  { id: 'solana',        symbol: 'SOL', name: 'Solana',     icon: '◎',  color: '#9945FF', rank: 5 },
  { id: 'ripple',        symbol: 'XRP', name: 'XRP',        icon: '✕',  color: '#00AAE4', rank: 6 },
  { id: 'usd-coin',      symbol: 'USDC',name: 'USD Coin',   icon: '$',  color: '#2775CA', rank: 7 },
  { id: 'staked-ether',  symbol: 'STETH',name:'stETH',      icon: 'Ξ',  color: '#00A3FF', rank: 8 },
  { id: 'cardano',       symbol: 'ADA', name: 'Cardano',    icon: '₳',  color: '#0D1E2D', rank: 9 },
  { id: 'avalanche-2',   symbol: 'AVAX',name: 'Avalanche',  icon: '▲',  color: '#E84142', rank: 10 },
  { id: 'dogecoin',      symbol: 'DOGE',name: 'Dogecoin',   icon: 'Ð',  color: '#C2A633', rank: 11 },
  { id: 'chainlink',     symbol: 'LINK',name: 'Chainlink',  icon: '⬡',  color: '#2A5ADA', rank: 12 },
];

let coinsData = {};
let sparklineCharts = {};
let mainChartInstance = null;
let selectedCoin = null;
let selectedRange = 1;
let selectedChartType = 'line';

// ─── FORMAT HELPERS ────────────────────────────────────────────────────────
function fmtPrice(n) {
  if (n === null || n === undefined) return '—';
  if (n >= 1) return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return '$' + n.toFixed(6);
}

function fmtBig(n) {
  if (!n) return '—';
  if (n >= 1e12) return '$' + (n/1e12).toFixed(2) + 'T';
  if (n >= 1e9)  return '$' + (n/1e9).toFixed(2) + 'B';
  if (n >= 1e6)  return '$' + (n/1e6).toFixed(2) + 'M';
  return '$' + n.toLocaleString();
}

function fmtChange(n) {
  if (n === null || n === undefined) return '—';
  return (n >= 0 ? '+' : '') + n.toFixed(2) + '%';
}

// ─── FETCH MARKET DATA ─────────────────────────────────────────────────────
async function fetchMarketData() {
  const ids = COINS.map(c => c.id).join(',');
  const url = `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${ids}&order=market_cap_desc&per_page=20&page=1&sparkline=true&price_change_percentage=1h,24h,7d`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('API error');
  return res.json();
}

async function fetchGlobal() {
  const res = await fetch('https://api.coingecko.com/api/v3/global');
  if (!res.ok) return null;
  return res.json();
}

async function fetchHistory(coinId, days) {
  const url = `https://api.coingecko.com/api/v3/coins/${coinId}/market_chart?vs_currency=usd&days=${days}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('History error');
  return res.json();
}

// ─── DEMO DATA (fallback) ──────────────────────────────────────────────────
function demoData() {
  const prices = { BTC:67843, ETH:3521, USDT:1.00, BNB:612, SOL:178, XRP:0.61, USDC:1.00, STETH:3510, ADA:0.46, AVAX:38, DOGE:0.16, LINK:18 };
  return COINS.map(c => ({
    id: c.id, symbol: c.symbol, name: c.name,
    current_price: prices[c.symbol] ?? 1,
    market_cap: Math.random() * 1e12 + 1e9,
    total_volume: Math.random() * 5e10,
    price_change_percentage_24h: (Math.random() - 0.45) * 20,
    price_change_percentage_7d_in_currency: (Math.random() - 0.45) * 30,
    price_change_percentage_1h_in_currency: (Math.random() - 0.5) * 4,
    high_24h: prices[c.symbol] * 1.05,
    low_24h: prices[c.symbol] * 0.95,
    market_cap_rank: c.rank,
    circulating_supply: Math.random() * 1e9,
    sparkline_in_7d: { price: Array.from({length: 168}, (_,i) => prices[c.symbol] * (1 + (Math.random()-0.48)*0.03)) }
  }));
}

function demoHistory(days) {
  const pts = [];
  const now = Date.now();
  const step = (days * 86400000) / 200;
  let price = 50000 + Math.random() * 20000;
  for (let i = 0; i < 200; i++) {
    price *= (1 + (Math.random() - 0.49) * 0.015);
    pts.push([now - (200 - i) * step, price]);
  }
  return { prices: pts };
}

// ─── RENDER COINS ──────────────────────────────────────────────────────────
function renderCoins(data) {
  data.forEach(d => { coinsData[d.id] = d; });

  const grid = document.getElementById('coinsGrid');
  grid.innerHTML = '';

  COINS.forEach(coinMeta => {
    const d = coinsData[coinMeta.id];
    if (!d) return;

    const change = d.price_change_percentage_24h ?? 0;
    const isUp = change >= 0;

    const card = document.createElement('div');
    card.className = 'coin-card' + (selectedCoin?.id === coinMeta.id ? ' active' : '');
    card.id = 'card-' + coinMeta.id;
    card.innerHTML = `
      <div class="coin-header">
        <div class="coin-icon-wrap">
          <div class="coin-icon" style="background:${coinMeta.color}22; color:${coinMeta.color}; border:1px solid ${coinMeta.color}44;">${coinMeta.icon}</div>
          <div class="coin-name-block">
            <div class="symbol">${coinMeta.symbol}</div>
            <div class="name">${coinMeta.name}</div>
          </div>
        </div>
        <div class="coin-rank">#${d.market_cap_rank ?? coinMeta.rank}</div>
      </div>
      <div class="coin-price">${fmtPrice(d.current_price)}</div>
      <div class="coin-change-row">
        <div class="change-badge ${isUp ? 'up' : 'down'}">${isUp ? '▲' : '▼'} ${fmtChange(change)}</div>
        <div class="coin-volume">Vol: ${fmtBig(d.total_volume)}</div>
      </div>
      <div class="sparkline-wrap">
        <canvas id="spark-${coinMeta.id}"></canvas>
      </div>
    `;
    card.addEventListener('click', () => openDetail(coinMeta));
    grid.appendChild(card);

    // Render sparkline
    setTimeout(() => renderSparkline(coinMeta, d), 10);
  });
}

function renderSparkline(coinMeta, d) {
  const ctx = document.getElementById('spark-' + coinMeta.id);
  if (!ctx) return;
  if (sparklineCharts[coinMeta.id]) sparklineCharts[coinMeta.id].destroy();

  const prices = d.sparkline_in_7d?.price ?? [];
  const isUp = (d.price_change_percentage_24h ?? 0) >= 0;
  const color = isUp ? '#00e899' : '#ff3d6b';

  sparklineCharts[coinMeta.id] = new Chart(ctx, {
    type: 'line',
    data: {
      labels: prices.map((_, i) => i),
      datasets: [{ data: prices, borderColor: color, borderWidth: 1.5, pointRadius: 0, fill: false, tension: 0.4 }]
    },
    options: {
      animation: false,
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      scales: { x: { display: false }, y: { display: false } }
    }
  });
}

// ─── DETAIL PANEL ──────────────────────────────────────────────────────────
async function openDetail(coinMeta) {
  selectedCoin = { ...coinMeta, id: coinMeta.id };

  // Update active card
  document.querySelectorAll('.coin-card').forEach(c => c.classList.remove('active'));
  const card = document.getElementById('card-' + coinMeta.id);
  if (card) card.classList.add('active');

  const d = coinsData[coinMeta.id] ?? {};
  const change = d.price_change_percentage_24h ?? 0;
  const isUp = change >= 0;

  // Header
  document.getElementById('detailIcon').textContent = coinMeta.icon;
  document.getElementById('detailIcon').style.cssText = `width:52px;height:52px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:26px;background:${coinMeta.color}22;color:${coinMeta.color};border:1px solid ${coinMeta.color}55;`;
  document.getElementById('detailSymbol').textContent = coinMeta.symbol;
  document.getElementById('detailName').textContent = coinMeta.name;
  document.getElementById('detailPrice').textContent = fmtPrice(d.current_price);
  const changeEl = document.getElementById('detailChange');
  changeEl.textContent = fmtChange(change) + ' (24h)';
  changeEl.className = 'detail-change ' + (isUp ? 'up' : 'down');

  // Stats
  renderStats(d, coinMeta);
  renderIndicators(d);

  // Show panel
  const panel = document.getElementById('detailPanel');
  panel.classList.add('visible');
  panel.scrollIntoView({ behavior: 'smooth', block: 'start' });

  // Load chart
  await loadMainChart(coinMeta, selectedRange, selectedChartType);
}

function renderStats(d, coinMeta) {
  const stats = [
    { label: 'MÁXIMO 24H',  value: fmtPrice(d.high_24h) },
    { label: 'MÍNIMO 24H',  value: fmtPrice(d.low_24h) },
    { label: 'CAP. MERCADO', value: fmtBig(d.market_cap) },
    { label: 'VOLUMEN 24H', value: fmtBig(d.total_volume) },
    { label: 'CAMBIO 1H',   value: fmtChange(d.price_change_percentage_1h_in_currency) },
    { label: 'CAMBIO 7D',   value: fmtChange(d.price_change_percentage_7d_in_currency) },
    { label: 'SUMINISTRO',  value: d.circulating_supply ? (d.circulating_supply/1e6).toFixed(2)+'M' : '—' },
    { label: 'RANKING',     value: '#' + (d.market_cap_rank ?? '?') },
  ];
  document.getElementById('statsRow').innerHTML = stats.map(s => `
    <div class="stat-box">
      <div class="stat-label">${s.label}</div>
      <div class="stat-value">${s.value}</div>
    </div>
  `).join('');
}

function renderIndicators(d) {
  const change24h = d.price_change_percentage_24h ?? 0;
  const change7d = d.price_change_percentage_7d_in_currency ?? 0;

  // Fear/greed simulator based on price change
  const fearGreed = Math.min(100, Math.max(0, 50 + change24h * 2 + change7d));
  const fgLabel = fearGreed < 25 ? 'MIEDO EXTREMO' : fearGreed < 45 ? 'MIEDO' : fearGreed < 55 ? 'NEUTRO' : fearGreed < 75 ? 'CODICIA' : 'CODICIA EXTREMA';
  const fgColor = fearGreed < 45 ? '#ff3d6b' : fearGreed < 55 ? '#f7b731' : '#00e899';

  // Volume vs market cap ratio
  const volRatio = d.total_volume && d.market_cap ? Math.min(100, (d.total_volume / d.market_cap) * 100) : 30;

  // 7d momentum
  const momentum = Math.min(100, Math.max(0, 50 + (change7d ?? 0) * 1.5));

  document.getElementById('indicatorsRow').innerHTML = `
    <div class="indicator-box">
      <div class="indicator-title">🧠 ÍNDICE MIEDO/CODICIA</div>
      <div class="indicator-bar-track">
        <div class="indicator-bar-fill" style="width:${fearGreed}%;background:${fgColor};"></div>
      </div>
      <div class="indicator-labels"><span>Miedo</span><span style="color:${fgColor};font-weight:700">${fgLabel}</span><span>Codicia</span></div>
    </div>
    <div class="indicator-box">
      <div class="indicator-title">📊 RATIO VOLUMEN/CAP</div>
      <div class="indicator-bar-track">
        <div class="indicator-bar-fill" style="width:${volRatio.toFixed(1)}%;background:var(--accent);"></div>
      </div>
      <div class="indicator-labels"><span>0%</span><span style="color:var(--accent)">${volRatio.toFixed(1)}%</span><span>100%</span></div>
    </div>
    <div class="indicator-box">
      <div class="indicator-title">⚡ MOMENTUM 7D</div>
      <div class="indicator-bar-track">
        <div class="indicator-bar-fill" style="width:${momentum}%;background:${momentum > 50 ? '#00e899' : '#ff3d6b'};"></div>
      </div>
      <div class="indicator-labels"><span>Bajista</span><span style="color:${momentum>50?'#00e899':'#ff3d6b'}">${momentum.toFixed(0)}%</span><span>Alcista</span></div>
    </div>
  `;
}

async function loadMainChart(coinMeta, days, chartType) {
  let histData;
  try {
    histData = await fetchHistory(coinMeta.id, days);
  } catch (e) {
    histData = demoHistory(days);
  }

  const prices = histData.prices ?? [];
  const labels = prices.map(p => {
    const d = new Date(p[0]);
    return days <= 1 ? d.toLocaleTimeString('es', {hour:'2-digit',minute:'2-digit'})
         : days <= 30 ? d.toLocaleDateString('es', {day:'2-digit',month:'short'})
         : d.toLocaleDateString('es', {month:'short',year:'2-digit'});
  });
  const values = prices.map(p => p[1]);

  const isUp = (coinsData[coinMeta.id]?.price_change_percentage_24h ?? 0) >= 0;
  const lineColor = isUp ? '#00e899' : '#ff3d6b';

  const ctx = document.getElementById('mainChart');
  if (!ctx) return;
  if (mainChartInstance) mainChartInstance.destroy();

  const gradient = ctx.getContext('2d').createLinearGradient(0, 0, 0, 320);
  gradient.addColorStop(0, lineColor + '33');
  gradient.addColorStop(1, lineColor + '00');

  // Choose dataset config based on chart type
  let type = chartType === 'bar' ? 'bar' : 'line';
  let dataset = {
    label: coinMeta.symbol + ' / USD',
    data: values,
    borderColor: lineColor,
    borderWidth: chartType === 'bar' ? 0 : 2,
    pointRadius: 0,
    tension: 0.4,
    fill: chartType === 'area',
    backgroundColor: chartType === 'area' ? gradient : (chartType === 'bar' ? lineColor + '88' : 'transparent'),
  };

  mainChartInstance = new Chart(ctx, {
    type,
    data: {
      labels,
      datasets: [dataset]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 400 },
      interaction: { intersect: false, mode: 'index' },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#0d1220',
          borderColor: '#ffffff15',
          borderWidth: 1,
          titleColor: '#8892a4',
          bodyColor: '#e8eaf0',
          titleFont: { family: 'Space Mono', size: 10 },
          bodyFont: { family: 'Space Mono', size: 13 },
          callbacks: {
            label: ctx => ' ' + fmtPrice(ctx.raw)
          }
        }
      },
      scales: {
        x: {
          grid: { color: 'rgba(255,255,255,0.03)' },
          ticks: {
            color: '#4a5568',
            font: { family: 'Space Mono', size: 10 },
            maxTicksLimit: 8,
            maxRotation: 0,
          },
          border: { color: 'rgba(255,255,255,0.06)' }
        },
        y: {
          position: 'right',
          grid: { color: 'rgba(255,255,255,0.03)' },
          ticks: {
            color: '#4a5568',
            font: { family: 'Space Mono', size: 10 },
            callback: v => fmtPrice(v)
          },
          border: { color: 'rgba(255,255,255,0.06)' }
        }
      }
    }
  });
}

// ─── GLOBAL STATS ──────────────────────────────────────────────────────────
async function updateGlobal() {
  try {
    const g = await fetchGlobal();
    const d = g?.data ?? {};
    document.getElementById('sumMarketCap').textContent = fmtBig(d.total_market_cap?.usd);
    document.getElementById('sumVolume').textContent = fmtBig(d.total_volume?.usd);
    document.getElementById('sumBtcDom').textContent = (d.market_cap_percentage?.btc ?? 0).toFixed(1) + '%';
    document.getElementById('sumCoins').textContent = (d.active_cryptocurrencies ?? '—').toLocaleString();
    document.getElementById('sumMarkets').textContent = (d.markets ?? '—').toLocaleString();
  } catch(e) {
    document.getElementById('sumMarketCap').textContent = '$2.43T';
    document.getElementById('sumVolume').textContent = '$98.5B';
    document.getElementById('sumBtcDom').textContent = '52.1%';
    document.getElementById('sumCoins').textContent = '13,284';
    document.getElementById('sumMarkets').textContent = '1,056';
  }
}

// ─── REFRESH ALL ───────────────────────────────────────────────────────────
async function refreshAll() {
  const btn = document.getElementById('refreshBtn');
  btn.classList.add('spinning');
  document.getElementById('errorMsg').style.display = 'none';

  try {
    const [data] = await Promise.all([fetchMarketData(), updateGlobal()]);
    renderCoins(data);
    if (selectedCoin) {
      const d = coinsData[selectedCoin.id];
      if (d) {
        document.getElementById('detailPrice').textContent = fmtPrice(d.current_price);
        const change = d.price_change_percentage_24h ?? 0;
        const changeEl = document.getElementById('detailChange');
        changeEl.textContent = fmtChange(change) + ' (24h)';
        changeEl.className = 'detail-change ' + (change >= 0 ? 'up' : 'down');
        renderStats(d, selectedCoin);
        renderIndicators(d);
      }
    }
    document.getElementById('lastUpdate').textContent = 'Actualizado ' + new Date().toLocaleTimeString('es');
  } catch(e) {
    document.getElementById('errorMsg').style.display = 'block';
    renderCoins(demoData());
    document.getElementById('lastUpdate').textContent = 'Demo — ' + new Date().toLocaleTimeString('es');
  }

  btn.classList.remove('spinning');
}

// ─── RANGE TABS ────────────────────────────────────────────────────────────
document.getElementById('rangeTabs').addEventListener('click', async e => {
  const btn = e.target.closest('.range-tab');
  if (!btn) return;
  document.querySelectorAll('.range-tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  selectedRange = parseInt(btn.dataset.range);
  if (selectedCoin) await loadMainChart(selectedCoin, selectedRange, selectedChartType);
});

// ─── CHART TYPE TABS ───────────────────────────────────────────────────────
document.querySelector('.chart-type-tabs').addEventListener('click', async e => {
  const btn = e.target.closest('.chart-type-btn');
  if (!btn) return;
  document.querySelectorAll('.chart-type-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  selectedChartType = btn.dataset.type;
  if (selectedCoin) await loadMainChart(selectedCoin, selectedRange, selectedChartType);
});

// ─── INIT ──────────────────────────────────────────────────────────────────
(async () => {
  // Render skeletons
  const grid = document.getElementById('coinsGrid');
  grid.innerHTML = COINS.map(() => `
    <div class="coin-card" style="pointer-events:none">
      <div class="loading-skeleton" style="height:20px;width:60%;margin-bottom:12px;"></div>
      <div class="loading-skeleton" style="height:28px;width:80%;margin-bottom:10px;"></div>
      <div class="loading-skeleton" style="height:14px;width:50%;"></div>
    </div>
  `).join('');

  await refreshAll();

  // Auto-refresh every 60s
  setInterval(refreshAll, 60000);
})();