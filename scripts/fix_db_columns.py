from sqlalchemy import create_engine, text
import os

# Veritabanı yolu
db_path = os.path.join("data", "tasks.db")
db_url = f"sqlite:///{db_path}"

engine = create_engine(db_url)

def fix_database():
    with engine.connect() as conn:
        print("Veritabanı kontrol ediliyor...")
        
        # 1. users tablosunu kontrol et
        try:
            # Tablo bilgilerini al
            columns = conn.execute(text("PRAGMA table_info(users)")).fetchall()
            col_names = [col[1] for col in columns]
            
            print(f"Mevcut sütunlar: {col_names}")
            
            # Eksik sütunları ekle
            if 'google_chat_webhook' not in col_names:
                print("Eksik sütun ekleniyor: google_chat_webhook")
                conn.execute(text("ALTER TABLE users ADD COLUMN google_chat_webhook TEXT"))
                
            if 'google_credentials' not in col_names:
                print("Eksik sütun ekleniyor: google_credentials")
                conn.execute(text("ALTER TABLE users ADD COLUMN google_credentials TEXT"))
                
            if 'is_google_connected' not in col_names:
                print("Eksik sütun ekleniyor: is_google_connected")
                conn.execute(text("ALTER TABLE users ADD COLUMN is_google_connected BOOLEAN DEFAULT 0"))
                
            print("✅ Users tablosu güncellendi.")
            
        except Exception as e:
            print(f"❌ Hata: {e}")

        # 2. Tasks tablosunu kontrol et (eksik olabilecekler)
        try:
            columns = conn.execute(text("PRAGMA table_info(tasks)")).fetchall()
            col_names = [col[1] for col in columns]
            
            if 'order_index' not in col_names:
                conn.execute(text("ALTER TABLE tasks ADD COLUMN order_index INTEGER DEFAULT 0"))
                print("✅ Tasks tablosu güncellendi (order_index).")
                
        except Exception as e:
            print(f"❌ Hata: {e}")

if __name__ == "__main__":
    fix_database()
