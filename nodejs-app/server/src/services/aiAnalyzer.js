import OpenAI from 'openai';
import { GoogleGenerativeAI } from '@google/generative-ai';

// API key'ler geçerli mi kontrol et
const hasValidOpenAI = process.env.OPENAI_API_KEY && !process.env.OPENAI_API_KEY.includes('your-');
const hasValidGemini = process.env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY.includes('your-');

const openai = hasValidOpenAI ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;
const genAI = hasValidGemini ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY) : null;

const CATEGORIES = {
  invoice: { keywords: ['fatura', 'invoice', 'payment', 'ödeme', 'tahsilat'], priority: 'high' },
  test: { keywords: ['test', 'testing', 'qa', 'bug', 'hata'], priority: 'high' },
  meeting: { keywords: ['toplantı', 'meeting', 'görüşme', 'call', 'zoom'], priority: 'medium' },
  development: { keywords: ['geliştirme', 'development', 'feature', 'kod', 'code'], priority: 'medium' },
  review: { keywords: ['inceleme', 'review', 'approve', 'onay'], priority: 'medium' },
  urgent: { keywords: ['acil', 'urgent', 'asap', 'kritik', 'critical'], priority: 'high' }
};

export async function analyzeEmailForTasks(email) {
  const { subject, from, body } = email;
  const content = `${subject} ${body}`.toLowerCase();

  // Detect category
  let category = 'general';
  let priority = 'medium';
  
  for (const [cat, config] of Object.entries(CATEGORIES)) {
    if (config.keywords.some(kw => content.includes(kw))) {
      category = cat;
      priority = config.priority;
      break;
    }
  }

  // Try AI analysis only if valid API keys exist
  const provider = process.env.AI_PROVIDER || 'openai';
  
  try {
    if (provider === 'gemini' && genAI) {
      return await analyzeWithGemini(email, category, priority);
    } else if (provider === 'openai' && openai) {
      return await analyzeWithOpenAI(email, category, priority);
    }
  } catch (error) {
    console.error('AI analysis failed:', error.message);
  }

  // Fallback: rule-based (AI yoksa veya hata olursa)
  return ruleBasedAnalysis(email, category, priority);
}

async function analyzeWithOpenAI(email, category, priority) {
  const prompt = createPrompt(email, category);
  
  const response = await openai.chat.completions.create({
    model: 'gpt-4',
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.3,
    max_tokens: 500
  });

  return parseAIResponse(response.choices[0].message.content, category, priority);
}

async function analyzeWithGemini(email, category, priority) {
  const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
  const prompt = createPrompt(email, category);
  
  const result = await model.generateContent(prompt);
  return parseAIResponse(result.response.text(), category, priority);
}

function createPrompt(email, category) {
  return `Analyze this email and extract task information. Return JSON only.

Email:
Subject: ${email.subject}
From: ${email.from}
Body: ${email.body?.substring(0, 1000)}

Detected Category: ${category}

Return JSON:
{
  "isTask": boolean,
  "title": "task title",
  "description": "brief description",
  "priority": "low|medium|high",
  "category": "${category}",
  "dueDate": "YYYY-MM-DD or null",
  "tags": ["tag1", "tag2"],
  "confidence": 0.0-1.0
}`;
}

function parseAIResponse(text, category, priority) {
  try {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return { ...parsed, category: parsed.category || category, priority: parsed.priority || priority };
    }
  } catch (e) {}
  
  return { isTask: true, category, priority, confidence: 0.5 };
}

function ruleBasedAnalysis(email, category, priority) {
  const { subject, body } = email;
  const content = `${subject} ${body}`.toLowerCase();
  
  // Check if it looks like a task
  const taskIndicators = ['yapılacak', 'todo', 'görev', 'task', 'deadline', 'teslim', 'acil', 'urgent'];
  const isTask = taskIndicators.some(ind => content.includes(ind)) || category !== 'general';

  // Extract date
  let dueDate = null;
  const dateMatch = content.match(/(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})/);
  if (dateMatch) {
    const [, day, month, year] = dateMatch;
    const fullYear = year.length === 2 ? `20${year}` : year;
    dueDate = `${fullYear}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }

  return {
    isTask,
    title: subject,
    description: body?.substring(0, 300),
    priority,
    category,
    dueDate,
    tags: [category],
    confidence: 0.6
  };
}
