import prisma from '../lib/prisma.js';

// Badge definitions
const BADGES = {
  // Task completion badges
  first_task: { name: 'İlk Adım', description: 'İlk görevini tamamladın', icon: '🎯', xp: 10 },
  task_10: { name: 'Çalışkan', description: '10 görev tamamladın', icon: '⭐', xp: 50 },
  task_50: { name: 'Üretken', description: '50 görev tamamladın', icon: '🌟', xp: 150 },
  task_100: { name: 'Süper Star', description: '100 görev tamamladın', icon: '💫', xp: 300 },
  task_500: { name: 'Efsane', description: '500 görev tamamladın', icon: '🏆', xp: 1000 },

  // Streak badges
  streak_3: { name: 'Isınma Turu', description: '3 gün üst üste görev tamamladın', icon: '🔥', xp: 30 },
  streak_7: { name: 'Haftalık Seri', description: '7 gün üst üste görev tamamladın', icon: '🔥🔥', xp: 70 },
  streak_30: { name: 'Aylık Seri', description: '30 gün üst üste görev tamamladın', icon: '🔥🔥🔥', xp: 300 },

  // Speed badges
  early_bird: { name: 'Erken Kuş', description: 'Deadline\'dan önce tamamladın', icon: '🐦', xp: 20 },
  speed_demon: { name: 'Hız Şeytanı', description: 'Aynı gün 5 görev tamamladın', icon: '⚡', xp: 50 },

  // Category badges
  project_master: { name: 'Proje Ustası', description: 'Bir projeyi tamamladın', icon: '📁', xp: 100 },
  team_player: { name: 'Takım Oyuncusu', description: '10 yorum yaptın', icon: '💬', xp: 40 },

  // Level badges
  level_5: { name: 'Çırak', description: 'Seviye 5\'e ulaştın', icon: '🥉', xp: 0 },
  level_10: { name: 'Kalfa', description: 'Seviye 10\'a ulaştın', icon: '🥈', xp: 0 },
  level_25: { name: 'Usta', description: 'Seviye 25\'e ulaştın', icon: '🥇', xp: 0 },
  level_50: { name: 'Grandmaster', description: 'Seviye 50\'ye ulaştın', icon: '👑', xp: 0 }
};

// XP required for each level
const getXpForLevel = (level) => Math.floor(100 * Math.pow(1.5, level - 1));

class GamificationService {
  async getUserStats(userId) {
    let stats = await prisma.userStats.findUnique({ where: { userId } });

    if (!stats) {
      stats = await prisma.userStats.create({
        data: { userId }
      });
    }

    return stats;
  }

  async getUserAchievements(userId) {
    const achievements = await prisma.userAchievement.findMany({
      where: { userId },
      orderBy: { earnedAt: 'desc' }
    });

    return achievements.map(a => ({
      ...a,
      badge: BADGES[a.badgeId]
    }));
  }

  async onTaskCompleted(userId, task) {
    const stats = await this.getUserStats(userId);
    const today = new Date().toDateString();
    const lastActive = stats.lastActiveDate?.toDateString();

    // Update streak
    let newStreak = stats.currentStreak;
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    if (lastActive === today) {
      // Already active today, streak stays
    } else if (lastActive === yesterday.toDateString()) {
      // Consecutive day
      newStreak += 1;
    } else if (lastActive !== today) {
      // Streak broken
      newStreak = 1;
    }

    const longestStreak = Math.max(stats.longestStreak, newStreak);
    const tasksCompleted = stats.tasksCompleted + 1;

    // Calculate XP
    let xpGained = 10; // Base XP for task completion
    if (task.priority === 'high') xpGained += 5;
    if (task.dueDate && new Date(task.dueDate) > new Date()) xpGained += 10; // Early completion

    const newXp = stats.xp + xpGained;

    // Calculate level
    let level = stats.level;
    let xpNeeded = getXpForLevel(level + 1);
    while (newXp >= xpNeeded) {
      level++;
      xpNeeded = getXpForLevel(level + 1);
    }

    // Update stats
    await prisma.userStats.update({
      where: { userId },
      data: {
        tasksCompleted,
        currentStreak: newStreak,
        longestStreak,
        lastActiveDate: new Date(),
        xp: newXp,
        level
      }
    });

    // Check for new badges
    const newBadges = [];

    // Task completion badges
    if (tasksCompleted === 1) newBadges.push('first_task');
    if (tasksCompleted === 10) newBadges.push('task_10');
    if (tasksCompleted === 50) newBadges.push('task_50');
    if (tasksCompleted === 100) newBadges.push('task_100');
    if (tasksCompleted === 500) newBadges.push('task_500');

    // Streak badges
    if (newStreak === 3) newBadges.push('streak_3');
    if (newStreak === 7) newBadges.push('streak_7');
    if (newStreak === 30) newBadges.push('streak_30');

    // Level badges
    if (level === 5 && stats.level < 5) newBadges.push('level_5');
    if (level === 10 && stats.level < 10) newBadges.push('level_10');
    if (level === 25 && stats.level < 25) newBadges.push('level_25');
    if (level === 50 && stats.level < 50) newBadges.push('level_50');

    // Early completion badge
    if (task.dueDate && new Date(task.dueDate) > new Date()) {
      const hasEarlyBird = await prisma.userAchievement.findUnique({
        where: { userId_badgeId: { userId, badgeId: 'early_bird' } }
      });
      if (!hasEarlyBird) newBadges.push('early_bird');
    }

    // Award new badges
    const earnedBadges = [];
    for (const badgeId of newBadges) {
      try {
        await prisma.userAchievement.create({
          data: { userId, badgeId }
        });
        earnedBadges.push({ badgeId, badge: BADGES[badgeId] });

        // Add badge XP
        if (BADGES[badgeId].xp > 0) {
          await prisma.userStats.update({
            where: { userId },
            data: { xp: { increment: BADGES[badgeId].xp } }
          });
        }
      } catch (e) {
        // Badge already earned
      }
    }

    return {
      xpGained,
      newLevel: level > stats.level ? level : null,
      newBadges: earnedBadges,
      stats: { tasksCompleted, currentStreak: newStreak, level, xp: newXp }
    };
  }

  async getLeaderboard(limit = 10) {
    const stats = await prisma.userStats.findMany({
      take: limit,
      orderBy: { xp: 'desc' },
      include: {
        // We can't include user directly, so we'll do a separate query
      }
    });

    // Get user info for each stat
    const userIds = stats.map(s => s.userId);
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, username: true, fullName: true }
    });

    const userMap = new Map(users.map(u => [u.id, u]));

    return stats.map((s, index) => ({
      rank: index + 1,
      user: userMap.get(s.userId),
      level: s.level,
      xp: s.xp,
      tasksCompleted: s.tasksCompleted,
      currentStreak: s.currentStreak
    }));
  }

  getAllBadges() {
    return Object.entries(BADGES).map(([id, badge]) => ({ id, ...badge }));
  }
}

export const gamificationService = new GamificationService();
export default gamificationService;
