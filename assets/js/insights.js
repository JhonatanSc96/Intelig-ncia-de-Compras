/**
 * insights.js — Motor de inteligência em linguagem natural
 * Transforma números em textos explicativos.
 * Nunca inventa informações — tudo baseado nos dados reais.
 */

const Insights = (() => {

  /* ── Resumo Executivo ────────────────────────────── */

  /**
   * Gera o parágrafo de resumo executivo exibido no topo.
   * @param {object} global — resultado de Analytics.globalStats()
   * @param {ProductStats[]} stats
   * @returns {string}
   */
  const execSummary = (global, stats) => {
    const { activeProducts, categories, weekCount, weekVariation } = global;
    const growing = stats.filter(s => s.trend === 'up').length;
    const falling = stats.filter(s => s.trend === 'down').length;
    const topCat  = Analytics.categoryTotals(stats)[0];

    const parts = [];

    parts.push(`O sistema analisou ${Utils.plural(weekCount, 'semana', 'semanas')} de histórico com ${Utils.plural(activeProducts, 'produto ativo', 'produtos ativos')} distribuídos em ${Utils.plural(categories, 'categoria', 'categorias')}.`);

    if (topCat) {
      parts.push(`A categoria <strong>${topCat.category}</strong> lidera o consumo total.`);
    }

    if (growing > 0) {
      parts.push(`${Utils.plural(growing, 'produto apresenta', 'produtos apresentam')} tendência de crescimento.`);
    }
    if (falling > 0) {
      parts.push(`${Utils.plural(falling, 'produto apresenta', 'produtos apresentam')} queda no consumo.`);
    }

    if (weekVariation !== null && !isNaN(weekVariation)) {
      if (weekVariation > 5) {
        parts.push(`O consumo da última semana foi <strong>${weekVariation.toFixed(1)}% acima</strong> da semana anterior.`);
      } else if (weekVariation < -5) {
        parts.push(`O consumo da última semana foi <strong>${Math.abs(weekVariation).toFixed(1)}% abaixo</strong> da semana anterior.`);
      } else {
        parts.push(`O consumo da última semana permaneceu estável em relação à semana anterior.`);
      }
    }

    return parts.join(' ');
  };

  /* ── Insights Semanais ───────────────────────────── */

  /**
   * Gera lista de insights para exibir na lateral da dashboard.
   * @returns {Insight[]} — { text, type: 'info'|'success'|'warning'|'critical' }
   */
  const weeklyInsights = (stats, global) => {
    const insights = [];
    const catTotals = Analytics.categoryTotals(stats);
    const topCat    = catTotals[0];
    const topProd   = Analytics.topProducts(stats, 1)[0];
    const growing   = Analytics.topGrowing(stats, 3);
    const falling   = Analytics.topFalling(stats, 3);
    const stable    = Analytics.topStable(stats, 2);

    // Líder de categoria
    if (topCat) {
      insights.push({ text: `A categoria <strong>${topCat.category}</strong> continua como principal em volume de consumo.`, type: 'info' });
    }

    // Produto mais vendido
    if (topProd) {
      insights.push({ text: `<strong>${topProd.product}</strong> permanece entre os produtos mais consumidos.`, type: 'success' });
    }

    // Crescimento
    growing.forEach(p => {
      insights.push({ text: `<strong>${p.product}</strong> apresenta crescimento constante de consumo.`, type: 'success' });
    });

    // Queda
    falling.slice(0, 2).forEach(p => {
      insights.push({ text: `<strong>${p.product}</strong> demonstra queda de consumo nas últimas semanas.`, type: 'warning' });
    });

    // Estáveis
    stable.forEach(p => {
      insights.push({ text: `<strong>${p.product}</strong> mantém consumo estável e previsível.`, type: 'info' });
    });

    // Produtos parados
    const paused = stats.filter(s => s.status === 'paused').length;
    if (paused) {
      insights.push({ text: `${Utils.plural(paused, 'produto sem', 'produtos sem')} movimentação nas últimas 3 semanas.`, type: 'warning' });
    }

    return insights.slice(0, 6); // máximo 6 insights
  };

  /* ── Texto por produto ───────────────────────────── */

  /**
   * Gera resumo em linguagem natural para um produto específico.
   * @param {ProductStats} s
   * @returns {string}
   */
  const productSummary = (s) => {
    if (!s.weekCount) return 'Produto sem histórico de vendas registrado.';

    const lines = [];

    // Consumo médio
    lines.push(`${s.product} mantém um consumo médio de aproximadamente ${Utils.formatDecimal(s.average)} unidades por semana.`);

    // Tendência
    if (s.trend === 'up') {
      lines.push('O consumo deste produto está em crescimento.');
    } else if (s.trend === 'down') {
      lines.push('O consumo deste produto apresenta tendência de queda.');
    } else {
      lines.push('O consumo deste produto permanece estável.');
    }

    // Status especial
    if (s.status === 'paused') {
      lines.push('Não houve movimentação nas últimas semanas.');
    } else if (s.status === 'new') {
      lines.push('Produto com histórico recente — dados insuficientes para análises avançadas.');
    } else if (s.status === 'unstable') {
      lines.push('O produto apresenta oscilação significativa entre as semanas.');
    }

    return lines.join(' ');
  };

  /* ── Recomendações ───────────────────────────────── */

  /**
   * Gera lista de recomendações baseadas nos dados.
   * Linguagem consultiva — nunca dá ordens.
   * @returns {Recommendation[]}
   */
  const generateRecommendations = (stats) => {
    const recs = [];

    // Crescimento consistente
    Analytics.topGrowing(stats, 5).forEach(p => {
      recs.push({
        priority: 'high',
        product:  p.product,
        category: p.category,
        code:     p.code,
        title:    'Consumo em crescimento',
        message:  `Sugere-se acompanhar o aumento de consumo de "${p.product}" nas próximas semanas e considerar ajuste no volume de compra.`,
        trend:    'up',
      });
    });

    // Queda constante
    Analytics.topFalling(stats, 5).forEach(p => {
      recs.push({
        priority: 'medium',
        product:  p.product,
        category: p.category,
        code:     p.code,
        title:    'Queda de consumo',
        message:  `Recomenda-se reavaliar a necessidade de reposição de "${p.product}" considerando a tendência de queda observada.`,
        trend:    'down',
      });
    });

    // Estável
    Analytics.topStable(stats, 3).forEach(p => {
      recs.push({
        priority: 'low',
        product:  p.product,
        category: p.category,
        code:     p.code,
        title:    'Consumo estável',
        message:  `"${p.product}" apresenta padrão consistente. O consumo atual sugere manutenção do padrão de compra.`,
        trend:    'stable',
      });
    });

    // Produtos parados
    stats.filter(s => s.status === 'paused').forEach(p => {
      recs.push({
        priority: 'medium',
        product:  p.product,
        category: p.category,
        code:     p.code,
        title:    'Sem movimentação recente',
        message:  `Vale verificar a permanência de "${p.product}" no estoque, pois não apresentou movimentação nas últimas semanas.`,
        trend:    'stable',
      });
    });

    return recs.sort((a, b) => {
      const order = { high: 0, medium: 1, low: 2 };
      return order[a.priority] - order[b.priority];
    });
  };

  /* ── Texto por status ────────────────────────────── */
  const statusLabel = (status) => ({
    stable:   'Estável',
    unstable: 'Oscilando',
    paused:   'Parado',
    new:      'Novo',
    inactive: 'Inativo',
  }[status] || status);

  const statusBadgeClass = (status) => ({
    stable:   'badge-success',
    unstable: 'badge-warning',
    paused:   'badge-danger',
    new:      'badge-info',
    inactive: 'badge-neutral',
  }[status] || 'badge-neutral');

  /* ── Texto de recomendação por produto ───────────── */
  const quickRecommendation = (s) => {
    if (s.trend === 'up')     return 'Acompanhar aumento de consumo';
    if (s.trend === 'down')   return 'Reavaliar volume de compra';
    if (s.status === 'paused') return 'Verificar permanência no estoque';
    if (s.status === 'new')   return 'Monitorar nas próximas semanas';
    return 'Manter padrão atual de compra';
  };

  return {
    execSummary,
    weeklyInsights,
    productSummary,
    generateRecommendations,
    statusLabel,
    statusBadgeClass,
    quickRecommendation,
  };
})();
