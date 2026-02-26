import pymssql
import sys
import io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

conn = pymssql.connect(server="ABC01CL099", database="SIBERTEST", user="sa", password="1234")
cursor = conn.cursor(as_dict=True)

seferid = "e2ac01da-6e03-435c-b7f8-6a03e91c632d"
im_pozisyonid = "DE6365AA-2897-4843-929F-A204BCB18816"

# 1. TR kaydindaki cekici/surucu
print("1. TR KAYDINDAKI CEKICI/SURUCU...")
cursor.execute("""
    SELECT cekiciid, surucuid, surucuad, cekiciplakano, seferno
    FROM skn_pozisyon WHERE seferid=%s AND isturu=2 ORDER BY sirano DESC
""", (seferid,))
tr = cursor.fetchone()
if tr:
    print(f"  TR seferno: {tr['seferno']}")
    print(f"  TR cekiciid: {tr['cekiciid']}")
    print(f"  TR cekiciplakano: {tr['cekiciplakano']}")
    print(f"  TR surucuid: {tr['surucuid']}")
    print(f"  TR surucuad: {tr['surucuad']}")
else:
    print("  TR KAYDI YOK!")

# 2. Mevcut IM kaydindaki cekici/surucu (simdi EX'ten kopyalanmis)
print("\n2. MEVCUT IM CEKICI/SURUCU (EX'ten kopyalanmis)...")
cursor.execute("""
    SELECT cekiciid, surucuid, surucuad, cekiciplakano
    FROM skn_pozisyon WHERE pozisyonid=%s
""", (im_pozisyonid,))
im = cursor.fetchone()
print(f"  IM cekiciid: {im['cekiciid']}")
print(f"  IM cekiciplakano: {im['cekiciplakano']}")
print(f"  IM surucuid: {im['surucuid']}")
print(f"  IM surucuad: {im['surucuad']}")

# 3. IM'i TR'nin cekici/surucusuyle guncelle
if tr and tr['cekiciid']:
    print("\n3. IM GUNCELLENIYOR (TR cekici/surucu)...")
    cursor.execute("""
        UPDATE skn_pozisyon
        SET cekiciid = %s, surucuid = %s
        WHERE pozisyonid = %s
    """, (tr['cekiciid'], tr['surucuid'], im_pozisyonid))

    # Cekici hareket de guncelle
    cursor.execute("""
        UPDATE skn_pozisyoncekicihareket
        SET cekiciid = %s, surucuid = %s
        WHERE pozisyonid = %s
    """, (tr['cekiciid'], tr['surucuid'], im_pozisyonid))

    # Surucu hareket de guncelle
    cursor.execute("""
        UPDATE skn_pozisyonsurucuhareket
        SET cekiciid = %s, surucuid = %s
        WHERE pozisyonid = %s
    """, (tr['cekiciid'], tr['surucuid'], im_pozisyonid))

    conn.commit()
    print("  GUNCELLENDI!")

    # Dogrulama
    print("\n4. DOGRULAMA...")
    cursor.execute("""
        SELECT cekiciid, surucuid, surucuad, cekiciplakano
        FROM skn_pozisyon WHERE pozisyonid=%s
    """, (im_pozisyonid,))
    im2 = cursor.fetchone()
    print(f"  IM cekiciid: {im2['cekiciid']}")
    print(f"  IM cekiciplakano: {im2['cekiciplakano']}")
    print(f"  IM surucuid: {im2['surucuid']}")
    print(f"  IM surucuad: {im2['surucuad']}")
else:
    print("\n  TR'de cekici yok, EX'teki korunuyor.")

conn.close()
print("\nTamamlandi.")
