class CalculationService {
  calculate(type, values) {
    const nums = values.map(v => Number(v)).filter(n => !isNaN(n));

    switch (type) {
      case 'count': return values.length;
      case 'countEmpty': return values.filter(v => !v || v.trim() === '').length;
      case 'countNotEmpty': return values.filter(v => v && v.trim() !== '').length;
      case 'countValues': return new Set(values.filter(v => v && v.trim() !== '')).size;
      case 'countUniqueValues': return new Set(values.filter(v => v && v.trim() !== '')).size;
      case 'countChecked': return values.filter(v => v === 'true').length;
      case 'countUnchecked': return values.filter(v => v !== 'true').length;
      case 'percentChecked': return values.length ? Math.round((values.filter(v => v === 'true').length / values.length) * 100) : 0;
      case 'percentUnchecked': return values.length ? Math.round((values.filter(v => v !== 'true').length / values.length) * 100) : 0;
      case 'sum': return nums.reduce((a, b) => a + b, 0);
      case 'average': return nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100 : 0;
      case 'median': {
        if (!nums.length) return 0;
        const sorted = [...nums].sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      }
      case 'min': return nums.length ? Math.min(...nums) : 0;
      case 'max': return nums.length ? Math.max(...nums) : 0;
      case 'range': return nums.length ? Math.max(...nums) - Math.min(...nums) : 0;
      case 'earliestDate': {
        const dates = values.filter(v => v).map(v => new Date(v)).filter(d => !isNaN(d));
        return dates.length ? new Date(Math.min(...dates)).toISOString() : null;
      }
      case 'latestDate': {
        const dates = values.filter(v => v).map(v => new Date(v)).filter(d => !isNaN(d));
        return dates.length ? new Date(Math.max(...dates)).toISOString() : null;
      }
      case 'dateRange': {
        const dates = values.filter(v => v).map(v => new Date(v)).filter(d => !isNaN(d));
        if (dates.length < 2) return 0;
        const diff = Math.max(...dates) - Math.min(...dates);
        return Math.round(diff / (1000 * 60 * 60 * 24));
      }
      default: return null;
    }
  }

  computeForProperty(cards, propertyId, calcType) {
    const values = cards.map(card => {
      const pv = card.propertyValues?.find(v => v.propertyId === propertyId);
      return pv?.value || '';
    });
    return this.calculate(calcType, values);
  }

  computeAllForView(cards, calculations) {
    if (!calculations) return {};
    let parsed;
    try { parsed = typeof calculations === 'string' ? JSON.parse(calculations) : calculations; } catch { return {}; }

    const results = {};
    for (const [propId, calcType] of Object.entries(parsed)) {
      results[propId] = this.computeForProperty(cards, Number(propId), calcType);
    }
    return results;
  }
}

export const calculationService = new CalculationService();
