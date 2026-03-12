import prisma from '../lib/prisma.js';

const DEFAULT_STATUS_OPTIONS = [
  { id: 'opt_todo', value: 'Yapılacak', color: '#94a3b8' },
  { id: 'opt_inprogress', value: 'Devam Ediyor', color: '#3b82f6' },
  { id: 'opt_done', value: 'Tamamlandı', color: '#22c55e' },
  { id: 'opt_blocked', value: 'Engellendi', color: '#ef4444' }
];

const DEFAULT_PRIORITY_OPTIONS = [
  { id: 'pri_low', value: 'Düşük', color: '#94a3b8' },
  { id: 'pri_medium', value: 'Orta', color: '#f59e0b' },
  { id: 'pri_high', value: 'Yüksek', color: '#f97316' },
  { id: 'pri_urgent', value: 'Acil', color: '#ef4444' }
];

class BoardService {
  async createBoard({ title, description, icon, projectId, userId }) {
    return prisma.$transaction(async (tx) => {
      const board = await tx.board.create({
        data: {
          title,
          description,
          icon,
          projectId: projectId || null,
          createdById: userId
        }
      });

      // Create default Status property
      const statusProp = await tx.boardProperty.create({
        data: {
          boardId: board.id,
          name: 'Durum',
          type: 'select',
          options: JSON.stringify(DEFAULT_STATUS_OPTIONS),
          orderIndex: 0
        }
      });

      // Create default Priority property
      await tx.boardProperty.create({
        data: {
          boardId: board.id,
          name: 'Öncelik',
          type: 'select',
          options: JSON.stringify(DEFAULT_PRIORITY_OPTIONS),
          orderIndex: 1
        }
      });

      // Create default Board (Kanban) view grouped by Status
      await tx.boardView.create({
        data: {
          boardId: board.id,
          title: 'Board',
          type: 'board',
          groupById: String(statusProp.id),
          orderIndex: 0
        }
      });

      // Add creator as admin member
      await tx.boardMember.create({
        data: {
          boardId: board.id,
          userId,
          role: 'admin'
        }
      });

      return this.getBoard(board.id, tx);
    });
  }

  async getBoard(boardId, client = prisma) {
    return client.board.findUnique({
      where: { id: boardId },
      include: {
        properties: { orderBy: { orderIndex: 'asc' } },
        views: { orderBy: { orderIndex: 'asc' } },
        cards: {
          where: { isArchived: false },
          include: {
            propertyValues: true,
            createdBy: { select: { id: true, username: true, fullName: true, email: true } }
          },
          orderBy: { orderIndex: 'asc' }
        },
        members: {
          include: {
            user: { select: { id: true, username: true, fullName: true, email: true } }
          }
        },
        createdBy: { select: { id: true, username: true, fullName: true, email: true } },
        project: { select: { id: true, name: true, color: true } },
        cardTemplates: true
      }
    });
  }

  async duplicateBoard(boardId, userId) {
    const source = await this.getBoard(boardId);
    if (!source) throw new Error('Board bulunamadı');

    return prisma.$transaction(async (tx) => {
      const board = await tx.board.create({
        data: {
          title: `${source.title} (Kopya)`,
          description: source.description,
          icon: source.icon,
          projectId: source.projectId,
          createdById: userId
        }
      });

      // Copy properties and build id mapping
      const propMap = {};
      for (const prop of source.properties) {
        const newProp = await tx.boardProperty.create({
          data: {
            boardId: board.id,
            name: prop.name,
            type: prop.type,
            options: prop.options,
            orderIndex: prop.orderIndex
          }
        });
        propMap[prop.id] = newProp.id;
      }

      // Copy views with remapped property references
      for (const view of source.views) {
        const remapJson = (json) => {
          if (!json) return null;
          let str = json;
          for (const [oldId, newId] of Object.entries(propMap)) {
            str = str.replace(new RegExp(`"${oldId}"`, 'g'), `"${newId}"`);
            str = str.replace(new RegExp(`\\b${oldId}\\b`, 'g'), String(newId));
          }
          return str;
        };

        await tx.boardView.create({
          data: {
            boardId: board.id,
            title: view.title,
            type: view.type,
            visibleProperties: remapJson(view.visibleProperties),
            filter: remapJson(view.filter),
            sortRules: remapJson(view.sortRules),
            groupById: view.groupById && propMap[view.groupById] ? String(propMap[view.groupById]) : view.groupById,
            cardOrder: null,
            columnWidths: remapJson(view.columnWidths),
            calendarDateProp: view.calendarDateProp,
            hiddenGroups: view.hiddenGroups,
            wipLimits: view.wipLimits,
            columnOrder: view.columnOrder,
            coverImageProp: view.coverImageProp,
            rowHeight: view.rowHeight,
            calculations: remapJson(view.calculations),
            orderIndex: view.orderIndex
          }
        });
      }

      // Copy cards with property values
      for (const card of source.cards) {
        const newCard = await tx.card.create({
          data: {
            boardId: board.id,
            title: card.title,
            icon: card.icon,
            orderIndex: card.orderIndex,
            createdById: userId
          }
        });

        for (const pv of card.propertyValues) {
          if (propMap[pv.propertyId]) {
            await tx.cardPropertyValue.create({
              data: {
                cardId: newCard.id,
                propertyId: propMap[pv.propertyId],
                value: pv.value
              }
            });
          }
        }
      }

      // Add creator as admin
      await tx.boardMember.create({
        data: { boardId: board.id, userId, role: 'admin' }
      });

      return this.getBoard(board.id, tx);
    });
  }

  async createFromTemplate(templateId, userId, { title, projectId } = {}) {
    const template = await prisma.board.findUnique({
      where: { id: templateId, isTemplate: true },
      include: {
        properties: { orderBy: { orderIndex: 'asc' } },
        views: { orderBy: { orderIndex: 'asc' } },
        cardTemplates: true
      }
    });
    if (!template) throw new Error('Şablon bulunamadı');

    return prisma.$transaction(async (tx) => {
      const board = await tx.board.create({
        data: {
          title: title || template.title,
          description: template.description,
          icon: template.icon,
          projectId: projectId || null,
          createdById: userId
        }
      });

      const propMap = {};
      for (const prop of template.properties) {
        const newProp = await tx.boardProperty.create({
          data: {
            boardId: board.id,
            name: prop.name,
            type: prop.type,
            options: prop.options,
            orderIndex: prop.orderIndex
          }
        });
        propMap[prop.id] = newProp.id;
      }

      for (const view of template.views) {
        await tx.boardView.create({
          data: {
            boardId: board.id,
            title: view.title,
            type: view.type,
            visibleProperties: view.visibleProperties,
            filter: view.filter,
            sortRules: view.sortRules,
            groupById: view.groupById && propMap[view.groupById] ? String(propMap[view.groupById]) : view.groupById,
            orderIndex: view.orderIndex
          }
        });
      }

      await tx.boardMember.create({
        data: { boardId: board.id, userId, role: 'admin' }
      });

      return this.getBoard(board.id, tx);
    });
  }

  async canAccess(boardId, userId) {
    const member = await prisma.boardMember.findUnique({
      where: { boardId_userId: { boardId, userId } }
    });
    if (member) return member.role;

    const board = await prisma.board.findUnique({
      where: { id: boardId },
      select: { createdById: true, isPublic: true }
    });
    if (!board) return null;
    if (board.createdById === userId) return 'admin';
    if (board.isPublic) return 'viewer';
    return null;
  }
}

export const boardService = new BoardService();
