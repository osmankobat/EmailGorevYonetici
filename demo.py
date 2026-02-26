"""
Demo script to test the application without Gmail connection
"""
import sys
from datetime import datetime, timedelta
from models.database import DatabaseManager

def create_demo_tasks():
    """Create demo tasks for testing"""
    print("📋 Demo görevler oluşturuluyor...")
    
    db = DatabaseManager()
    
    # Demo tasks
    demo_tasks = [
        {
            'title': 'Proje Raporunu Hazırla',
            'description': 'Q4 çeyrek raporu hazırlanmalı. Tüm departmanlardan geri bildirim alınacak.',
            'priority': 'high',
            'status': 'pending',
            'due_date': datetime.now() + timedelta(days=2),
            'email_subject': 'RE: Q4 Raporu - Acil',
            'email_from': 'manager@company.com'
        },
        {
            'title': 'Müşteri Toplantısı Planla',
            'description': 'ABC Şirketi ile yeni proje görüşmesi ayarlanacak.',
            'priority': 'medium',
            'status': 'pending',
            'due_date': datetime.now() + timedelta(days=5),
            'email_subject': 'ABC Şirketi Toplantı Talebi',
            'email_from': 'client@abccompany.com'
        },
        {
            'title': 'Ekip Eğitimi Organize Et',
            'description': 'Yeni teknoloji stacki için ekip eğitimi planlanacak.',
            'priority': 'medium',
            'status': 'in_progress',
            'due_date': datetime.now() + timedelta(days=7),
            'email_subject': 'Eğitim Planlaması',
            'email_from': 'hr@company.com'
        },
        {
            'title': 'Dokümentasyon Güncelle',
            'description': 'API dokümanları son sürüme göre güncellenecek.',
            'priority': 'low',
            'status': 'pending',
            'due_date': datetime.now() + timedelta(days=10),
            'email_subject': 'Dökümantasyon Güncelleme',
            'email_from': 'tech@company.com'
        },
        {
            'title': 'Sprint Retrospektifi Yap',
            'description': 'Son sprint için retrospektif toplantısı yapılacak.',
            'priority': 'high',
            'status': 'completed',
            'due_date': datetime.now() - timedelta(days=1),
            'email_subject': 'Sprint 24 Retro',
            'email_from': 'scrum@company.com',
            'completed_at': datetime.now()
        },
        {
            'title': 'Yeni Özellik Demo Hazırla',
            'description': 'Stakeholder toplantısı için demo hazırlığı yapılacak.',
            'priority': 'high',
            'status': 'in_progress',
            'due_date': datetime.now() + timedelta(days=3),
            'email_subject': 'Demo Hazırlığı - Önemli',
            'email_from': 'product@company.com'
        },
        {
            'title': 'Kod İncelemesi Yap',
            'description': 'Pull request #145 için kod incelemesi yapılacak.',
            'priority': 'medium',
            'status': 'pending',
            'due_date': datetime.now() + timedelta(days=1),
            'email_subject': 'PR Review İsteği',
            'email_from': 'developer@company.com'
        },
        {
            'title': 'Sunucu Performans Analizi',
            'description': 'Üretim sunucularının performans metrikleri analiz edilecek.',
            'priority': 'low',
            'status': 'pending',
            'due_date': datetime.now() + timedelta(days=14),
            'email_subject': 'Performans Raporu Talebi',
            'email_from': 'devops@company.com'
        }
    ]
    
    created_count = 0
    for task_data in demo_tasks:
        try:
            db.add_task(task_data)
            created_count += 1
            print(f"✅ Oluşturuldu: {task_data['title']}")
        except Exception as e:
            print(f"❌ Hata: {task_data['title']} - {str(e)}")
    
    print(f"\n✨ {created_count} demo görev başarıyla oluşturuldu!")
    print("\nUygulamayı başlatmak için:")
    print("  streamlit run app.py")
    
    return created_count

def show_tasks():
    """Display all tasks"""
    db = DatabaseManager()
    tasks = db.get_all_tasks()
    
    if not tasks:
        print("📭 Hiç görev yok.")
        return
    
    print(f"\n📋 Toplam {len(tasks)} görev:")
    print("-" * 80)
    
    for task in tasks:
        status_icon = {
            'pending': '⏳',
            'in_progress': '🔄',
            'completed': '✅'
        }.get(task.status, '❓')
        
        priority_icon = {
            'high': '🔴',
            'medium': '🟡',
            'low': '🟢'
        }.get(task.priority, '⚪')
        
        print(f"\n{status_icon} {task.title}")
        print(f"   Öncelik: {priority_icon} {task.priority.upper()}")
        print(f"   Durum: {task.status}")
        print(f"   Bitiş: {task.due_date.strftime('%d.%m.%Y %H:%M')}")
        print(f"   Gönderen: {task.email_from}")

def clear_all_tasks():
    """Clear all tasks from database"""
    db = DatabaseManager()
    tasks = db.get_all_tasks()
    
    if not tasks:
        print("📭 Silinecek görev yok.")
        return
    
    print(f"⚠️  {len(tasks)} görev silinecek!")
    confirm = input("Emin misiniz? (y/n): ")
    
    if confirm.lower() == 'y':
        for task in tasks:
            db.delete_task(task.id)
        print("✅ Tüm görevler silindi.")
    else:
        print("❌ İptal edildi.")

if __name__ == "__main__":
    print("=" * 80)
    print("📧 Email Task Manager - Demo Modu")
    print("=" * 80)
    
    if len(sys.argv) > 1:
        command = sys.argv[1]
        
        if command == "create":
            create_demo_tasks()
        elif command == "show":
            show_tasks()
        elif command == "clear":
            clear_all_tasks()
        else:
            print(f"❌ Bilinmeyen komut: {command}")
            print("\nKullanım:")
            print("  python demo.py create  - Demo görevler oluştur")
            print("  python demo.py show    - Görevleri listele")
            print("  python demo.py clear   - Tüm görevleri sil")
    else:
        print("\n🚀 Demo görevler oluşturuluyor...")
        create_demo_tasks()
        print("\n📊 Görevler:")
        show_tasks()
        print("\n" + "=" * 80)
