import { Router } from 'express';
import { spawn } from 'child_process';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { authenticate } from '../middleware/auth.js';
import { zodValidate } from '../middleware/zodValidation.js';
import {
  createDashboardSchema,
  updateDashboardSchema,
  reorderDashboardsSchema,
  uploadScriptSchema,
  updateScriptSchema
} from '../middleware/zodSchemas.js';

const router = Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DASHBOARDS_DIR = path.join(__dirname, '../../../dashboards');

// Get dashboard config
const getConfig = async () => {
  const configPath = path.join(DASHBOARDS_DIR, 'config.json');
  const data = await fs.readFile(configPath, 'utf-8');
  return JSON.parse(data);
};

// Save dashboard config
const saveConfig = async (config) => {
  const configPath = path.join(DASHBOARDS_DIR, 'config.json');
  await fs.writeFile(configPath, JSON.stringify(config, null, 2));
};

// List all dashboards
router.get('/', authenticate, async (req, res) => {
  try {
    const config = await getConfig();
    const dashboards = config.dashboards
      .filter(d => d.enabled)
      .sort((a, b) => a.order - b.order);
    
    res.json({ dashboards, categories: config.categories });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get all dashboards (including disabled) for admin
router.get('/admin', authenticate, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Sadece adminler erisebilir' });
    }
    const config = await getConfig();
    res.json(config);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get single dashboard HTML
router.get('/:id/html', authenticate, async (req, res) => {
  try {
    const config = await getConfig();
    const dashboard = config.dashboards.find(d => d.id === req.params.id);
    
    if (!dashboard) {
      return res.status(404).json({ error: 'Dashboard bulunamadı' });
    }

    const htmlPath = path.join(DASHBOARDS_DIR, 'output', dashboard.output);
    
    try {
      const html = await fs.readFile(htmlPath, 'utf-8');
      res.json({ html, dashboard });
    } catch {
      // HTML yoksa oluştur
      const result = await runPythonScript(dashboard.script);
      if (result.success) {
        const html = await fs.readFile(htmlPath, 'utf-8');
        res.json({ html, dashboard, freshlyGenerated: true });
      } else {
        res.status(500).json({ error: 'Dashboard oluşturulamadı', details: result.error });
      }
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Regenerate dashboard
router.post('/:id/regenerate', authenticate, async (req, res) => {
  try {
    const config = await getConfig();
    const dashboard = config.dashboards.find(d => d.id === req.params.id);
    
    if (!dashboard) {
      return res.status(404).json({ error: 'Dashboard bulunamadı' });
    }

    const result = await runPythonScript(dashboard.script, req.body.data);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create new dashboard
router.post('/', authenticate, zodValidate(createDashboardSchema), async (req, res) => {
  try {
    const { name, description, script, category, icon } = req.body;
    const config = await getConfig();
    
    const id = name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    const output = `${id}.html`;
    
    // Check if exists
    if (config.dashboards.find(d => d.id === id)) {
      return res.status(400).json({ error: 'Bu isimde dashboard zaten var' });
    }

    const newDashboard = {
      id,
      name,
      description: description || '',
      script,
      output,
      icon: icon || 'BarChart2',
      category: category || config.settings.defaultCategory,
      refreshInterval: 3600,
      enabled: true,
      order: config.dashboards.length + 1
    };

    config.dashboards.push(newDashboard);
    await saveConfig(config);

    res.status(201).json(newDashboard);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update dashboard
router.put('/:id', authenticate, zodValidate(updateDashboardSchema), async (req, res) => {
  try {
    const config = await getConfig();
    const index = config.dashboards.findIndex(d => d.id === req.params.id);
    
    if (index === -1) {
      return res.status(404).json({ error: 'Dashboard bulunamadı' });
    }

    config.dashboards[index] = { ...config.dashboards[index], ...req.body };
    await saveConfig(config);

    res.json(config.dashboards[index]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete dashboard
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const config = await getConfig();
    const index = config.dashboards.findIndex(d => d.id === req.params.id);
    
    if (index === -1) {
      return res.status(404).json({ error: 'Dashboard bulunamadı' });
    }

    const dashboard = config.dashboards[index];
    config.dashboards.splice(index, 1);
    await saveConfig(config);

    // Delete output file
    try {
      await fs.unlink(path.join(DASHBOARDS_DIR, 'output', dashboard.output));
    } catch {}

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Reorder dashboards
router.post('/reorder', authenticate, zodValidate(reorderDashboardsSchema), async (req, res) => {
  try {
    const { order } = req.body; // Array of dashboard IDs in new order
    const config = await getConfig();

    order.forEach((id, index) => {
      const dashboard = config.dashboards.find(d => d.id === id);
      if (dashboard) dashboard.order = index + 1;
    });

    config.dashboards.sort((a, b) => a.order - b.order);
    await saveConfig(config);

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Upload Python script
router.post('/upload-script', authenticate, zodValidate(uploadScriptSchema), async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Sadece adminler script yukleyebilir' });
    }

    const { filename, content } = req.body;

    // Path traversal koruması
    const safeName = path.basename(filename);
    if (!safeName.endsWith('.py') || safeName.includes('..')) {
      return res.status(400).json({ error: 'Gecersiz dosya adi' });
    }

    const scriptPath = path.join(DASHBOARDS_DIR, 'scripts', safeName);
    await fs.writeFile(scriptPath, content);

    res.json({ success: true, path: scriptPath });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get Python script content
router.get('/script/:filename', authenticate, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Sadece adminler script okuyabilir' });
    }
    const safeName = path.basename(req.params.filename);
    const scriptPath = path.join(DASHBOARDS_DIR, 'scripts', safeName);
    const content = await fs.readFile(scriptPath, 'utf-8');
    res.json({ content });
  } catch (error) {
    res.status(404).json({ error: 'Script bulunamadı' });
  }
});

// Update Python script
router.put('/script/:filename', authenticate, zodValidate(updateScriptSchema), async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Sadece adminler script guncelleyebilir' });
    }
    const safeName = path.basename(req.params.filename);
    if (safeName.includes('..')) {
      return res.status(400).json({ error: 'Gecersiz dosya adi' });
    }
    const scriptPath = path.join(DASHBOARDS_DIR, 'scripts', safeName);
    await fs.writeFile(scriptPath, req.body.content);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// List available scripts
router.get('/scripts', authenticate, async (req, res) => {
  try {
    const scriptsDir = path.join(DASHBOARDS_DIR, 'scripts');
    const files = await fs.readdir(scriptsDir);
    const scripts = files.filter(f => f.endsWith('.py'));
    res.json(scripts);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Run Python script helper
async function runPythonScript(scriptName, data = null) {
  return new Promise((resolve) => {
    const scriptPath = path.join(DASHBOARDS_DIR, 'scripts', scriptName);
    const args = data ? [scriptPath, JSON.stringify(data)] : [scriptPath];
    
    const python = spawn('python', args);
    let stdout = '';
    let stderr = '';

    python.stdout.on('data', (data) => { stdout += data.toString(); });
    python.stderr.on('data', (data) => { stderr += data.toString(); });

    python.on('close', (code) => {
      if (code === 0) {
        try {
          const result = JSON.parse(stdout.trim());
          resolve(result);
        } catch {
          resolve({ success: true, output: stdout });
        }
      } else {
        resolve({ success: false, error: stderr || 'Script çalıştırılamadı' });
      }
    });

    python.on('error', (err) => {
      resolve({ success: false, error: err.message });
    });
  });
}

export default router;
