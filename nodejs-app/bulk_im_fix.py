import pymssql
import sys
import io
import uuid
import time
from datetime import datetime

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

# Log dosyasi
log_file = open("bulk_im_fix_log.txt", "a", encoding="utf-8")

def log(msg):
    ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    line = f"[{ts}] {msg}"
    print(line)
    log_file.write(line + "\n")
    log_file.flush()

# Sabitler
ERP_DEPARTMANID = "fee78d0d-f3a4-44b7-becb-845bcf1b3e17"
KAYSERI_SEHIRID = "90bf4a84-8dab-4727-aba8-bc19c08efb5f"
KAYIT_GIREN = "OSMANKBT"

conn = pymssql.connect(server="172.20.16.13", database="Siber2019", user="siber", password="Sbr1907Sbr")
cursor = conn.cursor(as_dict=True)

log("=" * 80)
log("TOPLU IM EKSIK SEFER DUZELTME - SIBERTEST")
log("Hedef: aracsahip IN (0=OZ, 3=AB)")
log("KR (1) ve SK (2) DOKUNULMAYACAK")
log("=" * 80)

# 1. Eksik IM kayitlarini bul (sadece OZ ve AB)
cursor.execute("""
    SELECT
        p.pozisyonid, p.seferid, p.romorkid, p.romorkplakano,
        p.seferno, p.cikistarih, p.donustarih,
        p.cekiciid, p.surucuid, p.sirketid, p.subeid,
        p.baslangicsehirid, p.bitissehirid,
        s.aracsahip, s.aracsahipad
    FROM skn_pozisyon p
    INNER JOIN skn_sefer s ON s.seferid = p.seferid
    WHERE p.isturu = 0
      AND p.romorkplakano IS NOT NULL
      AND s.aracsahip IN (0, 3)
      AND NOT EXISTS (
          SELECT 1 FROM skn_pozisyon p2
          WHERE p2.seferid = p.seferid AND p2.isturu = 1
      )
    ORDER BY s.aracsahip, p.romorkplakano, p.cikistarih
""")
rows = cursor.fetchall()
total = len(rows)

oz_count = sum(1 for r in rows if r['aracsahip'] == 0)
ab_count = sum(1 for r in rows if r['aracsahip'] == 3)
log(f"Toplam eksik IM: {total} (OZ={oz_count}, AB={ab_count})")
log("")

success = 0
fail = 0
errors = []

for idx, record in enumerate(rows):
    seferno = record['seferno']
    plaka = record['romorkplakano']
    sahip = record['aracsahipad']
    pozisyonid = record['pozisyonid']
    seferid = record['seferid']

    try:
        # 1. SP ile IM olustur
        try:
            cursor.execute("EXEC skn_imtrseferac_sp %s, %s, %s", (pozisyonid, 1, "sa"))
            conn.commit()
        except Exception as e:
            err = str(e)
            if "zaten" in err.lower():
                pass  # IM zaten var, devam
            else:
                raise

        # 2. IM pozisyonid bul
        cursor.execute("SELECT pozisyonid FROM skn_pozisyon WHERE seferid=%s AND isturu=1", (seferid,))
        im_row = cursor.fetchone()
        if not im_row:
            raise Exception("IM pozisyonu olusturulamadi")
        im_pozisyonid = str(im_row['pozisyonid'])

        # 3. TR seferini bul -> cekici, surucu, bitissehir, donustarih
        cursor.execute("""
            SELECT pozisyonid, bitissehirid, cekiciid, surucuid, donustarih
            FROM skn_pozisyon WHERE seferid=%s AND isturu=2 ORDER BY sirano DESC
        """, (seferid,))
        tr = cursor.fetchone()

        if tr and tr['bitissehirid']:
            im_baslangic_sehir = str(tr['bitissehirid'])
            cekiciid = str(tr['cekiciid']) if tr['cekiciid'] else record.get('cekiciid')
            surucuid = str(tr['surucuid']) if tr['surucuid'] else record.get('surucuid')
            tr_donus_tarih = tr['donustarih'] if tr['donustarih'] else record.get('donustarih')
        else:
            # TR yoksa EX'ten fallback
            im_baslangic_sehir = str(record['bitissehirid']) if record['bitissehirid'] else None
            cekiciid = str(record['cekiciid']) if record['cekiciid'] else None
            surucuid = str(record['surucuid']) if record['surucuid'] else None
            tr_donus_tarih = record.get('donustarih') or record.get('cikistarih')

        sirketid = str(record['sirketid'])
        subeid = str(record['subeid'])

        # Hafta hesapla
        hafta_val = None
        if tr_donus_tarih:
            try:
                cursor.execute("SELECT dbo.skn_hafta_don(%s) as hafta", (tr_donus_tarih.strftime('%Y%m%d'),))
                h = cursor.fetchone()
                hafta_val = h['hafta'] if h else None
            except:
                pass

        # 4. IM pozisyon guncelle
        cursor.execute("""
            UPDATE skn_pozisyon
            SET cekiciid = %s, surucuid = %s,
                durumid = 14, bosgidis = 1,
                cikistarih = %s, donustarih = %s,
                baslangicsehirid = %s, bitissehirid = %s, yuklemesehirid = %s,
                departmanid = %s, kayitgiren = %s,
                hafta = %s,
                haftayil = YEAR(%s), haftaay = MONTH(%s), haftatarih = %s,
                cekicisurucuaktarildi = 1
            WHERE pozisyonid = %s
        """, (
            cekiciid, surucuid,
            tr_donus_tarih, tr_donus_tarih,
            im_baslangic_sehir, KAYSERI_SEHIRID, im_baslangic_sehir,
            ERP_DEPARTMANID, KAYIT_GIREN,
            hafta_val,
            tr_donus_tarih, tr_donus_tarih, tr_donus_tarih,
            im_pozisyonid
        ))

        # 5. Cekici hareket INSERT
        if cekiciid:
            cursor.execute("""
                INSERT INTO skn_pozisyoncekicihareket
                (pozisyoncekicihareketid, sirketid, subeid, pozisyonid, cozuldu,
                 cekiciid, surucuid, yuklemetarih, yuklemeyer,
                 bosaltmatarih, bosaltmayer, asilcekici)
                VALUES (%s, %s, %s, %s, 0, %s, %s, %s, %s, %s, %s, 1)
            """, (
                str(uuid.uuid4()), sirketid, subeid, im_pozisyonid,
                cekiciid, surucuid,
                tr_donus_tarih, im_baslangic_sehir,
                tr_donus_tarih, KAYSERI_SEHIRID
            ))

        # 6. Surucu hareket INSERT
        if surucuid:
            cursor.execute("""
                INSERT INTO skn_pozisyonsurucuhareket
                (pozisyonsurucuhareketid, sirketid, subeid, pozisyonid, cozuldu,
                 cekiciid, surucuid,
                 baglandigitarih, baglandigiyerid,
                 cozuldugutarih, cozulduguyerid)
                VALUES (%s, %s, %s, %s, 0, %s, %s, %s, %s, %s, %s)
            """, (
                str(uuid.uuid4()), sirketid, subeid, im_pozisyonid,
                cekiciid, surucuid,
                tr_donus_tarih, im_baslangic_sehir,
                tr_donus_tarih, KAYSERI_SEHIRID
            ))

        conn.commit()
        success += 1

        if (idx + 1) % 100 == 0:
            log(f"  Ilerleme: {idx+1}/{total} (basarili={success}, hata={fail})")

    except Exception as e:
        fail += 1
        err_msg = f"{seferno} ({plaka}) [{sahip}]: {e}"
        errors.append(err_msg)
        log(f"  HATA: {err_msg}")
        try:
            conn.rollback()
        except:
            pass

log("")
log("=" * 80)
log(f"ISLEM TAMAMLANDI")
log(f"  Toplam: {total}")
log(f"  Basarili: {success}")
log(f"  Hatali: {fail}")
log(f"  OZ: {oz_count}, AB: {ab_count}")
log("=" * 80)

if errors:
    log(f"\nHATALI KAYITLAR ({len(errors)}):")
    for e in errors[:50]:  # ilk 50 hata
        log(f"  {e}")
    if len(errors) > 50:
        log(f"  ... ve {len(errors)-50} hata daha")

conn.close()
log_file.close()
print("\nBitti.")
