// app.js — Orquestrador principal da aplicação
// Responsabilidades:
//   * Inicialização e carregamento de dados da planilha
//   * Gerenciamento de navegação entre páginas
//   * Atualização de componentes UI (KPIs, tabelas, gráficos, insights, alertas, recomendações)
//   * Funções auxiliares de pesquisa, filtros e exportação
//   * Controle de atualização (cool‑down) e segurança da URL

const App = (() => {
  // ---------- Estado global ----------
  let sheetUrl = null;               // URL da planilha armazenada em localStorage
  let rawRecords = [];               // registros brutos do histórico
  let productsMap = new Map();       // código → metadados (aba Produtos)
  let enriched = { filtered: [], alerts: [] };
  let grouped = { weeks: [], byProduct: new Map() };
  let stats = [];                    // ProductStats[] computados
  let global = {};                    // Métricas globais

  // ---------- Utilitários ----------
  const showSetup = () => {
    document.getElementById('setup-screen').classList.remove('hidden');
    document.getElementById('app').classList.add('hidden');
  };

  const hideSetup = () => {
    document.getElementById('setup-screen').classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');
  };

  const showLoading = () => {
    document.getElementById('loading-screen').classList.remove('hidden');
  };
  const hideLoading = () => {
    document.getElementById('loading-screen').classList.add('hidden');
  };

  // ---------- Inicialização ----------
  const init = async () => {
    // Configuração pré‑existente?
    if (!Config.isConfigured()) {
      showSetup();
      return;
    }
    sheetUrl = Config.load(); // agora retorna objeto { type, data }
    hideSetup();
    await loadAllData();
  };

  // ---------- Manipulação de Upload (Setup) ----------
  let fileContentToSave = null;

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const nameLabel = document.getElementById('setup-file-name');
    if (nameLabel) nameLabel.textContent = file.name;
    const reader = new FileReader();
    reader.onload = (e) => {
      fileContentToSave = e.target.result;
    };
    reader.readAsText(file);
  };

  const setupConnect = () => {
    const urlInput = document.getElementById('setup-url').value;
    const errorMsg = document.getElementById('setup-url-error');
    
    if (fileContentToSave) {
      if (!Config.saveFile(fileContentToSave)) {
         UI.toast('Erro ao salvar o arquivo CSV. O arquivo pode ser muito grande.', 'error');
         return;
      }
    } else {
      const validation = Config.validate(urlInput);
      if (!validation.valid) {
        if (errorMsg) {
          errorMsg.textContent = validation.error;
          errorMsg.classList.remove('hidden');
        }
        return;
      }
      Config.saveUrl(urlInput);
    }
    
    if (errorMsg) errorMsg.classList.add('hidden');
    init();
  };

  // ---------- Carregamento de dados ----------
  const loadAllData = async () => {
    try {
      showLoading();
      // 1️⃣ Histórico
      const { records, errors: historyErrors } = await GoogleSheets.loadHistory(sheetUrl);
      rawRecords = records;
      // 2️⃣ Produtos (opcional)
      productsMap = await GoogleSheets.loadProducts(sheetUrl);
      // 3️⃣ Enriquecimento + alertas de dados
      enriched = GoogleSheets.enrichAndFilter(rawRecords, productsMap);
      // 4️⃣ Agrupamento por semana / produto
      grouped = GoogleSheets.groupData(enriched.filtered);
      // 5️⃣ Cálculo de estatísticas
      stats = Analytics.calcAllProducts(grouped.byProduct, grouped.weeks);
      // 6️⃣ Métricas globais
      global = Analytics.globalStats(stats, grouped.weeks);
      // ---------- Renderização ----------
      UI.renderKPIs(global, stats);
      UI.renderSidebarFooter(global);
      UI.renderExecutiveSummary(Insights.execSummary(global, stats));
      UI.renderWeeklyInsights(Insights.weeklyInsights(stats, global));
      UI.setTableData(stats);
      UI.renderAlerts([...enriched.alerts, ...Analytics.detectAlerts(stats, enriched.alerts)]);
      UI.renderRecommendations(Insights.generateRecommendations(stats));
      UI.renderProductsPage(stats);
      UI.renderTrendsPage(stats);
      UI.populateCategoryFilters(stats);
      UI.renderSettings();
      // ---------- Gráficos ----------
      Charts.renderTemporalChart(Analytics.weeklyTotals(stats), grouped.weeks);
      Charts.renderCategoryChart(Analytics.weeklyByCategory(stats), grouped.weeks);
      Charts.renderProductChart(stats);
      Charts.renderRankings(stats, Analytics.categoryTotals(stats));
      Charts.renderTrendsChart(stats);
    } catch (e) {
      UI.toast(`Erro ao carregar dados: ${e.message}`, 'error');
      throw e;
    } finally {
      hideLoading();
    }
  };

  // ---------- Navegação ----------
  const navigateTo = (pageId, btn) => {
    // Atualiza classe ativa no menu
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    if (btn) btn.classList.add('active');
    // Esconde todas as seções
    document.querySelectorAll('.page-section').forEach(sec => sec.classList.add('hidden'));
    // Mostra a página solicitada
    const target = document.getElementById(`page-${pageId}`);
    if (target) target.classList.remove('hidden');
    // Atualiza header
    UI.setHeaderTitle(capitalize(pageId), getSubtitle(pageId));
  };

  const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  const getSubtitle = (page) => {
    switch (page) {
      case 'overview': return 'Visão geral do consumo';
      case 'consumption': return 'Análise detalhada por categoria e produto';
      case 'products': return 'Todos os produtos ativos';
      case 'trends': return 'Tendências de consumo';
      case 'recommendations': return 'Ações sugeridas a partir dos dados';
      case 'alerts': return 'Situações que requerem atenção';
      case 'settings': return 'Configurações da conexão';
      default: return '';
    }
  };

  // ---------- Controle de atualizações ----------
  const refreshData = async () => {
    const can = Config.canRefresh();
    if (!can.allowed) {
      UI.toast(`Aguarde ${can.remaining}s antes de atualizar novamente.`, 'warning');
      return;
    }
    Config.markRefresh();
    try {
      await loadAllData();
      UI.toast('Dados atualizados com sucesso', 'success');
    } catch (e) {
      // Erro já tratado no loadAllData
    }
  };

  // ---------- Exportação ----------
  const exportToCSV = () => {
    const header = ['Código', 'Produto', 'Categoria', 'Total', 'Média', 'Última Semana'];
    const rows = stats.map(s => [s.code, s.product, s.category, s.total, s.average, s.lastWeek]);
    const csv = [header, ...rows].map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `consumo_${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ---------- Configuração da planilha ----------
  const forgetData = () => {
    Config.forget();
    location.reload(); // recicla a página para mostrar tela de setup
  };

  const saveNewUrl = () => {
    const input = document.getElementById('settings-new-url');
    const url = input.value.trim();
    const validation = Config.validate(url);
    if (!validation.valid) {
      UI.toast(validation.error, 'error');
      return;
    }
    Config.save(url);
    UI.hideChangeUrl();
    UI.toast('URL salva. Recarregando dados...', 'success');
    setTimeout(() => location.reload(), 1200);
  };

  // ---------- Sidebar toggle ----------
  const toggleSidebar = () => {
    const sidebar = document.getElementById('sidebar');
    const icon = document.getElementById('sidebar-toggle-icon');
    sidebar.classList.toggle('collapsed');
    const collapsed = sidebar.classList.contains('collapsed');
    icon.dataset.lucide = collapsed ? 'panel-left-open' : 'panel-left-close';
    lucide.createIcons({ nodes: [icon] });
  };

  // ---------- Busca global ----------
  const globalSearch = (query) => {
    UI.filterTable(query);
    UI.filterProductsPage(query);
  };

  // ---------- Filtro de categoria (página Consumo) ----------
  const applyCategoryFilter = (cat) => {
    // Atualiza gráficos de consumo por categoria e produto
    const filtered = cat ? Analytics.topProducts(stats).filter(s => s.category === cat) : stats;
    // Atualiza gráfico de consumo por categoria (empilhado)
    const weeklyByCat = Analytics.weeklyByCategory(stats);
    if (cat && weeklyByCat.has(cat)) {
      const map = new Map([[cat, weeklyByCat.get(cat)]]);
      Charts.renderCategoryChart(map, grouped.weeks);
    } else {
      Charts.renderCategoryChart(weeklyByCat, grouped.weeks);
    }
    // Atualiza gráfico de consumo por produto
    Charts.renderProductChart(filtered);
  };

  // ---------- Atualiza gráfico temporal (filtro de categoria) ----------
  const updateTemporalChart = () => {
    const filter = document.getElementById('chart-temporal-filter').value;
    const weeklyTotals = filter
      ? (() => {
          const weekMap = new Map();
          // Somar apenas as semanas dos produtos da categoria filtrada
          stats.forEach(s => {
            if (s.category !== filter) return;
            s.quantities.forEach((q, i) => {
              weekMap.set(i, (weekMap.get(i) || 0) + q);
            });
          });
          return grouped.weeks.map((_, i) => weekMap.get(i) || 0);
        })()
      : Analytics.weeklyTotals(stats);
    Charts.renderTemporalChart(weeklyTotals, grouped.weeks);
  };

  // ---------- Atualiza página de Consumo ----------
  const updateConsumptionPage = () => {
    const cat = document.getElementById('consumption-category-filter').value;
    // Atualiza gráfico de consumo por categoria – já tratado em applyCategoryFilter
    applyCategoryFilter(cat);
  };

  // ---------- Filtro de nível de alerta ----------
  const filterAlertLevel = (level) => {
    // Atualiza botões
    document.querySelectorAll('.alert-filter-btn').forEach(btn => {
      if ((btn.dataset.level || '') === (level || '')) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    const strip = document.getElementById('alerts-strip');
    const list = document.getElementById('alerts-list');
    const full = document.getElementById('alerts-full-list');
    const allAlerts = [...enriched.alerts, ...Analytics.detectAlerts(stats, enriched.alerts)];
    const filtered = level ? allAlerts.filter(a => (a.level || a.type) === level) : allAlerts;
    const render = (container, arr) => {
      if (!container) return;
      container.innerHTML = arr.map(a => {
        const type = a.level || a.type || 'info';
        const iconMap = { critical: 'alert-octagon', warning: 'alert-triangle', info: 'info', success: 'check-circle' };
        const classMap = { critical: 'alert-critical', warning: 'alert-warning', info: 'alert-info', success: 'alert-success' };
        return `
          <div class="alert-card ${classMap[type]}">
            <i data-lucide="${iconMap[type]}" class="w-4 h-4 text-${type} flex-shrink-0 mt-0.5"></i>
            <div>
              <p class="text-sm text-txt-primary">${Utils.sanitize(a.message)}</p>
              ${a.code ? `<p class="text-xs text-txt-secondary mt-0.5">Código: ${Utils.sanitize(a.code)}</p>` : ''}
            </div>
          </div>`;
      }).join('');
      lucide.createIcons({ nodes: [container] });
    };
    // Atualiza strip (mostra até 3 críticos)
    render(list, filtered.filter(a => (a.level || a.type) === 'critical').slice(0, 3));
    // Atualiza página completa
    render(full, filtered);
    // Badge
    const badge = document.getElementById('badge-alerts');
    if (badge) {
      badge.textContent = filtered.length ? filtered.length : '';
      badge.classList.toggle('hidden', filtered.length === 0);
    }
  };

  // ---------- Exposição pública ----------
  return {
    init,
    setupConnect,
    handleFileUpload,
    navigateTo,
    refreshData,
    exportToCSV,
    forgetData,
    saveNewUrl,
    toggleSidebar,
    globalSearch,
    applyCategoryFilter,
    updateTemporalChart,
    updateConsumptionPage,
    filterAlertLevel,
  };
})();

// ---------- Inicialização na carga da página ----------
window.addEventListener('DOMContentLoaded', () => {
  App.init();
});

// Tornando algumas funções globais para uso direto nos atributos HTML
window.setupConnect = App.setupConnect;
window.handleFileUpload = App.handleFileUpload;
window.navigateTo = App.navigateTo;
window.refreshData = App.refreshData;
window.exportToCSV = App.exportToCSV;
window.forgetData = App.forgetData;
window.saveNewUrl = App.saveNewUrl;
window.toggleSidebar = App.toggleSidebar;
window.onSearch = App.globalSearch;
window.onFilterCategory = App.applyCategoryFilter;
window.updateTemporalChart = App.updateTemporalChart;
window.updateConsumptionPage = App.updateConsumptionPage;
window.filterAlertLevel = App.filterAlertLevel;
