import pymssql
import sys
import io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

conn = pymssql.connect(server="172.20.16.13", database="Siber2019", user="siber", password="Sbr1907Sbr")
cursor = conn.cursor(as_dict=True)

# 26OZ0248 ringi detay
print("=" * 90)
print("26OZ0248 RINGI DETAY")
print("=" * 90)
cursor.execute("""
    SELECT
        p.pozisyonid, p.seferno, p.isturu,
        CASE p.isturu WHEN 0 THEN 'EX' WHEN 1 THEN 'IM' WHEN 2 THEN 'TR' END as tip,
        p.durumid, p.bosgidis,
        p.romorkplakano, p.cekiciplakano, p.surucuad,
        bs.ad as baslangic_sehir, bts.ad as bitis_sehir,
        p.cikistarih, p.donustarih,
        p.kayitgiren,
        d.ad as departman_ad
    FROM skn_pozisyon p
    LEFT JOIN sbr_sehir bs ON bs.sehirid = p.baslangicsehirid
    LEFT JOIN sbr_sehir bts ON bts.sehirid = p.bitissehirid
    LEFT JOIN sbr_departman d ON d.departmanid = p.departmanid
    WHERE p.seferno LIKE '26OZ0248%'
    ORDER BY p.isturu
""")
for r in cursor.fetchall():
    print(f"\n  --- {r['tip']} ({r['seferno']}) ---")
    print(f"    pozisyonid: {r['pozisyonid']}")
    print(f"    durumid: {r['durumid']}")
    print(f"    bosgidis: {r['bosgidis']}")
    print(f"    plaka: {r['romorkplakano']}")
    print(f"    cekici: {r['cekiciplakano']}")
    print(f"    surucu: {r['surucuad']}")
    print(f"    baslangic: {r['baslangic_sehir']}")
    print(f"    bitis: {r['bitis_sehir']}")
    print(f"    cikis: {r['cikistarih']}")
    print(f"    donus: {r['donustarih']}")
    print(f"    kayitgiren: {r['kayitgiren']}")
    print(f"    departman: {r['departman_ad']}")

# EX durum dagilimi (sorunlu 433 kayitta hangi durumlar var)
print(f"\n{'='*90}")
print("SORUNLU 433 KAYITTA EX DURUM DAGILIMI")
print(f"{'='*90}")
cursor.execute("""
    SELECT
        ex.durumid,
        COUNT(*) as adet
    FROM skn_pozisyon im
    INNER JOIN skn_pozisyon ex ON ex.seferid = im.seferid AND ex.isturu = 0
    WHERE im.isturu = 1
      AND im.bosgidis = 1
      AND im.kayitgiren = 'OSMANKBT'
      AND im.seferno LIKE '26%'
      AND ex.durumid != 14
    GROUP BY ex.durumid
    ORDER BY COUNT(*) DESC
""")
for r in cursor.fetchall():
    print(f"  durumid={r['durumid']:>3}  ->  {r['adet']} adet")

# Sorunlu IM pozisyonid listesi (ilk 20)
print(f"\n{'='*90}")
print("SORUNLU IM POZISYONID LISTESI (ilk 20)")
print(f"{'='*90}")
cursor.execute("""
    SELECT TOP 20
        im.pozisyonid as im_pozisyonid,
        im.seferno as im_seferno,
        im.seferid,
        im.romorkplakano
    FROM skn_pozisyon im
    INNER JOIN skn_pozisyon ex ON ex.seferid = im.seferid AND ex.isturu = 0
    WHERE im.isturu = 1
      AND im.bosgidis = 1
      AND im.kayitgiren = 'OSMANKBT'
      AND im.seferno LIKE '26%'
      AND ex.durumid != 14
    ORDER BY im.seferno
""")
for r in cursor.fetchall():
    print(f"  {r['im_seferno']:<18} plaka={r['romorkplakano']:<14} im_pozisyonid={r['im_pozisyonid']}")

# Bu IM'lerin cekici/surucu hareket kayitlari var mi?
print(f"\n{'='*90}")
print("SORUNLU IM'LERIN HAREKET KAYITLARI")
print(f"{'='*90}")
cursor.execute("""
    SELECT
        COUNT(DISTINCT im.pozisyonid) as toplam_sorunlu_im,
        (SELECT COUNT(*) FROM skn_pozisyoncekicihareket ch
         INNER JOIN skn_pozisyon im2 ON im2.pozisyonid = ch.pozisyonid
         INNER JOIN skn_pozisyon ex2 ON ex2.seferid = im2.seferid AND ex2.isturu = 0
         WHERE im2.isturu = 1 AND im2.bosgidis = 1 AND im2.kayitgiren = 'OSMANKBT'
           AND im2.seferno LIKE '26%%' AND ex2.durumid != 14
        ) as cekici_hareket_sayisi,
        (SELECT COUNT(*) FROM skn_pozisyonsurucuhareket sh
         INNER JOIN skn_pozisyon im3 ON im3.pozisyonid = sh.pozisyonid
         INNER JOIN skn_pozisyon ex3 ON ex3.seferid = im3.seferid AND ex3.isturu = 0
         WHERE im3.isturu = 1 AND im3.bosgidis = 1 AND im3.kayitgiren = 'OSMANKBT'
           AND im3.seferno LIKE '26%%' AND ex3.durumid != 14
        ) as surucu_hareket_sayisi
    FROM skn_pozisyon im
    INNER JOIN skn_pozisyon ex ON ex.seferid = im.seferid AND ex.isturu = 0
    WHERE im.isturu = 1
      AND im.bosgidis = 1
      AND im.kayitgiren = 'OSMANKBT'
      AND im.seferno LIKE '26%%'
      AND ex.durumid != 14
""")
r = cursor.fetchone()
print(f"  Toplam sorunlu IM: {r['toplam_sorunlu_im']}")
print(f"  Cekici hareket kaydi: {r['cekici_hareket_sayisi']}")
print(f"  Surucu hareket kaydi: {r['surucu_hareket_sayisi']}")

conn.close()
print("\nBitti.")
