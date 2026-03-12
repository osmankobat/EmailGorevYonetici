// Singleton SSE client manager
// Centralizes SSE client management so multiple modules (reminder, chat, etc.)
// can broadcast through the same SSE connection.

class SSEManager {
  constructor() {
    this.clients = new Map(); // Map<userId, Set<Response>>
    this.boardSubscriptions = new Map(); // Map<boardId, Set<userId>>
  }

  addClient(userId, res) {
    if (!this.clients.has(userId)) {
      this.clients.set(userId, new Set());
    }
    this.clients.get(userId).add(res);

    res.on('close', () => {
      this.clients.get(userId)?.delete(res);
      if (this.clients.get(userId)?.size === 0) {
        this.clients.delete(userId);
      }
    });
  }

  removeClient(userId, res) {
    if (res) {
      this.clients.get(userId)?.delete(res);
      if (this.clients.get(userId)?.size === 0) {
        this.clients.delete(userId);
      }
    } else {
      this.clients.delete(userId);
    }
  }

  broadcast(userId, data) {
    const clients = this.clients.get(userId);
    if (!clients || clients.size === 0) return;

    const payload = `data: ${JSON.stringify(data)}\n\n`;
    clients.forEach(client => {
      try {
        client.write(payload);
      } catch (err) {
        // Client disconnected, remove it
        clients.delete(client);
      }
    });
  }

  hasClients(userId) {
    const clients = this.clients.get(userId);
    return clients && clients.size > 0;
  }

  getConnectedUserIds() {
    return Array.from(this.clients.keys());
  }

  subscribeToBoard(boardId, userId) {
    if (!this.boardSubscriptions.has(boardId)) {
      this.boardSubscriptions.set(boardId, new Set());
    }
    this.boardSubscriptions.get(boardId).add(userId);
  }

  unsubscribeFromBoard(boardId, userId) {
    this.boardSubscriptions.get(boardId)?.delete(userId);
    if (this.boardSubscriptions.get(boardId)?.size === 0) {
      this.boardSubscriptions.delete(boardId);
    }
  }

  broadcastToBoard(boardId, data, excludeUserId = null) {
    const subscribers = this.boardSubscriptions.get(boardId);
    if (!subscribers || subscribers.size === 0) return;

    for (const userId of subscribers) {
      if (excludeUserId && userId === excludeUserId) continue;
      this.broadcast(userId, { ...data, boardId });
    }
  }
}

export const sseManager = new SSEManager();
