/**
 * analytics.js — Motor de cálculos e indicadores
 * Transforma dados brutos em métricas para a dashboard.
 * Nenhum código visual aqui — apenas matemática.
 */

const Analytics = (() => {

  /* ── Indicadores por produto ────────────────────── */

  /**
   * Calcula todos os indicadores para um produto.
   * @param {object} productData — { code, product, category, quantities: number[] }
   * @param {object[]} weeks — array de semanas
   * @returns {ProductStats}
   */
  const calcProductStats = (productData, weeks) => {
    const { code, product, category, quantities } = productData;

    // Semanas em que o produto apareceu (quantidade > 0)
    const activeWeeks = quantities.filter(q => q > 0);
    const weekCount   = activeWeeks.length;

    if (!weekCount) {
      return {
        code, product, category,
        total: 0, average: 0, max: 0, min: 0,
        lastWeek: 0, weekCount: 0,
        trend: 'stable', oscillation: 0, status: 'inactive',
        quantities, weeks,
      };
    }

    const total   = quantities.reduce((s, q) => s + q, 0);
    const average = total / weekCount;
    const max     = Math.max(...activeWeeks);
    const min     = Math.min(...activeWeeks);

    // Última semana com valor
    const lastWeekIdx = [...quantities].reverse().findIndex(q => q > 0);
    const lastWeek    = lastWeekIdx === -1 ? 0 : quantities[quantities.length - 1 - lastWeekIdx];

    // Tendência baseada nas últimas 4 semanas
    const trend = Utils.calculateTrend(quantities);

    // Oscilação: desvio padrão relativo (coeficiente de variação)
    const variance = activeWeeks.reduce((s, q) => s + (q - average) ** 2, 0) / weekCount;
    const stdDev   = Math.sqrt(variance);
    const oscillation = average ? (stdDev / average) : 0;

    // Status
    const status = calcStatus(quantities, average, weekCount, weeks.length);

    return {
      code, product, category,
      total, average, max, min,
      lastWeek, weekCount,
      trend, oscillation, status,
      quantities, weeks,
    };
  };

  /**
   * Determina o status do produto.
   * 'new'      — apareceu em poucas semanas
   * 'stable'   — consumo regular
   * 'unstable' — grande oscilação
   * 'paused'   — sem movimento recente
   * 'inactive' — nunca vendido
   */
  const calcStatus = (quantities, average, weekCount, totalWeeks) => {
    if (!weekCount) return 'inactive';

    // Sem movimento nas últimas 3 semanas
    const recent = quantities.slice(-3);
    if (recent.every(q => q === 0) && weekCount > 0) return 'paused';

    // Produto novo (apareceu em menos de 30% das semanas)
    if (weekCount < Math.max(2, totalWeeks * 0.3)) return 'new';

    // Coeficiente de variação > 0.6 = instável
    const activeWeeks = quantities.filter(q => q > 0);
    const variance = activeWeeks.reduce((s, q) => s + (q - average) ** 2, 0) / weekCount;
    const cv = average ? Math.sqrt(variance) / average : 0;
    if (cv > 0.6) return 'unstable';

    return 'stable';
  };

  /* ── Agregação global ────────────────────────────── */

  /**
   * Calcula estatísticas para todos os produtos.
   * @returns {ProductStats[]} ordenado por total decrescente
   */
  const calcAllProducts = (byProduct, weeks) => {
    return Array.from(byProduct.values())
      .map(p => calcProductStats(p, weeks))
      .sort((a, b) => b.total - a.total);
  };

  /* ── Rankings ────────────────────────────────────── */

  /** Top N produtos por consumo total */
  const topProducts = (stats, n = 10) =>
    [...stats].sort((a, b) => b.total - a.total).slice(0, n);

  /** Agrupa por categoria e soma total */
  const categoryTotals = (stats) => {
    const map = new Map();
    stats.forEach(s => {
      const cat = s.category || 'Sem categoria';
      const curr = map.get(cat) || { category: cat, total: 0, products: 0, average: 0 };
      curr.total    += s.total;
      curr.products += 1;
      curr.average   = curr.total / curr.products;
      map.set(cat, curr);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  };

  /** Top N por tendência de crescimento */
  const topGrowing = (stats, n = 10) =>
    stats.filter(s => s.trend === 'up').slice(0, n);

  const topFalling = (stats, n = 10) =>
    stats.filter(s => s.trend === 'down').slice(0, n);

  const topStable = (stats, n = 10) =>
    stats.filter(s => s.trend === 'stable' && s.status === 'stable').slice(0, n);

  /* ── Consumo semanal agregado ────────────────────── */

  /**
   * Calcula consumo total por semana (soma de todos os produtos).
   * @returns {number[]} uma entrada por semana
   */
  const weeklyTotals = (stats) => {
    if (!stats || !stats.length || !stats[0].quantities) return [];
    const len = stats[0].quantities.length;
    const totals = new Array(len).fill(0);
    stats.forEach(s => s.quantities.forEach((q, i) => { totals[i] += q; }));
    return totals;
  };

  /**
   * Consumo semanal por categoria.
   * @returns {Map<string, number[]>}
   */
  const weeklyByCategory = (stats) => {
    const map = new Map();
    stats.forEach(s => {
      const cat = s.category || 'Sem categoria';
      if (!map.has(cat)) {
        const len = s.quantities ? s.quantities.length : 0;
        map.set(cat, new Array(len).fill(0));
      }
      const arr = map.get(cat);
      s.quantities.forEach((q, i) => { arr[i] += q; });
    });
    return map;
  };

  /* ── Alertas automáticos ─────────────────────────── */

  /**
   * Detecta situações que requerem atenção.
   * @returns {Alert[]}
   */
  const detectAlerts = (stats, dataAlerts = []) => {
    const alerts = [...dataAlerts]; // começa com alertas de dados

    stats.forEach(s => {
      if (!s.average) return;

      // Consumo muito acima da média (últimas semana > 2x)
      if (s.lastWeek > s.average * 2 && s.weekCount > 3) {
        alerts.push({
          type: 'warning',
          level: 'warning',
          message: `"${s.product}" apresentou consumo muito acima da média na última semana (${Utils.formatNumber(s.lastWeek)} vs. média de ${Utils.formatDecimal(s.average)}).`,
          code: s.code,
        });
      }

      // Consumo muito abaixo (últimas semana < 0.3x média)
      if (s.lastWeek < s.average * 0.3 && s.lastWeek > 0 && s.weekCount > 3) {
        alerts.push({
          type: 'warning',
          level: 'warning',
          message: `"${s.product}" registrou queda acentuada na última semana (${Utils.formatNumber(s.lastWeek)} vs. média de ${Utils.formatDecimal(s.average)}).`,
          code: s.code,
        });
      }

      // Produto parado
      if (s.status === 'paused') {
        alerts.push({
          type: 'info',
          level: 'info',
          message: `"${s.product}" não apresentou movimentação nas últimas 3 semanas.`,
          code: s.code,
        });
      }

      // Produto sem categoria
      if (!s.category) {
        alerts.push({
          type: 'critical',
          level: 'critical',
          message: `"${s.product}" (${s.code}) não possui categoria cadastrada.`,
          code: s.code,
        });
      }
    });

    return alerts;
  };

  /* ── Métricas globais ────────────────────────────── */

  const globalStats = (stats, weeks) => {
    const totalConsumption = stats.reduce((s, p) => s + p.total, 0);
    const activeProducts   = stats.filter(p => p.status !== 'inactive').length;
    const categories       = new Set(stats.map(p => p.category).filter(Boolean)).size;
    const weekCount        = weeks ? weeks.length : 0;
    const lastWeekTotal    = stats.reduce((s, p) => s + (p.lastWeek || 0), 0);
    const previousWeekTotal = stats.reduce((s, p) => s + (p.quantities && p.quantities.length >= 2 ? p.quantities[p.quantities.length - 2] : 0), 0);
    const weekVariation    = Utils.calcVariation(lastWeekTotal, previousWeekTotal);

    return { totalConsumption, activeProducts, categories, weekCount, lastWeekTotal, weekVariation };
  };

  return {
    calcProductStats,
    calcAllProducts,
    topProducts,
    categoryTotals,
    topGrowing,
    topFalling,
    topStable,
    weeklyTotals,
    weeklyByCategory,
    detectAlerts,
    globalStats,
  };
})();
