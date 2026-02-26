import pymssql
import sys
import io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

conn = pymssql.connect(server="ABC01CL099", database="SIBERTEST", user="sa", password="1234")
cursor = conn.cursor(as_dict=True)

im_pozisyonid = "DE6365AA-2897-4843-929F-A204BCB18816"
seferid = "e2ac01da-6e03-435c-b7f8-6a03e91c632d"

# 1. TR kaydini bul
print("1. TR KAYDI BULUNUYOR...")
cursor.execute("""
    SELECT pozisyonid, seferno, bitissehirid, baslangicsehirid, donustarih, cikistarih
    FROM skn_pozisyon WHERE seferid=%s AND isturu=2
""", (seferid,))
tr = cursor.fetchone()
if tr:
    print(f"  TR seferno: {tr['seferno']}")
    print(f"  TR bitissehirid: {tr['bitissehirid']}")
    print(f"  TR donustarih: {tr['donustarih']}")
else:
    print("  TR KAYDI YOK - EX bitissehirid kullanilacak")
    cursor.execute("SELECT bitissehirid, donustarih FROM skn_pozisyon WHERE seferid=%s AND isturu=0", (seferid,))
    ex = cursor.fetchone()
    tr = {'bitissehirid': ex['bitissehirid'], 'donustarih': ex['donustarih']}
    print(f"  EX bitissehirid: {tr['bitissehirid']}")

# 2. Kayseri sehir ID bul
print("\n2. KAYSERI SEHIR ID...")
cursor.execute("SELECT sehirid, ad FROM sbr_sehir WHERE ad LIKE '%KAYSER%'")
kayseri = cursor.fetchone()
if kayseri:
    print(f"  Kayseri sehirid: {kayseri['sehirid']}  ad: {kayseri['ad']}")
else:
    # Alternatif: bitissehirid=90bf4a84... zaten Kayseri olabilir
    cursor.execute("SELECT sehirid, ad FROM sbr_sehir WHERE sehirid='90bf4a84-8dab-4727-aba8-bc19c08efb5f'")
    kayseri = cursor.fetchone()
    print(f"  Kayseri (alternatif): {kayseri['sehirid']}  ad: {kayseri['ad']}")

# 3. ERP departman ID
print("\n3. ERP DEPARTMAN...")
cursor.execute("SELECT departmanid, ad FROM sbr_departman WHERE ad LIKE '%ERP%'")
erp = cursor.fetchone()
print(f"  ERP departmanid: {erp['departmanid']}  ad: {erp['ad']}")

# 4. Mevcut IM kaydini oku
print("\n4. MEVCUT IM KAYDI...")
cursor.execute("""
    SELECT cekiciid, surucuid, baslangicsehirid, bitissehirid, yuklemesehirid,
           departmanid, kayitgiren, bosgidis, donustarih, cikistarih
    FROM skn_pozisyon WHERE pozisyonid=%s
""", (im_pozisyonid,))
mevcut = cursor.fetchone()
for k, v in mevcut.items():
    print(f"  {k}: {v}")

print("\n5. YAPILACAK DEGISIKLIKLER:")
print(f"  baslangicsehirid: {mevcut['baslangicsehirid']} -> {tr['bitissehirid']}")
print(f"  bitissehirid: {mevcut['bitissehirid']} -> {kayseri['sehirid']}")
print(f"  yuklemesehirid: {mevcut['yuklemesehirid']} -> {tr['bitissehirid']}")
print(f"  departmanid: {mevcut['departmanid']} -> {erp['departmanid']}")
print(f"  kayitgiren: {mevcut['kayitgiren']} -> OSMANKBT")
print(f"  bosgidis zaten: {mevcut['bosgidis']}")
print(f"  cekiciid kalacak: {mevcut['cekiciid']}")
print(f"  surucuid kalacak: {mevcut['surucuid']}")

conn.close()
print("\nTamamlandi - henuz UPDATE yapilmadi, sadece plan.")
