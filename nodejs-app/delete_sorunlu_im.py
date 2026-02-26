import pymssql
import sys
import io
from datetime import datetime
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

log_file = open("delete_sorunlu_im_log.txt", "a", encoding="utf-8")

def log(msg):
    ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    line = f"[{ts}] {msg}"
    print(line)
    log_file.write(line + "\n")
    log_file.flush()

conn = pymssql.connect(server="172.20.16.13", database="Siber2019", user="siber", password="Sbr1907Sbr")
cursor = conn.cursor(as_dict=True)

log("=" * 90)
log("SORUNLU IM SILME v2 - EX BOSALTILMADAN ACILAN IM KAYITLARI")
log("DB: 172.20.16.13 / Siber2019")
log("=" * 90)

# 1. Sorunlu IM listesi
cursor.execute("""
    SELECT
        im.pozisyonid as im_pozisyonid,
        im.seferno as im_seferno,
        im.romorkplakano,
        ex.durumid as ex_durumid
    FROM skn_pozisyon im
    INNER JOIN skn_pozisyon ex ON ex.seferid = im.seferid AND ex.isturu = 0
    WHERE im.isturu = 1
      AND im.bosgidis = 1
      AND im.kayitgiren = 'OSMANKBT'
      AND im.seferno LIKE '26%%'
      AND ex.durumid != 14
    ORDER BY im.seferno
""")
sorunlu = cursor.fetchall()
log(f"Silinecek sorunlu IM kaydi: {len(sorunlu)}")

if len(sorunlu) == 0:
    log("Silinecek kayit yok. Cikis.")
    conn.close()
    log_file.close()
    sys.exit(0)

# 2. Tek tek sil (guvenli yontem - foreign key sorunlarina karsi)
success = 0
fail = 0
errors = []

for idx, r in enumerate(sorunlu):
    pid = str(r['im_pozisyonid'])
    seferno = r['im_seferno']
    try:
        # Hareket kayitlarini sil
        cursor.execute("DELETE FROM skn_pozisyoncekicihareket WHERE pozisyonid = %s", (pid,))
        cursor.execute("DELETE FROM skn_pozisyonsurucuhareket WHERE pozisyonid = %s", (pid,))

        # IM pozisyonu sil
        cursor.execute("DELETE FROM skn_pozisyon WHERE pozisyonid = %s AND isturu = 1", (pid,))

        conn.commit()
        success += 1

        if (idx + 1) % 50 == 0:
            log(f"  Ilerleme: {idx+1}/{len(sorunlu)} (basarili={success}, hata={fail})")

    except Exception as e:
        fail += 1
        err_msg = f"{seferno} ({r['romorkplakano']}): {e}"
        errors.append(err_msg)
        log(f"  HATA: {err_msg}")
        try:
            conn.rollback()
        except:
            pass

log(f"\n--- SILME TAMAMLANDI ---")
log(f"  Basarili: {success}")
log(f"  Hatali: {fail}")

# 3. Dogrulama
cursor.execute("""
    SELECT COUNT(*) as kalan
    FROM skn_pozisyon im
    INNER JOIN skn_pozisyon ex ON ex.seferid = im.seferid AND ex.isturu = 0
    WHERE im.isturu = 1
      AND im.bosgidis = 1
      AND im.kayitgiren = 'OSMANKBT'
      AND im.seferno LIKE '26%%'
      AND ex.durumid != 14
""")
kalan = cursor.fetchone()['kalan']
log(f"  Kalan sorunlu IM: {kalan}")

cursor.execute("""
    SELECT COUNT(*) as toplam
    FROM skn_pozisyon
    WHERE isturu = 1
      AND bosgidis = 1
      AND kayitgiren = 'OSMANKBT'
      AND seferno LIKE '26%%'
""")
toplam = cursor.fetchone()['toplam']
log(f"  Kalan toplam OSMANKBT IM (2026): {toplam}")

if errors:
    log(f"\nHATALI KAYITLAR ({len(errors)}):")
    for e in errors[:30]:
        log(f"  {e}")

log(f"\n{'='*90}")
log(f"OZET: {success} silindi, {fail} hata, {kalan} sorunlu kaldi")
log(f"{'='*90}")

conn.close()
log_file.close()
print("\nBitti.")
