"""M5 photo upload + retrieval tests. Backend on :8000.

    backend\\venv\\Scripts\\python backend\\test_m5.py

Multipart bodies are built by hand (stdlib only). Documented behaviour under
test: filename extension is NOT validated — the magic bytes decide. A real
JPEG named photo.txt (declared image/jpeg) is accepted; a .txt payload
claiming image/png is rejected (415) because its bytes are not PNG.

RESTART PERSISTENCE (manual step, verified 2026-12-12 by the M5 author):
  1. POST /api/admin/reset; upload the 1x1 PNG to CL-0111 (photo id N).
  2. Get-NetTCPConnection -LocalPort 8000 -State Listen -> kill PID.
  3. backend\\venv\\Scripts\\python -m uvicorn main:app --port 8000 --app-dir backend
  4. GET /api/photos/N -> 200, byte-identical PNG, content-type image/png.
  Result: PASS (bytes survived the restart; photos are stored as BLOBs in
  backend/claimdesk.db, so nothing is lost).
"""
import json
import os
import urllib.request
import urllib.error

BASE = "http://localhost:8000"
PASS = 0
FAIL = 0
BOUNDARY = "----claimdeskm5testboundary"

# Real 1x1 transparent PNG.
PNG_1X1 = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\rIDATx\x9cc\xfc\xff"
    b"\xff?\x00\x05\xfe\x02\xfe\xa75\x81\x84\x00\x00\x00\x00IEND\xaeB`\x82"
)
# Minimal valid JPEG (SOI + JFIF APP0 + EOI).
JPEG_MIN = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
# Minimal RIFF/WEBP container header (passes the RIFF....WEBP sniff).
WEBP_MIN = b"RIFF\x24\x00\x00\x00WEBPVP8 \x18\x00\x00\x00" + b"\x00" * 20


def multipart(field, filename, content_type, data):
    """Hand-built multipart/form-data body + matching Content-Type header."""
    body = (
        f"--{BOUNDARY}\r\n"
        f'Content-Disposition: form-data; name="{field}"; filename="{filename}"\r\n'
        f"Content-Type: {content_type}\r\n\r\n"
    ).encode() + data + f"\r\n--{BOUNDARY}--\r\n".encode()
    return body, f"multipart/form-data; boundary={BOUNDARY}"


def req(method, path, body=None):
    """JSON request -> (status, parsed-json)."""
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(BASE + path, method=method, data=data,
                               headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(r, timeout=10) as resp:
            return resp.status, json.loads(resp.read() or b"{}")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b"{}")
        except Exception:
            return e.code, {}


def upload(claim_id, filename, content_type, data, part="file"):
    """Multipart upload -> (status, parsed-json-or-{})."""
    body, ctype = multipart(part, filename, content_type, data)
    r = urllib.request.Request(BASE + f"/api/claims/{claim_id}/photos", method="POST",
                               data=body, headers={"Content-Type": ctype})
    try:
        with urllib.request.urlopen(r, timeout=30) as resp:
            return resp.status, json.loads(resp.read() or b"{}")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b"{}")
        except Exception:
            return e.code, {}


def get_photo(photo_id):
    """Raw GET /api/photos/{id} -> (status, bytes, case-insensitive header dict)."""
    r = urllib.request.Request(BASE + f"/api/photos/{photo_id}", method="GET")
    try:
        with urllib.request.urlopen(r, timeout=10) as resp:
            return resp.status, resp.read(), {k.lower(): v for k, v in resp.headers.items()}
    except urllib.error.HTTPError as e:
        return e.code, b"", {k.lower(): v for k, v in e.headers.items()}


def check(name, cond, detail=""):
    global PASS, FAIL
    if cond:
        PASS += 1
        print(f"  PASS  {name}")
    else:
        FAIL += 1
        print(f"  FAIL  {name}  {detail}")


print("== setup ==")
s, _ = req("POST", "/api/admin/reset")
check("reset before tests", s == 200)

print("== valid PNG upload + retrieval ==")
s, meta = upload("CL-0111", "damage.png", "image/png", PNG_1X1)
check("PNG upload -> 201", s == 201, f"{s} {meta}")
check("metadata fields exactly", set(meta) == {"id", "filename", "content_type", "size_bytes", "uploaded_at"}, str(set(meta)))
check("metadata values correct", meta.get("filename") == "damage.png" and meta.get("content_type") == "image/png"
      and meta.get("size_bytes") == len(PNG_1X1) and "T" in meta.get("uploaded_at", ""), str(meta))
pid = meta.get("id")
s, data, hdrs = get_photo(pid)
check("GET photo -> 200", s == 200, f"got {s}")
check("bytes identical to upload", data == PNG_1X1, f"{len(data)} vs {len(PNG_1X1)} bytes")
check("served content-type image/png", hdrs.get("content-type") == "image/png", str(hdrs.get("content-type")))
check("Cache-Control: no-store", hdrs.get("cache-control") == "no-store", str(hdrs.get("cache-control")))
s, data, _ = get_photo(999999)
check("unknown photo -> 404", s == 404, f"got {s}")

print("== accepted: real JPEG bytes with .txt name (bytes win, extension ignored) ==")
s, meta = upload("CL-0111", "photo.txt", "image/jpeg", JPEG_MIN)
check("jpeg bytes + .txt name -> 201 (documented)", s == 201, f"{s} {meta}")
check("stored content_type is sniffed/declared jpeg", meta.get("content_type") == "image/jpeg", str(meta))
s, data, _ = get_photo(meta.get("id"))
check("jpeg bytes round-trip", data == JPEG_MIN)

print("== rejected: content sniffing ==")
s, r = upload("CL-0111", "fake.png", "image/png", b"this is definitely not a png")
check(".txt bytes claiming image/png -> 415", s == 415, f"got {s} {r}")
check("415 message names allowed types", all(t in str(r.get("detail", "")) for t in ["image/png", "image/jpeg", "image/webp"]), str(r))
s, r = upload("CL-0111", "notes.txt", "text/plain", b"hello")
check("text/plain -> 415", s == 415, f"got {s}")
s, r = upload("CL-0111", "spoof.jpg", "image/jpeg", PNG_1X1)  # declared jpeg, bytes are PNG
check("declared jpeg + png bytes -> 415 (spoof)", s == 415, f"got {s}")
s, meta = upload("CL-0103", "shot.webp", "image/webp", WEBP_MIN)
check("webp accepted", s == 201 and meta.get("content_type") == "image/webp", f"{s} {meta}")
s, data, hdrs = get_photo(meta.get("id"))
check("webp round-trip with correct type", data == WEBP_MIN and hdrs.get("content-type") == "image/webp",
      f"bytes match: {data == WEBP_MIN}, ctype: {hdrs.get('content-type')}")

print("== rejected: size / empty / missing part ==")
s, r = upload("CL-0111", "empty.png", "image/png", b"")
check("zero-byte -> 422", s == 422, f"got {s}")
big = os.urandom(6 * 1024 * 1024)
s, r = upload("CL-0111", "big.png", "image/png", big)
check("6 MB -> 413", s == 413, f"got {s}")
s, r = upload("CL-0111", "", "image/png", PNG_1X1)
check("empty filename -> 422", s == 422, f"got {s}")
# multipart body with NO file part at all
body, ctype = multipart("notfile", "x.txt", "text/plain", b"hi")
r = urllib.request.Request(BASE + "/api/claims/CL-0111/photos", method="POST",
                           data=body, headers={"Content-Type": ctype})
try:
    with urllib.request.urlopen(r, timeout=10) as resp:
        code = resp.status
except urllib.error.HTTPError as e:
    code = e.code
check("no file part -> 422", code == 422, f"got {code}")

print("== failures store nothing ==")
s, before = req("GET", "/api/claims/CL-0111")
n_before = len(before["photos"])
s, r = upload("CL-0111", "fake.png", "image/png", b"garbage")
s, r = upload("CL-0111", "empty.png", "image/png", b"")
s, r = upload("CL-0111", "big.png", "image/png", big)
s, r = upload("CL-9999", "ok.png", "image/png", PNG_1X1)
check("upload to unknown claim -> 404", s == 404, f"got {s}")
s, after = req("GET", "/api/claims/CL-0111")
check("no photo rows added by failures", len(after["photos"]) == n_before, f"{n_before} -> {len(after['photos'])}")

print("== claim association + customer visibility ==")
s, m1 = upload("CL-0102", "front.png", "image/png", PNG_1X1)
s, m2 = upload("CL-0102", "rear.webp", "image/webp", WEBP_MIN)
s, ops = req("GET", "/api/claims/CL-0102")
s, cust = req("GET", "/api/claims/CL-0102?view=customer")
check("ops detail shows both photos", {p["id"] for p in ops["photos"]} == {m1["id"], m2["id"]}, str(ops["photos"]))
check("customer detail shows both photos", {p["id"] for p in cust["photos"]} == {m1["id"], m2["id"]}, str(cust["photos"]))
check("photo metadata has no bytes leak (no 'data' key)", all("data" not in p for p in cust["photos"]))
check("PHOTO_UPLOADED in customer timeline",
      any(e["event_type"] == "PHOTO_UPLOADED" and e["actor"] == "customer" for e in cust["timeline"]),
      str([e["event_type"] for e in cust["timeline"]]))
# M4 guarantee still intact: ops note must not leak (reuse note endpoint)
s, r = req("POST", "/api/claims/CL-0102/notes", {"note": "M5-ISOLATION-CHECK internal only"})
s, cust = req("GET", "/api/claims/CL-0102?view=customer")
check("M4 note isolation intact after photo work", "M5-ISOLATION-CHECK" not in json.dumps(cust), "LEAK")

print("== M1-M4 regression ==")
s, r = req("POST", "/api/admin/reset")
check("reset restores 12/11/13", r.get("policies") == 12 and r.get("garages") == 11 and r.get("claims") == 13, str(r))
s, r = req("GET", "/api/claims/CL-0111")
check("CL-0111 photos empty after reset", r.get("photos") == [], str(r.get("photos")))

print(f"\nM5 RESULTS: {PASS} passed, {FAIL} failed")
raise SystemExit(1 if FAIL else 0)
