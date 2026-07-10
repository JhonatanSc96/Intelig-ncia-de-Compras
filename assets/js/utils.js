/**
 * utils.js — Funções auxiliares globais
 * Sanitização, formatação, datas e utilitários gerais
 */

const Utils = (() => {

  /* ── Sanitização (previne XSS) ─────────────────── */

  /** Remove tags HTML e escapa caracteres perigosos */
  const sanitize = (str) => {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g,  '&amp;')
      .replace(/</g,  '&lt;')
      .replace(/>/g,  '&gt;')
      .replace(/"/g,  '&quot;')
      .replace(/'/g,  '&#x27;')
      .replace(/\//g, '&#x2F;');
  };

  /** Sanitiza e retorna apenas texto puro (sem HTML) */
  const sanitizeText = (str) => {
    if (!str) return '';
    return String(str).replace(/<[^>]*>/g, '').trim();
  };

  /* ── Formatação numérica ───────────────────────── */

  /** Formata número com separador de milhar */
  const formatNumber = (n) => {
    if (n === null || n === undefined || isNaN(n)) return '—';
    return Number(n).toLocaleString('pt-BR');
  };

  /** Formata número como decimal (1 casa) */
  const formatDecimal = (n) => {
    if (n === null || n === undefined || isNaN(n)) return '—';
    return Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  };

  /** Retorna porcentagem formatada */
  const formatPercent = (value, total) => {
    if (!total) return '0%';
    return `${((value / total) * 100).toFixed(1)}%`;
  };

  /* ── Formatação de datas ───────────────────────── */

  /** Parseia data no formato dd/mm/aaaa */
  const parseDate = (str) => {
    if (!str) return null;
    const parts = String(str).trim().split(/[\/\-\.]/);
    if (parts.length !== 3) return null;
    const [d, m, y] = parts.map(Number);
    if (!d || !m || !y) return null;
    return new Date(y, m - 1, d);
  };

  /** Formata Date para dd/mm/aaaa */
  const formatDate = (date) => {
    if (!date) return '—';
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d)) return '—';
    return d.toLocaleDateString('pt-BR');
  };

  /** Retorna texto relativo: "há 5 min", "há 2h" */
  const timeAgo = (date) => {
    if (!date) return '—';
    const ms = Date.now() - new Date(date).getTime();
    if (ms < 60_000)  return 'há menos de 1 min';
    if (ms < 3_600_000) return `há ${Math.floor(ms / 60_000)} min`;
    if (ms < 86_400_000) return `há ${Math.floor(ms / 3_600_000)}h`;
    return `há ${Math.floor(ms / 86_400_000)} dia(s)`;
  };

  /* ── Análise de tendência ──────────────────────── */

  /**
   * Calcula a tendência a partir de um array de valores numéricos.
   * Retorna: 'up' | 'down' | 'stable'
   * Usa as últimas N semanas para comparação.
   */
  const calculateTrend = (values, weeks = 4) => {
    if (!Array.isArray(values) || values.length < 2) return 'stable';
    const recent = values.slice(-weeks);
    if (recent.length < 2) return 'stable';

    // Regressão linear simples
    const n = recent.length;
    const xMean = (n - 1) / 2;
    const yMean = recent.reduce((a, b) => a + b, 0) / n;
    let num = 0, den = 0;
    recent.forEach((y, x) => {
      num += (x - xMean) * (y - yMean);
      den += (x - xMean) ** 2;
    });
    if (!den) return 'stable';
    const slope = num / den;
    const threshold = yMean * 0.05; // 5% da média = margem de estabilidade

    if (slope > threshold)  return 'up';
    if (slope < -threshold) return 'down';
    return 'stable';
  };

  /**
   * Calcula variação percentual entre dois valores.
   * Retorna número (pode ser negativo).
   */
  const calcVariation = (current, previous) => {
    if (!previous) return null;
    return ((current - previous) / previous) * 100;
  };

  /* ── DOM helpers ───────────────────────────────── */

  /** Esconde um elemento (adiciona hidden) */
  const hide = (el) => {
    if (typeof el === 'string') el = document.getElementById(el);
    el?.classList.add('hidden');
  };

  /** Exibe um elemento (remove hidden) */
  const show = (el) => {
    if (typeof el === 'string') el = document.getElementById(el);
    el?.classList.remove('hidden');
  };

  /** Define texto sanitizado em um elemento */
  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text ?? '—';
  };

  /* ── Performance helpers ───────────────────────── */

  /** Debounce — evita execuções excessivas (ex: pesquisa) */
  const debounce = (fn, delay = 300) => {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  };

  /** Throttle — limita execuções por intervalo */
  const throttle = (fn, limit = 500) => {
    let lastCall = 0;
    return (...args) => {
      const now = Date.now();
      if (now - lastCall >= limit) { lastCall = now; fn(...args); }
    };
  };

  /* ── Cor por tendência ─────────────────────────── */
  const trendColor = (trend) => ({
    up:     'var(--success)',
    down:   'var(--danger)',
    stable: 'var(--txt-secondary)',
  }[trend] || 'var(--txt-secondary)');

  const trendIcon = (trend) => ({
    up:     'trending-up',
    down:   'trending-down',
    stable: 'minus',
  }[trend] || 'minus');

  const trendLabel = (trend) => ({
    up:     '⬆ Crescimento',
    down:   '⬇ Queda',
    stable: '➡ Estável',
  }[trend] || '➡ Estável');

  /* ── Paleta de gráficos ────────────────────────── */
  const CHART_COLORS = [
    '#3B82F6', '#22C55E', '#F59E0B', '#EF4444',
    '#8B5CF6', '#EC4899', '#14B8A6', '#F97316',
    '#6366F1', '#84CC16', '#06B6D4', '#A855F7',
  ];

  const getChartColor = (index, alpha = 1) => {
    const hex = CHART_COLORS[index % CHART_COLORS.length];
    if (alpha === 1) return hex;
    const r = parseInt(hex.slice(1,3),16);
    const g = parseInt(hex.slice(3,5),16);
    const b = parseInt(hex.slice(5,7),16);
    return `rgba(${r},${g},${b},${alpha})`;
  };

  /* ── Pluralização simples ──────────────────────── */
  const plural = (n, singular, pluralForm) => `${n} ${n === 1 ? singular : pluralForm}`;

  return {
    sanitize, sanitizeText,
    formatNumber, formatDecimal, formatPercent,
    parseDate, formatDate, timeAgo,
    calculateTrend, calcVariation,
    trendColor, trendIcon, trendLabel,
    hide, show, setText,
    debounce, throttle,
    CHART_COLORS, getChartColor,
    plural,
  };
})();
