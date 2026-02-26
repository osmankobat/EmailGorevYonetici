import pymssql
import sys
import io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

conn = pymssql.connect(server="ABC01CL099", database="SIBERTEST", user="sa", password="1234")
cursor = conn.cursor(as_dict=True)

im_pozisyonid = "DE6365AA-2897-4843-929F-A204BCB18816"

# 1. Bizim IM kaydini oku
cursor.execute("SELECT * FROM skn_pozisyon WHERE pozisyonid=%s", (im_pozisyonid,))
our = cursor.fetchone()

# 2. Duzgun calisan bos donus IM kaydi bul
cursor.execute("""
    SELECT TOP 1 p.*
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
good = cursor.fetchone()

print("ORNEK DUZGUN BOS DONUS IM: ", good.get('seferno'), good.get('romorkplakano'))
print("BIZIM IM: ", our.get('seferno'), our.get('romorkplakano'))
print()

# 3. TUM ALANLARI TEK TEK KARSILASTIR
print("=" * 100)
print(f"{'ALAN':<40} {'BIZIM IM':<30} {'DUZGUN IM':<30}")
print("=" * 100)

all_keys = sorted(set(list(our.keys()) + list(good.keys())))
for k in all_keys:
    o = our.get(k)
    g = good.get(k)
    o_empty = o is None or str(o).strip() == ""
    g_empty = g is None or str(g).strip() == ""

    o_str = str(o)[:28] if not o_empty else "NULL"
    g_str = str(g)[:28] if not g_empty else "NULL"

    if o_empty and not g_empty:
        print(f"  *** EKSIK *** {k:<36} {o_str:<30} {g_str:<30}")
    elif o_empty and g_empty:
        pass  # ikisi de bos, skip
    elif not o_empty and not g_empty:
        pass  # ikisi de dolu, skip (deger farki onemli degil)
    elif not o_empty and g_empty:
        pass  # bizde var onda yok, onemli degil

# 4. Sadece EKSIK olanlari tekrar listele
print("\n" + "=" * 80)
print("SADECE EKSIK ALANLAR (bizde NULL, calisan IM'de DOLU)")
print("=" * 80)
eksik_count = 0
for k in all_keys:
    o = our.get(k)
    g = good.get(k)
    o_empty = o is None or str(o).strip() == ""
    g_empty = g is None or str(g).strip() == ""
    if o_empty and not g_empty:
        eksik_count += 1
        print(f"  {eksik_count}. {k}: calisan={g}")

print(f"\nToplam eksik alan: {eksik_count}")

# 5. Ozellikle guzergah alanlarini kontrol et
print("\n" + "=" * 80)
print("GUZERGAH ALANLARI KARSILASTIRMA")
print("=" * 80)
guz_fields = ['guzergahad', 'guzergahkisaad', 'guzergahkm', 'guzergahtanimid',
              'guzergahbaslangicid', 'guzergahbitisid', 'seferturid', 'departmanid',
              'raportarih', 'yuklemetarih', 'araccikistarih', 'seferevraktipkod',
              'giriscikiskapiid', 'giriscikistarih', 'digerkapiid', 'digergiriscikistarih',
              'pozisyonno', 'istakipdurum']
for k in guz_fields:
    o = our.get(k)
    g = good.get(k)
    o_str = str(o) if o is not None else "NULL"
    g_str = str(g) if g is not None else "NULL"
    marker = " *** FARKLI ***" if o_str != g_str else ""
    print(f"  {k:<35} bizde={o_str:<35} calisan={g_str:<35}{marker}")

# 6. Cekici hareket karsilastirma
print("\n" + "=" * 80)
print("CEKICI HAREKET KARSILASTIRMA")
print("=" * 80)
cursor.execute("SELECT * FROM skn_pozisyoncekicihareket WHERE pozisyonid=%s", (im_pozisyonid,))
our_ch = cursor.fetchone()
cursor.execute("SELECT * FROM skn_pozisyoncekicihareket WHERE pozisyonid=%s", (good['pozisyonid'],))
good_ch = cursor.fetchone()
if our_ch and good_ch:
    ch_keys = sorted(set(list(our_ch.keys()) + list(good_ch.keys())))
    for k in ch_keys:
        o = our_ch.get(k)
        g = good_ch.get(k)
        o_empty = o is None or str(o).strip() == ""
        g_empty = g is None or str(g).strip() == ""
        if o_empty and not g_empty:
            print(f"  EKSIK >>> {k}: bizde=NULL, calisan={g}")
elif not our_ch:
    print("  BIZIM CEKICI HAREKET KAYDI YOK!")

# 7. Surucu hareket karsilastirma
print("\n" + "=" * 80)
print("SURUCU HAREKET KARSILASTIRMA")
print("=" * 80)
cursor.execute("SELECT * FROM skn_pozisyonsurucuhareket WHERE pozisyonid=%s", (im_pozisyonid,))
our_sh = cursor.fetchone()
cursor.execute("SELECT * FROM skn_pozisyonsurucuhareket WHERE pozisyonid=%s", (good['pozisyonid'],))
good_sh = cursor.fetchone()
if our_sh and good_sh:
    sh_keys = sorted(set(list(our_sh.keys()) + list(good_sh.keys())))
    for k in sh_keys:
        o = our_sh.get(k)
        g = good_sh.get(k)
        o_empty = o is None or str(o).strip() == ""
        g_empty = g is None or str(g).strip() == ""
        if o_empty and not g_empty:
            print(f"  EKSIK >>> {k}: bizde=NULL, calisan={g}")
elif not our_sh:
    print("  BIZIM SURUCU HAREKET KAYDI YOK!")

conn.close()
print("\nTamamlandi.")
