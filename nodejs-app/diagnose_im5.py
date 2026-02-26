import pymssql
import sys
import io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

conn = pymssql.connect(server="ABC01CL099", database="SIBERTEST", user="sa", password="1234")
cursor = conn.cursor(as_dict=True)

# 1. sbr_departman kolon isimlerini bul
print("=" * 80)
print("1. sbr_departman KOLONLARI")
print("=" * 80)
cursor.execute("""
    SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_NAME = 'sbr_departman' ORDER BY ORDINAL_POSITION
""")
for r in cursor.fetchall():
    print(f"  {r['COLUMN_NAME']}")

# 2. ERP departman bul
print("\n" + "=" * 80)
print("2. ERP DEPARTMAN")
print("=" * 80)
cursor.execute("SELECT * FROM sbr_departman WHERE ad LIKE '%ERP%'")
for r in cursor.fetchall():
    for k, v in sorted(r.items()):
        if v is not None and str(v).strip() != "":
            print(f"  {k}: {v}")

# 3. Gercek kayitlardaki departmanid'yi coz
print("\n" + "=" * 80)
print("3. GERCEK BOS DONUS IM DEPARTMANLARI")
print("=" * 80)
cursor.execute("""
    SELECT DISTINCT p.departmanid, d.ad as departman_ad
    FROM skn_pozisyon p
    INNER JOIN sbr_departman d ON d.departmanid = p.departmanid
    INNER JOIN skn_sefer s ON s.seferid = p.seferid
    WHERE p.isturu = 1 AND p.bosgidis = 1 AND p.durumid = 14 AND s.yil IN ('25','26')
""")
for r in cursor.fetchall():
    print(f"  departmanid: {r['departmanid']}  ad: {r['departman_ad']}")

# 4. OSMANKBT kayitlari
print("\n" + "=" * 80)
print("4. OSMANKBT ILE GIRILMIS TUM IM KAYITLARI")
print("=" * 80)
cursor.execute("""
    SELECT TOP 5 p.seferno, p.bosgidis, p.cekiciid, p.surucuid, p.departmanid,
           d.ad as dept_ad, p.kayitgiren, p.kayitgiristarih, p.durumid
    FROM skn_pozisyon p
    LEFT JOIN sbr_departman d ON d.departmanid = p.departmanid
    WHERE p.isturu = 1 AND p.kayitgiren = 'OSMANKBT'
    ORDER BY p.kayitgiristarih DESC
""")
rows = cursor.fetchall()
if rows:
    for r in rows:
        print(f"  {r['seferno']} bosgidis={r['bosgidis']} cekici={'DOLU' if r['cekiciid'] else 'BOS'} surucu={'DOLU' if r['surucuid'] else 'BOS'} dept={r['dept_ad']} durum={r['durumid']}")
else:
    print("  OSMANKBT ile girilmis IM kaydi BULUNAMADI!")
    # Belki farki yazilisla?
    cursor.execute("""
        SELECT TOP 5 DISTINCT kayitgiren FROM skn_pozisyon
        WHERE kayitgiren LIKE '%OSMAN%' AND isturu = 1
        ORDER BY kayitgiren
    """)
    alt = cursor.fetchall()
    if alt:
        print("  Alternatif OSMAN* kayitgiren:")
        for a in alt:
            print(f"    {a['kayitgiren']}")

# 5. Bizim test kaydimiz vs gercek karsilastirma
print("\n" + "=" * 80)
print("5. BIZIM TEST KAYDI vs GERCEK - KRITIK FARKLAR")
print("=" * 80)
im_pozisyonid = "DE6365AA-2897-4843-929F-A204BCB18816"
cursor.execute("""
    SELECT p.seferno, p.cekiciid, p.surucuid, p.surucuad, p.cekiciplakano,
           p.departmanid, d.ad as dept_ad, p.kayitgiren,
           p.bosgidis, p.baslangicsehirid, p.yuklemesehirid,
           p.araccikistarih, p.yuklemetarih, p.raportarih,
           p.donustarih, p.cikistarih
    FROM skn_pozisyon p
    LEFT JOIN sbr_departman d ON d.departmanid = p.departmanid
    WHERE p.pozisyonid = %s
""", (im_pozisyonid,))
our = cursor.fetchone()
print("BIZIM KAYIT:")
for k, v in our.items():
    print(f"  {k}: {v}")

# Gercek ornek
cursor.execute("""
    SELECT TOP 1 p.seferno, p.cekiciid, p.surucuid, p.surucuad, p.cekiciplakano,
           p.departmanid, d.ad as dept_ad, p.kayitgiren,
           p.bosgidis, p.baslangicsehirid, p.yuklemesehirid,
           p.araccikistarih, p.yuklemetarih, p.raportarih,
           p.donustarih, p.cikistarih
    FROM skn_pozisyon p
    LEFT JOIN sbr_departman d ON d.departmanid = p.departmanid
    INNER JOIN skn_sefer s ON s.seferid = p.seferid
    WHERE p.isturu = 1 AND p.bosgidis = 1 AND p.durumid = 14 AND s.yil IN ('25','26')
      AND p.pozisyonid != %s
    ORDER BY p.kayitgiristarih DESC
""", (im_pozisyonid,))
good = cursor.fetchone()
print("\nGERCEK KAYIT:")
for k, v in good.items():
    print(f"  {k}: {v}")

conn.close()
print("\nTamamlandi.")
