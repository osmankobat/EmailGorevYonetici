/**
 * Seed script: Creates 5 built-in board templates
 * Run: node server/scripts/seed-board-templates.js
 */
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

const TEMPLATES = [
  {
    title: 'Proje Görevleri',
    templateName: 'project-tasks',
    description: 'Proje görevlerini takip edin. Durum, öncelik, sorumlu ve bitiş tarihi ile.',
    icon: '📋',
    properties: [
      { name: 'Durum', type: 'select', options: [
        { id: 'pt_todo', value: 'Yapılacak', color: '#94a3b8' },
        { id: 'pt_prog', value: 'Devam Ediyor', color: '#3b82f6' },
        { id: 'pt_review', value: 'İncelemede', color: '#f59e0b' },
        { id: 'pt_done', value: 'Tamamlandı', color: '#22c55e' },
        { id: 'pt_blocked', value: 'Engellendi', color: '#ef4444' }
      ]},
      { name: 'Öncelik', type: 'select', options: [
        { id: 'pp_low', value: 'Düşük', color: '#94a3b8' },
        { id: 'pp_med', value: 'Orta', color: '#f59e0b' },
        { id: 'pp_high', value: 'Yüksek', color: '#f97316' },
        { id: 'pp_urg', value: 'Acil', color: '#ef4444' }
      ]},
      { name: 'Sorumlu', type: 'person' },
      { name: 'Bitiş Tarihi', type: 'date' },
      { name: 'Tahmini Süre (saat)', type: 'number' },
      { name: 'Etiketler', type: 'multiSelect', options: [
        { id: 'tg_bug', value: 'Bug', color: '#ef4444' },
        { id: 'tg_feat', value: 'Özellik', color: '#3b82f6' },
        { id: 'tg_imp', value: 'İyileştirme', color: '#22c55e' },
        { id: 'tg_doc', value: 'Dokümantasyon', color: '#8b5cf6' }
      ]}
    ],
    views: [
      { title: 'Board', type: 'board', groupByPropName: 'Durum' },
      { title: 'Tablo', type: 'table' },
      { title: 'Takvim', type: 'calendar', calendarDatePropName: 'Bitiş Tarihi' }
    ]
  },
  {
    title: 'Toplantı Notları',
    templateName: 'meeting-notes',
    description: 'Toplantı notlarını, kararları ve aksiyon maddelerini takip edin.',
    icon: '📝',
    properties: [
      { name: 'Tür', type: 'select', options: [
        { id: 'mn_weekly', value: 'Haftalık', color: '#3b82f6' },
        { id: 'mn_sprint', value: 'Sprint', color: '#22c55e' },
        { id: 'mn_review', value: 'Değerlendirme', color: '#f59e0b' },
        { id: 'mn_adhoc', value: 'Ad-hoc', color: '#8b5cf6' },
        { id: 'mn_retro', value: 'Retrospektif', color: '#ec4899' }
      ]},
      { name: 'Durum', type: 'select', options: [
        { id: 'ms_plan', value: 'Planlandı', color: '#94a3b8' },
        { id: 'ms_act', value: 'Aktif', color: '#3b82f6' },
        { id: 'ms_done', value: 'Tamamlandı', color: '#22c55e' }
      ]},
      { name: 'Tarih', type: 'date' },
      { name: 'Katılımcılar', type: 'text' },
      { name: 'Karar Sayısı', type: 'number' }
    ],
    views: [
      { title: 'Liste', type: 'list', groupByPropName: 'Tür' },
      { title: 'Takvim', type: 'calendar', calendarDatePropName: 'Tarih' },
      { title: 'Tablo', type: 'table' }
    ]
  },
  {
    title: 'İçerik Takvimi',
    templateName: 'content-calendar',
    description: 'Blog yazıları, sosyal medya paylaşımları ve içerik planlaması.',
    icon: '📅',
    properties: [
      { name: 'Durum', type: 'select', options: [
        { id: 'cc_idea', value: 'Fikir', color: '#94a3b8' },
        { id: 'cc_draft', value: 'Taslak', color: '#f59e0b' },
        { id: 'cc_review', value: 'İncelemede', color: '#3b82f6' },
        { id: 'cc_ready', value: 'Yayına Hazır', color: '#06b6d4' },
        { id: 'cc_pub', value: 'Yayınlandı', color: '#22c55e' }
      ]},
      { name: 'Kanal', type: 'select', options: [
        { id: 'ch_blog', value: 'Blog', color: '#3b82f6' },
        { id: 'ch_tw', value: 'Twitter/X', color: '#06b6d4' },
        { id: 'ch_ig', value: 'Instagram', color: '#ec4899' },
        { id: 'ch_li', value: 'LinkedIn', color: '#3b82f6' },
        { id: 'ch_yt', value: 'YouTube', color: '#ef4444' },
        { id: 'ch_nl', value: 'Newsletter', color: '#8b5cf6' }
      ]},
      { name: 'Yayın Tarihi', type: 'date' },
      { name: 'Yazar', type: 'person' },
      { name: 'URL', type: 'url' },
      { name: 'Kapak Görseli', type: 'url' }
    ],
    views: [
      { title: 'Takvim', type: 'calendar', calendarDatePropName: 'Yayın Tarihi' },
      { title: 'Board', type: 'board', groupByPropName: 'Durum' },
      { title: 'Galeri', type: 'gallery', coverImagePropName: 'Kapak Görseli' }
    ]
  },
  {
    title: 'Kişisel Görevler',
    templateName: 'personal-tasks',
    description: 'Günlük kişisel görevlerinizi basit ve etkili şekilde yönetin.',
    icon: '✅',
    properties: [
      { name: 'Durum', type: 'select', options: [
        { id: 'ks_todo', value: 'Yapılacak', color: '#94a3b8' },
        { id: 'ks_today', value: 'Bugün', color: '#f59e0b' },
        { id: 'ks_prog', value: 'Yapılıyor', color: '#3b82f6' },
        { id: 'ks_done', value: 'Bitti', color: '#22c55e' }
      ]},
      { name: 'Kategori', type: 'select', options: [
        { id: 'kc_work', value: 'İş', color: '#3b82f6' },
        { id: 'kc_per', value: 'Kişisel', color: '#22c55e' },
        { id: 'kc_health', value: 'Sağlık', color: '#ef4444' },
        { id: 'kc_learn', value: 'Öğrenme', color: '#8b5cf6' },
        { id: 'kc_fin', value: 'Finans', color: '#f59e0b' }
      ]},
      { name: 'Son Tarih', type: 'date' },
      { name: 'Tamamlandı', type: 'checkbox' },
      { name: 'Notlar', type: 'text' }
    ],
    views: [
      { title: 'Board', type: 'board', groupByPropName: 'Durum' },
      { title: 'Liste', type: 'list', groupByPropName: 'Kategori' },
      { title: 'Takvim', type: 'calendar', calendarDatePropName: 'Son Tarih' }
    ]
  },
  {
    title: 'Kişisel Hedefler',
    templateName: 'personal-goals',
    description: 'OKR tarzında hedeflerinizi ve anahtar sonuçlarınızı takip edin.',
    icon: '🎯',
    properties: [
      { name: 'Durum', type: 'select', options: [
        { id: 'gs_plan', value: 'Planlandı', color: '#94a3b8' },
        { id: 'gs_act', value: 'Aktif', color: '#3b82f6' },
        { id: 'gs_risk', value: 'Risk Altında', color: '#f97316' },
        { id: 'gs_done', value: 'Başarıldı', color: '#22c55e' },
        { id: 'gs_cancel', value: 'İptal', color: '#ef4444' }
      ]},
      { name: 'Çeyrek', type: 'select', options: [
        { id: 'gq_q1', value: 'Q1', color: '#3b82f6' },
        { id: 'gq_q2', value: 'Q2', color: '#22c55e' },
        { id: 'gq_q3', value: 'Q3', color: '#f59e0b' },
        { id: 'gq_q4', value: 'Q4', color: '#ef4444' }
      ]},
      { name: 'Tür', type: 'select', options: [
        { id: 'gt_obj', value: 'Hedef (Objective)', color: '#8b5cf6' },
        { id: 'gt_kr', value: 'Sonuç (Key Result)', color: '#06b6d4' },
        { id: 'gt_init', value: 'Girişim (Initiative)', color: '#84cc16' }
      ]},
      { name: 'İlerleme (%)', type: 'number' },
      { name: 'Bitiş Tarihi', type: 'date' },
      { name: 'Sorumlu', type: 'person' }
    ],
    views: [
      { title: 'Board', type: 'board', groupByPropName: 'Durum' },
      { title: 'Tablo', type: 'table' },
      { title: 'Liste', type: 'list', groupByPropName: 'Çeyrek' }
    ]
  }
];

async function seed() {
  console.log('Seeding board templates...');

  // Need a system user - use the first admin or first user
  let systemUser = await prisma.user.findFirst({ where: { role: 'admin' } });
  if (!systemUser) {
    systemUser = await prisma.user.findFirst();
  }
  if (!systemUser) {
    console.error('No user found in database. Create a user first.');
    process.exit(1);
  }

  for (const tmpl of TEMPLATES) {
    // Check if template already exists
    const existing = await prisma.board.findFirst({
      where: { isTemplate: true, templateName: tmpl.templateName }
    });
    if (existing) {
      console.log(`  Skipping "${tmpl.title}" (already exists)`);
      continue;
    }

    // Create board as template
    const board = await prisma.board.create({
      data: {
        title: tmpl.title,
        templateName: tmpl.templateName,
        description: tmpl.description,
        icon: tmpl.icon,
        isTemplate: true,
        createdById: systemUser.id
      }
    });

    // Create properties
    const propMap = {};
    for (let i = 0; i < tmpl.properties.length; i++) {
      const p = tmpl.properties[i];
      const prop = await prisma.boardProperty.create({
        data: {
          boardId: board.id,
          name: p.name,
          type: p.type,
          options: p.options ? JSON.stringify(p.options) : null,
          orderIndex: i
        }
      });
      propMap[p.name] = prop.id;
    }

    // Create views
    for (let i = 0; i < tmpl.views.length; i++) {
      const v = tmpl.views[i];
      await prisma.boardView.create({
        data: {
          boardId: board.id,
          title: v.title,
          type: v.type,
          groupById: v.groupByPropName && propMap[v.groupByPropName] ? String(propMap[v.groupByPropName]) : null,
          calendarDateProp: v.calendarDatePropName && propMap[v.calendarDatePropName] ? String(propMap[v.calendarDatePropName]) : null,
          coverImageProp: v.coverImagePropName && propMap[v.coverImagePropName] ? String(propMap[v.coverImagePropName]) : null,
          orderIndex: i
        }
      });
    }

    console.log(`  Created template: "${tmpl.title}"`);
  }

  console.log('Done!');
  await prisma.$disconnect();
}

seed().catch(e => {
  console.error(e);
  prisma.$disconnect();
  process.exit(1);
});
