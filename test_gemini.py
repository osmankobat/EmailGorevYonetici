#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
Gemini API Test Script
"""

import os
from utils.ai_analyzer import AITaskAnalyzer

def test_providers():
    """Her iki AI provider'ı test et"""
    
    print("=" * 60)
    print("🤖 AI Provider Test - Email Task Manager")
    print("=" * 60)
    print()
    
    # Test email verisi
    test_email = {
        'id': 'test123',
        'subject': 'Fatura #2024-001 - 15.500 TL Ödeme',
        'from': 'fatura@sirket.com',
        'body': '''
        Sayın Yetkili,
        
        2024-001 numaralı faturamız için 15.500 TL tutarındaki ödemenin
        31 Aralık 2024 tarihine kadar yapılması gerekmektedir.
        
        Fatura detayları:
        - Fatura No: 2024-001
        - Tutar: 15.500 TL
        - Vade Tarihi: 31.12.2024
        
        Saygılarımızla,
        Muhasebe Departmanı
        ''',
        'snippet': 'Fatura #2024-001 için ödeme talebi - 15.500 TL - Vade: 31.12.2024'
    }
    
    # Test 1: OpenAI (eğer key varsa)
    print("📝 Test 1: OpenAI Provider")
    print("-" * 60)
    
    openai_key = os.getenv('OPENAI_API_KEY')
    if openai_key and openai_key.startswith('sk-'):
        print("✅ OpenAI API Key bulundu")
        try:
            analyzer_openai = AITaskAnalyzer(
                api_key=openai_key,
                provider='openai'
            )
            
            info = analyzer_openai.get_provider_info()
            print(f"Provider: {info['provider']}")
            print(f"Model: {info['model']}")
            print(f"Kullanılabilir: {info['available']}")
            
            print("\n🔍 Email analizi yapılıyor...")
            tasks = analyzer_openai.analyze_email_for_tasks(test_email)
            
            print(f"✅ {len(tasks)} görev çıkarıldı")
            for i, task in enumerate(tasks, 1):
                print(f"\nGörev {i}:")
                print(f"  Başlık: {task['title']}")
                print(f"  Öncelik: {task['priority']}")
                print(f"  Kategori: {task.get('category', 'N/A')}")
                
        except Exception as e:
            print(f"❌ Hata: {e}")
    else:
        print("⚠️  OpenAI API Key bulunamadı")
        print("💡 .env dosyasında OPENAI_API_KEY ayarlayın")
    
    print("\n" + "=" * 60)
    print()
    
    # Test 2: Gemini
    print("📝 Test 2: Google Gemini Provider")
    print("-" * 60)
    
    gemini_key = os.getenv('GEMINI_API_KEY')
    if gemini_key:
        print("✅ Gemini API Key bulundu")
        try:
            analyzer_gemini = AITaskAnalyzer(
                provider='gemini',
                gemini_api_key=gemini_key
            )
            
            info = analyzer_gemini.get_provider_info()
            print(f"Provider: {info['provider']}")
            print(f"Model: {info['model']}")
            print(f"Kullanılabilir: {info['available']}")
            
            print("\n🔍 Email analizi yapılıyor...")
            tasks = analyzer_gemini.analyze_email_for_tasks(test_email)
            
            print(f"✅ {len(tasks)} görev çıkarıldı")
            for i, task in enumerate(tasks, 1):
                print(f"\nGörev {i}:")
                print(f"  Başlık: {task['title']}")
                print(f"  Öncelik: {task['priority']}")
                print(f"  Kategori: {task.get('category', 'N/A')}")
                
        except Exception as e:
            print(f"❌ Hata: {e}")
    else:
        print("⚠️  Gemini API Key bulunamadı")
        print("💡 .env dosyasında GEMINI_API_KEY ayarlayın")
        print("💡 Ücretsiz key almak için: https://makersuite.google.com/app/apikey")
    
    print("\n" + "=" * 60)
    print()
    
    # Test 3: Kural tabanlı (API key olmadan)
    print("📝 Test 3: Kural Tabanlı Analiz (API Key Yok)")
    print("-" * 60)
    
    try:
        analyzer_rule = AITaskAnalyzer(provider='openai')  # API key yok
        
        print("🔍 Email analizi yapılıyor (kural tabanlı)...")
        tasks = analyzer_rule.analyze_email_for_tasks(test_email)
        
        print(f"✅ {len(tasks)} görev çıkarıldı")
        for i, task in enumerate(tasks, 1):
            print(f"\nGörev {i}:")
            print(f"  Başlık: {task['title']}")
            print(f"  Öncelik: {task['priority']}")
            print(f"  Kategori: {task.get('category', 'N/A')}")
            
    except Exception as e:
        print(f"❌ Hata: {e}")
    
    print("\n" + "=" * 60)
    print("🎉 Test tamamlandı!")
    print("=" * 60)

if __name__ == '__main__':
    test_providers()
