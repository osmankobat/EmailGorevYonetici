from fastapi import FastAPI, Request
from datetime import datetime
import uvicorn
import sys
import os
import json

# Proje kök dizinini path'e ekle (modülleri bulabilmek için)
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from models.database import DatabaseManager

app = FastAPI()
db = DatabaseManager()

@app.post("/")
async def handle_chat_event(request: Request):
    """Google Chat'ten gelen webhook olaylarını karşıla"""
    print(f"[{datetime.now()}] 📨 Yeni istek alındı!")
    data = await request.json()
    print(f"[{datetime.now()}] Payload: {json.dumps(data)}")
    
    # Olayı veritabanına kaydet
    try:
        event = db.log_chat_event(data)
        if event:
            print(f"[{datetime.now()}] ✅ Veritabanına kaydedildi. ID: {event.id}")
        else:
            print(f"[{datetime.now()}] ❌ Veritabanı kayıt hatası!")
    except Exception as e:
        print(f"[{datetime.now()}] ❌ Kritik Hata: {e}")
        return {"text": "Hata oluştu."}
    
    if not event:
        return {"text": "Hata: Mesaj kaydedilemedi."}

    # Google Chat'e hemen cevap dön (senkron yanıt)
    # Basit bir alındı mesajı. Asıl işleme Streamlit tarafında yapılacak.
    return {
        "text": f"✅ Mesaj alındı ve işleme kuyruğuna eklendi. (ID: {event.id})"
    }

if __name__ == "__main__":
    # Google Chat genelde 80 veya 443 portuna istek atar ama
    # lokal test için 8000 kullanacağız. Ngrok ile tünelenebilir.
    uvicorn.run(app, host="0.0.0.0", port=8000)