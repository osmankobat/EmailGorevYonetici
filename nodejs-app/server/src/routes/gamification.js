import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { gamificationService } from '../services/GamificationService.js';

const router = Router();

// Get user stats and achievements
router.get('/stats', authenticate, async (req, res) => {
  try {
    const stats = await gamificationService.getUserStats(req.user.id);
    const achievements = await gamificationService.getUserAchievements(req.user.id);

    res.json({ stats, achievements });
  } catch (error) {
    console.error('Get gamification stats error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get all available badges
router.get('/badges', authenticate, async (req, res) => {
  try {
    const badges = gamificationService.getAllBadges();
    const userAchievements = await gamificationService.getUserAchievements(req.user.id);
    const earnedIds = new Set(userAchievements.map(a => a.badgeId));

    const badgesWithStatus = badges.map(badge => ({
      ...badge,
      earned: earnedIds.has(badge.id)
    }));

    res.json(badgesWithStatus);
  } catch (error) {
    console.error('Get badges error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get leaderboard
router.get('/leaderboard', authenticate, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const leaderboard = await gamificationService.getLeaderboard(limit);

    res.json(leaderboard);
  } catch (error) {
    console.error('Get leaderboard error:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
