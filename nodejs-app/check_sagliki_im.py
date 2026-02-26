import pymssql
import sys
import io
from datetime import datetime
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

conn = pymssql.connect(server="172.20.16.13", database="Siber2019", user="siber", password="Sbr1907Sbr")
cursor = conn.cursor(as_dict=True)

print("=" * 100)
print("OSMANKBT SAGLIKI IM KAYITLARI DETAYLI KONTROL (2026)")
print("DB: 172.20.16.13 / Siber2019")
print("=" * 100)

cursor.execute("""
    SELECT
        im.pozisyonid AS im_pozisyonid,
        im.seferno AS im_seferno,
        im.seferid,
        im.romorkplakano,
        im.durumid AS im_durumid,
        im.bosgidis AS im_bosgidis,
        im.cekiciid AS im_cekiciid,
        im.cekiciplakano AS im_cekiciplaka,
        im.surucuid AS im_surucuid,
        im.surucuad AS im_surucuad,
        im.cikistarih AS im_cikis,
        im.donustarih AS im_donus,
        im.kayitgiren AS im_kayitgiren,
        im.baslangicsehirid AS im_baslangic_id,
        im.bitissehirid AS im_bitis_id,
        bs_im.ad AS im_baslangic_sehir,
        bt_im.ad AS im_bitis_sehir,
        d_im.ad AS im_departman,
        -- EX bilgileri
        ex.pozisyonid AS ex_pozisyonid,
        ex.seferno AS ex_seferno,
        ex.durumid AS ex_durumid,
        ex.cekiciid AS ex_cekiciid,
        ex.cekiciplakano AS ex_cekiciplaka,
        ex.surucuid AS ex_surucuid,
        ex.surucuad AS ex_surucuad,
        ex.cikistarih AS ex_cikis,
        ex.donustarih AS ex_donus,
        ex.bitissehirid AS ex_bitis_id,
        bt_ex.ad AS ex_bitis_sehir,
        -- TR bilgileri
        tr.pozisyonid AS tr_pozisyonid,
        tr.seferno AS tr_seferno,
        tr.cekiciid AS tr_cekiciid,
        tr.cekiciplakano AS tr_cekiciplaka,
        tr.surucuid AS tr_surucuid,
        tr.surucuad AS tr_surucuad,
        tr.donustarih AS tr_donus,
        tr.bitissehirid AS tr_bitis_id,
        bt_tr.ad AS tr_bitis_sehir,
        -- Hareket kayitlari
        (SELECT COUNT(*) FROM skn_pozisyoncekicihareket WHERE pozisyonid = im.pozisyonid) AS cekici_hareket_var,
        (SELECT COUNT(*) FROM skn_pozisyonsurucuhareket WHERE pozisyonid = im.pozisyonid) AS surucu_hareket_var
    FROM skn_pozisyon im
    INNER JOIN skn_pozisyon ex ON ex.seferid = im.seferid AND ex.isturu = 0
    LEFT JOIN skn_pozisyon tr ON tr.seferid = im.seferid AND tr.isturu = 2
    LEFT JOIN sbr_sehir bs_im ON bs_im.sehirid = im.baslangicsehirid
    LEFT JOIN sbr_sehir bt_im ON bt_im.sehirid = im.bitissehirid
    LEFT JOIN sbr_sehir bt_ex ON bt_ex.sehirid = ex.bitissehirid
    LEFT JOIN sbr_sehir bt_tr ON bt_tr.sehirid = tr.bitissehirid
    LEFT JOIN sbr_departman d_im ON d_im.departmanid = im.departmanid
    WHERE im.isturu = 1
      AND im.bosgidis = 1
      AND im.kayitgiren = 'OSMANKBT'
      AND im.seferno LIKE '26%%'
      AND ex.durumid = 14
    ORDER BY im.seferno
""")
rows = cursor.fetchall()
print(f"\nToplam sagliki IM kaydi: {len(rows)}")

# Kontroller
sorunlar = []
sorunsuz = 0

for r in rows:
    hata_listesi = []
    seferno = r['im_seferno']

    # 1. IM departman = ERP DEPARTMANI mi?
    if r['im_departman'] and 'ERP' not in r['im_departman'].upper():
        hata_listesi.append(f"departman={r['im_departman']} (ERP olmali)")

    # 2. IM bitis = KAYSERI mi?
    if r['im_bitis_sehir'] and 'KAYSER' not in r['im_bitis_sehir'].upper():
        hata_listesi.append(f"bitis={r['im_bitis_sehir']} (KAYSERI olmali)")

    # 3. IM baslangic = TR bitis mi?
    if r['tr_bitis_id'] and r['im_baslangic_id']:
        if str(r['im_baslangic_id']).lower() != str(r['tr_bitis_id']).lower():
            hata_listesi.append(f"baslangic={r['im_baslangic_sehir']} != TR.bitis={r['tr_bitis_sehir']}")

    # 4. Cekici/surucu TR'den mi alinmis?
    if r['tr_cekiciid']:
        if r['im_cekiciid'] and r['tr_cekiciid']:
            if str(r['im_cekiciid']).lower() != str(r['tr_cekiciid']).lower():
                hata_listesi.append(f"cekici IM={r['im_cekiciplaka']} != TR={r['tr_cekiciplaka']}")
    if r['tr_surucuid']:
        if r['im_surucuid'] and r['tr_surucuid']:
            if str(r['im_surucuid']).lower() != str(r['tr_surucuid']).lower():
                hata_listesi.append(f"surucu IM={r['im_surucuad']} != TR={r['tr_surucuad']}")

    # 5. Tarihler TR.donustarih mi?
    if r['tr_donus']:
        if r['im_cikis'] and r['tr_donus']:
            if str(r['im_cikis'])[:10] != str(r['tr_donus'])[:10]:
                hata_listesi.append(f"cikis={str(r['im_cikis'])[:10]} != TR.donus={str(r['tr_donus'])[:10]}")
        if r['im_donus'] and r['tr_donus']:
            if str(r['im_donus'])[:10] != str(r['tr_donus'])[:10]:
                hata_listesi.append(f"donus={str(r['im_donus'])[:10]} != TR.donus={str(r['tr_donus'])[:10]}")

    # 6. Cekici hareket var mi?
    if r['cekici_hareket_var'] == 0 and r['im_cekiciid']:
        hata_listesi.append("cekici hareket EKSIK")

    # 7. Surucu hareket var mi?
    if r['surucu_hareket_var'] == 0 and r['im_surucuid']:
        hata_listesi.append("surucu hareket EKSIK")

    # 8. durumid = 14 mi?
    if r['im_durumid'] != 14:
        hata_listesi.append(f"durumid={r['im_durumid']} (14 olmali)")

    # 9. kayitgiren = OSMANKBT mi?
    if r['im_kayitgiren'] != 'OSMANKBT':
        hata_listesi.append(f"kayitgiren={r['im_kayitgiren']}")

    if hata_listesi:
        sorunlar.append({
            'seferno': seferno,
            'plaka': r['romorkplakano'],
            'hatalar': hata_listesi,
            'row': r
        })
    else:
        sorunsuz += 1

print(f"\n  Sorunsuz: {sorunsuz}")
print(f"  Sorunlu: {len(sorunlar)}")

if sorunlar:
    print(f"\n{'='*100}")
    print(f"SORUNLU KAYITLAR ({len(sorunlar)} adet)")
    print(f"{'='*100}")

    # Hata tipi dagilimi
    hata_tipleri = {}
    for s in sorunlar:
        for h in s['hatalar']:
            tip = h.split('=')[0].split(' ')[0]
            hata_tipleri[tip] = hata_tipleri.get(tip, 0) + 1

    print(f"\nHata tipi dagilimi:")
    for tip, adet in sorted(hata_tipleri.items(), key=lambda x: -x[1]):
        print(f"  {tip}: {adet} adet")

    print(f"\nDetay (ilk 30):")
    print("-" * 100)
    for s in sorunlar[:30]:
        print(f"  {s['seferno']:<18} {s['plaka']:<14}")
        for h in s['hatalar']:
            print(f"    -> {h}")
else:
    print("\nTUM KAYITLAR SORUNSUZ!")

conn.close()
print("\nBitti.")
