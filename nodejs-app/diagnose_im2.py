import pymssql
import sys
import io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

conn = pymssql.connect(server="ABC01CL099", database="SIBERTEST", user="sa", password="1234")
cursor = conn.cursor(as_dict=True)

im_pozisyonid = "DE6365AA-2897-4843-929F-A204BCB18816"

print("=" * 80)
print("1. skn_pozisyon_view_V3 TANIMI")
print("=" * 80)
cursor.execute("""
    SELECT definition
    FROM sys.sql_modules
    WHERE object_id = OBJECT_ID('skn_pozisyon_view_V3')
""")
row = cursor.fetchone()
if row:
    print(row['definition'][:8000])
    if len(row['definition']) > 8000:
        print("\n... (DEVAMI) ...")
        print(row['definition'][8000:16000])
else:
    print("VIEW BULUNAMADI!")

print("\n" + "=" * 80)
print("2. DUZGUN BOS DONUS IM KAYDI BUL")
print("=" * 80)
cursor.execute("""
    SELECT TOP 3 p.*
    FROM skn_pozisyon p
    INNER JOIN skn_sefer s ON s.seferid = p.seferid
    WHERE p.isturu = 1
      AND p.durumid = 14
      AND p.bosgidis = 1
      AND p.cekiciid IS NOT NULL
      AND p.surucuid IS NOT NULL
      AND s.yil IN ('25','26')
    ORDER BY p.kayitgiristarih DESC
""")
rows = cursor.fetchall()
for idx, good in enumerate(rows):
    print(f"\n--- Ornek Bos Donus IM #{idx+1}: {good.get('seferno')} ---")
    for k, v in sorted(good.items()):
        if v is not None and str(v).strip() != "":
            print(f"  {k}: {v}")

print("\n" + "=" * 80)
print("3. BIZIM IM vs BOS DONUS IM FARK ANALIZI")
print("=" * 80)
cursor.execute("SELECT * FROM skn_pozisyon WHERE pozisyonid=%s", (im_pozisyonid,))
our_im = cursor.fetchone()
if rows and our_im:
    good = rows[0]
    all_keys = set(list(our_im.keys()) + list(good.keys()))
    for k in sorted(all_keys):
        our_val = our_im.get(k)
        good_val = good.get(k)
        our_empty = our_val is None or str(our_val).strip() == ""
        good_empty = good_val is None or str(good_val).strip() == ""
        if our_empty and not good_empty:
            print(f"  EKSIK >>> {k}: bizde=NULL, calisan={good_val}")
        elif not our_empty and good_empty:
            print(f"  FAZLA >>> {k}: bizde={our_val}, calisan=NULL")

print("\n" + "=" * 80)
print("4. BIZIM IM KAYDI VIEW V3'TE GORUNUYOR MU?")
print("=" * 80)
try:
    cursor.execute("SELECT TOP 1 pozisyonid, seferno, durumad, romorkplakano FROM skn_pozisyon_view_V3 WHERE pozisyonid=%s", (im_pozisyonid,))
    vrow = cursor.fetchone()
    if vrow:
        print(f"  EVET - View'da var: {vrow['seferno']} / {vrow['romorkplakano']}")
    else:
        print("  HAYIR - View'da GORUNMUYOR!")
except Exception as e:
    print(f"  VIEW SORGU HATASI: {e}")

print("\n" + "=" * 80)
print("5. BIZIM IM KAYDI skn_pozisyon_view'DA GORUNUYOR MU?")
print("=" * 80)
try:
    cursor.execute("SELECT TOP 1 pozisyonid, seferno FROM skn_pozisyon_view WHERE pozisyonid=%s", (im_pozisyonid,))
    vrow = cursor.fetchone()
    if vrow:
        print(f"  EVET - View'da var: {vrow['seferno']}")
    else:
        print("  HAYIR - View'da GORUNMUYOR!")
except Exception as e:
    print(f"  VIEW SORGU HATASI: {e}")

print("\n" + "=" * 80)
print("6. seferislemitamamlandi DURUMU")
print("=" * 80)
cursor.execute("""
    SELECT pozisyonid, seferno, isturu, seferislemitamamlandi, tamamlandi, durumid
    FROM skn_pozisyon
    WHERE seferid = 'e2ac01da-6e03-435c-b7f8-6a03e91c632d'
    ORDER BY isturu
""")
for r in cursor.fetchall():
    print(f"  {r['seferno']} isturu={r['isturu']} durumid={r['durumid']} seferislemitamamlandi={r.get('seferislemitamamlandi')} tamamlandi={r.get('tamamlandi')}")

print("\n" + "=" * 80)
print("7. BOS DONUS IM CEKICI HAREKET KARSILASTIRMA")
print("=" * 80)
if rows:
    good_poz = rows[0]['pozisyonid']
    cursor.execute("SELECT * FROM skn_pozisyoncekicihareket WHERE pozisyonid=%s", (good_poz,))
    gch = cursor.fetchone()
    cursor.execute("SELECT * FROM skn_pozisyoncekicihareket WHERE pozisyonid=%s", (im_pozisyonid,))
    och = cursor.fetchone()
    if gch and och:
        all_keys = set(list(och.keys()) + list(gch.keys()))
        for k in sorted(all_keys):
            our_val = och.get(k)
            good_val = gch.get(k)
            our_empty = our_val is None or str(our_val).strip() == ""
            good_empty = good_val is None or str(good_val).strip() == ""
            if our_empty and not good_empty:
                print(f"  EKSIK >>> {k}: bizde=NULL, calisan={good_val}")

print("\n" + "=" * 80)
print("8. BOS DONUS IM SURUCU HAREKET KARSILASTIRMA")
print("=" * 80)
if rows:
    good_poz = rows[0]['pozisyonid']
    cursor.execute("SELECT * FROM skn_pozisyonsurucuhareket WHERE pozisyonid=%s", (good_poz,))
    gsh = cursor.fetchone()
    cursor.execute("SELECT * FROM skn_pozisyonsurucuhareket WHERE pozisyonid=%s", (im_pozisyonid,))
    osh = cursor.fetchone()
    if gsh and osh:
        all_keys = set(list(osh.keys()) + list(gsh.keys()))
        for k in sorted(all_keys):
            our_val = osh.get(k)
            good_val = gsh.get(k)
            our_empty = our_val is None or str(our_val).strip() == ""
            good_empty = good_val is None or str(good_val).strip() == ""
            if our_empty and not good_empty:
                print(f"  EKSIK >>> {k}: bizde=NULL, calisan={good_val}")

conn.close()
print("\nTamamlandi.")
