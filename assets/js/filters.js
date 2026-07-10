// filters.js — Funções auxiliares de UI (pesquisa, filtros, navegação)
// Todas as funções são delegadas ao app.js que contém a lógica principal.
// Este arquivo serve apenas para organizar o código e garantir que os nomes
// estejam disponíveis antes da carga de app.js.

// Busca global (tabela + cards)
function onSearch(query) {
  if (window.App && typeof window.App.globalSearch === 'function') {
    window.App.globalSearch(query);
  }
}

// Filtro de categoria (apenas na página de Consumo)
function onFilterCategory(cat) {
  if (window.App && typeof window.App.applyCategoryFilter === 'function') {
    window.App.applyCategoryFilter(cat);
  }
}

// Filtro de categoria para o gráfico temporal (todas as categorias)
function updateTemporalChart() {
  if (window.App && typeof window.App.updateTemporalChart === 'function') {
    window.App.updateTemporalChart();
  }
}

// Atualiza página de Consumo ao mudar filtro de categoria
function updateConsumptionPage() {
  if (window.App && typeof window.App.updateConsumptionPage === 'function') {
    window.App.updateConsumptionPage();
  }
}

// Filtro de nível de alerta (crítico, warning, info)
function filterAlertLevel(level) {
  if (window.App && typeof window.App.filterAlertLevel === 'function') {
    window.App.filterAlertLevel(level);
  }
}
