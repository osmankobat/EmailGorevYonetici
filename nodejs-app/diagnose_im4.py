import pymssql
import sys
import io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

conn = pymssql.connect(server="ABC01CL099", database="SIBERTEST", user="sa", password="1234")
cursor = conn.cursor(as_dict=True)

print("=" * 100)
print("GERCEK BOS DONUS IM KAYITLARINI INCELE")
print("Amac: Kullanicinin elle actigi bos donus IM kayitlari nasil gorunuyor?")
print("=" * 100)

# Gercek bos donus IM kayitlari bul (bizim test kaydimiz haric)
# bosgidis=1, durumid=14, son 1 yil
cursor.execute("""
    SELECT TOP 5
        p.pozisyonid, p.seferno, p.romorkplakano, p.cekiciplakano,
        p.cekiciid, p.surucuid, p.surucuad,
        p.bosgidis, p.durumid, p.durumad,
        p.departmanid, p.kayitgiren, p.kayitgiristarih,
        p.baslangicsehirid, p.bitissehirid, p.yuklemesehirid,
        p.cikistarih, p.donustarih, p.araccikistarih, p.yuklemetarih, p.raportarih,
        p.guzergahad, p.guzergahkisaad, p.guzergahtanimid,
        p.onpozisyonid, p.onpozisyondurum,
        p.isturu, p.seferid,
        p.upduser, p.updtime
    FROM skn_pozisyon p
    INNER JOIN skn_sefer s ON s.seferid = p.seferid
    WHERE p.isturu = 1
      AND p.bosgidis = 1
      AND p.durumid = 14
      AND s.yil IN ('25','26')
      AND p.pozisyonid != 'DE6365AA-2897-4843-929F-A204BCB18816'
    ORDER BY p.kayitgiristarih DESC
""")
rows = cursor.fetchall()
print(f"\nBulunan gercek bos donus IM sayisi: {len(rows)}\n")

for idx, r in enumerate(rows):
    print(f"\n{'='*80}")
    print(f"ORNEK #{idx+1}: {r['seferno']} | Plaka: {r['romorkplakano']}")
    print(f"{'='*80}")
    print(f"  cekiciid:          {r['cekiciid']}")
    print(f"  cekiciplakano:     {r['cekiciplakano']}")
    print(f"  surucuid:          {r['surucuid']}")
    print(f"  surucuad:          {r['surucuad']}")
    print(f"  bosgidis:          {r['bosgidis']}")
    print(f"  durumid:           {r['durumid']} ({r['durumad']})")
    print(f"  departmanid:       {r['departmanid']}")
    print(f"  kayitgiren:        {r['kayitgiren']}")
    print(f"  kayitgiristarih:   {r['kayitgiristarih']}")
    print(f"  baslangicsehirid:  {r['baslangicsehirid']}")
    print(f"  bitissehirid:      {r['bitissehirid']}")
    print(f"  yuklemesehirid:    {r['yuklemesehirid']}")
    print(f"  cikistarih:        {r['cikistarih']}")
    print(f"  donustarih:        {r['donustarih']}")
    print(f"  araccikistarih:    {r['araccikistarih']}")
    print(f"  yuklemetarih:      {r['yuklemetarih']}")
    print(f"  raportarih:        {r['raportarih']}")
    print(f"  guzergahad:        {r['guzergahad']}")
    print(f"  guzergahtanimid:   {r['guzergahtanimid']}")
    print(f"  onpozisyondurum:   {r['onpozisyondurum']}")
    print(f"  upduser:           {r['upduser']}")

    # Onceki pozisyonu (EX veya TR) kontrol et
    if r['onpozisyonid']:
        cursor.execute("""
            SELECT seferno, isturu, bitissehirid, donustarih, baslangicsehirid
            FROM skn_pozisyon WHERE pozisyonid=%s
        """, (r['onpozisyonid'],))
        onpoz = cursor.fetchone()
        if onpoz:
            print(f"  --- ONCEKI POZISYON ---")
            print(f"  onpoz seferno:     {onpoz['seferno']}")
            print(f"  onpoz isturu:      {onpoz['isturu']} ({'EX' if onpoz['isturu']==0 else 'TR' if onpoz['isturu']==2 else 'IM'})")
            print(f"  onpoz bitissehir:  {onpoz['bitissehirid']}")
            print(f"  onpoz donustarih:  {onpoz['donustarih']}")
            # IM baslangicsehirid == onceki bitissehirid mi?
            match = "EVET" if str(r['baslangicsehirid']) == str(onpoz['bitissehirid']) else "HAYIR"
            print(f"  IM.baslangicsehir == OnPoz.bitissehir? {match}")

    # Ayni seferdeki TR kaydini bul
    cursor.execute("""
        SELECT seferno, isturu, bitissehirid, baslangicsehirid, donustarih
        FROM skn_pozisyon WHERE seferid=%s AND isturu=2
    """, (r['seferid'],))
    tr = cursor.fetchone()
    if tr:
        print(f"  --- AYNI RING TR KAYDI ---")
        print(f"  TR seferno:        {tr['seferno']}")
        print(f"  TR bitissehirid:   {tr['bitissehirid']}")
        print(f"  TR baslangicsehir: {tr['baslangicsehirid']}")
        # IM baslangicsehir == TR bitissehir mi?
        match2 = "EVET" if str(r['baslangicsehirid']) == str(tr['bitissehirid']) else "HAYIR"
        print(f"  IM.baslangicsehir == TR.bitissehir? {match2}")

    # Cekici hareket kaydi var mi?
    cursor.execute("SELECT COUNT(*) as cnt FROM skn_pozisyoncekicihareket WHERE pozisyonid=%s", (r['pozisyonid'],))
    ch_cnt = cursor.fetchone()['cnt']
    print(f"  cekicihareket kayit: {ch_cnt}")

    # Surucu hareket kaydi var mi?
    cursor.execute("SELECT COUNT(*) as cnt FROM skn_pozisyonsurucuhareket WHERE pozisyonid=%s", (r['pozisyonid'],))
    sh_cnt = cursor.fetchone()['cnt']
    print(f"  surucuhareket kayit: {sh_cnt}")

# ERP departman ID'sini bul
print("\n" + "=" * 80)
print("ERP DEPARTMAN BILGISI")
print("=" * 80)
cursor.execute("SELECT departmanid, departmanad FROM sbr_departman WHERE departmanad LIKE '%ERP%'")
for d in cursor.fetchall():
    print(f"  departmanid: {d['departmanid']}  ad: {d['departmanad']}")

# OSMANKBT kullanici kontrolu
print("\n" + "=" * 80)
print("OSMANKBT ILE KAYIT GIRILMIS IM KAYITLARI")
print("=" * 80)
cursor.execute("""
    SELECT TOP 3 seferno, bosgidis, cekiciid, surucuid, departmanid, kayitgiren, kayitgiristarih, durumid
    FROM skn_pozisyon
    WHERE isturu = 1 AND kayitgiren = 'OSMANKBT'
    ORDER BY kayitgiristarih DESC
""")
for r in cursor.fetchall():
    print(f"  {r['seferno']} bosgidis={r['bosgidis']} cekiciid={r['cekiciid']} surucuid={r['surucuid']} dept={r['departmanid']} durum={r['durumid']}")

conn.close()
print("\nTamamlandi.")
