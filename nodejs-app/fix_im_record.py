import pymssql
from datetime import datetime

conn = pymssql.connect(server="ABC01CL099", database="SIBERTEST", user="sa", password="1234")
cursor = conn.cursor(as_dict=True)

seferid = "e2ac01da-6e03-435c-b7f8-6a03e91c632d"
im_pozisyonid = "DE6365AA-2897-4843-929F-A204BCB18816"
ex_pozisyonid = "693e225e-2e52-4a80-96a9-11fe1ea62089"

print("=== Step 1: Reading EX record ===")
cursor.execute("SELECT * FROM skn_pozisyon WHERE pozisyonid=%%s", (ex_pozisyonid,))
ex = cursor.fetchone()
for k in ["_seferno","cikistarih","donustarih","bitissehirid","baslangicsehirid","guzergahid","seferturid","departmanid","hafta","pozisyonno","karnesiz"]:
    print(f"EX {k}: {ex.get(k)}")

print("
=== Step 2: Reading TR record ===")
cursor.execute("SELECT * FROM skn_pozisyon WHERE seferid=%%s AND isturu=2", (seferid,))
tr = cursor.fetchone()
if tr:
    for k in ["_seferno","bitissehirid","baslangicsehirid","donustarih","guzergahid","departmanid","giriscikiskapiid","giriscikistarih","digerkapiid","digergiriscikistarih","pozisyonid","seferturid"]:
        print(f"TR {k}: {tr.get(k)}")
else:
    print("NO TR record found!")

print("
=== Step 3: Current IM record ===")
cursor.execute("SELECT * FROM skn_pozisyon WHERE pozisyonid=%%s", (im_pozisyonid,))
im = cursor.fetchone()
im_count_before = sum(1 for k, v in im.items() if v is not None and str(v).strip() != "")
print(f"Current non-null columns: {im_count_before}")

print("
=== Step 4: Finding ERP DEPARTMANI ===")
cursor.execute("SELECT departmanid, departmanad FROM sbr_departman WHERE departmanad LIKE %%s", ("%%ERP%%",))
dept_rows = cursor.fetchall()
for d in dept_rows:
    print(f"  departmanid={d[chr(100)+chr(101)+chr(112)+chr(97)+chr(114)+chr(116)+chr(109)+chr(97)+chr(110)+chr(105)+chr(100)]}, ad={d[chr(100)+chr(101)+chr(112)+chr(97)+chr(114)+chr(116)+chr(109)+chr(97)+chr(110)+chr(97)+chr(100)]}")
erp_departmanid = dept_rows[0]["departmanid"] if dept_rows else ex.get("departmanid")
print(f"Using departmanid: {erp_departmanid}")

