/**
 * Parsea una cadena de rangos de páginas (1-based) como "1-3, 5, 8-10"
 * y devuelve un arreglo de índices 0-based válidos y ordenados sin duplicados.
 *
 * @param {string} input
 * @param {number} totalPages
 * @returns {{ indices: number[], error: string | null }}
 */
export function parsePageRanges(input, totalPages) {
  if (!input || !input.trim()) {
    return { indices: [], error: 'Ingresa al menos una página o rango (ej. 1-3, 5).' };
  }

  const tokens = input
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  const indexSet = new Set();

  for (const token of tokens) {
    if (/^\d+$/.test(token)) {
      const pageNum = parseInt(token, 10);
      if (pageNum < 1 || pageNum > totalPages) {
        return {
          indices: [],
          error: `La página ${pageNum} está fuera de rango (1-${totalPages}).`,
        };
      }
      indexSet.add(pageNum - 1);
    } else if (/^\d+\s*-\s*\d+$/.test(token)) {
      const [startStr, endStr] = token.split('-').map((s) => s.trim());
      const start = parseInt(startStr, 10);
      const end = parseInt(endStr, 10);

      if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
        return {
          indices: [],
          error: `El rango "${token}" está fuera de los límites (1-${totalPages}).`,
        };
      }
      if (start > end) {
        return {
          indices: [],
          error: `El rango "${token}" es inválido (inicio mayor que fin).`,
        };
      }

      for (let p = start; p <= end; p++) {
        indexSet.add(p - 1);
      }
    } else {
      return {
        indices: [],
        error: `Formato inválido en "${token}". Usa números y guiones, ej: 1-3, 5.`,
      };
    }
  }

  return {
    indices: Array.from(indexSet).sort((a, b) => a - b),
    error: null,
  };
}
