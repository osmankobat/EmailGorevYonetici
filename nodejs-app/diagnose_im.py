import pymssql
import sys
import io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

conn = pymssql.connect(server="ABC01CL099", database="SIBERTEST", user="sa", password="1234")
cursor = conn.cursor(as_dict=True)

# Test IM kaydimiz
im_pozisyonid = "DE6365AA-2897-4843-929F-A204BCB18816"
ex_pozisyonid = "693e225e-2e52-4a80-96a9-11fe1ea62089"
seferid = "e2ac01da-6e03-435c-b7f8-6a03e91c632d"

print("=" * 80)
print("1. BIZIM IM KAYDININ DURUMU")
print("=" * 80)
cursor.execute("SELECT * FROM skn_pozisyon WHERE pozisyonid=%s", (im_pozisyonid,))
im = cursor.fetchone()
if im:
    for k, v in sorted(im.items()):
        if v is not None and str(v).strip() != "":
            print(f"  {k}: {v}")
else:
    print("  IM KAYDI BULUNAMADI!")

print("\n" + "=" * 80)
print("2. AYNI RING'DEKI EX KAYDININ DURUMU (karsilastirma)")
print("=" * 80)
cursor.execute("SELECT * FROM skn_pozisyon WHERE pozisyonid=%s", (ex_pozisyonid,))
ex = cursor.fetchone()
if ex:
    for k, v in sorted(ex.items()):
        if v is not None and str(v).strip() != "":
            print(f"  {k}: {v}")

print("\n" + "=" * 80)
print("3. DUZGUN CALISAN BIR IM KAYDI BUL (karsilastirma icin)")
print("=" * 80)
cursor.execute("""
    SELECT TOP 1 p.*
    FROM skn_pozisyon p
    INNER JOIN skn_sefer s ON s.seferid = p.seferid
    WHERE p.isturu = 1
      AND p.durumid = 14
      AND p.cekiciid IS NOT NULL
      AND p.surucuid IS NOT NULL
      AND s.yil = '25'
    ORDER BY p.cikistarih DESC
""")
good_im = cursor.fetchone()
if good_im:
    print(f"  Ornek IM pozisyonid: {good_im['pozisyonid']}")
    for k, v in sorted(good_im.items()):
        if v is not None and str(v).strip() != "":
            print(f"  {k}: {v}")
else:
    print("  Duzgun IM kaydi bulunamadi!")

print("\n" + "=" * 80)
print("4. FARK ANALIZI: Bizim IM vs Duzgun IM")
print("=" * 80)
if im and good_im:
    all_keys = set(list(im.keys()) + list(good_im.keys()))
    for k in sorted(all_keys):
        our_val = im.get(k)
        good_val = good_im.get(k)
        our_empty = our_val is None or str(our_val).strip() == ""
        good_empty = good_val is None or str(good_val).strip() == ""
        if our_empty and not good_empty:
            print(f"  EKSIK >>> {k}: bizde=NULL, calisan={good_val}")
        elif not our_empty and good_empty:
            print(f"  FAZLA >>> {k}: bizde={our_val}, calisan=NULL")

print("\n" + "=" * 80)
print("5. GUI'NIN KULLANDIGI VIEW VAR MI?")
print("=" * 80)
cursor.execute("""
    SELECT name, type_desc
    FROM sys.objects
    WHERE name LIKE '%pozisyon%view%' OR name LIKE '%pozisyon_view%'
    ORDER BY name
""")
views = cursor.fetchall()
for v in views:
    print(f"  {v['name']} ({v['type_desc']})")

print("\n" + "=" * 80)
print("6. CEKICI HAREKET KAYDI VAR MI?")
print("=" * 80)
cursor.execute("SELECT * FROM skn_pozisyoncekicihareket WHERE pozisyonid=%s", (im_pozisyonid,))
ch = cursor.fetchall()
print(f"  Kayit sayisi: {len(ch)}")
for r in ch:
    for k, v in sorted(r.items()):
        if v is not None and str(v).strip() != "":
            print(f"    {k}: {v}")

print("\n" + "=" * 80)
print("7. SURUCU HAREKET KAYDI VAR MI?")
print("=" * 80)
cursor.execute("SELECT * FROM skn_pozisyonsurucuhareket WHERE pozisyonid=%s", (im_pozisyonid,))
sh = cursor.fetchall()
print(f"  Kayit sayisi: {len(sh)}")
for r in sh:
    for k, v in sorted(r.items()):
        if v is not None and str(v).strip() != "":
            print(f"    {k}: {v}")

print("\n" + "=" * 80)
print("8. SEFER TABLOSUNDAKI DURUM")
print("=" * 80)
cursor.execute("SELECT * FROM skn_sefer WHERE seferid=%s", (seferid,))
sefer = cursor.fetchone()
if sefer:
    for k, v in sorted(sefer.items()):
        if v is not None and str(v).strip() != "":
            print(f"  {k}: {v}")

print("\n" + "=" * 80)
print("9. skn_rbsefer KAYDI VAR MI?")
print("=" * 80)
cursor.execute("SELECT * FROM skn_rbsefer WHERE seferid=%s", (seferid,))
rb = cursor.fetchall()
print(f"  Kayit sayisi: {len(rb)}")
for r in rb:
    for k, v in sorted(r.items()):
        if v is not None and str(v).strip() != "":
            print(f"    {k}: {v}")

conn.close()
print("\nTamamlandi.")
