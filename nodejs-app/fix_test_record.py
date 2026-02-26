import pymssql
import sys
import io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

conn = pymssql.connect(server="ABC01CL099", database="SIBERTEST", user="sa", password="1234")
cursor = conn.cursor(as_dict=True)

im_pozisyonid = "DE6365AA-2897-4843-929F-A204BCB18816"
seferid = "e2ac01da-6e03-435c-b7f8-6a03e91c632d"

ERP_DEPARTMANID = "fee78d0d-f3a4-44b7-becb-845bcf1b3e17"
KAYSERI_SEHIRID = "90bf4a84-8dab-4727-aba8-bc19c08efb5f"  # Gercek kayitlarda kullanilan Kayseri ID
KAYIT_GIREN = "OSMANKBT"

# 1. TR kaydinin bitissehirid'sini bul
print("1. TR KAYDI...")
cursor.execute("""
    SELECT bitissehirid, donustarih
    FROM skn_pozisyon
    WHERE seferid=%s AND isturu=2
    ORDER BY sirano DESC
""", (seferid,))
tr = cursor.fetchone()
if tr:
    tr_bitissehirid = str(tr['bitissehirid'])
    print(f"  TR bitissehirid: {tr_bitissehirid}")
else:
    # TR yoksa EX bitissehirid
    cursor.execute("SELECT bitissehirid FROM skn_pozisyon WHERE seferid=%s AND isturu=0", (seferid,))
    ex = cursor.fetchone()
    tr_bitissehirid = str(ex['bitissehirid'])
    print(f"  TR yok, EX bitissehirid: {tr_bitissehirid}")

# 2. skn_pozisyon GUNCELLE
print("\n2. skn_pozisyon GUNCELLENIYOR...")
cursor.execute("""
    UPDATE skn_pozisyon
    SET baslangicsehirid = %s,
        bitissehirid = %s,
        yuklemesehirid = %s,
        departmanid = %s,
        kayitgiren = %s,
        bosgidis = 1,
        durumid = 14
    WHERE pozisyonid = %s
""", (
    tr_bitissehirid,
    KAYSERI_SEHIRID,
    tr_bitissehirid,
    ERP_DEPARTMANID,
    KAYIT_GIREN,
    im_pozisyonid
))
print(f"  baslangicsehirid = {tr_bitissehirid}")
print(f"  bitissehirid = {KAYSERI_SEHIRID} (KAYSERI)")
print(f"  yuklemesehirid = {tr_bitissehirid}")
print(f"  departmanid = {ERP_DEPARTMANID} (ERP DEPARTMANI)")
print(f"  kayitgiren = {KAYIT_GIREN}")

# 3. skn_pozisyoncekicihareket GUNCELLE
print("\n3. CEKICI HAREKET GUNCELLENIYOR...")
cursor.execute("""
    UPDATE skn_pozisyoncekicihareket
    SET yuklemeyer = %s,
        bosaltmayer = %s
    WHERE pozisyonid = %s
""", (tr_bitissehirid, tr_bitissehirid, im_pozisyonid))
print(f"  yuklemeyer = {tr_bitissehirid}")
print(f"  bosaltmayer = {tr_bitissehirid}")

# 4. skn_pozisyonsurucuhareket GUNCELLE
print("\n4. SURUCU HAREKET GUNCELLENIYOR...")
cursor.execute("""
    UPDATE skn_pozisyonsurucuhareket
    SET baglandigiyerid = %s,
        cozulduguyerid = %s
    WHERE pozisyonid = %s
""", (tr_bitissehirid, tr_bitissehirid, im_pozisyonid))
print(f"  baglandigiyerid = {tr_bitissehirid}")
print(f"  cozulduguyerid = {tr_bitissehirid}")

conn.commit()

# 5. DOGRULAMA
print("\n" + "=" * 80)
print("5. DOGRULAMA - GUNCELLENMIS KAYIT")
print("=" * 80)
cursor.execute("""
    SELECT seferno, baslangicsehirid, bitissehirid, yuklemesehirid,
           departmanid, kayitgiren, bosgidis, durumid,
           cekiciid, surucuid, surucuad, cekiciplakano
    FROM skn_pozisyon WHERE pozisyonid=%s
""", (im_pozisyonid,))
im = cursor.fetchone()
for k, v in im.items():
    print(f"  {k}: {v}")

# Departman adini coz
cursor.execute("SELECT ad FROM sbr_departman WHERE departmanid=%s", (im['departmanid'],))
dept = cursor.fetchone()
print(f"  departman_ad: {dept['ad']}")

# Cekici hareket dogrula
print("\nCEKICI HAREKET:")
cursor.execute("SELECT yuklemeyer, bosaltmayer, yuklemeyerad, bosaltmayerad FROM skn_pozisyoncekicihareket WHERE pozisyonid=%s", (im_pozisyonid,))
ch = cursor.fetchone()
if ch:
    for k, v in ch.items():
        print(f"  {k}: {v}")

# Surucu hareket dogrula
print("\nSURUCU HAREKET:")
cursor.execute("SELECT baglandigiyerid, cozulduguyerid FROM skn_pozisyonsurucuhareket WHERE pozisyonid=%s", (im_pozisyonid,))
sh = cursor.fetchone()
if sh:
    for k, v in sh.items():
        print(f"  {k}: {v}")

conn.close()
print("\nTEST KAYDI BASARIYLA DUZELTILDI!")
