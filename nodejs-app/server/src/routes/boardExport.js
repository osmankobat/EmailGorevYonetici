import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { boardService } from '../services/BoardService.js';

const router = Router();

// GET /boards/:id/export?format=csv|json
router.get('/:id/export', authenticate, async (req, res) => {
  try {
    const boardId = Number(req.params.id);
    const role = await boardService.canAccess(boardId, req.user.id);
    if (!role) return res.status(403).json({ error: 'Erişiminiz yok' });

    const format = req.query.format || 'json';

    const board = await prisma.board.findUnique({
      where: { id: boardId },
      include: {
        properties: { orderBy: { orderIndex: 'asc' } },
        views: { orderBy: { orderIndex: 'asc' } },
        cards: {
          where: { isArchived: false },
          include: {
            propertyValues: true,
            contentBlocks: { orderBy: { orderIndex: 'asc' } },
            createdBy: { select: { id: true, username: true, fullName: true } }
          },
          orderBy: { orderIndex: 'asc' }
        }
      }
    });

    if (!board) return res.status(404).json({ error: 'Pano bulunamadı' });

    if (format === 'csv') {
      // Build CSV
      const propNames = board.properties.map(p => p.name);
      const header = ['Başlık', 'İkon', ...propNames, 'Oluşturan', 'Oluşturulma'];
      const rows = board.cards.map(card => {
        const values = board.properties.map(prop => {
          const pv = card.propertyValues.find(v => v.propertyId === prop.id);
          return pv?.value || '';
        });
        return [
          card.title,
          card.icon || '',
          ...values,
          card.createdBy?.fullName || card.createdBy?.username || '',
          new Date(card.createdAt).toISOString()
        ];
      });

      const escapeCsv = (val) => {
        const str = String(val ?? '');
        if (str.includes(',') || str.includes('"') || str.includes('\n')) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      };

      const csv = [header.map(escapeCsv).join(','), ...rows.map(r => r.map(escapeCsv).join(','))].join('\n');

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${board.title.replace(/[^a-zA-Z0-9_-\u00C0-\u024F\u0400-\u04FF]/g, '_')}.csv"`);
      // BOM for Excel UTF-8
      return res.send('\ufeff' + csv);
    }

    // JSON export
    const exportData = {
      version: 1,
      exportedAt: new Date().toISOString(),
      board: {
        title: board.title,
        description: board.description,
        icon: board.icon,
        properties: board.properties.map(p => ({
          name: p.name,
          type: p.type,
          options: p.options,
          orderIndex: p.orderIndex
        })),
        views: board.views.map(v => ({
          title: v.title,
          type: v.type,
          groupById: v.groupById,
          calendarDateProp: v.calendarDateProp,
          coverImageProp: v.coverImageProp,
          filter: v.filter,
          sortRules: v.sortRules,
          visibleProperties: v.visibleProperties,
          orderIndex: v.orderIndex
        })),
        cards: board.cards.map(card => ({
          title: card.title,
          icon: card.icon,
          coverImage: card.coverImage,
          orderIndex: card.orderIndex,
          propertyValues: card.propertyValues.map(pv => {
            const prop = board.properties.find(p => p.id === pv.propertyId);
            return { propertyName: prop?.name, value: pv.value };
          }),
          contentBlocks: card.contentBlocks.map(b => ({
            type: b.type,
            content: b.content,
            orderIndex: b.orderIndex
          }))
        }))
      }
    };

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${board.title.replace(/[^a-zA-Z0-9_-\u00C0-\u024F\u0400-\u04FF]/g, '_')}.json"`);
    return res.json(exportData);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /boards/import - Import board from JSON/CSV/Trello/Asana/Notion/Todoist
router.post('/import', authenticate, async (req, res) => {
  try {
    const { format, data, title, projectId } = req.body;
    if (!data) return res.status(400).json({ error: 'Veri gereklidir' });

    let boardData;

    switch (format) {
      case 'json':
        boardData = parseJsonImport(data);
        break;
      case 'csv':
        boardData = parseCsvImport(data);
        break;
      case 'trello':
        boardData = parseTrelloImport(data);
        break;
      case 'asana':
        boardData = parseAsanaImport(data);
        break;
      case 'notion':
        boardData = parseNotionImport(data);
        break;
      case 'todoist':
        boardData = parseTodoistImport(data);
        break;
      default:
        return res.status(400).json({ error: 'Geçersiz format' });
    }

    if (title) boardData.title = title;

    // Create board
    const board = await prisma.board.create({
      data: {
        title: boardData.title || 'İçe Aktarılmış Pano',
        description: boardData.description || null,
        icon: boardData.icon || '📋',
        createdById: req.user.id,
        projectId: projectId ? Number(projectId) : null
      }
    });

    // Create properties
    const propMap = {};
    for (let i = 0; i < (boardData.properties || []).length; i++) {
      const p = boardData.properties[i];
      const prop = await prisma.boardProperty.create({
        data: {
          boardId: board.id,
          name: p.name,
          type: p.type || 'text',
          options: p.options || null,
          orderIndex: i
        }
      });
      propMap[p.name] = prop.id;
    }

    // Create default view
    const groupPropId = boardData.groupByPropName && propMap[boardData.groupByPropName]
      ? String(propMap[boardData.groupByPropName])
      : null;
    await prisma.boardView.create({
      data: {
        boardId: board.id,
        title: 'Board',
        type: 'board',
        groupById: groupPropId,
        orderIndex: 0
      }
    });
    await prisma.boardView.create({
      data: {
        boardId: board.id,
        title: 'Tablo',
        type: 'table',
        orderIndex: 1
      }
    });

    // Create cards
    for (let i = 0; i < (boardData.cards || []).length; i++) {
      const c = boardData.cards[i];
      const card = await prisma.card.create({
        data: {
          boardId: board.id,
          title: c.title || `Kart ${i + 1}`,
          icon: c.icon || null,
          orderIndex: i,
          createdById: req.user.id
        }
      });

      // Set property values
      for (const pv of (c.propertyValues || [])) {
        const propId = propMap[pv.propertyName];
        if (propId && pv.value) {
          await prisma.cardPropertyValue.create({
            data: { cardId: card.id, propertyId: propId, value: String(pv.value) }
          });
        }
      }
    }

    // Return the created board
    const result = await boardService.getBoard(board.id);
    res.status(201).json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --- Import parsers ---

function parseJsonImport(data) {
  const parsed = typeof data === 'string' ? JSON.parse(data) : data;
  if (parsed.board) return parsed.board;
  return parsed;
}

function parseCsvImport(csvString) {
  const lines = csvString.split('\n').filter(l => l.trim());
  if (lines.length === 0) return { title: 'CSV Import', cards: [] };

  // Parse header
  const header = parseCsvLine(lines[0]);
  const titleIdx = header.findIndex(h => h.toLowerCase().includes('başlık') || h.toLowerCase().includes('title') || h.toLowerCase().includes('name'));
  const actualTitleIdx = titleIdx >= 0 ? titleIdx : 0;

  // Build properties from columns (except title column)
  const properties = header
    .filter((_, i) => i !== actualTitleIdx)
    .map(name => ({ name: name.trim(), type: 'text' }));

  // Parse rows
  const cards = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (!cols[actualTitleIdx]?.trim()) continue;

    const propertyValues = [];
    let propIdx = 0;
    for (let j = 0; j < header.length; j++) {
      if (j === actualTitleIdx) continue;
      if (cols[j]?.trim()) {
        propertyValues.push({ propertyName: header[j].trim(), value: cols[j].trim() });
      }
      propIdx++;
    }

    cards.push({ title: cols[actualTitleIdx].trim(), propertyValues });
  }

  return { title: 'CSV Import', properties, cards };
}

function parseCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        result.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
  }
  result.push(current);
  return result;
}

function parseTrelloImport(data) {
  const parsed = typeof data === 'string' ? JSON.parse(data) : data;

  // Trello JSON export format
  const lists = (parsed.lists || []).filter(l => !l.closed);
  const trelloCards = (parsed.cards || []).filter(c => !c.closed);
  const labels = parsed.labels || [];

  // Build status property from lists
  const statusOptions = lists.map((l, i) => ({
    id: `tl_${i}`,
    value: l.name,
    color: ['#94a3b8', '#3b82f6', '#f59e0b', '#22c55e', '#ef4444', '#8b5cf6', '#06b6d4'][i % 7]
  }));

  // Build label property
  const labelOptions = labels.filter(l => l.name).map((l, i) => ({
    id: `lb_${i}`,
    value: l.name,
    color: l.color ? trelloColorMap(l.color) : '#94a3b8'
  }));

  const properties = [
    { name: 'Liste', type: 'select', options: JSON.stringify(statusOptions) },
    { name: 'Açıklama', type: 'text' }
  ];
  if (labelOptions.length > 0) {
    properties.push({ name: 'Etiketler', type: 'multiSelect', options: JSON.stringify(labelOptions) });
  }
  properties.push({ name: 'Son Tarih', type: 'date' });

  const listMap = {};
  lists.forEach(l => { listMap[l.id] = l.name; });

  const cards = trelloCards.map((c, i) => {
    const pvs = [
      { propertyName: 'Liste', value: listMap[c.idList] || '' }
    ];
    if (c.desc) pvs.push({ propertyName: 'Açıklama', value: c.desc });
    if (c.due) pvs.push({ propertyName: 'Son Tarih', value: c.due.split('T')[0] });
    if (c.labels?.length) {
      pvs.push({ propertyName: 'Etiketler', value: c.labels.map(l => l.name).filter(Boolean).join(', ') });
    }
    return { title: c.name, propertyValues: pvs };
  });

  return {
    title: parsed.name || 'Trello Import',
    description: parsed.desc || null,
    properties,
    cards,
    groupByPropName: 'Liste'
  };
}

function trelloColorMap(color) {
  const map = {
    green: '#22c55e', yellow: '#f59e0b', orange: '#f97316', red: '#ef4444',
    purple: '#8b5cf6', blue: '#3b82f6', sky: '#06b6d4', lime: '#84cc16',
    pink: '#ec4899', black: '#374151'
  };
  return map[color] || '#94a3b8';
}

function parseAsanaImport(data) {
  const parsed = typeof data === 'string' ? JSON.parse(data) : data;
  const tasks = parsed.data || parsed.tasks || parsed;
  if (!Array.isArray(tasks)) return { title: 'Asana Import', cards: [] };

  const sections = [...new Set(tasks.map(t => t.memberships?.[0]?.section?.name || t.section || 'Genel').filter(Boolean))];
  const sectionOptions = sections.map((s, i) => ({
    id: `as_${i}`, value: s,
    color: ['#94a3b8', '#3b82f6', '#f59e0b', '#22c55e', '#ef4444'][i % 5]
  }));

  const properties = [
    { name: 'Bölüm', type: 'select', options: JSON.stringify(sectionOptions) },
    { name: 'Durum', type: 'select', options: JSON.stringify([
      { id: 'ad_0', value: 'Açık', color: '#3b82f6' },
      { id: 'ad_1', value: 'Tamamlandı', color: '#22c55e' }
    ])},
    { name: 'Son Tarih', type: 'date' },
    { name: 'Açıklama', type: 'text' }
  ];

  const cards = tasks.filter(t => t.name?.trim()).map(t => ({
    title: t.name,
    propertyValues: [
      { propertyName: 'Bölüm', value: t.memberships?.[0]?.section?.name || t.section || 'Genel' },
      { propertyName: 'Durum', value: t.completed ? 'Tamamlandı' : 'Açık' },
      ...(t.due_on ? [{ propertyName: 'Son Tarih', value: t.due_on }] : []),
      ...(t.notes ? [{ propertyName: 'Açıklama', value: t.notes }] : [])
    ]
  }));

  return { title: parsed.name || 'Asana Import', properties, cards, groupByPropName: 'Bölüm' };
}

function parseNotionImport(data) {
  const parsed = typeof data === 'string' ? JSON.parse(data) : data;
  const pages = parsed.results || parsed.pages || (Array.isArray(parsed) ? parsed : []);

  // Collect all property names from first page
  const propNames = new Set();
  pages.forEach(p => {
    Object.keys(p.properties || {}).forEach(k => propNames.add(k));
  });

  const properties = [...propNames].filter(n => n.toLowerCase() !== 'name' && n.toLowerCase() !== 'title')
    .map(name => ({ name, type: 'text' }));

  const cards = pages.map(page => {
    const titleProp = page.properties?.Name || page.properties?.Title || page.properties?.name;
    let title = 'Untitled';
    if (titleProp?.title?.[0]?.plain_text) title = titleProp.title[0].plain_text;
    else if (typeof titleProp === 'string') title = titleProp;

    const pvs = [];
    for (const [key, val] of Object.entries(page.properties || {})) {
      if (key.toLowerCase() === 'name' || key.toLowerCase() === 'title') continue;
      let value = '';
      if (val.select?.name) value = val.select.name;
      else if (val.multi_select) value = val.multi_select.map(s => s.name).join(', ');
      else if (val.date?.start) value = val.date.start;
      else if (val.rich_text?.[0]?.plain_text) value = val.rich_text[0].plain_text;
      else if (val.number !== undefined && val.number !== null) value = String(val.number);
      else if (val.checkbox !== undefined) value = val.checkbox ? 'true' : 'false';
      if (value) pvs.push({ propertyName: key, value });
    }

    return { title, propertyValues: pvs };
  });

  return { title: 'Notion Import', properties, cards };
}

function parseTodoistImport(data) {
  const parsed = typeof data === 'string' ? JSON.parse(data) : data;
  const items = parsed.items || parsed.tasks || (Array.isArray(parsed) ? parsed : []);

  const priorities = [
    { id: 'tp_1', value: 'Öncelik 1', color: '#ef4444' },
    { id: 'tp_2', value: 'Öncelik 2', color: '#f97316' },
    { id: 'tp_3', value: 'Öncelik 3', color: '#f59e0b' },
    { id: 'tp_4', value: 'Normal', color: '#94a3b8' }
  ];

  const projectNames = [...new Set(items.map(i => i.project?.name || i.project_name || 'Genel').filter(Boolean))];
  const projectOptions = projectNames.map((n, i) => ({
    id: `tdp_${i}`, value: n,
    color: ['#3b82f6', '#22c55e', '#f59e0b', '#8b5cf6', '#ef4444'][i % 5]
  }));

  const properties = [
    { name: 'Öncelik', type: 'select', options: JSON.stringify(priorities) },
    { name: 'Proje', type: 'select', options: JSON.stringify(projectOptions) },
    { name: 'Son Tarih', type: 'date' },
    { name: 'Açıklama', type: 'text' },
    { name: 'Durum', type: 'checkbox' }
  ];

  const cards = items.filter(i => i.content?.trim() || i.title?.trim()).map(item => {
    const priority = item.priority || 4;
    const priorityVal = priority === 1 ? 'Öncelik 1' : priority === 2 ? 'Öncelik 2' : priority === 3 ? 'Öncelik 3' : 'Normal';

    return {
      title: item.content || item.title,
      propertyValues: [
        { propertyName: 'Öncelik', value: priorityVal },
        { propertyName: 'Proje', value: item.project?.name || item.project_name || 'Genel' },
        ...(item.due?.date ? [{ propertyName: 'Son Tarih', value: item.due.date }] : []),
        ...(item.description ? [{ propertyName: 'Açıklama', value: item.description }] : []),
        { propertyName: 'Durum', value: item.checked || item.is_completed ? 'true' : 'false' }
      ]
    };
  });

  return { title: 'Todoist Import', properties, cards, groupByPropName: 'Öncelik' };
}

export default router;
