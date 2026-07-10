/**
 * googleSheets.js — Leitura e normalização da planilha
 * Faz fetch do CSV exportado pelo Google Sheets,
 * parseia com PapaParse e normaliza os dados.
 * Nunca altera a planilha (somente leitura).
 */

const GoogleSheets = (() => {

  /* ── Colunas esperadas ────────────────────────── */
  const COLS = {
    DATE_START: 'Data Inicial',
    DATE_END:   'Data Final',
    CATEGORY:   'Categoria',
    CODE:       'Código',
    PRODUCT:    'Produto',
    QUANTITY:   'Quantidade',
    ACTIVE:     'Ativo',
  };

  /* ── Fetch + Parse ────────────────────────────── */

  /**
   * Carrega e normaliza a aba Historico.
   * @param {object|string} source — objeto com type e data (ou url antiga)
   * @returns {Promise<{ records: Array, products: Array, errors: Array }>}
   */
  const loadHistory = async (source) => {
    if (source && source.type === 'file') {
      return parseHistory(source.data);
    }
    const sheetUrl = typeof source === 'string' ? source : source.data;
    const csvUrl = Config.buildCsvUrl(sheetUrl, 'Historico');
    const raw = await fetchCsv(csvUrl);
    return parseHistory(raw);
  };

  /**
   * Carrega e normaliza a aba Produtos.
   * @returns {Promise<Map<string, ProductMeta>>} mapa código → produto
   */
  const loadProducts = async (source) => {
    if (source && source.type === 'file') {
      return new Map();
    }
    const sheetUrl = typeof source === 'string' ? source : source.data;
    const csvUrl = Config.buildCsvUrl(sheetUrl, 'Produtos');
    try {
      const raw = await fetchCsv(csvUrl);
      return parseProducts(raw);
    } catch {
      // Aba Produtos opcional — retorna mapa vazio
      return new Map();
    }
  };

  /** Busca o CSV da URL e retorna o texto */
  const fetchCsv = async (url) => {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`Não foi possível acessar a planilha (HTTP ${response.status}). Verifique se ela está publicada corretamente.`);
    }
    return response.text();
  };

  /* ── Parsing e normalização ───────────────────── */

  /**
   * Parseia o CSV da aba Historico.
   * Retorna records normalizados + erros encontrados.
   */
  const parseHistory = (csvText) => {
    const errors = [];
    const result = Papa.parse(csvText, {
      header: true,
      skipEmptyLines: true,
      trimHeaders: true,
      transform: (value) => Utils.sanitizeText(value),
    });

    if (result.errors.length) {
      errors.push(...result.errors.map(e => `Linha ${e.row}: ${e.message}`));
    }

    // Validar que as colunas obrigatórias existem
    const headers = result.meta.fields || [];
    const missing = Object.values(COLS).filter(col => !headers.includes(col));
    if (missing.length) {
      throw new Error(`Colunas não encontradas na planilha: ${missing.join(', ')}. Verifique se a planilha segue a estrutura correta.`);
    }

    const records = result.data
      .map((row, i) => normalizeRecord(row, i + 2, errors)) // +2 porque linha 1 = cabeçalho
      .filter(Boolean); // remove nulos (linhas inválidas)

    return { records, errors };
  };

  /**
   * Normaliza uma linha do Historico.
   * Retorna null se linha for inválida.
   */
  const normalizeRecord = (row, lineNum, errors) => {
    const code     = String(row[COLS.CODE]     || '').trim();
    const product  = String(row[COLS.PRODUCT]  || '').trim();
    const category = String(row[COLS.CATEGORY] || '').trim();
    const rawQty   = String(row[COLS.QUANTITY] || '').trim().replace(',', '.');
    const rawActive = String(row[COLS.ACTIVE]  || '').trim().toUpperCase();
    const dateStart = Utils.parseDate(row[COLS.DATE_START]);
    const dateEnd   = Utils.parseDate(row[COLS.DATE_END]);

    // Validações
    if (!code) {
      errors.push(`Linha ${lineNum}: Código ausente — linha ignorada.`);
      return null;
    }
    const quantity = parseFloat(rawQty);
    if (isNaN(quantity)) {
      errors.push(`Linha ${lineNum}: Quantidade inválida ("${rawQty}") — linha ignorada.`);
      return null;
    }
    if (!dateStart) {
      errors.push(`Linha ${lineNum}: Data Inicial inválida — linha ignorada.`);
      return null;
    }

    const isActive = rawActive !== 'FALSE';

    return {
      code,
      product,
      category,
      quantity: Math.round(quantity), // inteiro conforme especificação
      active: isActive,
      dateStart,
      dateEnd: dateEnd || dateStart,
    };
  };

  /**
   * Parseia o CSV da aba Produtos.
   * Retorna Map: código → { product, category, active }
   */
  const parseProducts = (csvText) => {
    const result = Papa.parse(csvText, {
      header: true,
      skipEmptyLines: true,
      trimHeaders: true,
      transform: (value) => Utils.sanitizeText(value),
    });

    const map = new Map();
    result.data.forEach(row => {
      const code = String(row['Código'] || '').trim();
      if (!code) return;
      map.set(code, {
        product:  String(row['Produto']   || '').trim(),
        category: String(row['Categoria'] || '').trim(),
        active:   String(row['Ativo'] || 'TRUE').trim().toUpperCase() !== 'FALSE',
      });
    });
    return map;
  };

  /* ── Enriquecimento: cruzar Historico × Produtos ── */

  /**
   * Cruza os registros do Historico com o cadastro de Produtos.
   * A aba Produtos tem prioridade sobre categoria e nome.
   * Registros com Ativo=FALSE são filtrados.
   * Detecta inconsistências e retorna alertas.
   */
  const enrichAndFilter = (records, productsMap) => {
    const alerts = [];
    const filtered = [];

    records.forEach(rec => {
      // Verificar cadastro
      const meta = productsMap.get(rec.code);

      if (productsMap.size > 0 && !meta) {
        // Produto no histórico mas não no cadastro
        alerts.push({
          type: 'critical',
          message: `Produto "${rec.product}" (${rec.code}) encontrado nas vendas mas não está cadastrado na aba Produtos. Verifique o cadastro.`,
          code: rec.code,
        });
        // Incluir assim mesmo com os dados do histórico
      }

      // Prioridade: aba Produtos > Histórico
      const finalCategory = meta?.category || rec.category;
      const finalProduct  = meta?.product  || rec.product;
      const isActive      = meta ? meta.active : rec.active;

      if (!finalCategory) {
        alerts.push({
          type: 'warning',
          message: `Produto "${finalProduct}" (${rec.code}) sem categoria cadastrada.`,
          code: rec.code,
        });
      }

      if (!isActive) return; // Filtrar inativos

      filtered.push({ ...rec, product: finalProduct, category: finalCategory });
    });

    return { filtered, alerts };
  };

  /**
   * Agrupa os registros por período (semana) e por produto.
   * Retorna:
   * - weeks: Array de { dateStart, dateEnd, label } ordenado
   * - byProduct: Map<código, { meta, weeks: Array<number|0> }>
   */
  const groupData = (records) => {
    // 1. Identificar semanas únicas (por dateStart)
    const weekMap = new Map();
    records.forEach(rec => {
      const key = rec.dateStart.toISOString().slice(0, 10);
      if (!weekMap.has(key)) {
        weekMap.set(key, {
          dateStart: rec.dateStart,
          dateEnd:   rec.dateEnd,
          label: Utils.formatDate(rec.dateStart),
          key,
        });
      }
    });
    const weeks = Array.from(weekMap.values()).sort((a, b) => a.dateStart - b.dateStart);
    const weekIndex = new Map(weeks.map((w, i) => [w.key, i]));

    // 2. Agrupar por produto
    const byProduct = new Map();
    records.forEach(rec => {
      const key = rec.dateStart.toISOString().slice(0, 10);
      const wIdx = weekIndex.get(key);

      if (!byProduct.has(rec.code)) {
        byProduct.set(rec.code, {
          code:     rec.code,
          product:  rec.product,
          category: rec.category,
          quantities: new Array(weeks.length).fill(0),
        });
      }

      const entry = byProduct.get(rec.code);
      if (wIdx !== undefined) {
        entry.quantities[wIdx] += rec.quantity;
      }
      // Atualizar nome/categoria mais recentes
      entry.product  = rec.product;
      entry.category = rec.category;
    });

    return { weeks, byProduct };
  };

  return { loadHistory, loadProducts, enrichAndFilter, groupData, COLS };
})();
