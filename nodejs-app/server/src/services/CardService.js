import prisma from '../lib/prisma.js';

class CardService {
  applyFilters(cards, filter, properties) {
    if (!filter) return cards;

    let parsed;
    try { parsed = typeof filter === 'string' ? JSON.parse(filter) : filter; } catch { return cards; }

    if (!parsed.conditions || !parsed.conditions.length) return cards;

    return cards.filter(card => {
      const results = parsed.conditions.map(cond => {
        const prop = properties.find(p => p.id === Number(cond.propertyId));
        if (!prop) return true;

        const pv = card.propertyValues.find(v => v.propertyId === Number(cond.propertyId));
        const value = pv?.value || '';

        return this.evaluateCondition(value, cond.operator, cond.value, prop.type);
      });

      return parsed.operator === 'or' ? results.some(Boolean) : results.every(Boolean);
    });
  }

  evaluateCondition(actual, operator, expected, propType) {
    const a = (actual || '').toLowerCase();
    const e = (expected || '').toLowerCase();

    switch (operator) {
      case 'is': return a === e;
      case 'isNot': return a !== e;
      case 'contains': return a.includes(e);
      case 'notContains': return !a.includes(e);
      case 'startsWith': return a.startsWith(e);
      case 'endsWith': return a.endsWith(e);
      case 'isEmpty': return !actual || actual.trim() === '';
      case 'isNotEmpty': return actual && actual.trim() !== '';
      case 'isGreaterThan': return Number(actual) > Number(expected);
      case 'isLessThan': return Number(actual) < Number(expected);
      case 'isBefore': return new Date(actual) < new Date(expected);
      case 'isAfter': return new Date(actual) > new Date(expected);
      case 'includes': {
        try {
          const arr = JSON.parse(actual);
          return Array.isArray(arr) && arr.includes(expected);
        } catch { return false; }
      }
      case 'notIncludes': {
        try {
          const arr = JSON.parse(actual);
          return !Array.isArray(arr) || !arr.includes(expected);
        } catch { return true; }
      }
      case 'isChecked': return actual === 'true';
      case 'isNotChecked': return actual !== 'true';
      default: return true;
    }
  }

  applySorting(cards, sortRules, properties) {
    if (!sortRules) return cards;

    let parsed;
    try { parsed = typeof sortRules === 'string' ? JSON.parse(sortRules) : sortRules; } catch { return cards; }

    if (!Array.isArray(parsed) || !parsed.length) return cards;

    return [...cards].sort((a, b) => {
      for (const rule of parsed) {
        const propId = Number(rule.propertyId);
        const prop = properties.find(p => p.id === propId);
        if (!prop) continue;

        const aVal = a.propertyValues.find(v => v.propertyId === propId)?.value || '';
        const bVal = b.propertyValues.find(v => v.propertyId === propId)?.value || '';
        const dir = rule.direction === 'desc' ? -1 : 1;

        let cmp = 0;
        if (prop.type === 'number') {
          cmp = (Number(aVal) || 0) - (Number(bVal) || 0);
        } else if (prop.type === 'date' || prop.type === 'dateTime') {
          cmp = new Date(aVal || 0).getTime() - new Date(bVal || 0).getTime();
        } else if (prop.type === 'checkbox') {
          cmp = (aVal === 'true' ? 1 : 0) - (bVal === 'true' ? 1 : 0);
        } else {
          cmp = aVal.localeCompare(bVal, 'tr');
        }

        if (cmp !== 0) return cmp * dir;
      }
      return a.orderIndex - b.orderIndex;
    });
  }

  groupCards(cards, groupById, properties) {
    if (!groupById) return { '': cards };

    const propId = Number(groupById);
    const prop = properties.find(p => p.id === propId);
    if (!prop) return { '': cards };

    let optionValues = [];
    if (prop.type === 'select' || prop.type === 'multiSelect') {
      try {
        const opts = JSON.parse(prop.options || '[]');
        optionValues = opts.map(o => o.value);
      } catch { /* empty */ }
    }

    const groups = {};

    // Initialize groups for known option values
    for (const val of optionValues) {
      groups[val] = [];
    }
    groups['__ungrouped'] = [];

    for (const card of cards) {
      const pv = card.propertyValues.find(v => v.propertyId === propId);
      const value = pv?.value || '';

      if (prop.type === 'multiSelect') {
        try {
          const vals = JSON.parse(value);
          if (Array.isArray(vals) && vals.length) {
            for (const v of vals) {
              if (!groups[v]) groups[v] = [];
              groups[v].push(card);
            }
          } else {
            groups['__ungrouped'].push(card);
          }
        } catch {
          groups['__ungrouped'].push(card);
        }
      } else if (prop.type === 'checkbox') {
        const key = value === 'true' ? 'Evet' : 'Hayır';
        if (!groups[key]) groups[key] = [];
        groups[key].push(card);
      } else if (prop.type === 'person') {
        const key = value || '__ungrouped';
        if (!groups[key]) groups[key] = [];
        groups[key].push(card);
      } else {
        const key = value || '__ungrouped';
        if (!groups[key]) groups[key] = [];
        groups[key].push(card);
      }
    }

    // Remove empty ungrouped
    if (groups['__ungrouped'] && groups['__ungrouped'].length === 0) {
      delete groups['__ungrouped'];
    }

    return groups;
  }

  async processCardsForView(boardId, viewId) {
    const board = await prisma.board.findUnique({
      where: { id: boardId },
      include: {
        properties: { orderBy: { orderIndex: 'asc' } },
        cards: {
          where: { isArchived: false },
          include: {
            propertyValues: true,
            createdBy: { select: { id: true, username: true, fullName: true, email: true } }
          },
          orderBy: { orderIndex: 'asc' }
        }
      }
    });

    if (!board) return null;

    let view = null;
    if (viewId) {
      view = await prisma.boardView.findUnique({ where: { id: Number(viewId) } });
    }

    let cards = board.cards;

    if (view?.filter) {
      cards = this.applyFilters(cards, view.filter, board.properties);
    }

    if (view?.sortRules) {
      cards = this.applySorting(cards, view.sortRules, board.properties);
    }

    const grouped = view?.groupById
      ? this.groupCards(cards, view.groupById, board.properties)
      : null;

    return { cards, grouped, properties: board.properties, view };
  }
}

export const cardService = new CardService();
