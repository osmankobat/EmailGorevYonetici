import pymssql
import sys
import io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

conn = pymssql.connect(server="172.20.16.13", database="Siber2019", user="siber", password="Sbr1907Sbr")
cursor = conn.cursor(as_dict=True)

print("=" * 90)
print("OSMANKBT ACILAN IM KAYITLARI - EX DURUM KONTROLU")
print("DB: 172.20.16.13 / Siber2019")
print("=" * 90)

# 1. OSMANKBT tarafindan acilan tum IM kayitlari (bosgidis=1, yil=26)
cursor.execute("""
    SELECT
        im.pozisyonid as im_pozisyonid,
        im.seferid,
        im.seferno as im_seferno,
        im.romorkplakano,
        im.durumid as im_durumid,
        im.cikistarih as im_cikistarih,
        im.kayitgiren as im_kayitgiren,
        ex.pozisyonid as ex_pozisyonid,
        ex.seferno as ex_seferno,
        ex.durumid as ex_durumid,
        ex.cikistarih as ex_cikistarih,
        ex.donustarih as ex_donustarih,
        s.aracsahip,
        s.aracsahipad,
        CASE ex.durumid
            WHEN 14 THEN 'BOSALTILDI'
            WHEN 10 THEN 'YUKLEMEDE'
            WHEN 11 THEN 'YUKLENDI'
            WHEN 12 THEN 'YOLDA'
            WHEN 13 THEN 'VARILDI'
            WHEN 15 THEN 'TAMAMLANDI'
            ELSE CAST(ex.durumid AS VARCHAR)
        END as ex_durum_adi
    FROM skn_pozisyon im
    INNER JOIN skn_sefer s ON s.seferid = im.seferid
    LEFT JOIN skn_pozisyon ex ON ex.seferid = im.seferid AND ex.isturu = 0
    WHERE im.isturu = 1
      AND im.bosgidis = 1
      AND im.kayitgiren = 'OSMANKBT'
      AND im.seferno LIKE '26%'
    ORDER BY im.seferno
""")
rows = cursor.fetchall()
print(f"\nToplam OSMANKBT IM kaydi (2026, bosgidis=1): {len(rows)}")

# 2. EX bosaltilmamis olanlari filtrele
sorunlu = [r for r in rows if r['ex_durumid'] is not None and r['ex_durumid'] != 14]
bosaltilmis = [r for r in rows if r['ex_durumid'] == 14]
ex_yok = [r for r in rows if r['ex_durumid'] is None]

print(f"  EX BOSALTILDI (durumid=14): {len(bosaltilmis)}")
print(f"  EX BOSALTILMADI (sorunlu): {len(sorunlu)}")
print(f"  EX YOK: {len(ex_yok)}")

# 3. Sorunlu kayitlari listele
if sorunlu:
    print(f"\n{'='*90}")
    print(f"SORUNLU KAYITLAR - EX BOSALTILMADAN IM ACILMIS ({len(sorunlu)} adet)")
    print(f"{'='*90}")
    print(f"{'Seferno':<18} {'Plaka':<14} {'Sahip':<6} {'EX Durum':<15} {'EX DurumID':<10} {'EX Cikis':<20} {'EX Donus':<20}")
    print("-" * 90)
    for r in sorunlu:
        ex_cikis = str(r['ex_cikistarih'])[:19] if r['ex_cikistarih'] else '-'
        ex_donus = str(r['ex_donustarih'])[:19] if r['ex_donustarih'] else '-'
        seferno_base = r['im_seferno'].replace('IM', '') if r['im_seferno'] else '-'
        print(f"{seferno_base:<18} {r['romorkplakano'] or '-':<14} {r['aracsahipad'] or '-':<6} {r['ex_durum_adi']:<15} {r['ex_durumid']:<10} {ex_cikis:<20} {ex_donus:<20}")

# 4. 26OZ0248 detayi
print(f"\n{'='*90}")
print("ORNEK DETAY: 26OZ0248 RINGI")
print(f"{'='*90}")
cursor.execute("""
    SELECT
        p.pozisyonid, p.seferno, p.isturu,
        CASE p.isturu WHEN 0 THEN 'EX' WHEN 1 THEN 'IM' WHEN 2 THEN 'TR' END as tip,
        p.durumid, p.bosgidis,
        p.romorkplakano, p.cekiciplakano, p.surucuad,
        p.baslangicsehirad, p.bitissehirad,
        p.cikistarih, p.donustarih,
        p.kayitgiren, p.departmanad
    FROM skn_pozisyon p
    WHERE p.seferno LIKE '26OZ0248%'
    ORDER BY p.isturu
""")
ring_rows = cursor.fetchall()
if ring_rows:
    for r in ring_rows:
        print(f"\n  --- {r['tip']} ({r['seferno']}) ---")
        print(f"    durumid: {r['durumid']}")
        print(f"    bosgidis: {r['bosgidis']}")
        print(f"    plaka: {r['romorkplakano']}")
        print(f"    cekici: {r['cekiciplakano']}")
        print(f"    surucu: {r['surucuad']}")
        print(f"    baslangic: {r['baslangicsehirad']}")
        print(f"    bitis: {r['bitissehirad']}")
        print(f"    cikis: {r['cikistarih']}")
        print(f"    donus: {r['donustarih']}")
        print(f"    kayitgiren: {r['kayitgiren']}")
        print(f"    departman: {r['departmanad']}")
else:
    print("  26OZ0248 ringi bulunamadi!")

# 5. Sorunlu kayitlarin seferid listesi (silme/duzeltme icin)
if sorunlu:
    print(f"\n{'='*90}")
    print("SORUNLU IM POZISYONID LISTESI (duzeltme icin)")
    print(f"{'='*90}")
    for r in sorunlu:
        print(f"  seferid={r['seferid']}  im_pozisyonid={r['im_pozisyonid']}  seferno={r['im_seferno']}  plaka={r['romorkplakano']}")

conn.close()
print("\nBitti.")
