// charts.js — Renderiza todos os gráficos usando Chart.js
// Dependências: Analytics, UI, Utils, Insights, Config

const Charts = (() => {
  let temporalChart = null;
  let categoryChart = null;
  let productChart = null;
  let productsRankingChart = null;
  let categoriesRankingChart = null;
  let trendsChart = null;

  /** Configurações globais de estética do Chart.js */
  Chart.defaults.font.family = "'Plus Jakarta Sans', sans-serif";
  Chart.defaults.color = '#94A3B8';
  Chart.defaults.scale.grid.color = 'rgba(255, 255, 255, 0.05)';
  Chart.defaults.scale.grid.borderColor = 'transparent';
  Chart.defaults.plugins.tooltip.backgroundColor = 'rgba(15, 23, 42, 0.8)';
  Chart.defaults.plugins.tooltip.titleColor = '#F8FAFC';
  Chart.defaults.plugins.tooltip.bodyColor = '#F8FAFC';
  Chart.defaults.plugins.tooltip.borderColor = 'rgba(255, 255, 255, 0.1)';
  Chart.defaults.plugins.tooltip.borderWidth = 1;
  Chart.defaults.plugins.tooltip.padding = 12;
  Chart.defaults.plugins.tooltip.cornerRadius = 12;
  Chart.defaults.plugins.tooltip.displayColors = false;

  /** Helper to destruir chart existente */
  const destroyIfExists = (chart) => {
    if (chart && typeof chart.destroy === 'function') chart.destroy();
  };

  /**
   * Renderiza o gráfico de evolução semanal (consumo total por semana)
   * @param {number[]} weeklyTotals - array de consumo total por semana
   * @param {Array} weeks - array de objetos semana com label
   */
  const renderTemporalChart = (weeklyTotals, weeks) => {
    const ctx = document.getElementById('chart-temporal').getContext('2d');
    destroyIfExists(temporalChart);
    temporalChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: weeks.map(w => w.label),
        datasets: [{
          label: 'Consumo Total',
          data: weeklyTotals,
          borderColor: Utils.getChartColor(0),
          backgroundColor: Utils.getChartColor(0, 0.1),
          tension: 0.4,
          fill: true,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `Consumo Total: ${ctx.parsed.y}`
            }
          }
        },
        scales: {
          y: { beginAtZero: true, grid: { display: true } },
          x: { grid: { display: false } },
        },
      },
    });
  };

  /**
   * Gráfico de consumo por categoria (barras empilhadas)
   * @param {Map<string, number[]>} weeklyByCat - mapa categoria → array de totais por semana
   * @param {Array} weeks - semanas para legenda
   */
  const renderCategoryChart = (weeklyByCat, weeks) => {
    const ctx = document.getElementById('chart-category-consumption').getContext('2d');
    destroyIfExists(categoryChart);
    const datasets = [];
    let idx = 0;
    weeklyByCat.forEach((data, cat) => {
      datasets.push({
        label: cat,
        data,
        backgroundColor: Utils.getChartColor(idx, 0.6),
        borderColor: Utils.getChartColor(idx),
        borderWidth: 1,
      });
      idx++;
    });
    categoryChart = new Chart(ctx, {
      type: 'bar',
      data: { labels: weeks.map(w => w.label), datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'right', labels: { usePointStyle: true, boxWidth: 8 } }
        },
        scales: {
          y: { beginAtZero: true, stacked: true, grid: { display: true } },
          x: { stacked: true, grid: { display: false } },
        },
      },
    });
  };

  /**
   * Gráfico de consumo por produto (barras horizontais)
   * Mostra top N produtos por consumo total.
   */
  const renderProductChart = (stats, topN = 10) => {
    const ctx = document.getElementById('chart-product-consumption').getContext('2d');
    destroyIfExists(productChart);
    const top = Analytics.topProducts(stats, topN);
    const labels = top.map(s => s.product);
    const data = top.map(s => s.total);
    productChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Consumo Total',
          data,
          backgroundColor: labels.map((_, i) => Utils.getChartColor(i, 0.6)),
          borderColor: labels.map((_, i) => Utils.getChartColor(i)),
          borderWidth: 1,
          borderRadius: 4,
        }],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { beginAtZero: true, grid: { display: true } },
          y: { grid: { display: false } },
        },
      },
    });
  };

  /**
   * Gráfico de ranking de produtos (pizza ou doughnut) – usamos doughnut para visual agradável.
   */
  const renderProductsRankingChart = (stats, topN = 10) => {
    const ctx = document.getElementById('chart-products-ranking').getContext('2d');
    destroyIfExists(productsRankingChart);
    const top = Analytics.topProducts(stats, topN);
    const labels = top.map(s => s.product);
    const data = top.map(s => s.total);
    productsRankingChart = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: labels.map((_, i) => Utils.getChartColor(i, 0.7)),
          borderColor: '#fff',
          borderWidth: 1,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'right', labels: { usePointStyle: true, boxWidth: 8 } }
        },
        cutout: '60%',
      },
    });
  };

  /**
   * Ranking de categorias – barra horizontal.
   */
  const renderCategoriesRankingChart = (categoryTotals) => {
    const ctx = document.getElementById('chart-categories-ranking').getContext('2d');
    destroyIfExists(categoriesRankingChart);
    const sorted = categoryTotals.slice().sort((a, b) => b.total - a.total).slice(0, 10);
    const labels = sorted.map(c => c.category);
    const data = sorted.map(c => c.total);
    categoriesRankingChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Consumo',
          data,
          backgroundColor: labels.map((_, i) => Utils.getChartColor(i, 0.6)),
          borderColor: labels.map((_, i) => Utils.getChartColor(i)),
          borderWidth: 1,
          borderRadius: 4,
        }],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { beginAtZero: true, grid: { display: true } },
          y: { grid: { display: false } },
        },
      },
    });
  };

  /**
   * Gráfico de variação semanal por produto (line per product) – usado na página de Tendências.
   */
  const renderTrendsChart = (stats) => {
    const ctx = document.getElementById('chart-trends').getContext('2d');
    destroyIfExists(trendsChart);
    const top = Analytics.topProducts(stats, 5); // top 5 para não poluir
    const datasets = top.map((s, i) => ({
      label: s.product,
      data: s.quantities,
      borderColor: Utils.getChartColor(i),
      fill: false,
      tension: 0.4,
    }));
    const weeks = (stats && stats.length > 0 && stats[0].weeks) ? stats[0].weeks.map(w => w.label) : [];
    trendsChart = new Chart(ctx, {
      type: 'line',
      data: { labels: weeks, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8 } }
        },
        scales: {
          y: { beginAtZero: true, grid: { display: true } },
          x: { grid: { display: false } },
        },
      },
    });
  };

  /**
   * Funções de atualização expostas ao UI.
   */
  const updateTemporalChart = (stats, weeks) => {
    const totals = Analytics.weeklyTotals(stats);
    renderTemporalChart(totals, weeks);
  };

  const updateCategoryChart = (weeklyByCat, weeks) => {
    renderCategoryChart(weeklyByCat, weeks);
  };

  const updateProductChart = (stats) => {
    renderProductChart(stats);
  };

  const updateRankings = (stats, catTotals) => {
    renderProductsRankingChart(stats);
    renderCategoriesRankingChart(catTotals);
  };

  const updateTrendsChart = (stats) => {
    renderTrendsChart(stats);
  };

  // Public API
  return {
    renderTemporalChart: updateTemporalChart,
    renderCategoryChart: updateCategoryChart,
    renderProductChart: updateProductChart,
    renderRankings: updateRankings,
    renderTrendsChart: updateTrendsChart,
  };
})();
