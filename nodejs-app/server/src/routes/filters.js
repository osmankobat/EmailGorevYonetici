import { Router } from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { zodValidate } from '../middleware/zodValidation.js';
import { createFilterSchema, applyFilterSchema } from '../middleware/zodSchemas.js';
import FilterService from '../services/FilterService.js';

const router = Router();

// Get user's saved filter sets
router.get('/', authenticate, async (req, res) => {
  try {
    const filterSets = await FilterService.getUserFilterSets(req.user.id);
    res.json(filterSets);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create new filter set
router.post('/', authenticate, zodValidate(createFilterSchema), async (req, res) => {
  try {
    const { name, criteria } = req.body;
    
    const filterSet = await FilterService.saveFilterSet(req.user.id, name, criteria);
    
    res.status(201).json(filterSet);
  } catch (error) {
    // Map service errors to appropriate HTTP status codes
    if (error.message.includes('required') || error.message.includes('must be')) {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: error.message });
  }
});

// Delete filter set
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    
    await FilterService.deleteFilterSet(id, req.user.id);
    
    res.json({ success: true });
  } catch (error) {
    // Map service errors to appropriate HTTP status codes
    if (error.message === 'Filter set not found') {
      return res.status(404).json({ error: error.message });
    }
    if (error.message.includes('Unauthorized')) {
      return res.status(403).json({ error: 'Unauthorized' });
    }
    res.status(500).json({ error: error.message });
  }
});

// Apply filters to tasks
router.post('/apply', authenticate, zodValidate(applyFilterSchema), async (req, res) => {
  try {
    const { criteria } = req.body;
    
    const tasks = await FilterService.applyFilters(req.user.id, criteria);
    
    res.json(tasks);
  } catch (error) {
    // Map service errors to appropriate HTTP status codes
    if (error.message.includes('required') || error.message.includes('must be') || error.message.includes('Unsupported')) {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: error.message });
  }
});

export default router;
