import pymssql
import sys
import io
from datetime import datetime
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

log_file = open("delete_sagliki_im_log.txt", "a", encoding="utf-8")

def log(msg):
    ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    line = f"[{ts}] {msg}"
    print(line)
    log_file.write(line + "\n")
    log_file.flush()

conn = pymssql.connect(server="172.20.16.13", database="Siber2019", user="siber", password="Sbr1907Sbr")
cursor = conn.cursor(as_dict=True)

log("=" * 90)
log("OSMANKBT 2026 TUM IM SILME (151 kayit)")
log("DB: 172.20.16.13 / Siber2019")
log("Kriter: isturu=1, bosgidis=1, kayitgiren=OSMANKBT, seferno LIKE 26%")
log("=" * 90)

# 1. Tum OSMANKBT IM kayitlarini bul (2026)
cursor.execute("""
    SELECT
        im.pozisyonid AS im_pozisyonid,
        im.seferno AS im_seferno,
        im.romorkplakano
    FROM skn_pozisyon im
    WHERE im.isturu = 1
      AND im.bosgidis = 1
      AND im.kayitgiren = 'OSMANKBT'
      AND im.seferno LIKE '26%%'
    ORDER BY im.seferno
""")
kayitlar = cursor.fetchall()
toplam = len(kayitlar)
log(f"Silinecek IM kaydi: {toplam}")

if toplam == 0:
    log("Silinecek kayit yok.")
    conn.close()
    log_file.close()
    sys.exit(0)

# 2. Tek tek sil
success = 0
fail = 0

for idx, r in enumerate(kayitlar):
    pid = str(r['im_pozisyonid'])
    seferno = r['im_seferno']
    try:
        cursor.execute("DELETE FROM skn_pozisyoncekicihareket WHERE pozisyonid = %s", (pid,))
        cursor.execute("DELETE FROM skn_pozisyonsurucuhareket WHERE pozisyonid = %s", (pid,))
        cursor.execute("DELETE FROM skn_pozisyon WHERE pozisyonid = %s AND isturu = 1", (pid,))
        conn.commit()
        success += 1

        if (idx + 1) % 50 == 0:
            log(f"  Ilerleme: {idx+1}/{toplam} (basarili={success}, hata={fail})")

    except Exception as e:
        fail += 1
        log(f"  HATA: {seferno} ({r['romorkplakano']}): {e}")
        try:
            conn.rollback()
        except:
            pass

# 3. Dogrulama
cursor.execute("""
    SELECT COUNT(*) as kalan
    FROM skn_pozisyon
    WHERE isturu = 1
      AND bosgidis = 1
      AND kayitgiren = 'OSMANKBT'
      AND seferno LIKE '26%%'
""")
kalan = cursor.fetchone()['kalan']

log(f"\n--- TAMAMLANDI ---")
log(f"  Silinen: {success}")
log(f"  Hatali: {fail}")
log(f"  Kalan OSMANKBT IM (2026): {kalan}")
log("=" * 90)

conn.close()
log_file.close()
print("\nBitti.")
