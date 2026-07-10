/**
 * config.js — Gerenciamento seguro de configuração
 * A URL da planilha nunca aparece no código-fonte.
 * É salva no localStorage com btoa() encoding.
 */

const Config = (() => {
  const STORAGE_KEY = 'cic_cfg_v1';
  const TYPE_KEY = 'cic_type_v1';
  const DATA_KEY = 'cic_data_v1';
  const REFRESH_COOLDOWN_MS = 30_000;

  let _lastRefresh = 0;

  /** Salva URL com encoding básico */
  const saveUrl = (rawUrl) => {
    try {
      localStorage.setItem(TYPE_KEY, 'url');
      const encoded = btoa(unescape(encodeURIComponent(rawUrl.trim())));
      localStorage.setItem(STORAGE_KEY, encoded);
      return true;
    } catch {
      return false;
    }
  };

  /** Salva arquivo CSV (em texto) no localStorage */
  const saveFile = (csvText) => {
    try {
      localStorage.setItem(TYPE_KEY, 'file');
      localStorage.setItem(DATA_KEY, csvText);
      return true;
    } catch {
      return false;
    }
  };

  /** Carrega fonte de dados do localStorage */
  const load = () => {
    try {
      const type = localStorage.getItem(TYPE_KEY) || 'url';
      if (type === 'file') {
        const data = localStorage.getItem(DATA_KEY);
        if (!data) return null;
        return { type: 'file', data };
      } else {
        const encoded = localStorage.getItem(STORAGE_KEY);
        if (!encoded) return null;
        return { type: 'url', data: decodeURIComponent(escape(atob(encoded))) };
      }
    } catch {
      return null;
    }
  };

  /** Apaga todos os dados salvos */
  const forget = () => {
    localStorage.removeItem(TYPE_KEY);
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(DATA_KEY);
  };

  /** Verifica se já existe configuração */
  const isConfigured = () => !!load();

  /** Valida que a URL é de uma planilha Google Sheets legítima. */
  const validate = (url) => {
    if (!url || typeof url !== 'string' || !url.trim()) {
      return { valid: false, error: 'Por favor, insira a URL da planilha.' };
    }
    const cleanUrl = url.trim();
    if (cleanUrl.includes('docs.google.com/spreadsheets/')) {
      return { valid: true, error: null };
    }
    return { valid: false, error: 'URL inválida. Certifique-se de usar o link do Google Sheets.' };
  };

  /** Transforma a URL de publicação em URL de exportação CSV. */
  const buildCsvUrl = (sheetUrl, tabName = 'Historico') => {
    try {
      if (sheetUrl.includes('output=csv')) return sheetUrl;
      const url = new URL(sheetUrl);
      const match = url.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
      if (!match) throw new Error('ID não encontrado');
      const sheetId = match[1];
      return `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tabName)}`;
    } catch {
      return sheetUrl;
    }
  };

  const canRefresh = () => {
    const now = Date.now();
    if (now - _lastRefresh < REFRESH_COOLDOWN_MS) {
      const remaining = Math.ceil((REFRESH_COOLDOWN_MS - (now - _lastRefresh)) / 1000);
      return { allowed: false, remaining };
    }
    return { allowed: true, remaining: 0 };
  };

  const markRefresh = () => {
    _lastRefresh = Date.now();
  };

  const getMaskedUrl = () => {
    const source = load();
    if (!source) return '—';
    if (source.type === 'file') return 'Arquivo CSV Local (Upload)';
    const url = source.data;
    try {
      const parsed = new URL(url);
      const match = parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]+)/) || parsed.pathname.match(/\/e\/([a-zA-Z0-9_-]+)/);
      if (match) return `docs.google.com/.../${match[1].slice(0, 8)}...`;
    } catch { /* ignore */ }
    return url.slice(0, 40) + '...';
  };

  const save = saveUrl; // retrocompatibilidade

  return { saveUrl, saveFile, save, load, forget, isConfigured, validate, buildCsvUrl, canRefresh, markRefresh, getMaskedUrl };
})();
