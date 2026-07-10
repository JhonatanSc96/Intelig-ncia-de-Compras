/**
 * ui.js — Componentes de interface
 * Renderização de cards, tabela, toasts, alertas, produtos.
 * Toda saída é sanitizada antes de ser injetada no DOM.
 */

const UI = (() => {

  /* ── Toast notifications ─────────────────────────── */
  let _toastTimer = null;

  const toast = (message, type = 'info', duration = 4000) => {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const icons = { info: 'info', success: 'check-circle-2', warning: 'alert-triangle', error: 'x-circle' };
    const colors = { info: 'text-info', success: 'text-success', warning: 'text-warning', error: 'text-danger' };

    const el = document.createElement('div');
    el.className = `toast toast-${type === 'error' ? 'error' : type}`;
    el.innerHTML = `
      <i data-lucide="${icons[type] || 'info'}" class="w-4 h-4 ${colors[type] || ''} flex-shrink-0"></i>
      <span class="flex-1 text-sm">${Utils.sanitize(message)}</span>
      <button onclick="this.parentElement.remove()" class="text-txt-secondary hover:text-txt-primary ml-2">
        <i data-lucide="x" class="w-3.5 h-3.5"></i>
      </button>
    `;
    container.appendChild(el);
    lucide.createIcons({ nodes: [el] });

    setTimeout(() => {
      el.classList.add('removing');
      setTimeout(() => el.remove(), 300);
    }, duration);
  };

  /* ── KPI Cards ───────────────────────────────────── */

  const renderKPIs = (global, stats) => {
    const catTotals = Analytics.categoryTotals(stats);
    
    // Evitar acesso a propriedades indefinidas se stats estiver vazio
    let firstWeekDate = '—';
    let lastWeekDate = '—';
    if (stats && stats.length > 0 && stats[0].weeks && stats[0].weeks.length > 0) {
      firstWeekDate = stats[0].weeks[0]?.label || '—';
      lastWeekDate  = stats[0].weeks[stats[0].weeks.length - 1]?.label || '—';
    }

    Utils.setText('kpi-active-products', Utils.formatNumber(global.activeProducts));
    document.getElementById('kpi-active-products-sub').textContent = `Com histórico registrado`;

    Utils.setText('kpi-categories', Utils.formatNumber(global.categories));
    document.getElementById('kpi-categories-sub').textContent =
      catTotals[0] ? `Líder: ${catTotals[0].category}` : 'Aguardando dados';

    Utils.setText('kpi-weeks', Utils.formatNumber(global.weekCount));
    document.getElementById('kpi-weeks-sub').textContent =
      global.weekCount ? `De ${firstWeekDate} a ${lastWeekDate}` : 'Aguardando dados';

    Utils.setText('kpi-total', Utils.formatNumber(global.totalConsumption));
    const varEl = document.getElementById('kpi-total-sub');
    if (global.weekVariation !== null && !isNaN(global.weekVariation)) {
      const sign = global.weekVariation > 0 ? '+' : '';
      const color = global.weekVariation >= 0 ? 'text-success' : 'text-danger';
      varEl.innerHTML = `<span class="${color}">${sign}${global.weekVariation.toFixed(1)}%</span> vs semana anterior`;
    } else {
      varEl.textContent = 'Histórico completo';
    }
  };

  /* ── Sidebar footer ──────────────────────────────── */

  const renderSidebarFooter = (global) => {
    Utils.setText('sidebar-last-update', Utils.timeAgo(new Date()));
    Utils.setText('sidebar-weeks', Utils.formatNumber(global.weekCount));
    Utils.setText('sidebar-products', Utils.formatNumber(global.activeProducts));
  };

  /* ── Executive Summary ───────────────────────────── */

  const renderExecutiveSummary = (text) => {
    const el = document.getElementById('executive-summary');
    const textEl = document.getElementById('executive-summary-text');
    if (!el || !textEl) return;
    textEl.innerHTML = text; // texto já sanitizado em Insights
    Utils.show(el);
  };

  /* ── Weekly Insights ─────────────────────────────── */

  const renderWeeklyInsights = (insights) => {
    const container = document.getElementById('weekly-insights');
    if (!container) return;
    if (!insights.length) {
      container.innerHTML = '<p class="text-xs text-txt-secondary text-center py-6">Nenhum insight disponível.</p>';
      return;
    }
    container.innerHTML = insights.map(ins => `
      <div class="insight-item ${ins.type}">
        ${ins.text}
      </div>
    `).join('');
  };

  /* ── Smart Table ─────────────────────────────────── */

  let _tableData = [];
  let _tableSortCol = 'total';
  let _tableSortAsc = false;
  let _tableFilter  = '';
  let _tablePage    = 1;
  const TABLE_PAGE_SIZE = 15;

  const setTableData = (stats) => {
    _tableData = stats;
    _tablePage = 1;
    renderTable();
  };

  const renderTable = () => {
    const tbody = document.getElementById('smart-table-body');
    if (!tbody) return;

    // Filtrar
    let data = _tableData.filter(s =>
      !_tableFilter ||
      s.product.toLowerCase().includes(_tableFilter) ||
      s.category.toLowerCase().includes(_tableFilter) ||
      s.code.toLowerCase().includes(_tableFilter)
    );

    // Ordenar
    data = data.sort((a, b) => {
      let va = a[_tableSortCol] ?? 0;
      let vb = b[_tableSortCol] ?? 0;
      if (typeof va === 'string') va = va.toLowerCase();
      if (typeof vb === 'string') vb = vb.toLowerCase();
      if (va < vb) return _tableSortAsc ? -1 : 1;
      if (va > vb) return _tableSortAsc ? 1  : -1;
      return 0;
    });

    // Paginar
    const total = data.length;
    const start = (_tablePage - 1) * TABLE_PAGE_SIZE;
    const paged = data.slice(start, start + TABLE_PAGE_SIZE);

    if (!paged.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center py-10 text-txt-secondary text-xs">Nenhum produto encontrado.</td></tr>`;
      Utils.hide('table-pagination');
      return;
    }

    tbody.innerHTML = paged.map(s => {
      const trend   = s.trend;
      const tIcon   = Utils.trendIcon(trend);
      const tClass  = trend === 'up' ? 'trend-up' : trend === 'down' ? 'trend-down' : 'trend-stable';
      const tLabel  = Utils.trendLabel(trend);
      const badgeClass = Insights.statusBadgeClass(s.status);
      const statusLabel = Insights.statusLabel(s.status);
      const rec     = Insights.quickRecommendation(s);

      return `
        <tr>
          <td class="font-medium text-txt-primary max-w-[180px]">
            <div class="truncate" title="${Utils.sanitize(s.product)}">${Utils.sanitize(s.product)}</div>
            <div class="text-xs text-txt-secondary font-mono">${Utils.sanitize(s.code)}</div>
          </td>
          <td>
            <span class="badge badge-neutral">${Utils.sanitize(s.category || 'Sem categoria')}</span>
          </td>
          <td class="text-right font-medium">${Utils.formatNumber(s.lastWeek)}</td>
          <td class="text-right text-txt-secondary">${Utils.formatDecimal(s.average)}</td>
          <td class="text-center">
            <span class="${tClass} flex items-center justify-center gap-1 text-xs font-medium">
              <i data-lucide="${tIcon}" class="w-3.5 h-3.5"></i>
              <span class="hidden lg:inline">${tLabel.replace(/[⬆⬇➡]\s/,'')}</span>
            </span>
          </td>
          <td class="text-center"><span class="badge ${badgeClass}">${Utils.sanitize(statusLabel)}</span></td>
          <td class="text-xs text-txt-secondary max-w-[200px]">
            <span class="truncate block" title="${Utils.sanitize(rec)}">${Utils.sanitize(rec)}</span>
          </td>
        </tr>
      `;
    }).join('');

    // Pagination
    const pageEl = document.getElementById('table-pagination');
    const infoEl = document.getElementById('table-info');
    if (total > TABLE_PAGE_SIZE) {
      Utils.show(pageEl);
      infoEl.textContent = `${start + 1}–${Math.min(start + TABLE_PAGE_SIZE, total)} de ${total} produtos`;
    } else {
      Utils.hide(pageEl);
    }

    lucide.createIcons({ nodes: [tbody] });
  };

  const sortTable = (col) => {
    if (_tableSortCol === col) {
      _tableSortAsc = !_tableSortAsc;
    } else {
      _tableSortCol = col;
      _tableSortAsc = false;
    }
    _tablePage = 1;
    renderTable();
  };

  const filterTable = (query) => {
    _tableFilter = query.toLowerCase().trim();
    _tablePage = 1;
    renderTable();
  };

  const nextPage = () => {
    const maxPages = Math.ceil(_tableData.length / TABLE_PAGE_SIZE);
    if (_tablePage < maxPages) { _tablePage++; renderTable(); }
  };

  const prevPage = () => {
    if (_tablePage > 1) { _tablePage--; renderTable(); }
  };

  /* ── Alerts ──────────────────────────────────────── */

  const renderAlerts = (alerts) => {
    // Strip na página principal
    const strip = document.getElementById('alerts-strip');
    const list  = document.getElementById('alerts-list');
    // Full list na página de Alertas
    const fullList = document.getElementById('alerts-full-list');
    // Badges na sidebar
    const badge = document.getElementById('badge-alerts');

    const critical = alerts.filter(a => a.level === 'critical' || a.type === 'critical');

    if (alerts.length) {
      Utils.show(strip);
      badge.textContent = alerts.length;
      Utils.show(badge);
    }

    const renderAlertEl = (a) => {
      const levelClass = { critical: 'alert-critical', warning: 'alert-warning', info: 'alert-info', success: 'alert-success' }[a.level || a.type] || 'alert-info';
      const icon = { critical: 'alert-octagon', warning: 'alert-triangle', info: 'info', success: 'check-circle' }[a.level || a.type] || 'info';
      const iconColor = { critical: 'text-danger', warning: 'text-warning', info: 'text-info', success: 'text-success' }[a.level || a.type] || 'text-info';
      return `
        <div class="alert-card ${levelClass}">
          <i data-lucide="${icon}" class="w-4 h-4 ${iconColor} flex-shrink-0 mt-0.5"></i>
          <div>
            <p class="text-sm text-txt-primary">${Utils.sanitize(a.message)}</p>
            ${a.code ? `<p class="text-xs text-txt-secondary mt-0.5">Código: ${Utils.sanitize(a.code)}</p>` : ''}
          </div>
        </div>
      `;
    };

    if (list) list.innerHTML = critical.slice(0, 3).map(renderAlertEl).join('');
    if (fullList) {
      fullList.innerHTML = alerts.length
        ? alerts.map(renderAlertEl).join('')
        : '<p class="text-txt-secondary text-sm">Nenhum alerta encontrado.</p>';
    }

    lucide.createIcons({ nodes: [list, fullList].filter(Boolean) });
  };

  /* ── Recommendations ─────────────────────────────── */

  const renderRecommendations = (recs) => {
    const container = document.getElementById('recommendations-list');
    const badge = document.getElementById('badge-recommendations');
    if (!container) return;

    if (recs.length) {
      badge.textContent = recs.filter(r => r.priority === 'high').length || '';
      if (badge.textContent) Utils.show(badge);
    }

    const priorityLabel = { high: 'Alta prioridade', medium: 'Prioridade média', low: 'Baixa prioridade' };
    const priorityClass = { high: 'text-danger', medium: 'text-warning', low: 'text-txt-secondary' };
    const tIcon = (t) => ({ up: 'trending-up', down: 'trending-down', stable: 'minus' })[t] || 'minus';
    const tColor = (t) => ({ up: 'text-success', down: 'text-danger', stable: 'text-txt-secondary' })[t] || '';

    container.innerHTML = recs.map(r => `
      <div class="recommend-card">
        <div class="w-9 h-9 rounded-xl bg-bg-hover flex items-center justify-center flex-shrink-0">
          <i data-lucide="${tIcon(r.trend)}" class="w-5 h-5 ${tColor(r.trend)}"></i>
        </div>
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-2 mb-1">
            <p class="text-sm font-semibold text-txt-primary truncate">${Utils.sanitize(r.product)}</p>
            <span class="badge badge-neutral flex-shrink-0">${Utils.sanitize(r.category)}</span>
          </div>
          <p class="text-xs font-medium ${priorityClass[r.priority]} mb-1">${priorityLabel[r.priority]}</p>
          <p class="text-xs text-txt-secondary leading-relaxed">${Utils.sanitize(r.message)}</p>
        </div>
      </div>
    `).join('') || '<p class="text-txt-secondary text-sm">Nenhuma recomendação disponível.</p>';

    lucide.createIcons({ nodes: [container] });
  };

  /* ── Products page ───────────────────────────────── */

  let _allProductCards = [];

  const renderProductsPage = (stats) => {
    _allProductCards = stats;
    filterProductsPage('');
  };

  const filterProductsPage = (query) => {
    const container = document.getElementById('products-grid');
    if (!container) return;

    const filtered = query
      ? _allProductCards.filter(s =>
          s.product.toLowerCase().includes(query.toLowerCase()) ||
          s.category.toLowerCase().includes(query.toLowerCase()))
      : _allProductCards;

    container.innerHTML = filtered.map(s => {
      const tIcon  = Utils.trendIcon(s.trend);
      const tClass = s.trend === 'up' ? 'text-success' : s.trend === 'down' ? 'text-danger' : 'text-txt-secondary';

      return `
        <div class="product-card">
          <div class="flex items-start justify-between mb-3">
            <div class="flex-1 min-w-0">
              <p class="text-sm font-semibold text-txt-primary truncate">${Utils.sanitize(s.product)}</p>
              <p class="text-xs text-txt-secondary font-mono">${Utils.sanitize(s.code)}</p>
            </div>
            <span class="badge ${Insights.statusBadgeClass(s.status)} ml-2 flex-shrink-0">${Insights.statusLabel(s.status)}</span>
          </div>
          <p class="text-xs text-txt-secondary mb-3">${Utils.sanitize(s.category || 'Sem categoria')}</p>
          <div class="grid grid-cols-2 gap-2 mb-3">
            <div class="bg-bg-hover rounded-lg p-2">
              <p class="text-xs text-txt-secondary mb-0.5">Média/semana</p>
              <p class="text-sm font-bold text-txt-primary">${Utils.formatDecimal(s.average)}</p>
            </div>
            <div class="bg-bg-hover rounded-lg p-2">
              <p class="text-xs text-txt-secondary mb-0.5">Última semana</p>
              <p class="text-sm font-bold text-txt-primary">${Utils.formatNumber(s.lastWeek)}</p>
            </div>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-xs text-txt-secondary">${Utils.plural(s.weekCount, 'semana', 'semanas')} de histórico</span>
            <span class="${tClass} flex items-center gap-1 text-xs font-medium">
              <i data-lucide="${tIcon}" class="w-3.5 h-3.5"></i>
              ${Utils.trendLabel(s.trend).replace(/[⬆⬇➡]\s/, '')}
            </span>
          </div>
        </div>
      `;
    }).join('');

    lucide.createIcons({ nodes: [container] });
  };

  /* ── Trends page ─────────────────────────────────── */

  const renderTrendsPage = (stats) => {
    const growing = Analytics.topGrowing(stats);
    const falling = Analytics.topFalling(stats);
    const stable  = Analytics.topStable(stats);

    const renderItem = (s, icon, color) => `
      <div class="trend-item">
        <div class="flex-1 min-w-0">
          <p class="text-xs font-medium text-txt-primary truncate">${Utils.sanitize(s.product)}</p>
          <p class="text-xs text-txt-secondary">${Utils.sanitize(s.category)}</p>
        </div>
        <div class="text-right ml-3">
          <p class="text-xs font-bold ${color}">${Utils.formatDecimal(s.average)}</p>
          <i data-lucide="${icon}" class="w-3.5 h-3.5 ${color} ml-auto"></i>
        </div>
      </div>
    `;

    const growEl = document.getElementById('trends-growing');
    const fallEl = document.getElementById('trends-falling');
    const stabEl = document.getElementById('trends-stable');

    if (growEl) growEl.innerHTML = growing.length ? growing.map(s => renderItem(s, 'trending-up', 'text-success')).join('') : '<p class="text-xs text-txt-secondary">Nenhum produto em crescimento.</p>';
    if (fallEl) fallEl.innerHTML = falling.length ? falling.map(s => renderItem(s, 'trending-down', 'text-danger')).join('') : '<p class="text-xs text-txt-secondary">Nenhum produto em queda.</p>';
    if (stabEl) stabEl.innerHTML = stable.length ? stable.map(s => renderItem(s, 'minus', 'text-txt-secondary')).join('') : '<p class="text-xs text-txt-secondary">Nenhum produto estável.</p>';

    lucide.createIcons({ nodes: [growEl, fallEl, stabEl].filter(Boolean) });
  };

  /* ── Category filter dropdowns ───────────────────── */

  const populateCategoryFilters = (stats) => {
    const cats = [...new Set(stats.map(s => s.category).filter(Boolean))].sort();
    const options = '<option value="">Todas as categorias</option>' +
      cats.map(c => `<option value="${Utils.sanitize(c)}">${Utils.sanitize(c)}</option>`).join('');

    ['filter-category', 'chart-temporal-filter', 'consumption-category-filter'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = options;
    });
  };

  /* ── Header update ───────────────────────────────── */

  const setHeaderTitle = (title, subtitle) => {
    Utils.setText('header-title', title);
    Utils.setText('header-subtitle', subtitle || '');
  };

  /* ── Settings page ───────────────────────────────── */

  const renderSettings = () => {
    const urlEl = document.getElementById('settings-current-url');
    if (urlEl) urlEl.textContent = Config.getMaskedUrl();
  };

  const showChangeUrl = () => Utils.show('change-url-form');
  const hideChangeUrl = () => Utils.hide('change-url-form');

  return {
    toast,
    renderKPIs,
    renderSidebarFooter,
    renderExecutiveSummary,
    renderWeeklyInsights,
    setTableData, renderTable, sortTable, filterTable, nextPage, prevPage,
    renderAlerts,
    renderRecommendations,
    renderProductsPage, filterProductsPage,
    renderTrendsPage,
    populateCategoryFilters,
    setHeaderTitle,
    renderSettings,
    showChangeUrl,
    hideChangeUrl,
  };
})();

/* ── Global helpers chamados pelo HTML ─────────────── */
const sortTable   = (col) => UI.sortTable(col);
const filterTable = (q)   => UI.filterTable(q);
const nextPage    = ()    => UI.nextPage();
const prevPage    = ()    => UI.prevPage();
const filterProductsPage  = (q) => UI.filterProductsPage(q);
const showChangeUrl = () => UI.showChangeUrl();
const hideChangeUrl = () => UI.hideChangeUrl();
