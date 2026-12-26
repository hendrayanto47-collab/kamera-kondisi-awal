/* Kamera Foto Kondisi Awal — Revitalisasi SD 2026
   Semua data (identitas, daftar paket, foto) disimpan di HP itu sendiri:
   identitas & paket di localStorage, foto di IndexedDB. */

const APP_VERSION = "2.45.0 · 26 Des 2026";

// ---------- Data dasar ----------
/* 4 foto WAJIB bangunan, sesuai "Form Unggah Dokumentasi 0%" (contoh foto Bangunan):
   Tampak Depan, Tampak Serong Kanan 45°, Tampak Serong Kiri 45°, Tampak Belakang. */
const ANGLES = [
  { k: "depan",       l: "Tampak Depan",            d: "Lurus menghadap fasad" },
  { k: "serongkanan", l: "Tampak Serong Kanan 45°", d: "Dari pojok depan kanan" },
  { k: "serongkiri",  l: "Tampak Serong Kiri 45°",  d: "Dari pojok depan kiri" },
  { k: "belakang",    l: "Tampak Belakang",         d: "Sisi belakang bangunan" },
];
// Foto tambahan (tidak dihitung wajib): kondisi di dalam ruangan
const EXTRA = { k: "ruang", l: "Dalam Ruangan", d: "Tambahan · lantai, dinding, plafon", extra: true };
// Foto dari versi lama ("Tampak Samping") tetap disimpan & ikut diunduh, tapi perlu diambil ulang sebagai serong 45°
const LEGACY = { k: "samping", l: "Tampak Samping (versi lama)", d: "Ambil ulang sebagai serong 45°", extra: true, legacy: true };
/* Tahap progres / laporan bulanan (di atas 0%, juga per tanggal): 4 foto wajib sama seperti 0%
   Tampak Depan · Serong Kanan 45° · Serong Kiri 45° · Belakang. Dalam ruangan = tambahan (tidak wajib). */
const PROG_ANGLES = ANGLES;
const PROG_ROOM = { k: "ruang", l: "Dalam Ruangan", d: "Tambahan · lantai, dinding, plafon", extra: true };
// foto sudut samping dari versi sebelumnya tetap tampil (perlu diambil ulang sebagai serong 45°)
const PROG_OLD = [
  { k: "samping",      l: "Tampak Samping (lama)" },
  { k: "sampingkiri",  l: "Tampak Samping Kiri (lama)" },
  { k: "sampingkanan", l: "Tampak Samping Kanan (lama)" },
].map(a => ({ ...a, d: "Ambil ulang sebagai serong 45°", extra: true, legacy: true }));
/* Halaman / Penataan lingkungan: 4 foto wajib dari 4 sisi halaman (semua tahap, termasuk 0%) */
const HAL_ANGLES = [
  { k: "depan",    l: "Tampak Depan",    d: "Halaman dilihat dari sisi depan" },
  { k: "hkanan",   l: "Tampak Kanan",    d: "Halaman dilihat dari sisi kanan" },
  { k: "hkiri",    l: "Tampak Kiri",     d: "Halaman dilihat dari sisi kiri" },
  { k: "belakang", l: "Tampak Belakang", d: "Halaman dilihat dari sisi belakang" },
];
const PROG_ALL = [...PROG_ANGLES, PROG_ROOM, ...PROG_OLD, HAL_ANGLES[1], HAL_ANGLES[2]];
const ALL_ANGLES = [...ANGLES, PROG_OLD[1], PROG_OLD[2], HAL_ANGLES[1], HAL_ANGLES[2], EXTRA, LEGACY];
// Foto wajib sebuah ruang pada tahap tertentu
function reqAngles(p, st) {
  if (!hasRoom(p)) return HAL_ANGLES;
  return st ? PROG_ANGLES : ANGLES;
}
const reqCount = (p, st) => reqAngles(p, st).filter(a => photos.has(KEY(p.id, a.k, st))).length;

/* Tahap dokumentasi. Kunci foto:
   0%      → "paket|sudut"            (sama seperti versi lama, foto lama tetap terbaca)
   25–100% → "@50|paket|sudut"
   Kegiatan→ "#keg|<id>"               */
/* Tahap bisa diatur sendiri oleh operator (0% selalu ada). Disimpan di HP. */
const DEFAULT_STAGES = [0, 25, 50, 75, 100];
let STAGES = DEFAULT_STAGES.slice();
try {
  const st = JSON.parse(localStorage.getItem("kka-stages") || "null");
  if (Array.isArray(st) && st.length) STAGES = [...new Set([0, ...st.map(Number).filter(n => Number.isFinite(n) && n >= 0 && n <= 100)])].sort((a, b) => a - b);
} catch (e) {}
function saveStages() { try { localStorage.setItem("kka-stages", JSON.stringify(STAGES)); } catch (e) {} }
const KEY = (pid, ak, st) => (st ? `@${st}|${pid}|${ak}` : `${pid}|${ak}`);
function parseKey(k) {
  if (k.startsWith("#keg|")) return { keg: true, id: k.slice(5), st: null };
  if (k.startsWith("@")) { const [s, pid, ak] = k.split("|"); return { st: +s.slice(1), pid, ak }; }
  const [pid, ak] = k.split("|"); return { st: 0, pid, ak };
}
// Persen boleh desimal (mis. 3,25). Kunci internal memakai titik ("@3.25|…"), tampilan memakai koma.
const pn = st => String(st).replace(".", ",");
const parsePct = v => { const n = Number(String(v).trim().replace(",", ".")); return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN; };
/* Tahap "per tanggal": foto harian yang belum diberi persen. Nomor tahapnya negatif: -YYYYMMDD
   (mis. 14 Nov 2026 → -20261114), jadi tidak bercampur dengan tahap persen 0–100. */
const isDS = st => st < 0;
const dsOf = ms => { const d = new Date(ms); return -(d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()); };
const dsDate = st => { const n = -st; return new Date(Math.floor(n / 10000), Math.floor(n / 100) % 100 - 1, n % 100); };
const dsIso = st => { const d = dsDate(st); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const BLN3 = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const dsShort = st => { const d = dsDate(st); return `${d.getDate()} ${BLN3[d.getMonth()]}`; };
const dsLong = st => { const d = dsDate(st); return `${d.getDate()} ${BLN3[d.getMonth()]} ${d.getFullYear()}`; };
const stShort = st => (isDS(st) ? dsShort(st) : pn(st) + "%"); // label singkat: "14 Nov" atau "32%"
const stageTag = st => (isDS(st) ? "DOKUMENTASI HARIAN" : st === 0 ? "KONDISI AWAL 0%" : st === 100 ? "PROGRES 100% (SELESAI)" : `PROGRES ${pn(st)}%`);
const stageName = st => (isDS(st) ? `Tanggal ${dsLong(st)}` : st === 0 ? "Kondisi Awal 0%" : st === 100 ? "Progres 100% (Selesai)" : `Progres ${pn(st)}%`);
// Tampilan menu Foto: per tanggal (bawaan) atau per persen
let fMode = "date";
try { const fm = localStorage.getItem("kka-fmode"); if (fm === "pct") fMode = "pct"; } catch (e) {}
let view = 0;          // tahap yang sedang dibuka di layar Foto
let screen = "foto";   // foto | kegiatan | video | atur
try {
  const v = localStorage.getItem("kka-view");
  if (v === "keg") screen = "kegiatan"; else if (STAGES.includes(+v) || (+v < 0 && Number.isFinite(+v))) view = +v;
  const sc = localStorage.getItem("kka-screen");
  if (["foto", "kegiatan", "video", "atur"].includes(sc)) screen = sc;
} catch (e) {}
const curStage = () => view;
const KEG_PRESET = ["Rapat persiapan / sosialisasi", "Pembongkaran", "Material datang", "Pekerjaan pondasi",
  "Pekerjaan struktur / kolom", "Pekerjaan dinding", "Pekerjaan atap", "Pekerjaan lantai", "Pekerjaan plafon",
  "Pemasangan pintu & jendela", "Instalasi listrik", "Pengecatan", "Pembersihan", "Serah terima"];
const angleOf = (k, st) => (st ? PROG_ALL.find(a => a.k === k) : null) || ALL_ANGLES.find(a => a.k === k);
const hasRoom = p => p.grup !== "Lingkungan";
const ref0Key = (pid, ak) => KEY(pid, ak, 0); // acuan foto 0% untuk sudut progres
function slotsFor(p, st) {
  if (!hasRoom(p)) { // halaman: 4 sisi + foto sudut lama yang terlanjur diambil tetap tampil
    const s = HAL_ANGLES.slice();
    for (const a of [...ANGLES, EXTRA, LEGACY, ...PROG_OLD]) if (!s.some(x => x.k === a.k) && photos.has(KEY(p.id, a.k, st))) s.push({ ...a, l: a.l.replace(/ \((versi )?lama\)$/, "") + " (lama)", extra: true, legacy: true });
    return s;
  }
  if (st) { // progres: 4 wajib + dalam ruangan (tambahan) + foto lama yang terlanjur diambil tetap tampil
    const s = reqAngles(p, st).slice();
    if (hasRoom(p) || photos.has(KEY(p.id, "ruang", st))) s.push(PROG_ROOM);
    for (const a of PROG_OLD) if (photos.has(KEY(p.id, a.k, st))) s.push(a);
    return s;
  }
  const s = ANGLES.slice();
  if (hasRoom(p) || photos.has(KEY(p.id, "ruang", st))) s.push(EXTRA);
  if (photos.has(KEY(p.id, "samping", st))) s.push(LEGACY);
  return s;
}
const SVG = {
  depan: '<svg viewBox="0 0 60 44" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 20 30 6l24 14"/><rect x="10" y="20" width="40" height="20"/><rect x="26" y="27" width="8" height="13"/><rect x="14" y="25" width="7" height="6"/><rect x="39" y="25" width="7" height="6"/></svg>',
  belakang: '<svg viewBox="0 0 60 44" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 20 30 6l24 14"/><rect x="10" y="20" width="40" height="20"/><rect x="16" y="25" width="10" height="6"/><rect x="34" y="25" width="10" height="6"/></svg>',
  serongkanan: '<svg viewBox="0 0 60 44" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 18 22 6h30l-6 12"/><path d="M4 18h28v22H4zM32 18l14-12v22L32 40"/><rect x="10" y="24" width="7" height="6"/><rect x="36" y="20" width="5" height="7"/></svg>',
  serongkiri: '<svg viewBox="0 0 60 44" fill="none" stroke="currentColor" stroke-width="2"><path d="M56 18 38 6H8l6 12"/><path d="M56 18H28v22h28zM28 18 14 6v22l14 12"/><rect x="43" y="24" width="7" height="6"/><rect x="19" y="20" width="5" height="7"/></svg>',
  samping: '<svg viewBox="0 0 60 44" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 16h44l-6-10H14z"/><rect x="12" y="16" width="36" height="24"/><rect x="18" y="22" width="8" height="7"/><rect x="34" y="22" width="8" height="7"/></svg>',
  sampingkiri: '<svg viewBox="0 0 60 44" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 16h40l-6-10H20z"/><rect x="18" y="16" width="32" height="24"/><rect x="23" y="22" width="7" height="7"/><rect x="37" y="22" width="7" height="7"/><path d="M11 28H2m4-4-4 4 4 4"/></svg>',
  sampingkanan: '<svg viewBox="0 0 60 44" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 16h40l-6-10H12z"/><rect x="10" y="16" width="32" height="24"/><rect x="16" y="22" width="7" height="7"/><rect x="30" y="22" width="7" height="7"/><path d="M49 28h9m-4-4 4 4-4 4"/></svg>',
  hkanan: '<svg viewBox="0 0 60 44" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="10" width="36" height="26" rx="2" stroke-dasharray="4 3"/><path d="M12 30l6-8 5 5 6-9 7 12"/><path d="M49 23h9m-4-4 4 4-4 4"/></svg>',
  hkiri: '<svg viewBox="0 0 60 44" fill="none" stroke="currentColor" stroke-width="2"><rect x="18" y="10" width="36" height="26" rx="2" stroke-dasharray="4 3"/><path d="M24 30l6-8 5 5 6-9 7 12"/><path d="M11 23H2m4-4-4 4 4 4"/></svg>',
  ruang: '<svg viewBox="0 0 60 44" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 4l12 10h20L52 4M8 40l12-10h20l12 10"/><rect x="20" y="14" width="20" height="16"/></svg>',
};
const GROUPS = ["Ruang kelas", "Ruang administrasi", "Lingkungan", "Lainnya"];
const DEFAULT_PAKET = [
  ...[1, 2, 3, 4, 5, 6].map(n => ({ id: "kelas" + n, nama: "Kelas " + n, grup: "Ruang kelas" })),
  { id: "ruangguru", nama: "Ruang guru", grup: "Ruang administrasi" },
  { id: "lingkungan", nama: "Penataan lingkungan", grup: "Lingkungan" },
];
const DEFAULT_PROFIL = { nama: "", npsn: "", wil: "" };
const STORE_KEY = "kka-state-v2";

let paket = DEFAULT_PAKET.slice();
let profil = { ...DEFAULT_PROFIL };
/* "paketId|sudut" -> {blob, t, url, lat, lng, acc, hash, warn, synced, path, prevPath}
   hash    : sidik jari gambar untuk mendeteksi foto kembar
   warn    : daftar peringatan pemeriksaan yang tetap disimpan oleh operator
   synced  : sudah terkirim ke Supabase
   path    : lokasi file di bucket Supabase
   prevPath: file lama di Supabase yang perlu dihapus setelah foto diulang */
const photos = new Map();
/* Video: "#vid|<id>" -> {blob, t, dur, title, mime, ext, up, url} (disimpan di IndexedDB yang sama) */
const videos = new Map();
function persistVid(k) {
  const v = videos.get(k); if (!v) return dbPut(k, null);
  dbPut(k, { blob: v.blob, plain: v.plain, nostamp: v.nostamp, upPlain: v.upPlain, gid: v.gid, gidP: v.gidP, gs: v.gs, shot: v.shot, native: v.native, gal: v.gal, remote: v.remote, size: v.size, sizeP: v.sizeP, hasPlain: v.hasPlain, skip: v.skip, mix: v.mix, ord: v.ord, fromGal: v.fromGal, report: v.report, metaDirty: v.metaDirty, fixed: v.fixed, reup: v.reup, t: v.t, dur: v.dur, title: v.title, mime: v.mime, ext: v.ext, up: v.up, room: v.room, st: v.st, kind: "video" });
}
const REC_FIELDS = ["blob", "orig", "t", "lat", "lng", "acc", "hash", "warn", "cap", "up", "sv", "synced", "path", "prevPath", "gid", "gmod", "gs", "gpath", "away", "gal", "raw", "gidP", "galP", "ket", "tm", "tOrig", "room", "ak"];
function persist(k) {
  const ph = photos.get(k); if (!ph) return dbPut(k, null);
  const rec = {}; REC_FIELDS.forEach(f => (rec[f] = ph[f])); dbPut(k, rec);
  if (!ph.gs) cloudSoon();
}
/* Catat file Drive yang harus dibuang ke Sampah Drive setelah foto/video dihapus di HP ini */
function cloudForget(rec) {
  if (!rec) return;
  const ids = [rec.gid, rec.gidP].filter(Boolean); if (!ids.length) return;
  try { const t = JSON.parse(localStorage.getItem("kka-gtomb") || "[]"); localStorage.setItem("kka-gtomb", JSON.stringify([...t, ...ids])); } catch (e) {}
  cloudSoon();
}

/* trash: ruang yang dihapus beserta waktu hapusnya. Fotonya TIDAK dihapus sampai "Hapus permanen". */
let trash = [];
try {
  const s = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
  if (s) { paket = s.paket || paket; profil = { ...profil, ...s.profil }; trash = s.trash || []; }
} catch (e) {}
/* Susun ruang: menurut kelompok (Ruang kelas → Ruang administrasi → Lingkungan → Lainnya),
   lalu menurut nama dengan angka alami (Kelas 1, Kelas 2, …, Kelas 10). */
function sortPaket() {
  const gi = g => { const i = GROUPS.indexOf(g); return i < 0 ? GROUPS.length : i; };
  paket.sort((a, b) => gi(a.grup) - gi(b.grup) || a.nama.localeCompare(b.nama, "id", { numeric: true, sensitivity: "base" }));
}
sortPaket();
function saveState() {
  cloudStateSoon();
  sortPaket();
  try { localStorage.setItem(STORE_KEY, JSON.stringify({ paket, profil, trash })); } catch (e) {}
}

// ---------- IndexedDB untuk foto ----------
let idb = null;
function openDb() {
  return new Promise(res => {
    try {
      const r = indexedDB.open("kka", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("p");
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    } catch (e) { res(null); }
  });
}
function dbPut(k, v) {
  try {
    if (!idb) return;
    const st = idb.transaction("p", "readwrite").objectStore("p");
    v == null ? st.delete(k) : st.put(v, k);
  } catch (e) {}
}
function dbLoad() {
  return new Promise(res => {
    if (!idb) return res();
    try {
      const rq = idb.transaction("p", "readwrite").objectStore("p").openCursor();
      rq.onsuccess = () => {
        const c = rq.result;
        if (!c) return res();
        const v = c.value;
        let key = c.key;
        // Migrasi versi lama: slot "Dalam Ruang" (dalam) → "Dalam Ruangan" (ruang)
        if (typeof key === "string" && key.endsWith("|dalam")) {
          key = key.replace(/\|dalam$/, "|ruang");
          try { c.delete(); } catch (e) {}
          if (v && v.blob) dbPut(key, v);
        }
        if (v && v.blob && typeof key === "string" && key.startsWith("#vid|")) videos.set(key, { ...v });
        else if (v && v.blob) photos.set(key, { ...v, t: v.t || Date.now(), url: URL.createObjectURL(v.blob) });
        c.continue();
      };
      rq.onerror = () => res();
    } catch (e) { res(); }
  });
}

// ---------- Helper ----------
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const two = n => String(n).padStart(2, "0");
const tgl = ms => { const d = new Date(ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
const jam = ms => { const d = new Date(ms); return `${two(d.getHours())}.${two(d.getMinutes())}`; };
const clean = t => String(t).replace(/[\\/:*?"<>|]+/g, "-").trim();
function zoneLabel(d) {
  const o = -d.getTimezoneOffset() / 60;
  return o === 7 ? "WIB" : o === 8 ? "WITA" : o === 9 ? "WIT" : "UTC" + (o >= 0 ? "+" : "") + o;
}
function fmtDate(d) {
  return d.toLocaleDateString("id-ID", { weekday: "long", day: "2-digit", month: "long", year: "numeric" }) +
    " · " + `${two(d.getHours())}:${two(d.getMinutes())}` + " " + zoneLabel(d);
}
let tt;
function toast(m, actLabel, act) {
  const t = $("toast"); t.textContent = m; t.hidden = false;
  if (actLabel) {
    const b = document.createElement("button"); b.type = "button"; b.className = "toastbtn"; b.textContent = actLabel;
    b.onclick = () => { t.hidden = true; act(); }; t.appendChild(b);
  }
  clearTimeout(tt); tt = setTimeout(() => (t.hidden = true), actLabel ? 8000 : 3200);
}

// ---------- Identitas ----------
const fmap = { pNama: "nama", pNpsn: "npsn", pWil: "wil", pKoor: "koor", pAlamat: "alamat" };
for (const [id, k] of Object.entries(fmap)) {
  $(id).value = profil[k] || "";
  $(id).addEventListener("input", e => {
    profil[k] = e.target.value; if (k === "alamat") profil.alamatAuto = false; saveState();
    if (k === "nama" || k === "npsn") renderHeader();
    if (k === "npsn") npsnWarn();
    if (k === "wil" || k === "alamat") renderKoorWarn();
  });
}
// NPSN = kunci data di Drive: beda satu angka saja, foto dari HP lain tidak akan terbaca
function npsnWarn() { const v = String(profil.npsn || "").trim(), bad = v && !/^\d{8}$/.test(v);
  $("pNpsnWarn").hidden = !bad;
  $("pNpsnWarn").textContent = bad ? `NPSN "${v}" tidak 8 angka. Periksa lagi: NPSN harus sama persis di semua HP/komputer, kalau tidak foto dari HP lain tidak akan muncul.` : ""; }
npsnWarn();
$("aGrup").innerHTML = GROUPS.map(g => `<option>${g}</option>`).join("");
$("pGaya").value = profil.gaya || "lengkap";
$("pPeta").value = profil.peta || "satelit";
if (window.KKAGeo) KKAGeo.setSource(profil.peta || "satelit");
$("pPeta").addEventListener("change", e => {
  profil.peta = e.target.value; saveState(); KKAGeo.setSource(profil.peta);
  const g = currentGps(); if (g && navigator.onLine) KKAGeo.prefetch(g.lat, g.lng);
  toast(profil.peta === "satelit" ? "Peta di cap: satelit." : "Peta di cap: jalan (OpenStreetMap).");
});
$("pGaya").addEventListener("change", e => { profil.gaya = e.target.value; saveState(); render(); toast(e.target.value === "lengkap" ? "Cap lengkap: peta, alamat, Lat/Long, waktu." : "Cap ringkas: 3 baris."); });
// Alamat otomatis dari GPS / koordinat sekolah (OpenStreetMap), tetap bisa diubah manual
async function fillAlamat(force) {
  if (profil.lokKunci) return; // lokasi sekolah dikunci: alamat tidak diubah otomatis
  const g = currentGps(); if (!g) { if (force) toast("Lokasi belum ada. Aktifkan GPS atau isi koordinat sekolah."); return; }
  if (!force && profil.alamat) return;
  if (!navigator.onLine) { if (force) toast("Butuh internet untuk mencari alamat."); return; }
  $("pAlamatBtn").disabled = true;
  const a = await KKAGeo.reverse(g.lat, g.lng, force);
  $("pAlamatBtn").disabled = false;
  if (a) { profil.alamat = a; profil.alamatAuto = true; $("pAlamat").value = a; saveState(); renderKoorWarn(); if (force) toast("Alamat diisi dari lokasi."); }
  else if (force) toast("Alamat belum ditemukan. Ketik manual, mis. Desa Sarang Burung, Kec. Danau Panggang.");
  KKAGeo.prefetch(g.lat, g.lng);
}
$("pAlamatBtn").addEventListener("click", () => fillAlamat(true));

// ---------- GPS ----------
let fix = null, watchId = null;
const GPS_OPT = { enableHighAccuracy: true, maximumAge: 0, timeout: 60000 };
const HELP_APPROX =
  "HP hanya memberi lokasi perkiraan. Di Android: Pengaturan → Aplikasi → Chrome → Izin → Lokasi → aktifkan \"Gunakan lokasi akurat\". " +
  "Nyalakan juga Lokasi dan \"Akurasi lokasi Google\" di pengaturan Lokasi HP, lalu ketuk Cari ulang di luar ruangan.";
const HELP_DENIED =
  "Izin lokasi ditolak. Android: ketuk ikon gembok di samping alamat situs → Izin → Lokasi → Izinkan. " +
  "iPhone: Pengaturan → Privasi & Keamanan → Layanan Lokasi → Situs Web Safari → Saat Digunakan + Lokasi Akurat; " +
  "lalu Pengaturan → Safari → Lokasi → Izinkan. Setelah itu ketuk Aktifkan GPS.";

function onFix(p) {
  const nf = { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy), t: Date.now() };
  // Simpan yang lebih akurat; lokasi lama yang akurat tetap dipakai sampai 5 menit
  if (!fix || nf.acc <= fix.acc || Date.now() - fix.t > 300000) fix = nf;
  else fix.t = Date.now();
  renderGps();
}
function onGpsErr(err) {
  if (err.code === 1) {
    setGps("err", "Izin lokasi ditolak."); showHelp(HELP_DENIED);
    try { localStorage.removeItem("kka-gps"); } catch (e) {} // jangan meminta terus bila ditolak
    if (watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; }
    $("gpsBtn").hidden = false;
  }
  else if (!fix) setGps("err", "GPS belum dapat sinyal. Coba di luar ruangan.");
  $("gpsRetry").hidden = false;
}
function renderGps() {
  renderKoorWarn();
  if (screen === "kegiatan" && $("kegLocHint")) try { renderKegLoc(); } catch (e) {}
  if (!fix) return;
  $("gpsBtn").hidden = true; $("gpsRetry").hidden = false;
  $("useHereBtn").hidden = !(fix.acc <= 30) || !!profil.lokKunci;
  const far = farFromSchool(fix);
  if (far > KKA.LIMIT.schoolFar && koorSuspect()) {
    setGps("err", `Lokasi HP terbaca ${(far / 1000).toFixed(0)} km dari koordinat sekolah — koordinat sekolah kemungkinan salah tanda minus`);
    showHelp(""); return;
  }
  if (far > KKA.LIMIT.schoolFar) {
    setGps("err", `Lokasi HP terbaca ${(far / 1000).toFixed(far >= 10000 ? 0 : 1)} km dari sekolah (±${fix.acc} m) — tidak dipakai, foto memakai koordinat sekolah`);
    showHelp(fix.acc <= KKA.LIMIT.gpsAcc
      ? "Bila Anda memang di sekolah dan GPS ini benar, berarti koordinat sekolah yang keliru: ketuk \"Jadikan koordinat sekolah\"."
      : HELP_APPROX);
    return;
  }
  if (!schoolKoor() && fix.acc >= KKA.LIMIT.approx) {
    setGps("err", `Lokasi perkiraan ±${fix.acc} m — tidak dicetak. Isi koordinat sekolah atau aktifkan lokasi akurat.`);
    showHelp(HELP_APPROX); return;
  }
  if (fix.acc <= KKA.LIMIT.gpsAcc) {
    setGps("on", `GPS ${fix.lat.toFixed(6)}, ${fix.lng.toFixed(6)} (±${fix.acc} m)`); showHelp("");
    if (window.KKAGeo && navigator.onLine && !renderGps.pre) { renderGps.pre = 1; KKAGeo.prefetch(fix.lat, fix.lng); fillAlamat(false); }
  } else {
    setGps("err", `Akurasi rendah ±${fix.acc} m${schoolKoor() ? " · foto memakai koordinat sekolah" : ""}`);
    showHelp(fix.acc >= 500 ? HELP_APPROX : "Tunggu sebentar di area terbuka, jauh dari atap seng, sampai angkanya di bawah ±50 m.");
  }
}
function showHelp(t) { $("gpsHelp").textContent = t; $("gpsHelp").hidden = !t; }
function startGps() {
  if (!("geolocation" in navigator)) { setGps("err", "HP ini tidak mendukung GPS di browser"); return; }
  if (!window.isSecureContext) { setGps("err", "GPS butuh alamat https://"); return; }
  try { localStorage.setItem("kka-gps", "1"); } catch (e) {} // ingat: GPS menyala otomatis saat aplikasi dibuka lagi
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  setGps("", "Mencari sinyal GPS… (bisa 1–2 menit, sebaiknya di luar ruangan)");
  watchId = navigator.geolocation.watchPosition(onFix, onGpsErr, GPS_OPT);
}
// Minta posisi segar (dipanggil saat kamera dibuka; HP mencari GPS selama operator memotret)
function refreshGps() {
  if (!("geolocation" in navigator)) return;
  if (watchId == null) return startGps(); // kamera dibuka sebelum GPS aktif → nyalakan sekarang
  navigator.geolocation.getCurrentPosition(onFix, () => {}, GPS_OPT);
}
function setGps(cls, text) {
  $("gpsDot").className = "dot " + cls; $("gpsText").textContent = text;
  // Ringkasan di bilah atas
  $("gpsPillDot").className = "dot " + cls;
  $("gpsPillTxt").textContent = fix ? `±${fix.acc} m` : cls === "err" ? "GPS !" : "GPS";
}
$("gpsBtn").addEventListener("click", startGps);
$("gpsRetry").addEventListener("click", () => { fix = null; startGps(); });

/* Koordinat sekolah cadangan: terima "-2.486486, 115.135429", tautan Google Maps "@-2.48,115.13", dll. */
function schoolKoor() {
  const nums = ((profil.koor || "").match(/-?\d+\.\d+/g) || []).map(Number);
  if (nums.length < 2) return null;
  const [lat, lng] = nums;
  if (lat < -11.5 || lat > 6.5 || lng < 94 || lng > 141.5) return null; // di luar Indonesia
  return { lat, lng };
}
/* Deteksi koordinat sekolah yang kehilangan tanda minus (mis. 2.4773 padahal -2.4773).
   Sekolah di selatan khatulistiwa (Kalsel, Jawa, Bali, NTB/NTT, dst.) lintangnya harus negatif. */
const SOUTH_RE = /kalimantan selatan|kalsel|hulu sungai|banjar|tapin|tabalong|balangan|barito|kotabaru|tanah laut|tanah bumbu|kalimantan tengah|kalteng|jawa|jakarta|banten|yogyakarta|diy|bali|nusa tenggara|ntb|ntt|lampung|sumatera selatan|sumsel|bengkulu|jambi|bangka|belitung|sulawesi selatan|sulsel|sulawesi tenggara|sultra|sulawesi barat|sulbar|maluku|papua selatan/i;
const FOREIGN_RE = /malaysia|sarawak|sabah|brunei|singapore|singapura|philippines|filipina/i;
function koorSuspect() {
  const sk = schoolKoor(); if (!sk || sk.lat <= 0 || profil.lokKunci) return null;
  const flip = { lat: -sk.lat, lng: sk.lng };
  const near = fix && KKA.distanceM(fix, sk) > 50000 && KKA.distanceM(fix, flip) < 30000;
  const why = near ? "Lokasi HP Anda justru dekat dengan titik bertanda minus."
    : SOUTH_RE.test(profil.wil || "") ? "Wilayah sekolah berada di selatan khatulistiwa, jadi lintangnya harus diawali minus (-)."
    : FOREIGN_RE.test(profil.alamat || "") ? "Titik ini jatuh di luar Indonesia (lihat alamat)." : "";
  return why ? { flip, why } : null;
}
/* Kunci lokasi sekolah: koordinat & alamat tidak bisa diubah (tidak tertimpa GPS/"Isi dari GPS")
   sampai operator membuka kuncinya. */
function renderLock() {
  const on = !!profil.lokKunci, sk = schoolKoor();
  $("pKoor").readOnly = on; $("pAlamat").readOnly = on;
  $("pAlamatBtn").hidden = on; $("gpsCard").classList.toggle("locked", on);
  $("lockBtn").textContent = on ? "🔓 Buka kunci" : "🔒 Kunci lokasi sekolah";
  $("lockBtn").disabled = !on && !sk;
  $("lockInfo").textContent = on
    ? "Terkunci. Koordinat & alamat sekolah tidak akan berubah. Bila GPS HP lemah atau jauh dari sekolah, foto memakai lokasi ini."
    : sk ? "Kunci agar koordinat & alamat tidak tertimpa atau terhapus tanpa sengaja." : "Isi koordinat sekolah dulu sebelum mengunci.";
  if (on) $("useHereBtn").hidden = true;
}
$("lockBtn").addEventListener("click", () => {
  if (!profil.lokKunci) {
    if (!schoolKoor()) { toast("Isi koordinat sekolah dulu."); return; }
    profil.lokKunci = true; saveState(); toast("Lokasi sekolah dikunci.");
  } else if ($("lockBtn").dataset.ask !== "1") {
    $("lockBtn").dataset.ask = "1"; $("lockBtn").textContent = "Ketuk lagi untuk membuka kunci";
    setTimeout(() => { $("lockBtn").dataset.ask = ""; renderLock(); }, 4000); return;
  } else {
    $("lockBtn").dataset.ask = ""; profil.lokKunci = false; saveState(); toast("Kunci dibuka. Koordinat & alamat bisa diubah.");
  }
  renderLock(); renderGps();
});
function renderKoorWarn() {
  renderLock();
  const s = koorSuspect(), sk = schoolKoor();
  const foreign = FOREIGN_RE.test(profil.alamat || "") && !profil.lokKunci;
  $("koorWarn").hidden = !s && !foreign;
  if (s) {
    $("koorWarnTxt").textContent = `Koordinat sekolah ${sk.lat}, ${sk.lng} berada di utara khatulistiwa (dekat Sarawak, Malaysia). ${s.why}`;
    $("koorFlip").hidden = false; $("koorFlip").textContent = `Perbaiki jadi ${s.flip.lat}, ${s.flip.lng}`;
  } else if (foreign) {
    $("koorWarnTxt").textContent = "Alamat lokasi terisi alamat luar negeri. Kosongkan lalu ketuk \"Isi dari GPS\" atau ketik alamat sekolah.";
    $("koorFlip").hidden = false; $("koorFlip").textContent = "Isi ulang alamat";
  }
}
$("koorFlip").addEventListener("click", () => {
  const s = koorSuspect();
  if (s) {
    profil.koor = `${s.flip.lat}, ${s.flip.lng}`; $("pKoor").value = profil.koor;
    toast(`Koordinat sekolah diperbaiki: ${profil.koor}`);
    if (window.KKAGeo && navigator.onLine) KKAGeo.prefetch(s.flip.lat, s.flip.lng);
  }
  refreshAlamatAfterKoor(true); saveState(); renderGps(); render();
});
// Setelah koordinat sekolah berubah, alamat otomatis (atau alamat luar negeri) ikut diperbarui
function refreshAlamatAfterKoor(force) {
  if (profil.lokKunci) return;
  if (force || profil.alamatAuto || FOREIGN_RE.test(profil.alamat || "")) {
    profil.alamat = ""; $("pAlamat").value = ""; saveState(); fillAlamat(true);
  }
}
$("useHereBtn").addEventListener("click", () => {
  if (!fix || fix.acc > 30) { toast("GPS belum cukup akurat (perlu ±30 m atau lebih baik)."); return; }
  profil.koor = `${fix.lat.toFixed(6)}, ${fix.lng.toFixed(6)}`; $("pKoor").value = profil.koor; saveState();
  toast(`Koordinat sekolah diisi dari GPS: ${profil.koor}`); refreshAlamatAfterKoor(false); renderGps(); render();
  if (window.KKAGeo && navigator.onLine) KKAGeo.prefetch(fix.lat, fix.lng);
});
$("pKoor").addEventListener("change", () => {
  const k = schoolKoor();
  if (profil.koor && !k) toast("Format koordinat belum dikenali. Contoh: -2.486486, 115.135429");
  else if (k) {
    toast(`Koordinat sekolah tersimpan: ${k.lat.toFixed(6)}, ${k.lng.toFixed(6)}`); if (window.KKAGeo && navigator.onLine) KKAGeo.prefetch(k.lat, k.lng);
    if (!koorSuspect()) refreshAlamatAfterKoor(false);
  }
  renderGps(); render();
});
/* Nyalakan GPS otomatis saat aplikasi dibuka bila:
   - operator pernah menekan "Aktifkan GPS" (diingat di HP ini), atau
   - browser melaporkan izin lokasi sudah diberikan.
   iPhone/Safari sering tidak melaporkan izin, jadi yang pertama yang paling berpengaruh. */
(function autoGps() {
  let remembered = false;
  try { remembered = localStorage.getItem("kka-gps") === "1"; } catch (e) {}
  if (remembered) { startGps(); return; }
  if (navigator.permissions && navigator.permissions.query) {
    navigator.permissions.query({ name: "geolocation" }).then(s => { if (s.state === "granted") startGps(); }).catch(() => {});
  }
})();

// ---------- Pengaturan tahap ----------
const stageCount = st => [...photos.keys()].filter(k => { const q = parseKey(k); return !q.keg && q.st === st; }).length;
function renderStageEd() {
  $("stgChips").innerHTML = STAGES.map(st => st === 0
    ? `<span class="stg fixed">0% <small>tetap</small></span>`
    : `<span class="stg">${pn(st)}%<button type="button" data-stdel="${st}" aria-label="Hapus tahap ${pn(st)}%">×</button></span>`).join("");
}
$("stgChips").addEventListener("click", e => {
  const b = e.target.closest("[data-stdel]"); if (!b) return;
  const st = +b.dataset.stdel, n = stageCount(st);
  if (n) { toast(`Tahap ${pn(st)}% masih berisi ${n} foto. Hapus atau unduh fotonya dulu.`); return; }
  if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = "hapus?"; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = "×"; } }, 3000); return; }
  STAGES = STAGES.filter(x => x !== st); saveStages();
  if (view === st) view = 0;
  renderStageEd(); render(); toast(`Tahap ${pn(st)}% dihapus.`);
});
/* ---------- Ubah angka persen sebuah tahap (mis. 4% → 5%) ----------
   Foto & video tahap itu ikut pindah: kunci baru, cap dicetak ulang dengan persen baru, folder Drive ikut pindah. */
$("stgEditBtn").addEventListener("click", () => {
  $("stgEditFrom").textContent = isDS(view) ? dsLong(view) : view + "%"; $("stgEditIn").value = isDS(view) ? "" : view;
  delete $("stgEditOk").dataset.armed; $("stgEditBox").hidden = false; $("stgEditIn").focus(); $("stgEditIn").select();
});
$("stgEditX").addEventListener("click", () => { $("stgEditBox").hidden = true; });
$("stgEditDel").addEventListener("click", e => {
  const st = view, n = stageCount(st), b = e.currentTarget;
  if (n) return toast(`Tahap ${pn(st)}% berisi ${n} foto. Ganti angkanya saja, atau hapus fotonya dulu.`);
  if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = "Ketuk lagi untuk menghapus"; setTimeout(() => { delete b.dataset.armed; b.textContent = "Hapus tahap ini"; }, 3000); return; }
  delete b.dataset.armed;
  STAGES = STAGES.filter(x => x !== st); saveStages(); saveState(); view = 0;
  try { localStorage.setItem("kka-view", "0"); } catch (er) {}
  $("stgEditBox").hidden = true; renderStageEd(); render(); toast(`Tahap ${pn(st)}% dihapus.`);
});
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target && e.target.id === "stgEditIn") $("stgEditOk").click(); });
$("stgEditOk").addEventListener("click", async e => {
  const from = view, to = parsePct($("stgEditIn").value);
  if (!Number.isFinite(to) || to <= 0 || to > 100) return toast("Isi angka persen lebih dari 0 sampai 100, boleh pakai koma (mis. 3,25).");
  if (to === from) { $("stgEditBox").hidden = true; return; }
  const fromDay = isDS(from);
  // ke tahap yang sudah ada: boleh (digabung); foto di sudut yang sama di tahap itu diganti — minta ketuk dua kali
  if (STAGES.includes(to) && !e.currentTarget.dataset.armed) {
    const clash = [...photos.keys()].filter(k => !k.startsWith("#") && parseKey(k).st === from).filter(k => { const q = parseKey(k); return photos.has(KEY(q.pid, q.ak, to)); }).length;
    if (clash) { e.currentTarget.dataset.armed = 1; e.currentTarget.textContent = `Ganti ${clash} foto di ${pn(to)}%? Ketuk lagi`; return; }
  }
  if (restamping) return toast("Tunggu proses cetak ulang yang sedang berjalan.");
  const b = e.currentTarget; b.disabled = true; delete b.dataset.armed;
  await migrateStage(from, to, (i, n) => { b.textContent = `Memindahkan ${i}/${n}…`; });
  b.disabled = false; b.textContent = "Simpan"; $("stgEditBox").hidden = true;
});
/* Pindahkan semua foto & video satu tahap ke tahap lain (ganti angka persen, atau tanggal → persen).
   Cap foto dicetak ulang, folder Drive ikut pindah, tanggal yang dipersenkan dicatat (profil.dayPct). */
async function migrateStage(from, to, prog) {
  const fromDay = isDS(from);
  restamping = true;
  const keys = [...photos.keys()].filter(k => !k.startsWith("#") && parseKey(k).st === from);
  let i = 0;
  for (const k of keys) {
    i++; if (prog) prog(i, keys.length);
    const q = parseKey(k); await movePhotoKey(k, KEY(q.pid, q.ak, to));
  }
  return finishMigrate(from, to, keys.length, fromDay);
}
// Pindahkan satu foto ke kunci tahap lain + cetak ulang cap (dipakai migrateStage & kembalikan ke tanggal)
async function movePhotoKey(k, nk) {
  {
    const ph = photos.get(k);
    const c = stampCtx(nk), sk = schoolKoor();
    const gps = ph.lat != null ? { lat: ph.lat, lng: ph.lng, acc: ph.acc ?? null, src: ph.acc == null ? "sekolah" : "gps" } : sk ? { ...sk, acc: null, src: "sekolah" } : null;
    let rec = { ...ph, gs: false, gal: undefined };
    if (!ph.raw) try {
      const img = await createImageBitmap(ph.orig || ph.blob);
      const res = await stamp(img, ph.t, gps, c.p, c.a, { ...c.opts, cover: !ph.orig });
      URL.revokeObjectURL(ph.url);
      rec = { ...rec, blob: res.blob, sv: res.sv, url: URL.createObjectURL(res.blob) };
    } catch (er) {}
    const old = photos.get(nk); if (old) { if (old.gid) cloudForget(old); URL.revokeObjectURL(old.url); }
    photos.delete(k); dbPut(k, null); photos.set(nk, rec); persist(nk);
  }
}
function finishMigrate(from, to, nPhotos, fromDay) {
  const keys = { length: nPhotos };
  let nv = 0;
  for (const [k, v] of videos) if (v.st === from) {
    v.st = to; nv++; if (v.title) v.title = v.title.replace(stageName(from), stageName(to)); if (v.gid) v.metaDirty = true; persistVid(k);
  }
  STAGES = [...new Set([...STAGES.filter(x => x !== from), to])].sort((a, c) => a - c); saveStages();
  if (fromDay) profil.dayPct = { ...dayPct(), [dsIso(from)]: to };
  else if (profil.dayPct) for (const [d, p] of Object.entries(profil.dayPct)) if (p === from) profil.dayPct[d] = to;
  saveState();
  if (view === from) { view = to; try { localStorage.setItem("kka-view", String(to)); } catch (er) {} }
  if (rvStage === from) { rvStage = to; try { localStorage.setItem("kka-rvstage", to); } catch (er) {} }
  restamping = false;
  renderStageEd(); render(); cloudSoon(1500);
  const what = [keys.length && `${keys.length} foto`, nv && `${nv} video`].filter(Boolean).join(" & ");
  toast(fromDay ? `Tanggal ${dsLong(from)} dijadikan ${stageName(to)}${what ? ` (${what} ikut pindah, cap diperbarui)` : ""}.`
    : `Tahap ${pn(from)}% diganti menjadi ${pn(to)}%${what ? ` (${what} ikut pindah)` : ""}.`);
  return keys.length + nv;
}
/* Batalkan persen: foto & video tahap ini kembali ke tab tanggal masing-masing (menurut tanggal foto diambil). */
async function unassignStage(st, prog) {
  restamping = true;
  const keys = [...photos.keys()].filter(k => !k.startsWith("#") && parseKey(k).st === st);
  const firstT = keys.length ? Math.min(...keys.map(k => photos.get(k).t || Date.now())) : 0;
  let i = 0, skip = 0;
  for (const k of keys) {
    i++; if (prog) prog(i, keys.length);
    const q = parseKey(k), ph = photos.get(k), nk = KEY(q.pid, q.ak, dsOf(ph.t || Date.now()));
    if (photos.has(nk)) { skip++; continue; } // tanggal itu sudah punya foto di sudut yang sama: biarkan
    await movePhotoKey(k, nk);
  }
  let nv = 0;
  for (const [k, v] of videos) if (v.st === st) {
    const ds = dsOf(v.t || Date.now()); if (v.title) v.title = v.title.replace(stageName(st), stageName(ds));
    v.st = ds; nv++; if (v.gid) v.metaDirty = true; persistVid(k);
  }
  if (profil.dayPct) for (const [d, p] of Object.entries(profil.dayPct)) if (p === st) delete profil.dayPct[d];
  const left = [...photos.keys()].some(k => !k.startsWith("#") && parseKey(k).st === st);
  if (!left && st !== 0 && !DEFAULT_STAGES.includes(st)) { STAGES = STAGES.filter(x => x !== st); saveStages(); }
  saveState();
  view = firstT ? dsOf(firstT) : dsOf(Date.now());
  if (rvStage === st) { rvStage = null; try { localStorage.removeItem("kka-rvstage"); } catch (er) {} }
  restamping = false;
  renderStageEd(); render(); cloudSoon(1500);
  toast(`${stageName(st)} dibatalkan: ${keys.length - skip} foto${nv ? ` & ${nv} video` : ""} kembali ke tab tanggalnya.${skip ? ` ${skip} foto tetap di ${pn(st)}% (tanggalnya sudah punya foto di sudut yang sama).` : ""}`);
}
$("stgEditUndo").addEventListener("click", async e => {
  const st = view, b = e.currentTarget;
  if (isDS(st) || st === 0) return;
  if (restamping) return toast("Tunggu proses yang sedang berjalan.");
  if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = "Yakin? Ketuk lagi"; setTimeout(() => { delete b.dataset.armed; b.textContent = "↩ Kembalikan ke tanggal"; }, 5000); return; }
  b.disabled = true; delete b.dataset.armed;
  await unassignStage(st, (i, n) => { b.textContent = `Memindahkan ${i}/${n}…`; });
  b.disabled = false; b.textContent = "↩ Kembalikan ke tanggal"; $("stgEditBox").hidden = true;
});

function addStageFromTab() {
  const n = parsePct($("tabAddIn").value);
  if (!Number.isFinite(n) || n <= 0 || n > 100) { toast("Isi angka persen lebih dari 0 sampai 100, boleh pakai koma (mis. 3,25)."); $("tabAddIn").focus(); return; }
  if (!STAGES.includes(n)) { STAGES = [...STAGES, n].sort((a, b) => a - b); saveStages(); saveState(); }
  view = n; try { localStorage.setItem("kka-view", String(view)); } catch (e) {}
  renderStageEd(); render(); toast(`Tahap ${pn(n)}% dibuka. Foto wajib: depan, serong kanan, serong kiri, belakang.`);
}
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target && e.target.id === "tabAddIn") addStageFromTab(); });
$("stgAdd").addEventListener("click", () => {
  const n = parsePct($("stgNew").value);
  if (!Number.isFinite(n) || n <= 0 || n > 100) { toast("Isi angka persen lebih dari 0 sampai 100, boleh pakai koma (mis. 3,25)."); $("stgNew").focus(); return; }
  if (STAGES.includes(n)) { toast(`Tahap ${pn(n)}% sudah ada.`); return; }
  STAGES = [...STAGES, n].sort((a, b) => a - b); saveStages();
  $("stgNew").value = ""; renderStageEd(); render(); toast(`Tahap ${pn(n)}% ditambahkan.`);
});
$("stgReset").addEventListener("click", () => {
  const keep = STAGES.filter(st => stageCount(st) > 0);
  STAGES = [...new Set([...DEFAULT_STAGES, ...keep])].sort((a, b) => a - b); saveStages();
  renderStageEd(); render(); toast("Tahap dikembalikan ke 0, 25, 50, 75, 100%.");
});

// ---------- Tampilan daftar ----------
const inPaket = k => { const q = parseKey(k); return !q.keg && paket.some(p => p.id === q.pid); };
const kegKeys = () => [...photos.keys()].filter(k => k.startsWith("#keg|")).sort((x, y) => photos.get(y).t - photos.get(x).t);
function stageKeys(st) { return [...photos.keys()].filter(k => { const q = parseKey(k); return !q.keg && q.st === st && inPaket(k); }); }

// Tanggal yang punya foto harian (belum dipersenkan), urut lama → baru, selalu termasuk hari ini
function dateStages() {
  const set = new Set([dsOf(Date.now())]);
  for (const k of photos.keys()) { if (k.startsWith("#")) continue; const q = parseKey(k); if (isDS(q.st) && inPaket(k)) set.add(q.st); }
  return [...set].sort((a, b) => b - a); // -20261114 > -20261202 → lama dulu
}
const dayPct = () => (profil.dayPct && typeof profil.dayPct === "object" ? profil.dayPct : {});
// Foto ruangan yang diambil pada tanggal itu tapi tersimpan langsung di tahap persen (mis. dari HP versi lama)
const sameDayPct = ds => [...photos.keys()].filter(k => { if (k.startsWith("#")) return false; const q = parseKey(k), ph = photos.get(k);
  return !isDS(q.st) && inPaket(k) && ph && ph.t && dsOf(ph.t) === ds; });
function renderTabs() {
  const cnt = st => paket.reduce((s, p) => s + reqCount(p, st), 0);
  const totalOf = st => paket.reduce((s, p) => s + reqAngles(p, st).length, 0);
  const modeBtn = `<button type="button" class="tab tabmode" id="tabMode" aria-label="Ganti tampilan">${fMode === "date" ? "<b>%</b><small>persen</small>" : "<b>📅</b><small>tanggal</small>"}</button>`;
  if (fMode === "date") {
    if (!isDS(view) && !Object.values(dayPct()).includes(view)) view = dsOf(Date.now());
    // tanggal yang sudah dijadikan persen tetap tampil sebagai tab "14 Nov = 32%"
    const done = Object.entries(dayPct()).map(([iso, pct]) => ({ ds: -Number(iso.replace(/-/g, "")), pct })).filter(x => STAGES.includes(x.pct));
    // tahap persen lama yang berisi foto juga tampil, di tanggal foto pertamanya (mis. "21 Nov = 3,5%")
    for (const st of STAGES) { if (done.some(x => x.pct === st)) continue; const ks = stageKeys(st); if (!ks.length) continue;
      done.push({ ds: dsOf(Math.min(...ks.map(k => photos.get(k).t || Date.now()))), pct: st }); }
    const items = [...dateStages().map(ds => ({ ds })), ...done].sort((a, b) => b.ds - a.ds || (a.pct ?? -1) - (b.pct ?? -1));
    const today = dsOf(Date.now());
    $("tabs").classList.add("scroll"); $("tabs").style.gridTemplateColumns = "";
    $("tabs").innerHTML = modeBtn + items.map(x => {
      if (x.pct != null) return `<button type="button" role="tab" data-view="${x.pct}" class="tab${view === x.pct ? " on" : ""}"><b>${dsShort(x.ds)}</b><small>= ${pn(x.pct)}%</small></button>`;
      const n = stageKeys(x.ds).length, m = sameDayPct(x.ds).length;
      const w = weekNo(dsDate(x.ds).getTime());
      return `<button type="button" role="tab" data-view="${x.ds}" class="tab${view === x.ds ? " on" : ""}"><b>${x.ds === today ? "Hari ini" : dsShort(x.ds)}</b><small>${w ? `M${w} · ` : ""}${n} foto${m ? ` +${m}` : ""}</small></button>`;
    }).join("");
    setTimeout(() => { const on = $("tabs").querySelector(".tab.on"); if (on) on.scrollIntoView({ inline: "center", block: "nearest" }); }, 0);
    return;
  }
  if (isDS(view)) view = 0;
  $("tabs").classList.toggle("scroll", STAGES.length > 4);
  $("tabs").style.gridTemplateColumns = STAGES.length > 4 ? "" : `repeat(${STAGES.length + 2},minmax(0,1fr))`;
  $("tabs").innerHTML = modeBtn + STAGES.map(st => {
    const n = cnt(st), total = totalOf(st);
    return `<button type="button" role="tab" data-view="${st}" aria-selected="${view === st}" class="tab${view === st ? " on" : ""}${n === total && total ? " full" : ""}">
      <b>${pn(st)}%</b><small>${n}/${total}</small></button>`;
  }).join("") + `<button type="button" class="tab tabadd" id="tabAdd" aria-label="Tambah tahap persen"><b>+</b><small>persen</small></button>`;
}
$("tabs").addEventListener("click", e => {
  if (e.target.closest("#tabMode")) {
    fMode = fMode === "date" ? "pct" : "date"; try { localStorage.setItem("kka-fmode", fMode); } catch (er) {}
    view = fMode === "date" ? dsOf(Date.now()) : 0; render();
    toast(fMode === "date" ? "Tampilan per tanggal. Foto hari ini masuk tab Hari ini; nanti bisa dijadikan persen." : "Tampilan per persen.");
    return;
  }
  if (e.target.closest("#tabAdd")) { // ketik persen sendiri, mis. 37
    const t = $("tabAdd");
    t.outerHTML = `<span class="tab tabadd on" id="tabAddBox"><input type="text" inputmode="decimal" id="tabAddIn" placeholder="mis. 3,25" aria-label="Persen tahap baru"><button type="button" id="tabAddOk">OK</button></span>`;
    $("tabAddIn").focus(); return;
  }
  if (e.target.closest("#tabAddOk")) return addStageFromTab();
  const b = e.target.closest("[data-view]"); if (!b) return;
  view = +b.dataset.view;
  try { localStorage.setItem("kka-view", String(view)); } catch (e) {}
  render(); window.scrollTo({ top: 0, behavior: "smooth" });
});

// ---------- Navigasi layar (menu bawah) ----------
function goScreen(s, focusId) {
  screen = s;
  try { localStorage.setItem("kka-screen", s); } catch (e) {}
  render();
  if (focusId) setTimeout(() => { const el = $(focusId); el.scrollIntoView({ block: "center", behavior: "smooth" }); el.focus && el.focus(); }, 60);
  else window.scrollTo({ top: 0 });
}
$("bottomNav").addEventListener("click", e => { const b = e.target.closest("[data-screen]"); if (b) goScreen(b.dataset.screen); });
$("gpsPill").addEventListener("click", () => goScreen("atur", "gpsCard"));
$("abSchool").addEventListener("click", () => goScreen("atur", "pNama"));
function renderHeader() {
  $("abSchool").textContent = profil.nama ? `${profil.nama}${profil.npsn ? " · " + profil.npsn : ""}` : "Isi identitas sekolah di Pengaturan";
  document.querySelectorAll("#bottomNav [data-screen]").forEach(b => b.setAttribute("aria-current", b.dataset.screen === screen ? "page" : "false"));
  const nk = kegKeys().length, nv = videos.size;
  $("bnKeg").hidden = !nk; $("bnKeg").textContent = nk;
  $("bnVid").hidden = !nv; $("bnVid").textContent = nv;
}

function render() {
  const sc = screen;
  $("scrFoto").hidden = sc !== "foto"; $("scrKeg").hidden = sc !== "kegiatan";
  $("scrVid").hidden = sc !== "video"; $("scrSet").hidden = sc !== "atur"; $("scrUp").hidden = sc !== "unggah"; $("scrRk").hidden = sc !== "rekap";
  $("tabs").hidden = sc !== "foto";
  $("sumCard").hidden = !(sc === "foto" || sc === "kegiatan");
  document.body.dataset.screen = sc;
  if (sc === "foto") { renderTabs(); $("eyebrowStage").textContent = stageName(view); renderPaket(view); }
  $("stgEditBtn").hidden = sc !== "foto" || !view; if (sc !== "foto" || !view) $("stgEditBox").hidden = true;
  if (sc === "foto") { $("stgEditBtn").textContent = isDS(view) ? "🏷️ Jadikan persen" : "✏️ Ubah %"; $("stgEditDel").hidden = isDS(view); $("stgEditUndo").hidden = isDS(view) || view === 0; }
  if (sc === "kegiatan") { $("eyebrowStage").textContent = "Dokumentasi kegiatan"; renderKeg(); }
  if (sc === "video") renderVid();
  if (sc === "unggah") renderUp();
  if (sc === "rekap") renderRk();
  renderTrash(); renderHeader();
  renderCloud(); renderFix(); renderOldStamp(); renderWrongLoc(); renderKoorWarn();
  $("fixBox").hidden = $("fixBox").hidden || sc === "atur";
}

function renderPaket(st) {
  const list = $("list"); list.innerHTML = "";
  let last = null;
  for (const p of paket) {
    if (p.grup !== last) {
      const h = document.createElement("p"); h.className = "group-title"; h.textContent = p.grup;
      list.appendChild(h); last = p.grup;
    }
    const need = reqAngles(p, st).length, n = reqCount(p, st);
    const slots = slotsFor(p, st);
    const pk = slots.map(a => KEY(p.id, a.k, st)).filter(k => photos.has(k));
    const allUp = pk.length && pk.every(k => photos.get(k).up);
    const el = document.createElement("article");
    el.className = "paket" + (n === need ? " done" : "");
    el.innerHTML = `<div class="ph"><h3>${esc(p.nama)}</h3><span class="chip">${n}/${need} wajib</span>
      <span class="ph-acts advbox">${pk.length ? `<button class="mini-btn share adv" data-share="${esc(p.id)}" type="button">${allUp ? "✓ Drive" : "Unggah ke Drive"}</button>` : ""}
      <button class="iconbtn adv" data-del="${esc(p.id)}" type="button" aria-label="Hapus ruang ${esc(p.nama)} dari daftar">Hapus ruang</button><button class="iconbtn morebtn" type="button" aria-label="Pilihan lain">⋯</button></span></div>
      <div class="slots">${slots.map(a => {
        const k = KEY(p.id, a.k, st), ph = photos.get(k);
        const ref = !ph && st ? photos.get(ref0Key(p.id, a.k)) : null; // foto 0% sebagai acuan
        return `<div class="slot${a.extra ? " extra" : ""}${a.legacy ? " legacy" : ""}">
          <button class="shot${ph ? " has" : ""}${ref ? " ref" : ""}" type="button" data-shoot="${esc(k)}" aria-label="${ph ? "Lihat" : "Ambil"} foto ${a.l} ${esc(p.nama)}">
            ${ph ? `<img src="${ph.url}" alt="">` : ref ? `<img src="${ref.url}" alt=""><span class="reflbl">acuan 0%</span>` : SVG[a.k]}
            <span class="cam">${ph ? "Lihat" : "Ambil foto"}</span>
            ${ph && ph.bad ? `<span class="badph">Foto rusak — pilih ulang lewat Galeri</span>` : ph && cloudOn() ? `<span class="sync${ph.gs ? " ok" : ""}">${ph.gs ? "☁ Drive" : "Antre"}</span>` : ""}
            ${ph && ph.gal ? `<span class="galmark" title="Sudah disimpan ke galeri">📥 Galeri</span>` : ""}
            ${ph && ph.orig && !ph.raw ? `<span class="v2mark" title="Tersimpan dengan stamp dan tanpa stamp">2 versi</span>` : ""}
            ${ph && ph.warn && ph.warn.length ? `<span class="warnb" title="${esc(ph.warn.join(" "))}">${ph.warn.length} catatan</span>` : ""}</button>
          <div class="slab"><span>${a.l}</span><span class="slab-acts">${ph
            ? `<button type="button" data-retake="${esc(k)}">Ulangi</button>`
            : `<button type="button" class="gbtn" data-guide="${esc(k)}">Panduan</button>`}<button type="button" class="gbtn" data-gal="${esc(k)}" aria-label="Pilih dari galeri: ${a.l} ${esc(p.nama)}">Galeri</button></span></div>
        </div>`;
      }).join("")}</div>`;
    list.appendChild(el);
  }
  const total = paket.reduce((s, p) => s + reqAngles(p, st).length, 0);
  const cnt = paket.reduce((s, p) => s + reqCount(p, st), 0);
  const anyPhoto = stageKeys(st).length > 0;
  $("tCount").textContent = cnt; $("tOf").hidden = false; $("tTotal").textContent = total; $("tUnit").textContent = isDS(st) ? `foto · ${dsLong(st)}` : `foto wajib ${pn(st)}%`;
  $("tBar").style.width = total ? (cnt / total) * 100 + "%" : "0";
  $("zipBtn").disabled = !anyPhoto; $("zipPlainBtn").disabled = !anyPhoto; $("shareAllBtn").disabled = !anyPhoto; $("galAllBtn").disabled = !anyPhoto; $("galPlainBtn").disabled = !anyPhoto; renderShareBtn();
  const kurang = paket.filter(p => reqCount(p, st) < reqAngles(p, st).length).length;
  $("dockMsg").textContent = !profil.nama
    ? "Isi dulu nama sekolah dan NPSN, lalu ketuk kotak foto untuk membuka kamera."
    : isDS(st) && sameDayPct(st).length ? (() => { const g = {}; sameDayPct(st).forEach(k => { const x = parseKey(k).st; g[x] = (g[x] || 0) + 1; });
        return `Tanggal ${dsLong(st)} juga ada foto yang langsung tersimpan di: ${Object.entries(g).map(([x, n]) => `${stageName(+x)} (${n} foto)`).join(", ")}. Lihat di tab persen itu.`; })()
    : !anyPhoto && isDS(st) ? `Foto tanggal ${dsLong(st)}: ketuk kotak foto (depan, serong kanan, serong kiri, belakang). Nanti tanggal ini bisa dijadikan persen lewat "🏷️ Jadikan persen".`
    : !anyPhoto ? (st ? `Tahap ${pn(st)}%: foto wajib Tampak Depan, Samping, Belakang, dan Dalam Ruangan. Foto 0% tampil samar di kamera sebagai acuan bila ada.` : "Ketuk kotak foto untuk membuka kamera. Foto langsung diberi cap identitas.")
    : kurang ? `${stageName(st)}: ${kurang} menu paket belum lengkap foto wajibnya.`
    : `${stageName(st)} lengkap. Ketuk Unggah ke Drive.`;
}

/* Foto kegiatan dikelompokkan per judul (mis. "H2 pembongkaran"): satu folder per judul di Drive & ZIP */
const kegFolder = ph => clean((ph.cap || "").trim() || "Tanpa judul");
// Foto dari menu Unggah: foto kegiatan yang juga punya ruangan & sudut → subfolder per ruangan
const roomName = id => (paket.find(p => p.id === id) || {}).nama || "";
const kegSub = ph => (ph.room && roomName(ph.room) ? "/" + clean(roomName(ph.room)) : "");
const kegAngle = ph => (ph.ak ? (angleOf(ph.ak, 25) || {}).l || "" : "");
function kegGroups(keys) {
  const g = new Map();
  for (const k of keys) { const ph = photos.get(k), f = kegFolder(ph); if (!g.has(f)) g.set(f, []); g.get(f).push(k); }
  return [...g.entries()].sort((a, b) => Math.max(...b[1].map(k => photos.get(k).t)) - Math.max(...a[1].map(k => photos.get(k).t)));
}
/* ---------- Kalender dokumentasi ----------
   Tiap tanggal menunjukkan jumlah foto kegiatan, foto ruangan, dan video yang diambil hari itu.
   Hari sejak H1 (atau sejak dokumentasi pertama) sampai hari ini yang tidak punya foto/video ditandai merah. */
let calMonth = null, calSel = null; // calMonth: Date tgl 1; calSel: "YYYY-MM-DD"
const dKey = ms => { const d = new Date(ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
function calIndex() {
  const ix = new Map(), add = (day, kind, k) => { if (!ix.has(day)) ix.set(day, { k: [], r: [], v: [] }); ix.get(day)[kind].push(k); };
  for (const [k, ph] of photos) { if (!ph || !ph.t || ph.bad) continue; const q = parseKey(k);
    if (q.keg) add(dKey(ph.t), "k", k); else if (paket.some(p => p.id === q.pid)) add(dKey(ph.t), "r", k); }
  for (const [k, v] of videos) if (v && v.t && !v.report) add(dKey(v.t), "v", k);
  return ix;
}
function renderCal() {
  const ix = calIndex(), now = new Date(), today = dKey(now.getTime());
  if (!calMonth) calMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const y = calMonth.getFullYear(), m = calMonth.getMonth();
  $("calTitle").textContent = `${BULAN[m]} ${y}`;
  // awal pemantauan: H1 bila diisi, selain itu tanggal dokumentasi pertama
  const days = [...ix.keys()].sort(), startKey = profil.kegStart || days[0] || today;
  const first = new Date(y, m, 1), lead = first.getDay(), nDays = new Date(y, m + 1, 0).getDate();
  let html = HARI.map(d => `<b class="calwd">${d.slice(0, 3)}</b>`).join("") + "<span></span>".repeat(lead);
  let hasDays = 0, emptyDays = 0;
  for (let d = 1; d <= nDays; d++) {
    const key = `${y}-${two(m + 1)}-${two(d)}`, it = ix.get(key), dow = (lead + d - 1) % 7;
    const future = key > today, tracked = key >= startKey && !future;
    const nk = it ? it.k.length : 0, nr = it ? it.r.length : 0, nv = it ? it.v.length : 0, any = nk + nr + nv;
    const isEmpty = tracked && !any && key < today; // hari ini belum dihitung kosong
    if (any && tracked) hasDays++; if (isEmpty) emptyDays++;
    const cls = ["calc", key === today ? "today" : "", future ? "fut" : "", isEmpty ? "empty" : "", any ? "has" : "", dow === 0 ? "sun" : "", calSel === key ? "sel" : ""].filter(Boolean).join(" ");
    html += `<button type="button" class="${cls}" data-cal="${key}" aria-label="${d} ${BULAN[m]}${any ? `: ${nk + nr} foto, ${nv} video` : isEmpty ? ": tidak ada dokumentasi" : ""}"><span class="n">${d}</span>
      <span class="dots">${nk ? `<i class="d-k">${nk}</i>` : ""}${nr ? `<i class="d-r">${nr}</i>` : ""}${nv ? `<i class="d-v">${nv}</i>` : ""}</span></button>`;
  }
  $("calGrid").innerHTML = html;
  $("calSum").textContent = hasDays + emptyDays ? `${hasDays} hari ada dokumentasi · ${emptyDays} hari kosong${profil.kegStart ? " (sejak H1)" : ""}` : "Belum ada dokumentasi di bulan ini.";
  renderCalDay(ix);
}
function renderCalDay(ix) {
  const box = $("calDay");
  if (!calSel) { box.hidden = true; return; }
  const [y, m, d] = calSel.split("-").map(Number), dt = new Date(y, m - 1, d), it = (ix || calIndex()).get(calSel) || { k: [], r: [], v: [] };
  const h = hNum(dt.getTime()), thumbs = ks => `<div class="calth">${ks.sort((a, b) => photos.get(a).t - photos.get(b).t).map(k => `<button type="button" data-view-k="${esc(k)}"><img src="${photos.get(k).url}" alt=""></button>`).join("")}</div>`;
  const groups = (ks, label) => { const g = new Map(); ks.forEach(k => { const L = label(k); if (!g.has(L)) g.set(L, []); g.get(L).push(k); }); return [...g]; };
  let html = `<div class="caldh"><b>${HARI[dt.getDay()]}, ${d} ${BULAN[m - 1]} ${y}${h ? ` · H${h} · minggu ke-${Math.ceil(h / 7)}` : ""}</b><button type="button" class="calnav" data-calx aria-label="Tutup">✕</button></div>`;
  if (!it.k.length && !it.r.length && !it.v.length) html += `<p class="hint">Tidak ada foto atau video di tanggal ini.</p>`;
  if (it.k.length) html += `<p class="calgl"><i class="d-k"></i>Foto kegiatan <small>${it.k.length} foto — tampil di daftar bawah</small></p>`;
  for (const [L, ks] of groups(it.r, k => { const q = parseKey(k); return `${stageName(q.st)} · ${roomName(q.pid)}`; })) html += `<p class="calgl"><i class="d-r"></i>${esc(L)} <small>${ks.length} foto</small></p>${thumbs(ks)}`;
  if (it.v.length) html += `<p class="calgl"><i class="d-v"></i>Video <small>${it.v.length}</small></p><ul class="calvid">${it.v.map(k => { const v = videos.get(k), p = v.room && paket.find(x => x.id === v.room);
    return `<li><button type="button" data-calvid="${esc(k)}">🎥 ${esc(p ? `${p.nama} · ${stageName(v.st || 0)}` : v.title || "Video")} <small>${jam(v.t)} · ${fmtDur(v.dur || 0)}</small></button></li>`; }).join("")}</ul>`;
  box.innerHTML = html; box.hidden = false;
}
$("calPrev").addEventListener("click", () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); renderCal(); });
$("calNext").addEventListener("click", () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); renderCal(); });
$("calSec").addEventListener("click", e => {
  const c = e.target.closest("[data-cal]"), x = e.target.closest("[data-calx]"), v = e.target.closest("[data-calvid]"), vk = e.target.closest("[data-view-k]");
  if (vk) { openViewer(vk.dataset.viewK); return; }
  if (c) { calSel = c.dataset.cal; kegAll = false; kegWeek = null; render(); setTimeout(() => $("calDay").scrollIntoView({ behavior: "smooth", block: "nearest" }), 30); }
  if (x) { calSel = null; kegAll = true; render(); }
  if (v) { goScreen("video"); setTimeout(() => { const el = document.querySelector(`[data-vkey="${CSS.escape(v.dataset.calvid)}"], [data-rvplay="${CSS.escape(v.dataset.calvid)}"]`); if (el) el.scrollIntoView({ behavior: "smooth", block: "center" }); }, 80); }
});

/* Daftar foto kegiatan mengikuti tanggal yang dipilih di kalender (bawaan: hari ini).
   "Semua tanggal" menampilkan seluruh foto seperti sebelumnya. */
let kegAll = false, kegWeek = null; // kegWeek: nomor minggu yang dipilih (tampilan per minggu)
function kegShownKeys() {
  if (kegWeek) return kegKeys().filter(k => weekNo(photos.get(k).t) === kegWeek);
  return kegAll || !calSel ? kegKeys() : kegKeys().filter(k => dKey(photos.get(k).t) === calSel);
}
function renderKeg() {
  if (!kegAll && !calSel && !kegWeek) calSel = dKey(Date.now());
  renderCal();
  const keys = kegShownKeys(), today = dKey(Date.now());
  renderKegChips(); renderKegLoc(); renderKegDay();
  { const head = $("kegListHead"), wNow = weekNo(Date.now());
    const seg = cur => `<div class="seg kegseg"><button type="button" data-kegday class="${cur === "day" ? "on" : ""}">Hari</button>${profil.kegStart ? `<button type="button" data-kegweek="${kegWeek || wNow || 1}" class="${cur === "week" ? "on" : ""}">Minggu</button>` : ""}<button type="button" data-kegall class="${cur === "all" ? "on" : ""}">Semua</button></div>`;
    if (kegWeek) head.innerHTML = `${seg("week")}<div class="wknav"><button type="button" class="calnav" data-kegweek="${Math.max(1, kegWeek - 1)}" ${kegWeek > 1 ? "" : "disabled"} aria-label="Minggu sebelumnya">‹</button><b>📆 ${weekLabel(kegWeek)}${kegWeek === wNow ? " (minggu ini)" : ""}</b><button type="button" class="calnav" data-kegweek="${kegWeek + 1}" ${wNow && kegWeek >= wNow ? "disabled" : ""} aria-label="Minggu berikutnya">›</button></div><small>${keys.length} foto kegiatan</small>`;
    else if (kegAll || !calSel) head.innerHTML = `${seg("all")}<b>📁 Semua tanggal${profil.kegStart ? " — dikelompokkan per minggu" : ""}</b><small>${keys.length} foto kegiatan</small>`;
    else { const [y, m, d] = calSel.split("-").map(Number), dt = new Date(y, m - 1, d), h = hNum(dt.getTime());
      head.innerHTML = `${seg("day")}<b>📅 ${HARI[dt.getDay()]}, ${d} ${BULAN[m - 1]} ${y}${calSel === today ? " (hari ini)" : ""}${h ? ` · H${h} · minggu ke-${Math.ceil(h / 7)}` : ""}</b><small>${keys.length} foto kegiatan</small>`; } }
  const groupsHtml = ks0 => kegGroups(ks0).map(([f, ks]) => `<section class="keggroup">
    <div class="keghead advbox"><b>📁 ${esc(f)}</b><small>${ks.length} foto</small>
      <button class="btn adv" type="button" data-kegshare="${esc(f)}">Unggah ke Drive</button>
      <button class="btn" type="button" data-keggal="${esc(f)}">Simpan ke galeri</button>
      <button class="btn adv" type="button" data-kegplain="${esc(f)}">Simpan tanpa stamp</button>
      <button class="btn" type="button" data-kegvid="${esc(f)}">🎞️ Jadikan video</button>
      <button class="btn ghost adv" type="button" data-kegren="${esc(f)}">✏️ Ubah judul</button><button class="btn ghost morebtn" type="button">⋯ Lainnya</button></div>
    <div class="keggrid">${ks.map(k => {
    const ph = photos.get(k);
    return `<figure class="kegitem"><button type="button" class="shot has" data-view-k="${esc(k)}" aria-label="Lihat ${esc(ph.cap || "foto kegiatan")}">
      <img src="${ph.url}" alt="">${ph.bad ? '<span class="badph">Foto rusak — hapus lalu impor ulang</span>' : ""}${ph.up || ph.gs ? '<span class="sync ok">✓ Drive</span>' : ""}${ph.gal ? '<span class="galmark">📥 Galeri</span>' : ""}${ph && ph.orig && !ph.raw ? `<span class="v2mark" title="Tersimpan dengan stamp dan tanpa stamp">2 versi</span>` : ""}</button>
      <figcaption>${ph.room ? `<b class="kroom">${esc(roomName(ph.room))} · ${esc(kegAngle(ph))}</b>` : ""}<small>${tgl(ph.t)} ${jam(ph.t)}${ph.away ? " · 📍 luar sekolah" : ""}</small></figcaption></figure>`;
  }).join("")}</div></section>`).join("");
  // "Semua": dikelompokkan per minggu (terbaru dulu)
  const byWeek = () => { const g = new Map(); keys.forEach(k => { const w = weekNo(photos.get(k).t) || 0; if (!g.has(w)) g.set(w, []); g.get(w).push(k); });
    return [...g].sort((a, b) => b[0] - a[0]).map(([w, ks]) => `<h3 class="wkhead"><button type="button" data-kegweek="${w}">${w ? weekLabel(w) : "Sebelum H1"} <small>${ks.length} foto ›</small></button></h3>${groupsHtml(ks)}`).join(""); };
  $("kegList").innerHTML = keys.length ? ((kegAll || !calSel) && !kegWeek && profil.kegStart ? byWeek() : groupsHtml(keys)) : kegWeek ? `<p class="hint">Belum ada foto kegiatan di minggu ini.</p>` : kegAll || !calSel ? `<p class="hint">Belum ada foto kegiatan. Pilih atau ketik keterangan di atas, lalu ketuk <b>Ambil foto kegiatan</b>.</p>`
    : `<p class="hint">Belum ada foto kegiatan di tanggal ini. Ketuk tanggal lain di kalender, atau <b>Semua tanggal</b>.</p>`;
  $("tCount").textContent = keys.length; $("tOf").hidden = true; $("tUnit").textContent = "foto kegiatan";
  $("tBar").style.width = keys.length ? "100%" : "0";
  $("zipBtn").disabled = !keys.length; $("zipPlainBtn").disabled = !keys.length; $("shareAllBtn").disabled = !keys.length; $("galAllBtn").disabled = !keys.length; $("galPlainBtn").disabled = !keys.length; renderShareBtn();
  $("dockMsg").textContent = keys.length ? `${keys.length} foto kegiatan. Ketuk Unggah ke Drive untuk mengirim semuanya.`
    : "Foto kegiatan: rapat, pekerjaan berlangsung, material datang, serah terima.";
}
document.addEventListener("click", e => {
  if (e.target.closest("[data-kegall]")) { kegAll = true; kegWeek = null; calSel = null; render(); }
  if (e.target.closest("[data-kegday]")) { kegAll = false; kegWeek = null; calSel = dKey(Date.now()); calMonth = null; render(); }
  const wk = e.target.closest("[data-kegweek]");
  if (wk && !wk.disabled) { kegWeek = +wk.dataset.kegweek || 1; kegAll = false; calSel = null; render(); $("kegListHead").scrollIntoView({ behavior: "smooth", block: "start" }); }
});
/* ---------- Nomor hari pekerjaan (H1, H2, …) otomatis dari tanggal mulai ---------- */
const H_RE = /^H\s?(\d+)\s+(.+)$/i;
const dayStart = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
function hNum(ms) {
  if (!profil.kegStart) return null;
  const [y, m, d] = profil.kegStart.split("-").map(Number);
  const n = Math.round((dayStart(ms) - new Date(y, m - 1, d).getTime()) / 86400000) + 1;
  return n >= 1 ? n : null;
}
/* Minggu ke-N pekerjaan: hari H1–H7 = minggu ke-1, H8–H14 = minggu ke-2, dst. */
const weekNo = ms => { const h = hNum(ms); return h ? Math.ceil(h / 7) : null; };
function weekRange(n) { // [awal, akhir] (ms) minggu ke-n
  if (!profil.kegStart) return null;
  const [y, m, d] = profil.kegStart.split("-").map(Number), a = new Date(y, m - 1, d + (n - 1) * 7), b = new Date(y, m - 1, d + n * 7 - 1);
  return [a.getTime(), b.getTime()];
}
const BLN3W = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
function weekLabel(n) { const r = weekRange(n); if (!r) return `Minggu ke-${n}`; const a = new Date(r[0]), b = new Date(r[1]);
  return `Minggu ke-${n} · ${a.getDate()}${a.getMonth() !== b.getMonth() ? " " + BLN3W[a.getMonth()] : ""}–${b.getDate()} ${BLN3W[b.getMonth()]}`; }
const withH = (cap, ms) => { const n = hNum(ms); if (!n) return cap; const mm = cap.match(H_RE); return `H${n} ${mm ? mm[2] : cap}`; };
// Foto berjudul "H<angka> …" yang angkanya tidak cocok dengan tanggal fotonya
function hFixes() {
  const out = new Map(); // "folderLama|tanggal" -> {f, day, cap, n}
  if (!profil.kegStart) return out;
  for (const k of kegKeys()) {
    const ph = photos.get(k), mm = (ph.cap || "").match(H_RE); if (!mm) continue;
    const want = withH(ph.cap, ph.t); if (want === ph.cap) continue;
    const key = kegFolder(ph) + "|" + tgl(ph.t), e = out.get(key) || { f: kegFolder(ph), day: tgl(ph.t), cap: want, n: 0 };
    e.n++; out.set(key, e);
  }
  return out;
}
function renderKegDay() {
  $("kegStart").value = profil.kegStart || "";
  const n = hNum(Date.now());
  $("kegHInfo").textContent = profil.kegStart
    ? (n ? `Hari ini = H${n}. Ketuk kegiatan di atas: nomor H otomatis ditambahkan.` : "Tanggal mulai ada di masa depan.")
    : "Isi tanggal mulai pekerjaan agar nomor hari (H1, H2, …) dihitung otomatis.";
  const fx = hFixes(), cnt = [...fx.values()].reduce((a, e) => a + e.n, 0);
  $("kegRenum").hidden = !cnt;
  $("kegRenum").textContent = `Sesuaikan nomor H: ${cnt} foto tidak cocok dengan tanggalnya`;
}
$("kegStart").addEventListener("change", e => {
  profil.kegStart = e.target.value || undefined; saveState(); renderKegDay(); renderKegChips();
  const n = hNum(Date.now()); if (n) toast(`Hari ini H${n}.`);
});
$("kegRenum").addEventListener("click", async e => {
  const b = e.currentTarget, fx = [...hFixes().values()];
  if (!fx.length) return;
  if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = `Ketuk lagi: ubah ${fx.map(x => `${x.f} (${x.day.slice(8)}/${x.day.slice(5, 7)}) → ${x.cap}`).join("; ")}`;
    setTimeout(() => { delete b.dataset.armed; renderKegDay(); }, 8000); return; }
  delete b.dataset.armed; b.disabled = true;
  for (const x of fx) await retitleKeg(x.f, x.cap, b, [x.day]);
  b.disabled = false; renderKegDay(); toast("Nomor H semua foto kegiatan sudah disesuaikan dengan tanggalnya.");
});

/* Pilihan kegiatan siap ketuk: judul yang pernah dipakai (terbaru dulu) + daftar kegiatan umum revitalisasi */
function renderKegChips() {
  const used = [], seen = new Set();
  [...photos.entries()].filter(([k]) => k.startsWith("#keg|")).sort((a, b) => b[1].t - a[1].t)
    .forEach(([, ph]) => { const c = (ph.cap || "").trim(); if (c && !seen.has(c.toLowerCase())) { seen.add(c.toLowerCase()); used.push(c); } });
  const preset = KEG_PRESET.filter(t => !seen.has(t.toLowerCase()));
  const cur = $("kegCap").value.trim().toLowerCase();
  // daftar kegiatan dalam satu menu tarik-turun (lebih ringkas daripada deretan tombol)
  const opt = t => `<option value="${esc(t)}"${t.toLowerCase() === cur ? " selected" : ""}>${esc(t)}</option>`;
  $("kegChips").innerHTML = `<select id="kegPick" aria-label="Pilih kegiatan"><option value="">📋 Pilih kegiatan dari daftar…</option>`
    + (used.length ? `<optgroup label="Terakhir dipakai">${used.slice(0, 15).map(opt).join("")}</optgroup>` : "")
    + `<optgroup label="Kegiatan umum">${preset.map(opt).join("")}</optgroup></select>`;
  $("kegCapList").innerHTML = [...used, ...preset].map(t => `<option value="${esc(t)}">`).join("");
}
$("kegChips").addEventListener("change", e => {
  const sel = e.target.closest("#kegPick"); if (!sel || !sel.value) return;
  $("kegCap").value = withH(sel.value, Date.now()); renderKegChips();
  toast(`Kegiatan: ${$("kegCap").value}. Ketuk Ambil foto atau Pilih dari galeri.`);
});
$("kegShoot").addEventListener("click", () => {
  const cap = $("kegCap").value.trim();
  if (!cap) { toast("Isi keterangan kegiatan dulu, mis. \"Pekerjaan atap\"."); $("kegCap").focus(); return; }
  openCamera("#keg|" + Date.now().toString(36), cap);
});
$("kegList").addEventListener("click", e => {
  const b = e.target.closest("[data-view-k]"); if (b) openViewer(b.dataset.viewK);
  const sh = e.target.closest("[data-kegshare]");
  if (sh) { const f = sh.dataset.kegshare; shareKeys(kegKeys().filter(k => kegFolder(photos.get(k)) === f), `Kegiatan - ${f}`); }
  const rn = e.target.closest("[data-kegren]");
  if (rn) { // ubah judul satu kelompok: kotak isian di kepala kelompok
    const f = rn.dataset.kegren, head = rn.closest(".keghead"), cur = photos.get(kegKeys().find(k => kegFolder(photos.get(k)) === f)).cap || f;
    // pilihan tanggal: bila satu kelompok berisi foto beberapa hari, judul bisa diganti hanya untuk hari tertentu
    const days = new Map(); kegKeys().filter(k => kegFolder(photos.get(k)) === f).forEach(k => { const d = tgl(photos.get(k).t); days.set(d, (days.get(d) || 0) + 1); });
    const hari = d => { const [y, m, dd] = d.split("-").map(Number); return new Date(y, m - 1, dd).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "short" }); };
    head.innerHTML = `<label class="f" style="flex:1 1 100%;min-width:0;margin:0">Judul baru untuk ${esc(f)}<input type="text" data-renin value="${esc(cur)}" maxlength="80"></label>
      ${days.size > 1 ? `<div class="rendays"><small>Ganti judul untuk foto tanggal:</small>${[...days].sort().map(([d, n]) =>
        `<label class="chk"><input type="checkbox" data-rend="${d}" checked> ${esc(hari(d))} (${n} foto)</label>`).join("")}</div>` : ""}
      <button class="btn primary" type="button" data-renok="${esc(f)}">Simpan judul</button><button class="btn ghost" type="button" data-renx>Batal</button>`;
    const inp = head.querySelector("[data-renin]"); inp.focus(); inp.select(); return;
  }
  if (e.target.closest("[data-renx]")) { render(); return; }
  const ok = e.target.closest("[data-renok]");
  if (ok) {
    const head = ok.closest(".keghead"), v = head.querySelector("[data-renin]").value.trim();
    const boxes = [...head.querySelectorAll("[data-rend]")], days = boxes.length ? boxes.filter(b => b.checked).map(b => b.dataset.rend) : null;
    if (days && !days.length) return toast("Pilih minimal satu tanggal.");
    retitleKeg(ok.dataset.renok, v, ok, days); return;
  }
  const gg = e.target.closest("[data-keggal]");
  if (gg) { const f = gg.dataset.keggal; saveToGallery(kegKeys().filter(k => kegFolder(photos.get(k)) === f).map(phItem), `Kegiatan - ${f}`); }
  const gv = e.target.closest("[data-kegvid]");
  if (gv) kegToVideo([gv.dataset.kegvid]);
  const gp = e.target.closest("[data-kegplain]");
  if (gp) { const f = gp.dataset.kegplain; savePlain(kegKeys().filter(k => kegFolder(photos.get(k)) === f), `Kegiatan - ${f} (tanpa stamp)`); }
});

// ---------- Aksi pada daftar ----------
let target = null;
/* Buka kamera: kamera langsung dengan arahan (bila didukung & diaktifkan), selain itu kamera bawaan HP */
let liveOn = true;
try { liveOn = localStorage.getItem("kka-live") !== "0"; } catch (e) {}
let liveFailed = false; // kamera langsung gagal dibuka di sesi ini → pakai kamera bawaan
function openPicker(k) { target = k; $("picker").value = ""; $("picker").click(); }
let pendingCap = ""; // keterangan foto kegiatan yang sedang diambil
function openCamera(k, cap) {
  target = k; refreshGps();
  const q = parseKey(k);
  if (q.keg) pendingCap = cap != null ? cap : (photos.get(k) || {}).cap || pendingCap;
  if (!liveOn || liveFailed || !window.KKACam || !KKACam.supported()) return openPicker(k);
  if (q.keg) {
    return KKACam.open({
      title: `FOTO KEGIATAN — ${pendingCap.toUpperCase()}`, sub: "Landscape dianjurkan. Pastikan kegiatan & lokasinya terlihat jelas.",
      room: true, gps: gpsChip, onShot: f => processFile(f, k, 0),
      onFallback: msg => { if (msg) { liveFailed = true; toast(msg + " Ketuk lagi."); } else openPicker(k); },
    });
  }
  const { pid, ak, st } = q;
  const p = paket.find(x => x.id === pid), a = angleOf(ak, st);
  const ref = st ? photos.get(ref0Key(pid, ak)) : null;
  const SUB = {
    serongkanan: "Garis kuning putus-putus = posisi pojok depan kanan bangunan.",
    serongkiri: "Garis kuning putus-putus = posisi pojok depan kiri bangunan.",
    depan: "Seluruh bangunan dan atap masuk bingkai, lurus menghadap fasad.",
    belakang: "Seluruh dinding belakang dan atap masuk bingkai.",
    ruang: "Dari pojok ruangan, arahkan diagonal: lantai, dinding, plafon.",
    samping: "Seluruh dinding samping dari ujung ke ujung, beserta atap, masuk bingkai.",
    sampingkiri: "Berdiri di sisi KIRI bangunan (dilihat dari depan). Seluruh dinding kiri dan atap masuk bingkai.",
    hkanan: "Berdiri di sisi KANAN halaman (dilihat dari depan). Seluruh halaman masuk bingkai.",
    hkiri: "Berdiri di sisi KIRI halaman (dilihat dari depan). Seluruh halaman masuk bingkai.",
    sampingkanan: "Berdiri di sisi KANAN bangunan (dilihat dari depan). Seluruh dinding kanan dan atap masuk bingkai.",
  };
  KKACam.open({
    title: `${a.l.toUpperCase()} — ${p.nama.toUpperCase()} · ${stShort(st)}`,
    sub: ref ? "Foto 0% tampil samar: samakan posisi bangunan dengan foto itu." : (SUB[a.k] || ""),
    corner: !ref && (a.k === "serongkanan" || a.k === "serongkiri"),
    room: a.k === "ruang",
    ghost: ref ? URL.createObjectURL(ref.orig || ref.blob) : null,
    gps: gpsChip,
    onShot: f => processFile(f, k, 0),
    onFallback: msg => {
      if (msg) { liveFailed = true; toast(msg + " Ketuk kotak foto lagi."); }
      else openPicker(k);
    },
  });
}

function gpsChip() {
  if (screen === "kegiatan" && kegAway) { const g = awayGps(); return g ? { ok: g.acc <= KKA.LIMIT.gpsAcc, label: `Luar sekolah ±${g.acc} m` } : { ok: false, label: "Luar sekolah · GPS…" }; }
  const g = currentGps();
  if (!g) return { ok: false, label: "GPS mati" };
  if (g.src === "sekolah") return { ok: true, label: "Koord. sekolah" };
  return { ok: g.acc <= KKA.LIMIT.gpsAcc, label: `GPS ±${g.acc} m` };
}

// Panduan posisi
let guideOn = true;
try { guideOn = localStorage.getItem("kka-guide") !== "0"; } catch (e) {}
$("optGuide").checked = guideOn;
$("optLive").checked = liveOn;
$("optLive").addEventListener("change", e => {
  liveOn = e.target.checked; liveFailed = false;
  try { localStorage.setItem("kka-live", liveOn ? "1" : "0"); } catch (e) {}
});
$("optGuide").addEventListener("change", e => {
  guideOn = e.target.checked;
  try { localStorage.setItem("kka-guide", guideOn ? "1" : "0"); } catch (e) {}
});
let guideKey = null;
function showGuide(k, withCamera) {
  const { pid, ak, st } = parseKey(k);
  const p = paket.find(q => q.id === pid), a = angleOf(ak, st);
  guideKey = k;
  $("gEyebrow").textContent = `Panduan posisi · ${p.nama}`;
  $("gTitle").textContent = a.l;
  $("gFig").innerHTML = KKA.PLAN[a.k];
  $("gTips").innerHTML = KKA.GUIDE[a.k].tips.map(t => `<li>${esc(t)}</li>`).join("") +
    KKA.COMMON.map(t => `<li class="common">${esc(t)}</li>`).join("");
  $("gGo").textContent = withCamera ? "Buka kamera" : "Ambil foto sekarang";
  $("guide").hidden = false;
  $("gGo").focus();
}
function openShoot(k) { guideOn && !parseKey(k).keg ? showGuide(k, true) : openCamera(k); }
$("gGo").addEventListener("click", () => { $("guide").hidden = true; openCamera(guideKey); });
$("gCancel").addEventListener("click", () => ($("guide").hidden = true));

$("list").addEventListener("click", e => {
  const r = e.target.closest("[data-retake]"), s = e.target.closest("[data-shoot]"), d = e.target.closest("[data-del]"),
    g = e.target.closest("[data-guide]"), sh = e.target.closest("[data-share]"), gl = e.target.closest("[data-gal]");
  if (gl) { galTarget = gl.dataset.gal; $("galPick").click(); return; }
  if (sh) { const p = paket.find(x => x.id === sh.dataset.share); return shareKeys(slotsFor(p, view).map(a => KEY(p.id, a.k, view)).filter(k => photos.has(k)), `${p.nama} · ${stageName(view)}`); }
  if (g) return showGuide(g.dataset.guide, false);
  // tab tanggal yang sudah lewat: kamera akan memberi tanggal hari ini, jadi arahkan ke Galeri
  const pastDay = k => { const q = parseKey(k); return isDS(q.st) && q.st !== dsOf(Date.now()); };
  if (r) { if (pastDay(r.dataset.retake)) return toast("Ini tab tanggal yang sudah lewat. Foto dari kamera bertanggal hari ini — pakai tab Hari ini, atau Galeri untuk foto lama."); return openShoot(r.dataset.retake); }
  if (s) { if (photos.has(s.dataset.shoot)) return openViewer(s.dataset.shoot);
    if (pastDay(s.dataset.shoot)) return toast("Ini tab tanggal yang sudah lewat. Foto dari kamera bertanggal hari ini — pakai tab Hari ini, atau Galeri untuk foto lama.");
    openShoot(s.dataset.shoot); return; }
  if (d) {
    const id = d.dataset.del, n = paketPhotoKeys(id).length;
    if (d.dataset.armed) { trashPaket(id); }
    else {
      d.dataset.armed = 1;
      d.textContent = n ? `Hapus ruang + ${n} foto?` : "Yakin hapus ruang?";
      setTimeout(() => { if (d.isConnected) { delete d.dataset.armed; d.textContent = "Hapus ruang"; } }, 4000);
    }
  }
});

// ---------- Hapus ruang → tempat sampah (bisa dipulihkan) ----------
const paketPhotoKeys = id => [...photos.keys()].filter(k => { const q = parseKey(k); return !q.keg && q.pid === id; });
function trashPaket(id) {
  const i = paket.findIndex(p => p.id === id); if (i < 0) return;
  const [p] = paket.splice(i, 1);
  trash = trash.filter(t => t.id !== id); trash.unshift({ ...p, del: Date.now() });
  saveState(); render();
  toast(`${p.nama} dipindah ke "Ruang yang dihapus". Foto masih aman.`, "Urungkan", () => restorePaket(id));
}
function placePaket(item) {
  const idx = paket.map(p => p.grup).lastIndexOf(item.grup);
  idx < 0 ? paket.push(item) : paket.splice(idx + 1, 0, item);
}
function restorePaket(id) {
  const t = trash.find(x => x.id === id); if (!t) return;
  trash = trash.filter(x => x.id !== id);
  const { del, ...item } = t;
  // kembalikan ke urutan aslinya bila ruang bawaan
  const di = DEFAULT_PAKET.findIndex(p => p.id === id);
  if (di >= 0) {
    const after = DEFAULT_PAKET.slice(0, di).map(p => p.id).reverse().find(pid => paket.some(p => p.id === pid));
    const pos = after ? paket.findIndex(p => p.id === after) + 1 : 0;
    paket.splice(pos, 0, item);
  } else placePaket(item);
  saveState(); render(); toast(`${item.nama} dipulihkan beserta ${paketPhotoKeys(id).length} foto.`);
}
function purgePaket(id) {
  paketPhotoKeys(id).forEach(k => { const ph = photos.get(k); if (ph && ph.url) URL.revokeObjectURL(ph.url); cloudForget(ph); photos.delete(k); dbPut(k, null); });
  trash = trash.filter(x => x.id !== id); saveState(); render(); toast("Ruang dan fotonya dihapus permanen.");
}
function renderTrash() {
  $("trashBox").hidden = !trash.length;
  $("trashList").innerHTML = trash.map(t => {
    const n = paketPhotoKeys(t.id).length;
    return `<li><span><b>${esc(t.nama)}</b> <small>${n} foto · dihapus ${tgl(t.del)} ${jam(t.del)}</small></span>
      <span class="acts"><button class="btn primary" type="button" data-restore="${esc(t.id)}">Pulihkan</button>
      <button class="btn ghost" type="button" data-purge="${esc(t.id)}">Hapus permanen</button></span></li>`;
  }).join("");
  const missing = DEFAULT_PAKET.filter(d => !paket.some(p => p.id === d.id));
  $("defBtn").hidden = !missing.length;
  $("defBtn").textContent = `Kembalikan ruang bawaan (${missing.map(m => m.nama).join(", ")})`;
}
$("trashList").addEventListener("click", e => {
  const r = e.target.closest("[data-restore]"), pg = e.target.closest("[data-purge]");
  if (r) restorePaket(r.dataset.restore);
  if (pg) {
    if (!pg.dataset.armed) { pg.dataset.armed = 1; pg.textContent = "Yakin? Foto ikut hilang"; setTimeout(() => { if (pg.isConnected) { delete pg.dataset.armed; pg.textContent = "Hapus permanen"; } }, 4000); return; }
    purgePaket(pg.dataset.purge);
  }
});
$("defBtn").addEventListener("click", () => {
  const missing = DEFAULT_PAKET.filter(d => !paket.some(p => p.id === d.id));
  missing.forEach(m => { if (trash.some(t => t.id === m.id)) restorePaket(m.id); });
  DEFAULT_PAKET.filter(d => !paket.some(p => p.id === d.id)).forEach(m => {
    const di = DEFAULT_PAKET.indexOf(m);
    const after = DEFAULT_PAKET.slice(0, di).map(p => p.id).reverse().find(pid => paket.some(p => p.id === pid));
    paket.splice(after ? paket.findIndex(p => p.id === after) + 1 : 0, 0, { ...m });
  });
  saveState(); render(); toast(`${missing.map(m => m.nama).join(", ")} ditambahkan kembali.`);
});
$("aBtn").addEventListener("click", () => {
  const nm = $("aNama").value.trim();
  if (!nm) { $("aNama").focus(); return; }
  const grup = $("aGrup").value;
  let id = nm.toLowerCase().replace(/[^a-z0-9]+/g, "") || "paket";
  const inTrash = trash.find(t => t.id === id);
  if (inTrash) { $("aNama").value = ""; restorePaket(id); return; } // nama sama dengan ruang yang dihapus → pulihkan
  while (paket.some(p => p.id === id) || trash.some(t => t.id === id)) id += "x";
  placePaket({ id, nama: nm, grup });
  $("aNama").value = ""; saveState(); render(); toast("Ruang " + nm + " ditambahkan");
});

// ---------- Video ----------
const fmtDur = s => `${Math.floor(s / 60)}:${two(Math.round(s % 60))}`;
const idLine = () => [profil.nama || "-", "NPSN " + (profil.npsn || "-"), profil.wil].filter(Boolean).join("  ·  ");
const vidName = (k) => { const v = videos.get(k); return `${tgl(v.t)} ${jam(v.t)} - Video - ${clean(v.title || "Dokumentasi")}.${v.ext || "mp4"}`; };

let vidAddrBusy = false;
let vidAudio = true;
try { vidAudio = localStorage.getItem("kka-vaudio") !== "0"; } catch (e) {}
$("vidAudio").checked = vidAudio;
/* Stamp di video: "both" = satu rekaman menghasilkan dua file (bercap + polos), "stamp", atau "plain" */
let vidQuality = "1080";
try { vidQuality = localStorage.getItem("kka-vqual") || "1080"; } catch (e) {}
$("pVQual").value = vidQuality;
$("pVQual").addEventListener("change", e => { vidQuality = e.target.value; try { localStorage.setItem("kka-vqual", vidQuality); } catch (er) {}
  toast(vidQuality === "1080" ? "Perekam aplikasi: Full HD 1080p (lebih tajam, file lebih besar)." : "Perekam aplikasi: HD 720p (lebih ringan)."); });
let vidHorizon = true;
try { vidHorizon = localStorage.getItem("kka-hlock") !== "0"; } catch (e) {}
$("pHLock").checked = vidHorizon;
$("pHLock").addEventListener("change", e => { vidHorizon = e.target.checked; try { localStorage.setItem("kka-hlock", vidHorizon ? "1" : "0"); } catch (er) {}
  toast(vidHorizon ? "Horizon video diluruskan otomatis (halus)." : "Horizon video tidak diluruskan: gambar persis seperti kamera."); });
// Setiap rekaman selalu menyimpan 2 file: dengan stamp + polos (tanpa stamp)
let vidStamp = "plain"; // video per ruangan: default rekaman asli tanpa stamp (juknis); "both" = tambah salinan ber-stamp
try { if (localStorage.getItem("kka-vstamp") === "both") vidStamp = "both"; } catch (e) {}
$("vidStampBoth").checked = vidStamp === "both";
$("vidStampBoth").addEventListener("change", e => { vidStamp = e.target.checked ? "both" : "plain"; try { localStorage.setItem("kka-vstamp", vidStamp); } catch (er) {}
  toast(vidStamp === "both" ? "Rekaman berikutnya: 2 file (asli + ber-stamp)." : "Rekaman berikutnya: hanya asli, tanpa stamp."); });
const verBlob = (v, ver) => (ver === "polos" ? v.plain || (v.nostamp ? v.blob : null) : v.nostamp ? null : v.blob);
const verTag = v => (v.plain ? "2 versi" : v.nostamp ? "polos" : "stamp");
$("vidAudio").addEventListener("change", e => { vidAudio = e.target.checked; try { localStorage.setItem("kka-vaudio", vidAudio ? "1" : "0"); } catch (e) {} });

function saveVideo(v, msg) {
  const k = "#vid|" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  v.gs = false; v.fixed = 1; videos.set(k, v); persistVid(k); render(); cloudSoon();
  if (autoGal && !IS_IOS) { download(v.room ? `${clean(v.title || "video")}.${v.ext || "mp4"}` : `${clean(v.title || "video")} ${tgl(v.t)}.${v.ext || "mp4"}`, v.blob, true); v.gal = Date.now(); persistVid(k); }
  toast(msg || `Video tersimpan (${fmtDur(v.dur || 0)}, ${(v.blob.size / 1048576).toFixed(1)} MB).`);
  return k;
}

/* ---------- Video per ruangan (ketentuan Dokumentasi Bulanan revitsd.kemendikdasmen.go.id) ----------
   Folder utama Google Drive "VIDEO_REVITSD_<persen>" berisi subfolder per nama ruangan;
   tiap subfolder minimal 4 file rekaman video ASLI (tanpa edit) berdurasi 5–10 detik. */
const RV_MIN_SEC = 5, RV_MAX_SEC = 10;
/* Ketentuan: wajib 4 sudut video untuk GEDUNG dan 4 sudut video untuk RUANGAN (dalam) = 8 video per ruang.
   Sudut: depan · serong kanan 45° · serong kiri 45° · belakang. Ruang "Lingkungan" memakai urutan sendiri (4 video). */
const SUDUT4 = [
  { id: "depan", s: "Depan", n: "Tampak Depan", fig: "depan", g: "Berdiri 5–10 m di depan, seluruh {x} masuk bingkai. Tahan diam 2 detik, lalu geser pelan dari kiri ke kanan." },
  { id: "kanan", s: "Serong Kanan", n: "Tampak Serong Kanan 45°", fig: "serongkanan", g: "Pindah ke pojok depan-kanan (serong 45°). Dinding depan dan samping kanan terlihat bersamaan, geser pelan." },
  { id: "kiri", s: "Serong Kiri", n: "Tampak Serong Kiri 45°", fig: "serongkiri", g: "Pindah ke pojok depan-kiri (serong 45°). Dinding depan dan samping kiri terlihat bersamaan, geser pelan." },
  { id: "belakang", s: "Belakang", n: "Tampak Belakang", fig: "belakang", g: "Pindah ke sisi belakang. Seluruh {x} masuk bingkai, geser pelan." },
];
const RV_SHOTS = {
  ruang: [
    ...SUDUT4.map(a => ({ id: a.id === "depan" ? "depan" : "g-" + a.id, grp: "Gedung", s: "Gedung · " + a.s, t: "Gedung " + a.n, fig: a.fig,
      d: "GEDUNG (luar). " + a.g.replace("{x}", "bangunan") })),
    ...SUDUT4.map(a => ({ id: "r-" + a.id, grp: "Ruangan", s: "Ruangan · " + a.s, t: "Ruangan " + a.n, fig: "ruang",
      d: "RUANGAN (dalam). " + (a.id === "depan" ? "Berdiri di ambang pintu, rekam seluruh isi ruang ke arah dinding depan: dinding, lantai, plafon, jendela. Geser pelan."
        : a.id === "belakang" ? "Dari dekat dinding depan, hadap ke belakang ruang: dinding, lantai, plafon, jendela. Geser pelan."
        : a.id === "kanan" ? "Dari pojok kiri ruang, arahkan serong 45° ke pojok kanan seberang. Lantai, dinding, plafon masuk bingkai. Geser pelan."
        : "Dari pojok kanan ruang, arahkan serong 45° ke pojok kiri seberang. Lantai, dinding, plafon masuk bingkai. Geser pelan.") })),
  ],
  lingkungan: [
    { id: "h-depan", s: "Depan", t: "Halaman tampak depan", fig: "depan", d: "Berdiri di sisi depan halaman. Seluruh halaman masuk bingkai, geser pelan kiri ke kanan." },
    { id: "h-kanan", s: "Kanan", t: "Halaman tampak kanan", fig: "hkanan", d: "Pindah ke sisi kanan halaman (dilihat dari depan). Rekam seluruh halaman, geser pelan." },
    { id: "h-kiri", s: "Kiri", t: "Halaman tampak kiri", fig: "hkiri", d: "Pindah ke sisi kiri halaman (dilihat dari depan). Rekam seluruh halaman, geser pelan." },
    { id: "h-belakang", s: "Belakang", t: "Halaman tampak belakang", fig: "belakang", d: "Pindah ke sisi belakang halaman. Rekam seluruh halaman, geser pelan." },
  ],
};
// video dari versi sebelumnya (serong / dalam / detail) tetap dikenali, tapi tidak dihitung wajib
const RV_OLD = [
  { id: "serong", s: "Serong (lama)", t: "Tampak serong/samping (lama)" },
  { id: "dalam", s: "Dalam (lama)", t: "Dalam ruangan (lama)" },
  { id: "detail", s: "Detail (lama)", t: "Detail pekerjaan (lama)" },
  { id: "akses", s: "Akses (lama)", t: "Gerbang/akses masuk (lama)" },
  { id: "halaman", s: "Halaman (lama)", t: "Halaman menyeluruh (lama)" },
  { id: "titik", s: "Titik kerja (lama)", t: "Titik pekerjaan utama (lama)" },
];
/* Beberapa ruang bisa satu gedung (menyatu): video 4 sudut GEDUNG cukup direkam sekali, di ruang induk. */
const isLing = p => /lingkungan/i.test(p.grup + " " + p.nama);
const anchorOf = p => { const a = p.gedung && !isLing(p) ? paket.find(x => x.id === p.gedung && !x.gedung) : null; return a || p; };
const isGedShot = x => x.grp === "Gedung";
const shotsFor = p => (isLing(p) ? RV_SHOTS.lingkungan : anchorOf(p) === p ? RV_SHOTS.ruang : RV_SHOTS.ruang.filter(x => !isGedShot(x)));
const rvNeed = p => shotsFor(p).length;
const gedClips = (p, st) => (anchorOf(p) === p ? [] : roomClips(anchorOf(p).id, st).filter(([, v]) => RV_SHOTS.ruang.some(x => x.id === v.shot && isGedShot(x))));
const rvDone = (p, st) => { const c = roomClips(p.id, st); return shotsFor(p).filter(x => c.some(([, v]) => v.shot === x.id)).length; };
const shotOf = (p, v) => shotsFor(p).find(x => x.id === v.shot) || RV_OLD.find(x => x.id === v.shot);
function nextShot(p, st) {
  const done = new Set(roomClips(p.id, st).map(([, v]) => v.shot));
  return shotsFor(p).find(x => !done.has(x.id)) || null;
}
let rvStage = null;
try { const x = localStorage.getItem("kka-rvstage"); if (x != null) rvStage = +x; } catch (e) {}
const rvSt = () => (rvStage != null && (STAGES.includes(rvStage) || isDS(rvStage)) ? rvStage : fMode === "date" ? dsOf(Date.now()) : STAGES.includes(view) ? view : 0);
const SHOT_ORDER = ["depan", "g-kanan", "g-kiri", "g-belakang", "r-depan", "r-kanan", "r-kiri", "r-belakang", "h-depan", "h-kanan", "h-kiri", "h-belakang", "akses", "serong", "halaman", "dalam", "titik", "detail"];
const shotRank = v => { const i = SHOT_ORDER.indexOf(v.shot); return i < 0 ? 99 : i; };
const roomClips = (pid, st) => [...videos.entries()].filter(([, v]) => v.room === pid && v.st === st)
  .sort((a, b) => shotRank(a[1]) - shotRank(b[1]) || a[1].t - b[1].t);
const rvFolder = st => (isDS(st) ? `VIDEO_HARIAN/${dsIso(st)}` : `VIDEO_REVITSD_${pn(st)}`);
const rvFolderP = st => (isDS(st) ? `VIDEO_HARIAN (polos)/${dsIso(st)}` : `VIDEO_REVITSD_${pn(st)} (polos)`);
const rvName = (p, i, v, ver) => { const sh = shotOf(p, v);
  return `${two(i + 1)} - ${clean(p.nama)}${sh ? " - " + clean(sh.t) : ""}${ver === "polos" && v.plain ? " - polos" : ""}.${v.ext || "mp4"}`; };
function renderRoomVid() {
  const st = rvSt();
  // pilihan: per tanggal (hari ini + tanggal yang punya video) lalu per persen
  const today = dsOf(Date.now()), days = [...new Set([today, ...[...videos.values()].filter(v => v.room && isDS(v.st)).map(v => v.st), ...(isDS(st) ? [st] : [])])].sort((a, b) => a - b);
  const pctLabel = x => { const d = Object.entries(dayPct()).find(([, p]) => p === x); return `${stageName(x)}${d ? ` (tgl ${dsShort(-Number(d[0].replace(/-/g, "")))})` : ""}`; };
  $("rvStage").innerHTML = `<optgroup label="Per tanggal">${days.map(x => `<option value="${x}">${x === today ? `Hari ini (${dsLong(x)})` : `Tanggal ${dsLong(x)}`}</option>`).join("")}</optgroup>`
    + `<optgroup label="Per persen">${STAGES.map(x => `<option value="${x}">${esc(pctLabel(x))}</option>`).join("")}</optgroup>`
    + `<option value="__date">＋ Tanggal lain…</option><option value="__new">＋ Tahap persen baru…</option>`;
  $("rvToPct").hidden = !isDS(st);
  $("rvStage").value = String(st);
  $("rvFolder").textContent = rvFolder(st);
  let done = 0;
  $("rvList").innerHTML = paket.map(p => {
    const clips = roomClips(p.id, st), n = clips.length, nd = rvDone(p, st), need = rvNeed(p), ok = nd >= need; if (ok) done++;
    const allUp = n && clips.every(([, v]) => v.up || v.upPlain);
    const hasP = clips.some(([, v]) => v.plain || v.hasPlain || v.nostamp), hasS = clips.some(([, v]) => !v.nostamp);
    return `<div class="rvroom${ok ? " ok" : ""}">
      <div class="rvhead"><b>${esc(p.nama)}</b><span class="rvcount">${nd}/${need} video${n > nd ? ` (+${n - nd})` : ""}</span>${allUp ? '<small class="okc">✓ Drive</small>' : ""}</div>
      ${isLing(p) ? "" : paket.some(x => x.gedung === p.id) ? `<p class="hint" style="margin:4px 0">🏢 Video gedung ruang ini dipakai juga oleh ruang lain yang satu gedung.</p>`
        : `<label class="f" style="margin:4px 0">Gedung<select data-rvged="${esc(p.id)}"><option value="">Gedung sendiri — rekam 8 video</option>${paket.filter(x => x.id !== p.id && !x.gedung && !isLing(x)).map(x => `<option value="${esc(x.id)}"${p.gedung === x.id ? " selected" : ""}>Satu gedung dengan ${esc(x.nama)} — rekam 4 video</option>`).join("")}</select></label>`}
      ${anchorOf(p) !== p ? `<p class="hint" style="margin:4px 0">🏢 Video gedung (4 sudut) ikut <b>${esc(anchorOf(p).nama)}</b>${gedClips(p, st).length ? ` · sudah ${gedClips(p, st).length}/4` : " · belum direkam di sana"}.</p>` : ""}
      <div class="rvshots">${shotsFor(p).map((x, i) => { const has = clips.some(([, v]) => v.shot === x.id);
        return `<button type="button" class="shotchip${has ? " on" : ""}" data-rvpick="${esc(p.id)}|${esc(x.id)}">${has ? "✓" : i + 1} ${esc(x.s)}</button>`; }).join("")}</div>
      <p class="hint" style="margin:2px 0">Ketuk salah satu sudut di atas untuk merekam sudut itu, atau merekam ulang.</p>
      ${clips.some(([, v]) => !v.shot) ? `<p class="hint rvwarn">Ada video tanpa label sudut. Ketuk nomor videonya lalu pilih <b>Sudut video ini</b> agar tersusun rapi.</p>` : ""}
      ${n ? `<div class="rvclips">${clips.map(([k, v], i) => `<button type="button" class="rvclip" data-rvplay="${esc(k)}" aria-label="Putar video ${i + 1}">${two(i + 1)}${shotOf(p, v) ? " " + esc(shotOf(p, v).s) : ""}<small>${Math.round(v.dur || 0)} dtk${v.native ? " · 📱" : v.plain || v.hasPlain ? " · 2v" : v.nostamp ? " · polos" : ""}${v.remote && !v.blob ? " · ☁" : ""}</small></button>`).join("")}</div>` : ""}
      <div class="acts advbox"><button class="btn${ok ? "" : " primary"}" type="button" data-rvrec="${esc(p.id)}">${n ? "Rekam lagi" : `Rekam ${need} video`}</button>
      <button class="btn" type="button" data-rvnat="${esc(p.id)}" title="Pakai aplikasi Kamera bawaan HP: stabil &amp; kualitas terbaik">📱 Kamera HP</button>
      <button class="btn${ok ? " primary" : ""}" type="button" data-rvshare="${esc(p.id)}" data-ver="${hasP ? "polos" : "stamp"}" ${n ? "" : "disabled"}>Unggah ke Drive (asli)</button>${hasP && hasS ? `<button class="btn adv" type="button" data-rvshare="${esc(p.id)}" data-ver="stamp">Versi stamp</button>` : ""}<button class="btn ghost morebtn" type="button">⋯ Lainnya</button></div></div>`;
  }).join("");
  $("rvSum").textContent = `${done}/${paket.length} ruangan lengkap (per ruangan: 4 sudut gedung + 4 sudut ruangan; ruang satu gedung cukup 4 video ruangan; @ ${RV_MIN_SEC}–${RV_MAX_SEC} detik)`;
}
// Susunan gedung SDN Sarang Burung: Gedung 1 = Ruang guru + Kelas 1–3, Gedung 2 = Kelas 4–6
$("rvGed2").addEventListener("click", e => {
  const b = e.currentTarget, by = n => paket.find(x => x.id === n);
  const need = ["ruangguru", "kelas1", "kelas2", "kelas3", "kelas4", "kelas5", "kelas6"];
  if (need.some(n => !by(n))) return toast("Ruangan bawaan (Ruang guru, Kelas 1–6) tidak lengkap. Atur manual lewat pilihan Gedung di tiap kartu.");
  if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = "Yakin? Ketuk lagi"; setTimeout(() => { delete b.dataset.armed; b.textContent = "🏢 Atur 2 gedung"; }, 4000); return; }
  paket.forEach(x => { delete x.gedung; });
  ["kelas1", "kelas2", "kelas3"].forEach(n => { by(n).gedung = "ruangguru"; });
  ["kelas5", "kelas6"].forEach(n => { by(n).gedung = "kelas4"; });
  saveState(); cloudSoon(1500); delete b.dataset.armed; b.textContent = "🏢 Atur 2 gedung"; renderRoomVid();
  toast("Gedung 1: Ruang guru + Kelas 1–3. Gedung 2: Kelas 4–6. Video gedung cukup direkam di Ruang guru dan Kelas 4.");
});
$("rvStage").addEventListener("change", e => {
  if (e.target.value === "__date") { e.target.value = String(rvSt()); const d = new Date(); $("rvDateIn").value = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; $("rvDateBox").hidden = false; return; }
  if (e.target.value === "__new") { e.target.value = String(rvSt()); $("rvNewBox").hidden = false; $("rvNewIn").value = ""; $("rvNewIn").focus(); return; }
  rvStage = +e.target.value; try { localStorage.setItem("kka-rvstage", rvStage); } catch (er) {} renderRoomVid();
});
// Tahap baru untuk video (sama dengan tahap di menu Foto, mis. 37 atau 3,25)
function rvAddStage() {
  const n = parsePct($("rvNewIn").value);
  if (!Number.isFinite(n) || n <= 0 || n > 100) { toast("Isi angka persen lebih dari 0 sampai 100, boleh pakai koma (mis. 3,25)."); $("rvNewIn").focus(); return; }
  if (!STAGES.includes(n)) { STAGES = [...STAGES, n].sort((a, b) => a - b); saveStages(); saveState(); cloudSoon(1500); }
  rvStage = n; try { localStorage.setItem("kka-rvstage", n); } catch (er) {}
  $("rvNewBox").hidden = true; renderStageEd(); renderRoomVid();
  toast(`Tahap ${pn(n)}% dipilih. Folder Drive: VIDEO_REVITSD_${pn(n)}. Tahap ini juga muncul di menu Foto.`);
}
$("rvNewOk").addEventListener("click", rvAddStage);
// Pilih tanggal mana pun untuk video (rekaman baru di tanggal lampau ditandai "waktu input manual" di versi stamp)
$("rvDateOk").addEventListener("click", () => {
  const [y, m, d] = ($("rvDateIn").value || "").split("-").map(Number); if (!y) return toast("Pilih tanggalnya dulu.");
  const t = new Date(y, m - 1, d, 12).getTime(); if (t > Date.now() + 864e5) return toast("Tanggal belum tiba.");
  rvStage = dsOf(t); try { localStorage.setItem("kka-rvstage", rvStage); } catch (er) {}
  $("rvDateBox").hidden = true; renderRoomVid(); toast(`Tanggal ${dsLong(rvStage)} dipilih.`);
});
$("rvDateX").addEventListener("click", () => { $("rvDateBox").hidden = true; });
// Tanggal → persen dari layar video (foto tanggal itu ikut pindah juga)
$("rvToPct").addEventListener("click", () => { $("rvPctBox").hidden = false; $("rvPctIn").value = ""; $("rvPctIn").focus(); delete $("rvPctOk").dataset.armed; $("rvPctOk").textContent = "Simpan"; });
$("rvPctX").addEventListener("click", () => { $("rvPctBox").hidden = true; });
$("rvPctOk").addEventListener("click", async e => {
  const from = rvSt(), to = parsePct($("rvPctIn").value), b = e.currentTarget;
  if (!isDS(from)) return;
  if (!Number.isFinite(to) || to <= 0 || to > 100) return toast("Isi angka persen lebih dari 0 sampai 100, boleh pakai koma (mis. 3,25).");
  if (restamping) return toast("Tunggu proses yang sedang berjalan.");
  const clash = STAGES.includes(to) ? [...photos.keys()].filter(k => !k.startsWith("#") && parseKey(k).st === from).filter(k => { const q = parseKey(k); return photos.has(KEY(q.pid, q.ak, to)); }).length : 0;
  if (clash && !b.dataset.armed) { b.dataset.armed = 1; b.textContent = `Ganti ${clash} foto di ${pn(to)}%? Ketuk lagi`; return; }
  b.disabled = true;
  await migrateStage(from, to, (i, n) => { b.textContent = `Memindahkan foto ${i}/${n}…`; });
  rvStage = to; try { localStorage.setItem("kka-rvstage", to); } catch (er) {}
  b.disabled = false; $("rvPctBox").hidden = true; renderRoomVid();
});
$("rvNewCancel").addEventListener("click", () => { $("rvNewBox").hidden = true; });
$("rvNewIn").addEventListener("keydown", e => { if (e.key === "Enter") rvAddStage(); });
/* ---------- Rekam dengan aplikasi Kamera bawaan HP ----------
   <input capture> membuka kamera asli iPhone/Android (stabilisasi & kualitas penuh). Hasilnya video ASLI tanpa cap.
   Arahan sudut ditampilkan dulu di kartu ruangan; setelah merekam, durasi (5–10 dtk) dan orientasi (landscape) diperiksa. */
let natPending = null;
const natInput = document.createElement("input");
natInput.type = "file"; natInput.accept = "video/*"; natInput.setAttribute("capture", "environment"); natInput.hidden = true;
document.body.appendChild(natInput);
const dropShot = (p, st, shotId, exceptKey) => roomClips(p.id, st).filter(([k, v]) => v.shot === shotId && k !== exceptKey).forEach(([k, v]) => {
  if (v.url) URL.revokeObjectURL(v.url); if (v.purl) URL.revokeObjectURL(v.purl); cloudForget(v); videos.delete(k); dbPut(k, null); });
function natPanel(p, st, forceId) {
  const sh = forceId ? shotsFor(p).find(x => x.id === forceId) : nextShot(p, st);
  const redo = forceId && roomClips(p.id, st).some(([, v]) => v.shot === forceId);
  const card = $("rvList").querySelector(`[data-rvnat="${CSS.escape(p.id)}"]`).closest(".rvroom");
  card.querySelectorAll(".rvnat").forEach(x => x.remove());
  const box = document.createElement("div"); box.className = "rvnat";
  box.innerHTML = `<div class="rvnat-row"><i class="vr-fig">${sh && window.KKA ? KKA.PLAN[sh.fig] || "" : ""}</i>
      <div><b>${esc(sh ? sh.t : "Video tambahan")}</b><span>${esc(sh ? sh.d : "Semua sudut wajib sudah lengkap. Rekam bagian lain yang perlu ditunjukkan.")}</span></div></div>
    <p class="hint" style="margin:0">Kamera HP akan terbuka. <b>Pegang HP mendatar (landscape)</b>, rekam <b>5–10 detik</b>, lalu tekan Gunakan/OK.</p>
    ${redo ? `<p class="hint" style="margin:0"><b>Sudut ini sudah ada videonya.</b> Video baru akan menggantikan yang lama.</p>` : ""}
    <div class="acts"><button class="btn primary" type="button" data-natgo="${esc(p.id)}">📱 Buka Kamera HP</button>${forceId ? `<button class="btn" type="button" data-rv1="${esc(p.id)}|${esc(forceId)}">Rekam di aplikasi</button>` : ""}${redo ? `<button class="btn ghost danger" type="button" data-rvdelshot="${esc(p.id)}|${esc(forceId)}">🗑 Hapus video ini</button>` : ""}<button class="btn ghost" type="button" data-natx>Batal</button></div>`;
  card.querySelector(".acts").after(box);
  natPending = { pid: p.id, st, shot: sh ? sh.id : undefined, replace: !!forceId };
}
function videoMeta(blob) {
  return new Promise(res => {
    const v = document.createElement("video"), url = URL.createObjectURL(blob); let done = false;
    const fin = r => { if (done) return; done = true; URL.revokeObjectURL(url); res(r); };
    v.preload = "metadata"; v.muted = true; v.playsInline = true;
    v.onloadedmetadata = () => {
      if (isFinite(v.duration) && v.duration > 0) return fin({ dur: v.duration, w: v.videoWidth, h: v.videoHeight });
      v.ontimeupdate = () => { v.ontimeupdate = null; fin({ dur: v.duration, w: v.videoWidth, h: v.videoHeight }); };
      try { v.currentTime = 1e6; } catch (e) { fin({ dur: 0, w: v.videoWidth, h: v.videoHeight }); }
    };
    v.onerror = () => fin(null);
    setTimeout(() => fin({ dur: 0, w: v.videoWidth || 0, h: v.videoHeight || 0 }), 8000);
    v.src = url;
  });
}
/* Video .mov dari iPhone: wadahnya sama dengan MP4 (ISO BMFF). Merek ftyp diganti ke mp42 tanpa mengubah ukuran,
   sehingga tersimpan sebagai .mp4 sesuai syarat portal. */
async function movToMp4(file) {
  const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  const t = String.fromCharCode(...head.slice(4, 8));
  if (t !== "ftyp") return null;
  const size = (head[0] << 24 | head[1] << 16 | head[2] << 8 | head[3]) >>> 0;
  if (size < 16 || size > 64) return null;
  const f = head.slice(0, size);
  const put = (o, s4) => { for (let i = 0; i < 4; i++) f[o + i] = s4.charCodeAt(i); };
  put(8, "mp42"); f.fill(0, 12, 16);
  for (let o = 16; o + 4 <= size; o += 4) put(o, o === 16 ? "isom" : "mp42");
  return new Blob([f, file.slice(size)], { type: "video/mp4" });
}
natInput.addEventListener("change", async () => {
  const file = natInput.files && natInput.files[0]; natInput.value = "";
  const pend = natPending; natPending = null;
  $("rvList").querySelectorAll(".rvnat").forEach(x => x.remove());
  if (!file || !pend) return;
  const p = paket.find(x => x.id === pend.pid); if (!p) return;
  toast("Memeriksa video…");
  const m = await videoMeta(file);
  if (!m) return toast("Video tidak bisa dibaca. Di iPhone: Pengaturan › Kamera › Format › pilih \"Paling Kompatibel\", lalu rekam ulang.");
  if (m.w && m.h && m.h > m.w) return toast("Video direkam TEGAK (portrait). Ketentuan wajib mendatar (landscape) — rekam ulang dengan HP dimiringkan.");
  if (m.dur && m.dur < RV_MIN_SEC - 0.3) return toast(`Video terlalu pendek (${m.dur.toFixed(1)} dtk). Minimal ${RV_MIN_SEC} detik — rekam ulang.`);
  if (m.dur && m.dur > RV_MAX_SEC + 0.7) return toast(`Video terlalu panjang (${m.dur.toFixed(1)} dtk). Maksimal ${RV_MAX_SEC} detik — rekam ulang lebih singkat.`);
  const isMov = /quicktime|\.mov$/i.test(file.type + " " + file.name);
  let blob = file, ext = "mp4", mime = file.type || "video/mp4";
  if (isMov) { const b = await movToMp4(file); if (b) { blob = b; mime = "video/mp4"; } else { ext = "mov"; mime = "video/quicktime"; } }
  else if (/webm/.test(mime)) ext = "webm";
  else blob = new Blob([file], { type: mime });
  const sh = shotsFor(p).find(x => x.id === pend.shot);
  const t = file.lastModified && Math.abs(Date.now() - file.lastModified) < 3600e3 ? file.lastModified : Date.now();
  const nk = saveVideo({ blob, mime, ext, dur: m.dur || 0, t, title: `${p.nama} · ${sh ? sh.t : "Video tambahan"} · ${stageName(pend.st)}`,
    room: p.id, st: pend.st, shot: pend.shot, nostamp: true, native: true },
    `Video Kamera HP tersimpan (${(m.dur || 0).toFixed(1)} dtk, ${(blob.size / 1048576).toFixed(1)} MB).${(() => { const nx = shotsFor(p).find(x => x.id !== pend.shot && !roomClips(p.id, pend.st).some(([, c]) => c.shot === x.id)); return nx ? " Berikutnya: " + nx.t + "." : ""; })()}`);
  if (pend.replace && pend.shot) { dropShot(p, pend.st, pend.shot, nk); render(); }
});

// Label sudut & pilihan "pakai di video utuh" untuk klip yang sudah direkam (mis. sebelum ada arahan sudut)
$("rvList").addEventListener("change", e => {
  const gd = e.target.closest("[data-rvged]");
  if (gd) { const p = paket.find(x => x.id === gd.dataset.rvged); if (!p) return;
    p.gedung = gd.value || undefined; saveState(); cloudSoon(1500); renderRoomVid();
    return toast(p.gedung ? `${p.nama} satu gedung dengan ${paket.find(x => x.id === p.gedung).nama}: cukup 4 video ruangan.` : `${p.nama} gedung sendiri: 8 video.`); }
  const sh = e.target.closest("[data-rvshot]"), use = e.target.closest("[data-rvuse]");
  if (sh) {
    const v = videos.get(sh.dataset.rvshot); if (!v) return;
    v.shot = sh.value || undefined;
    { const p0 = paket.find(x => x.id === v.room), s0 = p0 && shotOf(p0, v);
      if (p0) v.title = `${p0.nama} · ${s0 ? s0.t : "Video tambahan"} · ${stageName(v.st)}`; }
    // urutan & nama file di Drive (01, 02, … + sudut) ikut berubah untuk seluruh klip ruangan ini
    roomClips(v.room, v.st).forEach(([kk, c]) => { if (c.gid) c.metaDirty = true; persistVid(kk); });
    const p = paket.find(x => x.id === v.room);
    toast(v.shot ? `Ditandai: ${shotOf(p, v).t}. Urutan video disusun ulang.` : "Ditandai sebagai video tambahan.");
    render(); cloudSoon(2000);
  }
  if (use) {
    const v = videos.get(use.dataset.rvuse); if (!v) return;
    v.skip = !use.checked || undefined; persistVid(use.dataset.rvuse);
    toast(use.checked ? "Video ini dipakai di video utuh." : "Video ini dilewati di video utuh (file aslinya tetap ada untuk Drive).");
  }
});
function recordRoom(p, st, forceId) {
  if (!profil.nama) { toast("Isi nama sekolah dan NPSN dulu."); return; }
  refreshGps();
  const clipNo = () => roomClips(p.id, st).length + 1;
  const extra = { s: "Tambahan", t: "Video tambahan", fig: "ruang", d: "Semua sudut wajib sudah lengkap. Rekam bagian lain yang perlu ditunjukkan, atau tutup kamera (✕)." };
  const forced = forceId ? shotsFor(p).find(x => x.id === forceId) : null;
  const shot = () => forced || nextShot(p, st) || extra;
  KKAVid.openRecorder({
    title: `${p.nama} · ${stageName(st)}`, titleFn: () => forced ? `${p.nama} · ${forced.t}` : `${p.nama} · ${rvDone(p, st) + 1 <= rvNeed(p) ? rvDone(p, st) + 1 + "/" + rvNeed(p) : "+"} ${shot().t}`,
    shotFn: shot,
    multi: !forced, minSec: RV_MIN_SEC, maxSec: RV_MAX_SEC, stampMode: vidStamp, horizon: vidHorizon, quality: vidQuality,
    audio: vidAudio, idLine: `${profil.nama || "-"} · NPSN ${profil.npsn || "-"}`, zone: zoneLabel, gps: currentGps, tag: "VIDEO PER RUANGAN" + (isDS(st) && st !== dsOf(Date.now()) ? " · WAKTU INPUT MANUAL" : ""),
    address: vidAddress,
    onSaved: v => {
      const n = clipNo(), sh = shot();
      let nk; nk = saveVideo({ ...v, title: `${p.nama} · ${sh.t} · ${stageName(st)}`, room: p.id, st, shot: sh === extra ? undefined : sh.id },
        forced ? `${sh.t} tersimpan.` : rvDone(p, st) >= rvNeed(p) ? `Video tersimpan. ${p.nama} sudah lengkap ${rvNeed(p)} video — boleh tutup kamera (✕).` : `Video ${rvDone(p, st)}/${rvNeed(p)} tersimpan. Berikutnya: ${(shotsFor(p).find(x => x.id !== sh.id && !roomClips(p.id, st).some(([, c]) => c.shot === x.id)) || extra).t}.`);
      if (forced) { dropShot(p, st, forced.id, nk); render(); }
    },
    onError: m => toast(m),
    onUnsupported: () => toast("Perekam di aplikasi tidak didukung HP ini."),
  });
}

$("rvList").addEventListener("click", e => {
  const r = e.target.closest("[data-rvrec]"), sh = e.target.closest("[data-rvshare]"), pl = e.target.closest("[data-rvplay]");
  const pastDay = () => isDS(rvSt()) && rvSt() !== dsOf(Date.now());
  const PAST = null; // tanggal lampau boleh: stamp diberi tanda "waktu input manual"
  if (r) { if (pastDay()) toast("Tanggal lampau: tanggal rekaman sebenarnya hari ini, jadi stamp ditandai \"waktu input manual\"."); const p = paket.find(x => x.id === r.dataset.rvrec); if (p) recordRoom(p, rvSt()); }
  const dsh = e.target.closest("[data-rvdelshot]");
  if (dsh) {
    if (!dsh.dataset.armed) { dsh.dataset.armed = 1; dsh.textContent = "Yakin hapus? Ketuk lagi"; setTimeout(() => { if (dsh.isConnected) { delete dsh.dataset.armed; dsh.textContent = "🗑 Hapus video ini"; } }, 3500); return; }
    const [pid, sid] = dsh.dataset.rvdelshot.split("|"), p = paket.find(x => x.id === pid), n = p ? roomClips(p.id, rvSt()).filter(([, v]) => v.shot === sid).length : 0;
    if (p) { dropShot(p, rvSt(), sid, null); natPending = null; render(); toast(`${n} video dihapus (${(shotOf(p, { shot: sid }) || {}).t || "sudut"}). Ketuk sudutnya lagi untuk merekam yang baru.`); }
    return;
  }
  const pk = e.target.closest("[data-rvpick]"), one = e.target.closest("[data-rv1]");
  if (pk) { const [pid, sid] = pk.dataset.rvpick.split("|"), p = paket.find(x => x.id === pid); if (p) { if (pastDay()) toast("Tanggal lampau: stamp (bila dicentang) ditandai \"waktu input manual\"."); natPanel(p, rvSt(), sid); } return; }
  if (one) { const [pid, sid] = one.dataset.rv1.split("|"), p = paket.find(x => x.id === pid); natPending = null; $("rvList").querySelectorAll(".rvnat").forEach(x => x.remove()); if (p) recordRoom(p, rvSt(), sid); return; }
  const nat = e.target.closest("[data-rvnat]"), go = e.target.closest("[data-natgo]");
  if (nat) { const p = paket.find(x => x.id === nat.dataset.rvnat); if (p) natPanel(p, rvSt()); }
  if (go) natInput.click();
  if (e.target.closest("[data-natx]")) { natPending = null; e.target.closest(".rvnat").remove(); }
  if (sh) {
    const ver = sh.dataset.ver || "stamp", p = paket.find(x => x.id === sh.dataset.rvshare), st = rvSt();
    const clips = [...gedClips(p, st), ...roomClips(p.id, st)].map(([k, v], i) => [k, v, i]).filter(([, v]) => verBlob(v, ver));
    if (!clips.length) return toast(`Belum ada video versi ${ver}.`);
    if (rvDone(p, st) < rvNeed(p)) toast(`Baru ${rvDone(p, st)} dari ${rvNeed(p)} video wajib. Lengkapi dulu bila bisa.`);
    if (ver === "stamp" && clips.some(([, v]) => v.plain || v.nostamp)) toast("Ini versi ber-stamp. Untuk laporan, unggah versi asli (tombol Unggah ke Drive).");
    const files = clips.map(([, v, i]) => new File([verBlob(v, ver)], rvName(p, i, v, ver), { type: v.mime || v.blob.type, lastModified: v.t }));
    if (!navigator.share || !navigator.canShare || !navigator.canShare({ files: files.slice(0, 10) })) return toast("HP/browser ini belum mendukung kirim langsung ke Drive.");
    navigator.share({ files: files.slice(0, 10), title: `${p.nama} · ${rvFolder(st)}` }).then(() => {
      const now = Date.now(); clips.slice(0, 10).forEach(([k, v]) => { if (ver === "polos" && v.plain) v.upPlain = now; else v.up = now; persistVid(k); });
      render(); toast(`${Math.min(files.length, 10)} video ${p.nama} (${ver}) dibagikan. Pastikan masuk folder ${rvFolder(st)} › ${p.nama}.`);
    }).catch(er => { if (er && er.name !== "AbortError") toast("Gagal membuka menu Bagikan: " + er.message); });
  }
  if (pl) { // putar klip di dalam kartu ruang, dengan tombol hapus bila klip keliru
    const k = pl.dataset.rvplay, v = videos.get(k), card = pl.closest(".rvroom"); if (!v) return;
    const rp = paket.find(x => x.id === v.room) || { nama: "", grup: "" };
    if (!v.url) v.url = URL.createObjectURL(v.blob);
    card.querySelectorAll(".rvclip").forEach(b => b.classList.toggle("on", b === pl));
    let box = card.querySelector(".rvplay");
    if (!box) { box = document.createElement("div"); box.className = "rvplay"; card.querySelector(".rvclips").after(box); }
    if (v.plain && !v.purl) v.purl = URL.createObjectURL(v.plain);
    box.innerHTML = `<video src="${v.url}" controls autoplay playsinline></video>
      ${v.plain ? `<div class="seg"><button type="button" class="on" data-rvver="${v.url}">Dengan stamp</button><button type="button" data-rvver="${v.purl}">Polos</button></div>` : ""}
      <div class="rvedit">
        <label class="f">Sudut video ini<select data-rvshot="${esc(k)}"><option value="">— Tambahan / belum ditentukan —</option>
          ${[...shotsFor(rp), ...RV_OLD.filter(x => x.id === v.shot)].map(x => `<option value="${x.id}" ${v.shot === x.id ? "selected" : ""}>${esc(x.t)}</option>`).join("")}</select></label>
        <label class="chk"><input type="checkbox" data-rvuse="${esc(k)}" ${v.skip ? "" : "checked"}> Pakai di video utuh</label>
      </div>
      <div class="acts"><button class="btn" type="button" data-rvdl="${esc(k)}">Simpan ke galeri</button><button class="btn ghost" type="button" data-rvdel="${esc(k)}">Hapus video ${pl.firstChild.textContent}</button></div>`;
  }
  const vb = e.target.closest("[data-rvver]");
  if (vb) { const box = vb.closest(".rvplay"); box.querySelector("video").src = vb.dataset.rvver; box.querySelector("video").play().catch(() => {});
    box.querySelectorAll("[data-rvver]").forEach(b => b.classList.toggle("on", b === vb)); }
  const dl = e.target.closest("[data-rvdl]"), del = e.target.closest("[data-rvdel]");
  if (dl) { const v = videos.get(dl.dataset.rvdl), nm = clean(v.title || "video");
    saveToGallery(vidItems(dl.dataset.rvdl, `${nm}.${v.ext || "mp4"}`), "Simpan video"); }
  if (del) {
    if (!del.dataset.armed) { del.dataset.armed = 1; del.textContent = "Yakin hapus?"; setTimeout(() => { if (del.isConnected) { delete del.dataset.armed; del.textContent = "Hapus"; } }, 3000); return; }
    const k = del.dataset.rvdel, v = videos.get(k); if (v && v.url) URL.revokeObjectURL(v.url); if (v && v.purl) URL.revokeObjectURL(v.purl);
    cloudForget(v); videos.delete(k); dbPut(k, null); render(); toast("Video dihapus. Nomor video berikutnya menyesuaikan.");
  }
});
function vidAddress(g) {
  if (profil.alamat && profil.alamat.trim()) return profil.alamat.trim();
  if (!g || !window.KKAGeo) return profil.wil || "";
  const c = KKAGeo.cached(g.lat, g.lng);
  if (!c && navigator.onLine && !vidAddrBusy) { vidAddrBusy = true; KKAGeo.reverse(g.lat, g.lng).finally(() => (vidAddrBusy = false)); }
  return c || profil.wil || "";
}
/* ---------- Video dari HP lain: diambil dari Drive saat dibutuhkan ---------- */
let vidFetching = false;
async function fetchVids(keys, why) {
  const miss = keys.filter(k => { const v = videos.get(k); return v && v.remote && !v.blob; });
  if (!miss.length) return true;
  if (!window.GD || !GD.valid) { toast("Video ini masih di Drive. Masuk Google dulu (Pengaturan › Sinkron antar-HP) untuk mengambilnya."); return false; }
  if (vidFetching) { toast("Sedang mengambil video, tunggu sebentar…"); return false; }
  vidFetching = true; let i = 0;
  try {
    for (const k of miss) {
      const v = videos.get(k); i++;
      if (!v.gid) { toast("Video ini belum ada di Drive akun yang sedang dipakai. Ambil dari HP yang merekamnya."); continue; }
      toast(`Mengambil video ${i}/${miss.length} dari Drive… (${(((v.size || 0) + (v.sizeP || 0)) / 1048576).toFixed(1)} MB)`);
      let blob = await GD.download(v.gid), plain = v.gidP ? await GD.download(v.gidP) : undefined;
      if (window.KKAFix) { if (await KKAFix.needsFix(blob)) blob = await KKAFix.fix(blob, v.dur); if (plain && await KKAFix.needsFix(plain)) plain = await KKAFix.fix(plain, v.dur); }
      Object.assign(v, { blob, plain, mime: blob.type || v.mime, remote: undefined, fixed: 1 }); persistVid(k);
    }
    render(); toast(why || `${miss.length} video siap.`); return true;
  } catch (e) { toast("Gagal mengambil video: " + e.message); return false; }
  finally { vidFetching = false; }
}
// Tombol yang butuh isi video: ambil dulu dari Drive. Putar → langsung diputar; bagikan/simpan → ketuk lagi (izin menu Bagikan harus dari ketukan).
function vidKeysOf(el) {
  const d = el.dataset;
  if (d.rvshare) return roomClips(d.rvshare, rvSt()).map(([k]) => k);
  return [d.rvplay || d.rvdl || d.vshare || d.vdl || d.vfetch].filter(Boolean);
}
["rvList", "vidList"].forEach(id => $(id).addEventListener("click", async e => {
  const el = e.target.closest("[data-rvplay],[data-rvdl],[data-rvshare],[data-vshare],[data-vdl],[data-vfetch]");
  if (!el) return;
  const keys = vidKeysOf(el);
  if (!keys.some(k => { const v = videos.get(k); return v && v.remote && !v.blob; })) return;
  e.stopImmediatePropagation(); e.preventDefault();
  const play = el.dataset.rvplay || el.dataset.vfetch;
  if (await fetchVids(keys, play ? "Video siap." : "Video sudah diambil dari Drive. Ketuk tombolnya sekali lagi.") && el.dataset.rvplay) {
    const again = $("rvList").querySelector(`[data-rvplay="${CSS.escape(el.dataset.rvplay)}"]`); if (again) again.click();
  }
}, true));
$("cloudVidAll").addEventListener("click", () => fetchVids([...videos.keys()], "Semua video sudah tersimpan di HP ini."));
function renderVid() {
  renderRoomVid();
  $("vidTitleList").innerHTML = [...STAGES.map(st => `Keliling bangunan – ${stageName(st).toLowerCase()}`), "Kegiatan pekerjaan berlangsung", "Serah terima"]
    .map(t => `<option value="${esc(t)}">`).join("");
  const keys = [...videos.keys()].filter(k => !videos.get(k).room).sort((a, b) => videos.get(b).t - videos.get(a).t);
  $("vidList").innerHTML = keys.length ? "" : `<p class="hint empty">Belum ada video. Rekam di lokasi atau buat video laporan dari foto.</p>`;
  $("vidList").innerHTML += keys.map(k => {
    const v = videos.get(k);
    if (v.blob && !v.url) v.url = URL.createObjectURL(v.blob);
    const mb = v.blob ? (v.blob.size / 1048576).toFixed(1) : ((v.size || 0) / 1048576).toFixed(1);
    return `<div class="viditem" data-vkey="${esc(k)}">${v.blob ? `<video src="${v.url}" controls playsinline preload="metadata"></video>`
      : `<button type="button" class="vidremote" data-vfetch="${esc(k)}">☁ Video ada di Drive<small>Ketuk untuk mengambil (${mb} MB)</small></button>`}
      <div class="meta"><b>${esc(v.title || "Video")}</b><small>${tgl(v.t)} ${jam(v.t)} · ${fmtDur(v.dur || 0)} · ${mb} MB${v.plain || v.hasPlain ? " + versi polos" : v.nostamp ? " · polos" : ""}${v.fromGal ? " · dari galeri" : ""}</small>${v.up || v.upPlain || v.gs ? '<small class="okc">✓ Drive</small>' : ""}
        <label class="chk vmix"><input type="checkbox" data-vmix="${esc(k)}"${mixOn(v) ? " checked" : ""}> Masuk video gabungan</label></div>
      <div class="acts advbox">${v.plain || v.hasPlain ? `<button class="btn primary adv" type="button" data-vshare="${esc(k)}">Unggah (stamp)</button><button class="btn primary adv" type="button" data-vshare="${esc(k)}" data-ver="polos">Unggah (polos)</button>`
        : `<button class="btn primary adv" type="button" data-vshare="${esc(k)}">Unggah ke Drive</button>`}
      <button class="btn" type="button" data-vdl="${esc(k)}">Simpan ke galeri</button>
      <button class="btn" type="button" data-vlogo="${esc(k)}">✨ Tambah logo / musik</button>
      <button class="btn ghost adv" type="button" data-vren="${esc(k)}">✏️ Judul</button>
      <button class="btn ghost" type="button" data-vdel="${esc(k)}">Hapus</button><button class="btn ghost morebtn" type="button">⋯ Lainnya</button></div></div>`;
  }).join("");
  renderMkVid();
  // Daftar judul kegiatan untuk video gabungan (centang dipertahankan saat tampilan diperbarui)
  { const box = $("mkKeg"), had = box.dataset.init === "1", was = new Set([...box.querySelectorAll("input:checked")].map(i => i.value)),
      known = new Set([...box.querySelectorAll("input")].map(i => i.value));
    box.innerHTML = kegGroups(kegKeys()).map(([f, ks]) => `<label><input type="checkbox" value="${esc(f)}"${!had || was.has(f) || !known.has(f) ? " checked" : ""}> ${esc(f)} <small>(${ks.length})</small></label>`).join("")
      || `<p class="hint" style="margin:0">Belum ada foto kegiatan.</p>`;
    box.dataset.init = "1"; }
  try { const fm = localStorage.getItem("kka-mkfmt"); if (fm && !$("mkFmt").dataset.init) { $("mkFmt").value = fm; } $("mkFmt").dataset.init = "1"; } catch (e) {}
  // Pilihan isi video laporan
  const sel = $("mkScope"), prev = sel.value;
  const rvSts = STAGES.filter(st => paket.some(p => roomClips(p.id, st).length));
  const rvDays = [...new Set([...videos.values()].filter(v => v.room && isDS(v.st)).map(v => v.st))].sort((a, b) => b - a);
  const dayName = st => (st === dsOf(Date.now()) ? `hari ini (${dsLong(st)})` : `tanggal ${dsLong(st)}`);
  const rvOpts = [...(keys.length ? [["vb", "Gabungan video pilihan (rekaman bebas & dari galeri)"]] : []),
    ...rvDays.map(st => ["rv:0~" + st, `Video ruangan 0% → ${dayName(st)} (sebelum & sekarang)`]),
    ...rvSts.filter(st => st > 0).map(st => ["rv:0~" + st, `Video ruangan 0% → ${stageName(st)} (sebelum & sekarang)`]),
    ["rv:all", "Gabungan video ruangan – semua tahap (0% → 100%)"], ...rvSts.map(st => ["rv:" + st, `Gabungan video ruangan – ${stageName(st)}`]),
    ...rvDays.map(st => ["rv:" + st, `Gabungan video ruangan – ${dayName(st)}`])];
  const phOpts = [["ba", "Sebelum – proses – sesudah per ruangan (before–after)"], ["keg", "Foto kegiatan (pilih judul, bisa diselingi video)"], ["cmp", "Foto: perbandingan semua tahap per ruang (0% → 100%)"], ...STAGES.map(st => [String(st), `Foto ${stageName(st)}`])];
  sel.innerHTML = `<option value="own">✋ Susun sendiri: pilih & urutkan foto/video</option><optgroup label="Satu video utuh dari rekaman">${rvOpts.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("")}</optgroup>`
    + `<optgroup label="Dari foto">${phOpts.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("")}</optgroup>`;
  if (!prev && rvSts.length) sel.value = "rv:all";
  if (prev) sel.value = prev;
  updateEstimate();
}
$("vidList").addEventListener("change", e => {
  const mx = e.target.closest("[data-vmix]"); if (!mx) return;
  const v = videos.get(mx.dataset.vmix); if (!v) return;
  if (mx.checked) { const sel = freeVids().filter(([kk, vv]) => kk !== mx.dataset.vmix && mixOn(vv)); renumber(sel); v.ord = sel.length; } else v.ord = undefined;
  v.mix = mx.checked; persistVid(mx.dataset.vmix); renderMkVid(); updateEstimate();
});
$("vidList").addEventListener("click", e => {
  const rn = e.target.closest("[data-vren]"), rs = e.target.closest("[data-vrensave]");
  if (rn) {
    const k = rn.dataset.vren, v = videos.get(k), item = rn.closest(".viditem");
    item.querySelectorAll(".vren").forEach(x => x.remove());
    const box = document.createElement("div"); box.className = "vren";
    box.innerHTML = `<input type="text" list="vidTitleList" value="${esc(v.title || "")}" aria-label="Judul video"><button class="btn primary" type="button" data-vrensave="${esc(k)}">Simpan judul</button>`;
    item.querySelector(".acts").before(box); box.querySelector("input").focus(); box.querySelector("input").select();
    return;
  }
  if (rs) {
    const k = rs.dataset.vrensave, v = videos.get(k), t = rs.previousElementSibling.value.trim();
    if (!t) return toast("Judul tidak boleh kosong.");
    if (t !== v.title) { v.title = t; if (v.gid) v.metaDirty = true; persistVid(k); cloudSoon(1500); }
    render(); toast(`Judul diganti: "${t}".`); return;
  }
  const lg = e.target.closest("[data-vlogo]"), dg = e.target.closest("[data-vdeco]");
  if (lg) { // panel pilihan: pembuka logo, musik, suara asli
    const k = lg.dataset.vlogo, item = lg.closest(".viditem");
    const old = item.querySelector(".vdeco"); if (old) { old.remove(); return; }
    const box = document.createElement("div"); box.className = "vdeco";
    box.innerHTML = `<label class="chk"><input type="checkbox" class="dLogo"${profil.logo ? " checked" : ""}> Pembuka animasi logo sekolah${profil.logo ? "" : " (logo belum diunggah — akan diminta)"}</label>
      <label class="f">Musik latar<select class="dMusic"><option value="none">Tanpa musik</option><option value="semangat">🎵 Semangat</option><option value="tenang">🎵 Tenang</option><option value="megah">🎵 Megah</option>${musicFile ? `<option value="file">📁 ${esc(musicFile.name)}</option>` : ""}</select></label>
      <label class="f">Suara asli video<select class="dOrig"><option value="keep">Tetap terdengar (musik pelan di belakang)</option><option value="mix">Sama keras dengan musik</option><option value="mute">Dimatikan (musik saja)</option></select></label>
      <button class="btn primary" type="button" data-vdeco="${esc(k)}">🎬 Buat video baru</button>
      <small>Video asli tetap disimpan. Lama proses = panjang video${profil.logo ? " + 9 detik logo" : ""}; layar harus tetap menyala.</small>`;
    box.querySelector(".dMusic").value = "semangat"; // bawaan: ada musik
    try { const mv = localStorage.getItem("kka-music"); if (mv && MUSIC_GEN.includes(mv)) box.querySelector(".dMusic").value = mv; } catch (er) {}
    item.querySelector(".acts").after(box); return;
  }
  if (dg) {
    KKAVid.unlockAudio();
    const box = dg.closest(".vdeco"), music = box.querySelector(".dMusic").value, orig = box.querySelector(".dOrig").value;
    const opt = { logo: box.querySelector(".dLogo").checked, music: MUSIC_GEN.includes(music) ? { kind: "gen", style: music } : music === "file" && musicFile ? { kind: "file", blob: musicFile.blob } : null, orig };
    if (!opt.logo && !opt.music) return toast("Pilih pembuka logo atau musik dulu.");
    addLogoIntro(dg.dataset.vdeco, opt); return;
  }
  const sh = e.target.closest("[data-vshare]"), dl = e.target.closest("[data-vdl]"), del = e.target.closest("[data-vdel]");
  if (sh) {
    const k = sh.dataset.vshare, v = videos.get(k), polos = sh.dataset.ver === "polos" && v.plain;
    const f = new File([polos ? v.plain : v.blob], polos ? vidName(k).replace(/(\.\w+)$/, " - polos$1") : vidName(k), { type: v.mime || v.blob.type, lastModified: v.t });
    if (!navigator.canShare || !navigator.canShare({ files: [f] })) return toast("HP/browser ini belum mendukung kirim langsung. Ketuk Unduh, lalu unggah lewat aplikasi Drive.");
    navigator.share({ files: [f], title: v.title }).then(() => { if (polos) v.upPlain = Date.now(); else v.up = Date.now(); persistVid(k); render(); toast("Video dibagikan. Periksa di Google Drive."); })
      .catch(er => { if (er && er.name !== "AbortError") toast("Gagal membuka menu Bagikan: " + er.message); });
  }
  if (dl) { const k = dl.dataset.vdl, v = videos.get(k);
    saveToGallery(vidItems(k, vidName(k)), "Simpan video"); }
  if (del) {
    if (!del.dataset.armed) { del.dataset.armed = 1; del.textContent = "Yakin hapus?"; setTimeout(() => { if (del.isConnected) { delete del.dataset.armed; del.textContent = "Hapus"; } }, 3000); return; }
    const k = del.dataset.vdel, v = videos.get(k); if (v && v.url) URL.revokeObjectURL(v.url);
    cloudForget(v); videos.delete(k); dbPut(k, null); render(); toast("Video dihapus.");
  }
});

// Rekam video di lokasi
$("vidRec").addEventListener("click", () => {
  const title = $("vidTitle").value.trim() || `Keliling bangunan – ${stageName(0).toLowerCase()}`;
  if (!profil.nama) { toast("Isi nama sekolah dan NPSN dulu."); return; }
  refreshGps();
  KKAVid.openRecorder({
    title, stampMode: "both", horizon: vidHorizon, quality: vidQuality, audio: vidAudio, idLine: `${profil.nama || "-"} · NPSN ${profil.npsn || "-"}`, zone: zoneLabel, gps: currentGps, tag: "VIDEO DOKUMENTASI",
    address: vidAddress,
    onSaved: v => saveVideo({ ...v, title }),
    onError: m => toast(m),
    onUnsupported: () => { toast("Perekam di aplikasi tidak didukung HP ini. Memakai kamera video bawaan (tanpa cap)."); $("vidPicker").dataset.title = title; $("vidPicker").value = ""; $("vidPicker").click(); },
  });
});
$("vidPicker").addEventListener("change", e => {
  const f = e.target.files && e.target.files[0]; if (!f) return;
  const v = document.createElement("video"); v.preload = "metadata"; v.src = URL.createObjectURL(f);
  v.onloadedmetadata = () => { URL.revokeObjectURL(v.src); saveVideo({ blob: f, mime: f.type, ext: (f.name.split(".").pop() || "mp4").toLowerCase(), dur: v.duration || 0, t: takenTime(f), title: e.target.dataset.title || "Video" }); };
  v.onerror = () => saveVideo({ blob: f, mime: f.type, ext: "mp4", dur: 0, t: takenTime(f), title: e.target.dataset.title || "Video" });
});

// Unggah video dari galeri HP (satu atau beberapa), diberi judul dari kolom Judul video
$("vidGalBtn").addEventListener("click", () => { $("vidGal").value = ""; $("vidGal").click(); });
$("vidGal").addEventListener("change", async e => {
  const files = [...(e.target.files || [])]; e.target.value = "";
  if (!files.length) return;
  const title = $("vidTitle").value.trim() || "Video dari galeri";
  let ok = 0, bad = 0;
  for (const [i, file] of files.entries()) {
    toast(`Memeriksa video ${i + 1}/${files.length}…`);
    const m = await videoMeta(file);
    if (!m) { bad++; continue; }
    const isMov = /quicktime|\.mov$/i.test(file.type + " " + file.name);
    let ext = (file.name.split(".").pop() || "mp4").toLowerCase(), mime = file.type || "video/mp4", blob;
    try { blob = new Blob([await file.arrayBuffer()], { type: mime }); } catch (er) { bad++; continue; } // salin isinya: file galeri hanya "dipinjam"
    if (isMov) { const b = await movToMp4(blob); if (b) { blob = b; mime = "video/mp4"; ext = "mp4"; } else { ext = "mov"; mime = "video/quicktime"; } }
    else if (!/^(mp4|webm|3gp|mkv)$/.test(ext)) ext = /webm/.test(mime) ? "webm" : "mp4";
    const k = saveVideo({ blob, mime, ext, dur: m.dur || 0, t: takenTime(file), title: files.length > 1 ? `${title} (${i + 1})` : title, nostamp: true, fromGal: true },
      `Video dari galeri tersimpan (${fmtDur(m.dur || 0)}, ${(blob.size / 1048576).toFixed(1)} MB).`);
    videos.get(k).gal = Date.now(); persistVid(k); // sudah ada di galeri: tidak disimpan dua kali
    ok++;
  }
  render();
  toast(`${ok} video dari galeri ditambahkan dengan judul "${title}".${bad ? ` ${bad} video tidak bisa dibaca (di iPhone pilih format "Paling Kompatibel").` : ""} Ketuk ✏️ Judul untuk mengganti.`);
});
// Video gabungan dari video bebas/galeri: yang dicentang "Masuk video gabungan" (bawaan: semua kecuali hasil gabungan/laporan)
const isReportVid = v => v.report || /^Video (utuh|laporan|gabungan)/.test(v.title || "");
const mixOn = v => (v.mix !== undefined ? v.mix : !isReportVid(v));
// Urutan: nomor urut pilihan pengguna (▲▼) bila ada, selain itu menurut waktu lalu judul
const mixOrder = (a, b) => (a[1].ord ?? 1e15) - (b[1].ord ?? 1e15) || a[1].t - b[1].t || (a[1].title || "").localeCompare(b[1].title || "", "id", { numeric: true });
// cakupan video ruangan: "rv:all" (semua persen), "rv:<st>" (satu tahap), "rv:0~<st>" (0% → tahap/tanggal itu)
const rvScopeSts = sc => sc === "rv:all" ? STAGES : sc.startsWith("rv:0~") ? [0, +sc.slice(5)] : [+sc.split(":")[1]];
const stBadge = st => (st === 0 ? "0% · KONDISI AWAL" : st === 100 ? "100% · SELESAI" : isDS(st) ? (st === dsOf(Date.now()) ? "HARI INI · " : "") + dsShort(st).toUpperCase() : `PROGRES ${pn(st)}%`);
const freeVids = () => [...videos.entries()].filter(([, v]) => !v.room).sort(mixOrder);
const mixKeys = () => freeVids().filter(([, v]) => mixOn(v)).map(([k]) => k);
/* Susun video gabungan: ketuk video sesuai urutan (yang diketuk pertama = bagian 1), ketuk lagi untuk melepas.
   Video yang dipilih tampil di atas dengan nomor urut; ▲▼ untuk menggeser. */
function renderMkVid() {
  const all = freeVids(), sel = all.filter(([, v]) => mixOn(v)), rest = all.filter(([, v]) => !mixOn(v));
  const row = ([k, v], n) => `<li class="${n ? "" : "off"}" data-mkv="${esc(k)}">
    <span class="no">${n || "+"}</span>
    ${v.url ? `<video class="th" src="${v.url}#t=0.5" muted playsinline preload="metadata"></video>` : `<span class="th">☁</span>`}
    <span class="t"><b>${esc(v.title || "Video")}</b><small>${fmtDur(v.dur || 0)}</small></span>
    ${n ? `<span class="mv"><button type="button" data-mkup="${n - 1}" ${n > 1 ? "" : "disabled"} aria-label="Naikkan">▲</button><button type="button" data-mkdn="${n - 1}" ${n < sel.length ? "" : "disabled"} aria-label="Turunkan">▼</button></span>` : "<span></span>"}</li>`;
  $("mkVid").innerHTML = sel.map((e, i) => row(e, i + 1)).join("")
    + (rest.length ? `<li class="sep">Belum dipakai — ketuk untuk menambahkan sebagai bagian berikutnya</li>` + rest.map(e => row(e, 0)).join("") : "")
    || `<li class="sep">Belum ada video bebas. Unggah dari galeri atau rekam dulu.</li>`;
}
const renumber = list => list.forEach(([k, v], n) => { if (v.ord !== n) { v.ord = n; persistVid(k); } });
function mkVidChanged() { renderMkVid(); updateEstimate(); renderVidChecks(); }
function renderVidChecks() { $("vidList").querySelectorAll("[data-vmix]").forEach(b => { const v = videos.get(b.dataset.vmix); if (v) b.checked = mixOn(v); }); }
$("mkVid").addEventListener("click", e => {
  const up = e.target.closest("[data-mkup]"), dn = e.target.closest("[data-mkdn]");
  const sel = freeVids().filter(([, v]) => mixOn(v));
  if (up || dn) {
    const i = +(up ? up.dataset.mkup : dn.dataset.mkdn), j = up ? i - 1 : i + 1;
    if (j < 0 || j >= sel.length) return;
    [sel[i], sel[j]] = [sel[j], sel[i]]; renumber(sel); return mkVidChanged();
  }
  const li = e.target.closest("li[data-mkv]"); if (!li) return;
  const k = li.dataset.mkv, v = videos.get(k);
  if (mixOn(v)) { v.mix = false; v.ord = undefined; persistVid(k); renumber(sel.filter(([kk]) => kk !== k)); }
  else { renumber(sel); v.mix = true; v.ord = sel.length; persistVid(k); toast(`Ditambahkan sebagai bagian ${sel.length + 1}.`); }
  mkVidChanged();
});
$("mkVidAll").addEventListener("click", () => { // semua, urut menurut waktu rekam
  const all = [...videos.entries()].filter(([, v]) => !v.room).sort((a, b) => a[1].t - b[1].t || (a[1].title || "").localeCompare(b[1].title || "", "id", { numeric: true }));
  all.forEach(([k, v], n) => { v.mix = true; v.ord = n; persistVid(k); }); mkVidChanged();
});
$("mkVidNone").addEventListener("click", () => { freeVids().forEach(([k, v]) => { v.mix = false; v.ord = undefined; persistVid(k); }); mkVidChanged();
  toast("Kosong. Sekarang ketuk video satu per satu sesuai urutan: yang pertama diketuk jadi bagian 1."); });

/* Deteksi otomatis sebelum / proses / sesudah satu ruangan dari semua fotonya (tahap persen & tanggal):
   SEBELUM = foto 0% (atau kelompok paling awal), SESUDAH = foto 100% (atau kelompok paling akhir),
   PROSES = kelompok di antaranya (1 foto per kelompok, utamakan tampak depan, maks. 6). */
const BA_FIRST = ["depan", "serongkanan", "hkanan", "hkiri", "sampingkanan", "samping", "sampingkiri", "serongkiri", "belakang", "ruang", "dalam"];
const baSide = ak => (/serong|samping/.test(ak) ? "samping" : ak === "ruang" || ak === "dalam" ? "dalam" : ak); // sudut 0% ↔ sudut progres
function baRoom(pid) {
  const ks = [...photos.keys()].filter(k => !k.startsWith("#") && parseKey(k).pid === pid && photos.get(k) && !photos.get(k).bad);
  if (ks.length < 2) return null;
  const groups = new Map(); ks.forEach(k => { const st = parseKey(k).st; if (!groups.has(st)) groups.set(st, []); groups.get(st).push(k); });
  const tOf = g => Math.min(...g.map(k => photos.get(k).t || 0));
  const order = [...groups].sort((a, b) => (a[0] === 0 ? -1 : b[0] === 0 ? 1 : a[0] === 100 ? 1 : b[0] === 100 ? -1 : tOf(a[1]) - tOf(b[1])));
  if (order.length < 2) return null;
  const rank = k => { const i = BA_FIRST.indexOf(parseKey(k).ak); return i < 0 ? 99 : i; };
  const pick = (g, n) => g.slice().sort((a, b) => rank(a) - rank(b)).slice(0, n);
  const bg = order[0][1], ag = order[order.length - 1][1], mid = order.slice(1, -1).slice(-6);
  const before = pick(bg, 2), after = pick(ag, 2), proc = mid.map(([, g]) => pick(g, 1)[0]);
  // pasangan perbandingan: sudut yang sama (depan↔depan, serong↔samping, dst.), selain itu foto pertama masing-masing
  let pair = null;
  for (const b of bg.slice().sort((x, y) => rank(x) - rank(y))) { const a = ag.find(k => baSide(parseKey(k).ak) === baSide(parseKey(b).ak)); if (a) { pair = [b, a]; break; } }
  if (!pair) pair = [before[0], after[0]];
  return { before, proc, after, pair };
}
// Video laporan otomatis dari foto
function reportScenes(scope, sec) {
  const sc = [];
  const school = profil.nama || "Sekolah";
  const head = (kicker, title, lines, d = 3) => sc.push({ type: "title", kicker, title, lines, sec: d });
  const badgeColor = st => (st === 0 ? "#f0a050" : st === 100 ? "#4cc27e" : "#f2b705");
  if (scope.startsWith("rv")) { // gabungan video per ruangan → satu video utuh (untuk media sosial)
    const all = scope === "rv:all" || scope.startsWith("rv:0~"), stages = rvScopeSts(scope);
    const clipSec = $("mkClip").value;
    head("DOKUMENTASI REVITALISASI SD 2026", school, [idLine().replace(school + "  ·  ", ""),
      scope.startsWith("rv:0~") ? `Sebelum (0%) dan sekarang (${isDS(stages[1]) ? dsLong(stages[1]) : stageName(stages[1])})` : all ? "Perjalanan pembangunan per ruangan: 0% → 100%" : `Video per ruangan · ${isDS(stages[0]) ? dsLong(stages[0]) : stageName(stages[0])}`]);
    for (const p of paket) {
      const groups = stages.map(st => [st, roomClips(p.id, st)]).filter(([, c]) => c.some(([, v]) => !v.skip));
      if (!groups.length) continue;
      head(p.grup.toUpperCase(), p.nama, [all ? `Tahap: ${groups.map(([st]) => (isDS(st) ? dsShort(st) : pn(st) + "%")).join(" → ")}` : isDS(stages[0]) ? dsLong(stages[0]) : stageName(stages[0])], 2);
      for (const [st, clips] of groups) clips.filter(([, v]) => !v.skip).forEach(([, v], i) => {
        const d = Math.max(1, v.dur || RV_MAX_SEC), sec = clipSec === "full" ? d : Math.min(d, +clipSec);
        const sh = shotOf(p, v);
        sc.push({ type: "clip", blob: ($("mkVer").value === "polos" && v.plain) || v.blob, sec,
          start: clipSec === "full" ? 0 : Math.min(1, Math.max(0, d - sec)), // lewati 1 detik pertama yang sering goyang
          badge: stBadge(st), badgeColor: badgeColor(st),
          label: `${p.nama}${sh ? " · " + sh.t : ""}` });
      });
    }
  } else if (scope === "own") { // susunan sendiri
    const polos = $("mkVer").value === "polos", clipSec = $("mkClip").value, list = own.filter(ownValid), titles = $("ownTitles").checked;
    head("DOKUMENTASI REVITALISASI SD 2026", $("mkTitle").value.trim() || school, [idLine().replace(school + "  ·  ", "")]);
    let lastRoom = null;
    for (const k of list) {
      const inf = ownInfo(k);
      if (titles && inf.room && inf.room !== lastRoom) { const p = paket.find(x => x.nama === inf.room); head(p ? p.grup.toUpperCase() : "RUANGAN", inf.room, [], 2); }
      lastRoom = inf.room || lastRoom;
      const badge = inf.keg ? "KEGIATAN" : inf.st === null || inf.st === undefined ? "" : stBadge(inf.st), color = inf.st === 0 ? "#f0a050" : inf.st === 100 ? "#4cc27e" : "#f2b705";
      if (inf.vid) { const v = inf.vid, d = Math.max(1, v.dur || RV_MAX_SEC), sec = clipSec === "full" ? d : Math.min(d, +clipSec);
        sc.push({ type: "clip", blob: (polos && v.plain) || v.blob, sec, start: clipSec === "full" ? 0 : Math.min(1, Math.max(0, d - sec)), badge, badgeColor: color, label: inf.label }); }
      else sc.push({ type: "photo", blob: polos && inf.ph.orig && !inf.ph.raw ? inf.ph.orig : inf.ph.blob, badge, badgeColor: color, label: inf.label, sec });
    }
  } else if (scope === "vb") { // gabungan video bebas & video dari galeri, urut waktu
    const clipSec = $("mkClip").value, list = mixKeys();
    head("DOKUMENTASI REVITALISASI SD 2026", $("mkTitle").value.trim() || school, [idLine().replace(school + "  ·  ", ""), `${list.length} video`]);
    for (const k of list) {
      const v = videos.get(k), d = Math.max(1, v.dur || RV_MAX_SEC), sec = clipSec === "full" ? d : Math.min(d, +clipSec);
      sc.push({ type: "clip", blob: ($("mkVer").value === "polos" && v.plain) || v.blob, sec,
        start: clipSec === "full" ? 0 : Math.min(1, Math.max(0, d - sec)), label: v.title || "Video" });
    }
  } else if (scope === "keg") { // foto kegiatan per judul (dipilih), bisa diselingi video pilihan, urut waktu
    const pick = new Set([...$("mkKeg").querySelectorAll("input:checked")].map(i => i.value));
    const polos = $("mkVer").value === "polos", clipSec = $("mkClip").value;
    const items = kegKeys().filter(k => pick.has(kegFolder(photos.get(k)))).map(k => ({ k, t: photos.get(k).t, ph: photos.get(k) }));
    if ($("mkKegVid").checked) mixKeys().forEach(k => items.push({ k, t: videos.get(k).t, v: videos.get(k) }));
    items.sort((a, b) => a.t - b.t);
    const nPh = items.filter(i => i.ph).length, nV = items.length - nPh;
    head("DOKUMENTASI KEGIATAN · REVITALISASI SD 2026", $("mkTitle").value.trim() || school,
      [idLine().replace(school + "  ·  ", ""), `${nPh} foto kegiatan${nV ? ` · ${nV} video` : ""}`]);
    let lastF = null;
    for (const it of items) {
      if (it.ph) {
        const f = kegFolder(it.ph);
        if (f !== lastF) { head("KEGIATAN", it.ph.cap || f, [], 2); lastF = f; }
        sc.push({ type: "photo", blob: (polos && it.ph.orig && !it.ph.raw ? it.ph.orig : it.ph.blob), badge: "KEGIATAN", label: it.ph.cap || "", sec });
      } else {
        const v = it.v, d = Math.max(1, v.dur || RV_MAX_SEC), s2 = clipSec === "full" ? d : Math.min(d, +clipSec); lastF = null;
        sc.push({ type: "clip", blob: (polos && v.plain) || v.blob, sec: s2, start: clipSec === "full" ? 0 : Math.min(1, Math.max(0, d - s2)), label: v.title || "Video" });
      }
    }
  } else if (scope === "ba") { // sebelum – proses – sesudah per ruangan, terdeteksi otomatis dari tahap & tanggal foto
    const polos = $("mkVer").value === "polos", B = ph => (polos && ph.orig && !ph.raw ? ph.orig : ph.blob);
    head("SEBELUM & SESUDAH · REVITALISASI SD 2026", school, ["Perubahan tiap ruangan: sebelum → proses → sesudah"]);
    for (const p of paket) {
      const r = baRoom(p.id); if (!r) continue;
      head(p.grup.toUpperCase(), p.nama, [`Sebelum → ${r.proc.length ? "proses → " : ""}sesudah`], 2);
      r.before.forEach(k => { const q = parseKey(k); sc.push({ type: "photo", blob: B(photos.get(k)), badge: "SEBELUM", badgeColor: "#f0a050", label: `${p.nama} · ${angleOf(q.ak, q.st).l}`, sec }); });
      r.proc.forEach(k => { const q = parseKey(k); sc.push({ type: "photo", blob: B(photos.get(k)), badge: `PROSES · ${stShort(q.st)}`.replace(/ · \d+ \w+$/, ""), badgeColor: "#f2b705", label: `${p.nama} · ${angleOf(q.ak, q.st).l}`, sec }); });
      r.after.forEach(k => { const q = parseKey(k); sc.push({ type: "photo", blob: B(photos.get(k)), badge: "SESUDAH", badgeColor: "#4cc27e", label: `${p.nama} · ${angleOf(q.ak, q.st).l}`, sec }); });
      if (r.pair) sc.push({ type: "compare", blob: B(photos.get(r.pair[0])), blob2: B(photos.get(r.pair[1])), label: `${p.nama} · sebelum ↔ sesudah`, sec: 4.5 });
    }
  } else {
    const stages = scope === "cmp" ? STAGES : [+scope];
    head("DOKUMENTASI REVITALISASI SD 2026", school, [idLine().replace(school + "  ·  ", ""),
      scope === "cmp" ? "Perbandingan kondisi per ruang: 0% → 100%" : stageName(+scope)]);
    for (const p of paket) {
      const rows = [];
      for (const a of ALL_ANGLES) {
        const shots = stages.map(st => [st, photos.get(KEY(p.id, a.k, st))]).filter(([, ph]) => ph);
        if (shots.length) rows.push([angleOf(a.k, shots[shots.length - 1][0]), shots]);
      }
      if (!rows.length) continue;
      const used = [...new Set(rows.flatMap(([, sh]) => sh.map(([st]) => pn(st) + "%")))];
      head(p.grup.toUpperCase(), p.nama, [`Tahap: ${used.join(" → ")}`], 2);
      for (const [a, shots] of rows) for (const [st, ph] of shots)
        sc.push({ type: "photo", blob: ph.blob, badge: st === 0 ? "0% · KONDISI AWAL" : st === 100 ? "100% · SELESAI" : `PROGRES ${pn(st)}%`, badgeColor: badgeColor(st), label: `${p.nama} · ${a.l}`, sec });
    }
  }
  head("REVITALISASI SD 2026", school, [idLine().replace(school + "  ·  ", "")], 3); // tanpa tanggal: video galeri bisa saja rekaman lama
  if (profil.logo && $("mkLogo").checked) sc.unshift({ type: "logo", src: profil.logo, title: school, sub: `NPSN ${profil.npsn || "-"}${profil.wil ? "  ·  " + profil.wil : ""}`, sec: 9 });
  return sc;
}
function updateEstimate() {
  const sc = reportScenes($("mkScope").value || "cmp", +$("mkSec").value);
  const scp = $("mkScope").value || "", keg = scp === "keg", kv = keg && $("mkKegVid").checked;
  const clip = /^(rv|vb)/.test(scp), own = scp === "own";
  $("mkSecWrap").hidden = clip; $("mkClipWrap").hidden = !clip && !kv && !own; $("mkVerWrap").hidden = !clip && !keg && scp !== "ba" && !own;
  $("mkOwnWrap").hidden = !own; if (own) renderOwn();
  $("mkTitleWrap").hidden = scp !== "vb" && !keg && !own; $("mkKegWrap").hidden = !keg; $("mkVidWrap").hidden = scp !== "vb" && !kv;
  renderLogo();
  const n = sc.filter(s => s.type === "clip" || s.type === "photo").length, dur = sc.reduce((a, s) => a + s.sec, 0);
  $("mkEst").textContent = own ? (n ? `${sc.filter(s => s.type === "photo").length} foto + ${sc.filter(s => s.type === "clip").length} video · durasi video ±${fmtDur(dur)}. Pembuatan butuh waktu sama dengan durasinya; biarkan layar menyala.` : "Pilih ruangan di bawah, lalu ketuk foto/video sesuai urutan.")
    : n ? `${keg ? `${sc.filter(s => s.type === "photo").length} foto${kv ? ` + ${sc.filter(s => s.type === "clip").length} video` : ""}` : `${n} ${clip ? "video" : "foto"}`} · durasi video ±${fmtDur(dur)}. Pembuatan butuh waktu sama dengan durasinya; biarkan layar menyala.`
    : keg ? "Centang minimal satu judul kegiatan."
    : $("mkScope").value === "vb" ? "Belum ada video yang dicentang \"Masuk video gabungan\" di daftar Video tersimpan."
    : clip ? "Belum ada video ruangan untuk pilihan ini. Rekam dulu di kartu Video per ruangan." : "Belum ada foto untuk pilihan ini.";
  $("mkBtn").disabled = !n;
}
// Dari layar Kegiatan langsung ke pembuat video dengan isi "Foto kegiatan"
// only: daftar judul yang dicentang (tombol per judul), atau semua judul
function kegToVideo(only) {
  if (!kegKeys().length) return toast("Belum ada foto kegiatan.");
  goScreen("video");
  $("mkScope").value = "keg";
  if (only) {
    $("mkKeg").querySelectorAll("input").forEach(i => (i.checked = only.includes(i.value)));
    $("mkTitle").value = only.length === 1 ? only[0] : "";
  } else $("mkKeg").querySelectorAll("input").forEach(i => (i.checked = true));
  updateEstimate();
  setTimeout(() => { $("mkScope").closest(".card-s").scrollIntoView({ behavior: "smooth", block: "start" }); }, 50);
  toast(only && only.length === 1 ? `Video dari foto "${only[0]}". Pilih format (tegak untuk TikTok/Reels/Status WA), lalu ketuk Buat video.`
    : "Isi video: Foto kegiatan. Centang judul yang mau dipakai, lalu ketuk Buat video.");
}
$("kegToVid").addEventListener("click", () => kegToVideo(null));
/* ---------- Logo sekolah (untuk animasi pembuka video) ----------
   Disimpan kecil (maks. 512 px, PNG agar latar transparan tetap) di profil, jadi ikut tersinkron ke HP lain. */
function renderLogo() {
  const has = !!profil.logo;
  document.querySelectorAll(".logoprev").forEach(i => { i.hidden = !has; if (has) i.src = profil.logo; });
  document.querySelectorAll("[data-logodel]").forEach(b => (b.hidden = !has));
  document.querySelectorAll("[data-logopick]").forEach(b => (b.textContent = has ? "Ganti logo" : "Pilih logo"));
  $("mkLogo").disabled = !has; if (!has) $("mkLogo").checked = false;
  $("mkLogoHint").textContent = has ? "Logo utuh muncul, pecah melayang pelan (slow motion), menyatu kembali dengan hentakan, lalu nama sekolah muncul (±9 detik)." : "Belum ada logo. Ketuk Pilih logo (foto/gambar logo sekolah).";
}
document.addEventListener("click", e => {
  if (e.target.closest("[data-logopick]")) { $("logoFile").value = ""; $("logoFile").click(); }
  if (e.target.closest("[data-logodel]")) { delete profil.logo; saveState(); renderLogo(); cloudSoon(); toast("Logo dihapus."); }
});
$("logoFile").addEventListener("change", async e => {
  const f = e.target.files && e.target.files[0]; if (!f) return;
  try {
    const img = await loadImage(f), sc = Math.min(1, 512 / Math.max(img.width, img.height));
    const c = document.createElement("canvas"); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    profil.logo = c.toDataURL("image/png");
    if (profil.logo.length > 600000) profil.logo = c.toDataURL("image/webp", 0.9).startsWith("data:image/webp") ? c.toDataURL("image/webp", 0.9) : c.toDataURL("image/jpeg", 0.9);
    saveState(); renderLogo(); cloudSoon(); $("mkLogo").checked = true;
    toast("Logo sekolah tersimpan. Dipakai sebagai pembuka video gabungan.");
  } catch (er) { toast("Gambar logo tidak bisa dibaca. Coba PNG atau JPG."); }
});
renderLogo();

/* Tambahkan pembuka logo ke video yang sudah ada (mis. video gabungan lama). Video asli tetap disimpan;
   hasilnya video baru "… (dengan logo)" dengan rasio (tegak/mendatar) yang sama seperti aslinya. */
async function addLogoIntro(k, opt = { logo: true }) {
  if (opt.logo && !profil.logo) { toast("Unggah logo sekolah dulu, lalu ketuk Buat video baru lagi."); $("logoFile").value = ""; $("logoFile").click(); return; }
  if (!(await fetchVids([k], "Video siap. Menambahkan pembuka logo…"))) return;
  const v = videos.get(k); if (!v || !v.blob) return;
  const m = await videoMeta(v.blob), dur = (m && m.dur) || v.dur || 0;
  if (!dur) return toast("Durasi video tidak terbaca, pembuka logo tidak bisa ditambahkan.");
  const portrait = !!(m && m.h > m.w), school = profil.nama || "Sekolah";
  const sc = [...(opt.logo ? [{ type: "logo", src: profil.logo, title: school, sub: `NPSN ${profil.npsn || "-"}${profil.wil ? "  ·  " + profil.wil : ""}`, sec: 9 }] : []),
    { type: "clip", blob: v.blob, sec: dur, start: 0, mute: opt.orig === "mute" }];
  const music = opt.music ? { ...opt.music, vol: 0.9, duck: opt.orig === "mix" ? 0.9 : 0.5 } : null;
  const tag = opt.logo && music ? "dengan logo & musik" : opt.logo ? "dengan logo" : "dengan musik";
  const total = dur + (opt.logo ? 9 : 0);
  toast(`Membuat video baru (${tag}, ±${fmtDur(total)}). Biarkan layar menyala.`);
  KKAVid.makeReport(sc, { portrait, music, onSaved: nv => saveVideo({ ...nv, title: `${(v.title || "Video").replace(/ \(dengan (logo|musik|logo & musik)\)$/, "")} (${tag})`, report: true },
    "Selesai. Video baru tersimpan di atas daftar; video aslinya tetap ada."), onError: m2 => toast(m2) });
}

/* ---------- Unggah foto galeri per ruangan (menu "Unggah") ----------
   Tanpa tahap persen: foto dikelompokkan menurut KETERANGAN (seperti judul kegiatan), lalu per ruangan
   dengan 4 sudut: depan, serong kanan 45°, serong kiri 45°, belakang (+ dalam ruangan, tambahan). Tersimpan sebagai foto kegiatan (ikut daftar Kegiatan,
   Drive "Kegiatan/<keterangan>/<ruangan>", versi tanpa stamp, video).
   Tanggal & jam stamp: asli dari data foto bila ada, atau diisi sendiri — yang diisi sendiri ditandai
   "waktu input manual" di stamp karena tidak bisa dibuktikan dari foto itu. */
const upSel = {}; let upPickAk = null;
const upRaw = () => $("upMode").value === "raw";
const two2 = n => String(n).padStart(2, "0");
function upDefaults() {
  const d = new Date();
  if (!$("upDate").value) $("upDate").value = `${d.getFullYear()}-${two2(d.getMonth() + 1)}-${two2(d.getDate())}`;
  if (!$("upTime").value) $("upTime").value = `${two2(d.getHours())}:${two2(d.getMinutes())}`;
}
const upKetV = () => $("upKet").value.trim().replace(/\s+/g, " ");
const upExisting = (ket, pid, ak) => kegKeys().find(k => { const ph = photos.get(k); return ph.room === pid && ph.ak === ak && kegFolder(ph) === clean(ket || "Tanpa judul"); });
function upTarget() { const p = paket.find(x => x.id === $("upRoom").value); return { p, angles: p && !hasRoom(p) ? HAL_ANGLES : [...PROG_ANGLES, PROG_ROOM] }; }
const upManualT = () => { const [y, m, d] = ($("upDate").value || "").split("-").map(Number), [hh, mm] = ($("upTime").value || "").split(":").map(Number);
  return y && m && d ? new Date(y, m - 1, d, hh || 0, mm || 0).getTime() : null; };
function upTimeFor(sel) { // { t, manual }
  if ($("upAsli").checked && sel.exifT) return { t: sel.exifT, manual: false };
  const t = upManualT(); if (!t) return { t: null, manual: true };
  return { t, manual: !(sel.exifT && Math.abs(sel.exifT - t) <= 10 * 60000) };
}
function renderUp() {
  upDefaults(); renderSo();
  const rSel = $("upRoom"), prevR = rSel.value;
  rSel.innerHTML = paket.map(p => `<option value="${esc(p.id)}">${esc(p.nama)}</option>`).join("");
  if (paket.some(p => p.id === prevR)) rSel.value = prevR;
  // saran keterangan: keterangan unggahan & judul kegiatan yang sudah ada
  $("upKetList").innerHTML = [...new Set(kegKeys().map(k => photos.get(k).cap).filter(Boolean))].slice(0, 40).map(c => `<option value="${esc(c)}">`).join("");
  renderUpGrid();
}
function renderUpGrid() {
  const { p, angles } = upTarget(), ket = upKetV();
  $("upGrid").innerHTML = !p ? `<p class="hint">Belum ada ruangan. Tambahkan ruangan di menu Foto.</p>` : angles.map(a => {
    const sel = upSel[a.k], oldK = ket && upExisting(ket, p.id, a.k), old = oldK && photos.get(oldK);
    let info = "";
    if (sel) { const tm = upTimeFor(sel);
      info = upRaw() ? `<small>Disimpan tanpa stamp (foto asli).</small>` : sel.stamped ? `<small class="w">Foto ini sudah ber-stamp — disimpan apa adanya (tanggal & keterangan tidak diubah).</small>`
        : tm.t ? `<small${tm.manual ? ' class="w"' : ""}>${tgl(tm.t)} ${jam(tm.t)} · ${tm.manual ? "waktu input manual" : "waktu asli foto"}</small>` : `<small class="w">Isi tanggal & jam di atas.</small>`; }
    else if (old) info = `<small>Sudah ada foto (${tgl(old.t)} ${jam(old.t)}). Pilih foto baru untuk mengganti.</small>`;
    else info = `<small>${esc(a.d || "")}</small>`;
    const img = sel ? `<img src="${sel.url}" alt=""><span class="tagx">Baru</span>` : old ? `<img src="${old.url}" alt=""><span class="tagx">Tersimpan</span>` : "Belum ada foto";
    return `<div class="upslot"><b>${esc(a.l)}</b><div class="pv">${img}</div>${info}
      <div class="acts"><button class="btn" type="button" data-uppick="${a.k}">${sel ? "Ganti" : "Pilih foto"}</button>${sel ? `<button class="btn ghost" type="button" data-updrop="${a.k}">Batal</button>` : ""}</div></div>`;
  }).join("");
  const n = Object.keys(upSel).length;
  $("upSave").disabled = !n; $("upSave").textContent = !n ? "Pilih foto dulu" : !ket ? "Isi keterangan dulu" : `Simpan ${n} foto · ${ket} · ${p ? p.nama : ""}`;
  const raw = upRaw();
  ["upDate", "upTime", "upAsli"].forEach(id => ($(id).closest("label").hidden = raw));
  const anyManual = !raw && Object.values(upSel).some(x => !x.stamped && upTimeFor(x).manual);
  $("upTmHint").textContent = raw ? "Foto disimpan persis seperti aslinya, tanpa tulisan apa pun. Versi ber-stamp tidak dibuat."
    : anyManual ? "Foto tanpa tanggal asli (mis. dari WhatsApp) atau yang jamnya diubah akan bertanda \"waktu input manual\" di stamp."
    : "Tanggal & jam di atas dipakai untuk foto yang tidak punya tanggal asli.";
}
["upRoom", "upMode"].forEach(id => $(id).addEventListener("change", renderUpGrid));
["upDate", "upTime", "upAsli", "upKet"].forEach(id => $(id).addEventListener("input", renderUpGrid));
$("upAsli").addEventListener("change", renderUpGrid);
$("upGrid").addEventListener("click", e => {
  const pk = e.target.closest("[data-uppick]"), dr = e.target.closest("[data-updrop]");
  if (pk) { upPickAk = pk.dataset.uppick; $("upFile").value = ""; $("upFile").click(); }
  if (dr) { URL.revokeObjectURL(upSel[dr.dataset.updrop].url); delete upSel[dr.dataset.updrop]; renderUpGrid(); }
});
$("upFile").addEventListener("change", async e => {
  const f = e.target.files && e.target.files[0]; if (!f || !upPickAk) return;
  try {
    const file = new File([await f.arrayBuffer()], f.name, { type: f.type || "image/jpeg", lastModified: f.lastModified }); // salin: file galeri hanya "dipinjam"
    const img = await loadImage(file), ex = await readExif(file);
    const stamped = await hasOwnStamp(file) || !!(ex && ex.tags && STAMP_APPS.test(ex.tags)) || looksStamped(img);
    if (upSel[upPickAk]) URL.revokeObjectURL(upSel[upPickAk].url);
    upSel[upPickAk] = { file, ex, exifT: ex && ex.t ? ex.t : null, stamped, url: URL.createObjectURL(file) };
    renderUpGrid();
  } catch (er) { toast("Foto tidak bisa dibaca. Pilih JPG/PNG."); }
});
$("upSave").addEventListener("click", async () => {
  const { p } = upTarget(); if (!p) return;
  const ket = upKetV(), entries = Object.entries(upSel), raw = upRaw();
  if (!ket) { $("upKet").focus(); return toast("Isi keterangan dulu — foto dikelompokkan menurut keterangan."); }
  if (!raw && entries.some(([, s2]) => !s2.stamped && !upTimeFor(s2).t)) return toast("Isi tanggal & jam dulu.");
  $("upSave").disabled = true; let ok = 0;
  for (const [i, [ak, sel]] of entries.entries()) {
    const al = (angleOf(ak, 25) || {}).l || ak;
    toast(`Menyimpan ${al} (${ok + 1}/${entries.length})…`);
    try {
      const oldK = upExisting(ket, p.id, ak), key = oldK || "#keg|" + Date.now().toString(36) + "u" + i;
      const img = await loadImage(sel.file), info = KKA.analyze(img), gps = galGps(sel.ex, false), tm = upTimeFor(sel);
      const old = photos.get(key);
      // isi sementara agar stampCtx tahu ruangan, sudut, dan tanda waktu manual
      const meta = { cap: ket, room: p.id, ak, tm: !sel.stamped && !raw && tm.manual ? true : undefined, tOrig: sel.exifT || undefined };
      let res;
      if (sel.stamped || raw) res = await rawRec(sel.file, sel.exifT || takenTime(sel.file), gps, img);
      else { photos.set(key, { ...(old || {}), ...meta }); const c = stampCtx(key, ket, false); if (old) photos.set(key, old); else photos.delete(key);
        res = await stamp(img, tm.t, gps, c.p, c.a, c.opts); }
      if (old) URL.revokeObjectURL(old.url);
      photos.set(key, { ...res, ...meta, hash: info.hash, warn: [], up: undefined, synced: false, gs: false, gid: old ? old.gid : undefined, gidP: old ? old.gidP : undefined, url: URL.createObjectURL(res.blob) });
      persist(key); ok++;
      URL.revokeObjectURL(sel.url); delete upSel[ak];
    } catch (er) { toast(`${al} gagal disimpan.`); }
  }
  render(); cloudSoon(1500);
  toast(`${ok} foto tersimpan: "${ket}" · ${p.nama}. Lihat juga di menu Kegiatan.`);
});

/* ---------- Tambah stamp saja: tanpa ruangan & keterangan, hasil diunduh ke HP ----------
   Aturan waktu sama seperti menu Unggah: jam yang bukan waktu asli foto ditandai "waktu input manual". */
let soSel = [];
function soDefaults() { const d = new Date();
  if (!$("soDate").value) $("soDate").value = `${d.getFullYear()}-${two2(d.getMonth() + 1)}-${two2(d.getDate())}`;
  if (!$("soTime").value) $("soTime").value = `${two2(d.getHours())}:${two2(d.getMinutes())}`; }
function soTimeFor(sel) {
  if ($("soAsli").checked && sel.exifT) return { t: sel.exifT, manual: false };
  const [y, m, d] = ($("soDate").value || "").split("-").map(Number), [hh, mm] = ($("soTime").value || "").split(":").map(Number);
  const t = y && m && d ? new Date(y, m - 1, d, hh || 0, mm || 0).getTime() : null;
  if (!t) return { t: null, manual: true };
  return { t, manual: !(sel.exifT && Math.abs(sel.exifT - t) <= 10 * 60000) };
}
function renderSo() {
  soDefaults();
  $("soGrid").innerHTML = soSel.map((sel, i) => { const tm = soTimeFor(sel);
    return `<div class="upslot"><div class="pv"><img src="${sel.url}" alt=""></div>
      ${sel.stamped ? `<small class="w">Foto ini sepertinya sudah ber-stamp.</small>` : ""}
      <small${tm.manual ? ' class="w"' : ""}>${tm.t ? `${tgl(tm.t)} ${jam(tm.t)} · ${tm.manual ? "waktu input manual" : "waktu asli foto"}` : "Isi tanggal & jam di atas."}</small>
      <div class="acts"><button class="btn ghost" type="button" data-sodrop="${i}">Hapus dari daftar</button></div></div>`; }).join("");
  const n = soSel.length;
  $("soSave").disabled = !n; $("soSave").textContent = n ? `Simpan ${n} foto ber-stamp ke HP` : "Pilih foto dulu";
  $("soHint").textContent = n && soSel.some(x => soTimeFor(x).manual) ? "Foto tanpa tanggal asli (mis. dari WhatsApp) atau yang jamnya diubah akan bertanda \"waktu input manual\" di stamp." : "";
}
$("soPick").addEventListener("click", () => { $("soFile").value = ""; $("soFile").click(); });
$("soFile").addEventListener("change", async e => {
  for (const f of [...(e.target.files || [])]) {
    try {
      const file = new File([await f.arrayBuffer()], f.name, { type: f.type || "image/jpeg", lastModified: f.lastModified });
      const img = await loadImage(file), ex = await readExif(file);
      const stamped = await hasOwnStamp(file) || !!(ex && ex.tags && STAMP_APPS.test(ex.tags)) || looksStamped(img);
      soSel.push({ file, ex, exifT: ex && ex.t ? ex.t : null, stamped, url: URL.createObjectURL(file) });
    } catch (er) { toast(`${f.name} tidak bisa dibaca.`); }
  }
  renderSo();
});
["soDate", "soTime", "soAsli"].forEach(id => { $(id).addEventListener("input", renderSo); $(id).addEventListener("change", renderSo); });
$("soGrid").addEventListener("click", e => { const d = e.target.closest("[data-sodrop]"); if (!d) return;
  const [x] = soSel.splice(+d.dataset.sodrop, 1); if (x) URL.revokeObjectURL(x.url); renderSo(); });
$("soSave").addEventListener("click", async () => {
  if (soSel.some(x => !soTimeFor(x).t)) return toast("Isi tanggal & jam dulu.");
  $("soSave").disabled = true; let ok = 0;
  for (const [i, sel] of soSel.entries()) {
    toast(`Membuat stamp ${i + 1}/${soSel.length}…`);
    try {
      const img = await loadImage(sel.file), tm = soTimeFor(sel), gps = galGps(sel.ex, false);
      const res = await stamp(img, tm.t, gps, { nama: "" }, { l: "", k: "" }, { title: "DOKUMENTASI LAPANGAN", tag: tm.manual ? "WAKTU INPUT MANUAL" : "FOTO DOKUMENTASI" });
      const d = new Date(tm.t);
      download(`STAMP_${d.getFullYear()}${two2(d.getMonth() + 1)}${two2(d.getDate())}_${two2(d.getHours())}${two2(d.getMinutes())}_${i + 1}.jpg`, res.blob, true);
      ok++; await new Promise(r => setTimeout(r, 400)); // beri jeda agar unduhan beruntun tidak ditolak browser
    } catch (er) { toast(`Foto ${i + 1} gagal diberi stamp.`); }
  }
  soSel.forEach(x => URL.revokeObjectURL(x.url)); soSel = []; renderSo();
  toast(`${ok} foto ber-stamp tersimpan di HP (folder Download).`);
});

/* ---------- Tampilan sederhana / lengkap ----------
   Sederhana (bawaan): petunjuk panjang dan tombol yang jarang dipakai disembunyikan; tombol "⋯ Lainnya"
   di tiap kotak membuka sisanya. Lengkap: semua tombol tampil seperti sebelumnya. */
function uiMode() { try { return localStorage.getItem("kka-ui") === "full" ? "full" : "simple"; } catch (e) { return "simple"; } }
function applyUi() {
  const simple = uiMode() === "simple";
  document.documentElement.classList.toggle("simple", simple);
  $("uiSimple").classList.toggle("on", simple); $("uiFull").classList.toggle("on", !simple);
  $("uiHint").textContent = simple
    ? "Hanya tombol yang sering dipakai yang tampil. Tombol lain ada di \"⋯ Lainnya\". Foto & video tetap terkirim otomatis ke Drive (Sinkron)."
    : "Semua tombol, petunjuk, dan pengaturan lanjutan tampil.";
}
$("uiSimple").addEventListener("click", () => { try { localStorage.setItem("kka-ui", "simple"); } catch (e) {} applyUi(); toast("Tampilan sederhana."); });
$("uiFull").addEventListener("click", () => { try { localStorage.setItem("kka-ui", "full"); } catch (e) {} applyUi(); toast("Tampilan lengkap."); });
document.addEventListener("click", e => {
  const mb = e.target.closest(".morebtn"); if (!mb) return;
  const box = mb.closest(".advbox"); if (!box) return;
  const open = box.classList.toggle("open");
  mb.textContent = mb.classList.contains("iconbtn") ? (open ? "✕" : "⋯") : (open ? "▲ Tutup" : "⋯ Lainnya");
});
applyUi();

/* ---------- Rekap mingguan / bulanan ----------
   Mengumpulkan SEMUA dokumentasi dalam satu periode: foto ruangan (menu Foto, semua tahap & tanggal),
   foto kegiatan, dan video (per ruangan & bebas), lalu bisa dijadikan video progres, disimpan ke galeri, atau ZIP. */
let rkMode = "week", rkWeek = null, rkMonth = null;
// Pilihan isi video/ZIP: kunci foto/video yang TIDAK dipakai (bawaan: semua dipakai)
let rkOff = new Set(); try { rkOff = new Set(JSON.parse(localStorage.getItem("kka-rkoff") || "[]")); } catch (e) {}
const rkSaveOff = () => { try { localStorage.setItem("kka-rkoff", JSON.stringify([...rkOff].slice(-3000))); } catch (e) {} };
const rkOn = k => !rkOff.has(k);
try { const m = localStorage.getItem("kka-rkmode"); if (m === "month") rkMode = "month"; } catch (e) {}
function rkRange() { // [awal ms, akhir ms, judul, keterangan]
  if (rkMode === "week") {
    if (rkWeek == null) rkWeek = weekNo(Date.now()) || 1;
    if (rkWeek === 0 && profil.kegStart) { // sebelum H1: kondisi awal, survei, usulan
      const r1 = weekRange(1), a0 = new Date(r1[0]); a0.setHours(0, 0, 0, 0);
      return [0, a0.getTime() - 1, "Sebelum H1", `Kondisi awal & persiapan (sebelum ${a0.getDate()} ${BLN3W[a0.getMonth()]})`]; }
    const r = weekRange(rkWeek);
    if (r) { const a = new Date(r[0]); a.setHours(0, 0, 0, 0); const b = new Date(r[1]); b.setHours(23, 59, 59, 999);
      return [a.getTime(), b.getTime(), `Minggu ke-${rkWeek}`, weekLabel(rkWeek).replace(/^Minggu ke-\d+ · /, "") + ` · H${(rkWeek - 1) * 7 + 1}–H${rkWeek * 7}`]; }
    // belum ada tanggal H1: minggu kalender (Senin–Minggu) mundur dari minggu ini
    const now = new Date(); now.setHours(0, 0, 0, 0); const mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7) - (rkWeek - 1) * 7);
    const sun = new Date(mon); sun.setDate(mon.getDate() + 6); sun.setHours(23, 59, 59, 999);
    return [mon.getTime(), sun.getTime(), rkWeek === 1 ? "Minggu ini" : `${rkWeek - 1} minggu lalu`, `${mon.getDate()} ${BLN3W[mon.getMonth()]}–${sun.getDate()} ${BLN3W[sun.getMonth()]}`];
  }
  if (!rkMonth) { const d = new Date(); rkMonth = [d.getFullYear(), d.getMonth()]; }
  const a = new Date(rkMonth[0], rkMonth[1], 1), b = new Date(rkMonth[0], rkMonth[1] + 1, 0, 23, 59, 59, 999);
  return [a.getTime(), b.getTime(), `${BULAN[rkMonth[1]]} ${rkMonth[0]}`, `1–${b.getDate()} ${BULAN[rkMonth[1]]}`];
}
function rkItems() {
  const [a, b] = rkRange(), inR = t => t && t >= a && t <= b;
  const room = [], keg = [], vid = [];
  for (const [k, ph] of photos) { if (!ph || ph.bad || !inR(ph.t)) continue; const q = parseKey(k);
    if (q.keg) keg.push(k); else if (paket.some(p => p.id === q.pid)) room.push(k); }
  for (const [k, v] of videos) if (v && !v.report && inR(v.t)) vid.push(k);
  const byT = (m) => (x, y) => m.get(x).t - m.get(y).t;
  return { room: room.sort(byT(photos)), keg: keg.sort(byT(photos)), vid: vid.sort(byT(videos)) };
}
function renderRk() {
  document.querySelectorAll("[data-rkmode]").forEach(b => b.classList.toggle("on", b.dataset.rkmode === rkMode));
  const [, , title, sub] = rkRange(), it = rkItems(), nPh = it.room.length + it.keg.length;
  const sel = { room: it.room.filter(rkOn), keg: it.keg.filter(rkOn), vid: it.vid.filter(rkOn) }, nSel = sel.room.length + sel.keg.length;
  $("rkTitle").textContent = title; $("rkRange").textContent = sub;
  const wNow = weekNo(Date.now()) || 1, d = new Date();
  $("rkNext").disabled = rkMode === "week" ? rkWeek >= wNow && !!profil.kegStart || (!profil.kegStart && rkWeek <= 1) : rkMonth[0] * 12 + rkMonth[1] >= d.getFullYear() * 12 + d.getMonth();
  $("rkPrev").disabled = rkMode === "week" && profil.kegStart && rkWeek <= 0;
  $("rkCount").innerHTML = `<span><i class="d-r"></i>${it.room.length} foto ruangan</span><span><i class="d-k"></i>${it.keg.length} foto kegiatan</span><span><i class="d-v"></i>${it.vid.length} video</span>`;
  const sc = rkScenes(true), dur = sc.reduce((x, y) => x + y.sec, 0);
  $("rkMake").disabled = !(nSel + sel.vid.length); $("rkGal").disabled = !nSel; $("rkZip").disabled = !nSel;
  $("rkEst").textContent = nPh + it.vid.length ? `Dipilih: ${nSel} dari ${nPh} foto${it.vid.length ? ` + ${sel.vid.length} dari ${it.vid.length} video (cuplikan 6 detik)` : ""} · durasi ±${fmtDur(dur)}. Ketuk foto/video di bawah untuk memilih atau melewatinya. Pembuatan butuh waktu sama dengan durasinya; biarkan layar menyala.`
    : "Belum ada foto atau video di periode ini.";
  $("rkLogo").disabled = !profil.logo; if (!profil.logo) $("rkLogo").checked = false;
  const thumbs = ks => `<div class="calth rkth">${ks.map(k => `<div class="rkt${rkOn(k) ? " on" : ""}"><button type="button" data-rkt="${esc(k)}" aria-pressed="${rkOn(k)}" aria-label="Pilih foto"><img src="${photos.get(k).url}" alt="" loading="lazy"><span class="ck">${rkOn(k) ? "✓" : ""}</span></button><button type="button" class="zoom" data-view-k="${esc(k)}" aria-label="Lihat foto">🔍</button></div>`).join("")}</div>`;
  const bulk = kind => `<span class="rkbulk"><button type="button" data-rkall="${kind}" data-on="1">Semua</button><button type="button" data-rkall="${kind}" data-on="0">Kosongkan</button></span>`;
  const grp = (ks, lab) => { const g = new Map(); ks.forEach(k => { const L = lab(k); if (!g.has(L)) g.set(L, []); g.get(L).push(k); }); return [...g]; };
  let html = "";
  if (it.room.length) html += `<section class="card-s"><h3 class="calgl"><i class="d-r"></i>Foto ruangan <small>${sel.room.length}/${it.room.length}</small>${bulk("room")}</h3>${grp(it.room, k => roomName(parseKey(k).pid)).map(([L, ks]) => `<p class="calgl">${esc(L)} <small>${ks.length} foto</small></p>${thumbs(ks)}`).join("")}</section>`;
  if (it.keg.length) html += `<section class="card-s"><h3 class="calgl"><i class="d-k"></i>Foto kegiatan <small>${sel.keg.length}/${it.keg.length}</small>${bulk("keg")}</h3>${grp(it.keg, k => photos.get(k).cap || "Kegiatan").map(([L, ks]) => `<p class="calgl">${esc(L)} <small>${ks.length} foto</small></p>${thumbs(ks)}`).join("")}</section>`;
  if (it.vid.length) html += `<section class="card-s"><h3 class="calgl"><i class="d-v"></i>Video <small>${sel.vid.length}/${it.vid.length}</small>${bulk("vid")}</h3><ul class="calvid rkvid">${it.vid.map(k => { const v = videos.get(k), p = v.room && paket.find(x => x.id === v.room);
    return `<li class="${rkOn(k) ? "on" : ""}"><button type="button" data-rkt="${esc(k)}" aria-pressed="${rkOn(k)}"><span class="ck">${rkOn(k) ? "✓" : ""}</span>🎥 ${esc(p ? `${p.nama}${v.shot ? " · " + v.shot : ""}` : v.title || "Video")} <small>${tgl(v.t)} · ${fmtDur(v.dur || 0)}</small></button></li>`; }).join("")}</ul></section>`;
  $("rkList").innerHTML = html;
}
// Adegan video progres: urut waktu, tanpa tanggal di layar (sesuai permintaan), foto 2,5 dtk, video cuplikan 6 dtk
function rkScenes(est) {
  const [, , title, sub] = rkRange(), it0 = rkItems(), school = profil.nama || "Sekolah", plain = $("rkPlain").checked;
  const it = { room: it0.room.filter(rkOn), keg: it0.keg.filter(rkOn), vid: it0.vid.filter(rkOn) };
  const sc = [], head = (kicker, t, lines, d = 3) => sc.push({ type: "title", kicker, title: t, lines, sec: d });
  if (!est && profil.logo && $("rkLogo").checked) sc.push({ type: "logo", src: profil.logo, title: school, sub: `NPSN ${profil.npsn || "-"}${profil.wil ? "  ·  " + profil.wil : ""}`, sec: 9 });
  else if (est && profil.logo && $("rkLogo").checked) sc.push({ type: "title", sec: 9 });
  head(rkMode === "week" ? "PROGRES MINGGUAN · REVITALISASI SD 2026" : "PROGRES BULANAN · REVITALISASI SD 2026", `Progres ${title}`, [school, `${it.room.length + it.keg.length} foto · ${it.vid.length} video`]);
  const all = [...it.room.map(k => ({ k, t: photos.get(k).t, p: 1 })), ...it.keg.map(k => ({ k, t: photos.get(k).t, p: 1 })), ...it.vid.map(k => ({ k, t: videos.get(k).t, p: 0 }))].sort((x, y) => x.t - y.t);
  for (const x of all) {
    if (x.p) { const ph = photos.get(x.k), q = parseKey(x.k);
      const label = q.keg ? (ph.room ? `${ph.cap} · ${roomName(ph.room)}` : ph.cap || "Kegiatan") : `${roomName(q.pid)} · ${angleOf(q.ak, q.st).l}`;
      sc.push({ type: "photo", blob: plain && ph.orig && !ph.raw ? ph.orig : ph.blob, label, badge: q.keg ? "KEGIATAN" : isDS(q.st) ? "HARIAN" : stShort(q.st), sec: 2.5 }); }
    else { const v = videos.get(x.k), p = v.room && paket.find(z => z.id === v.room), d = Math.max(1, v.dur || 6), s2 = Math.min(6, d);
      sc.push({ type: "clip", blob: (plain && v.plain) || v.blob, sec: s2, start: Math.min(1, Math.max(0, d - s2)), label: p ? p.nama : v.title || "Video" }); }
  }
  head("REVITALISASI SD 2026", school, [idLine().replace(school + "  ·  ", "")], 3);
  return sc;
}
document.addEventListener("click", e => { const b = e.target.closest("[data-rkmode]"); if (!b) return;
  rkMode = b.dataset.rkmode; try { localStorage.setItem("kka-rkmode", rkMode); } catch (er) {} renderRk(); });
$("rkPrev").addEventListener("click", () => { if (rkMode === "week") rkWeek = profil.kegStart ? Math.max(0, rkWeek - 1) : rkWeek + 1; else { const d = new Date(rkMonth[0], rkMonth[1] - 1, 1); rkMonth = [d.getFullYear(), d.getMonth()]; } renderRk(); });
$("rkNext").addEventListener("click", () => { if (rkMode === "week") rkWeek = profil.kegStart ? rkWeek + 1 : Math.max(1, rkWeek - 1); else { const d = new Date(rkMonth[0], rkMonth[1] + 1, 1); rkMonth = [d.getFullYear(), d.getMonth()]; } renderRk(); });
["rkPlain", "rkLogo"].forEach(id => $(id).addEventListener("change", renderRk));
$("scrRk").addEventListener("click", e => {
  const vk = e.target.closest("[data-view-k]"); if (vk) { openViewer(vk.dataset.viewK); return; }
  const t = e.target.closest("[data-rkt]");
  if (t) { const k = t.dataset.rkt; rkOff.has(k) ? rkOff.delete(k) : rkOff.add(k); rkSaveOff(); renderRk(); return; }
  const ba = e.target.closest("[data-rkall]");
  if (ba) { const it = rkItems(); it[ba.dataset.rkall].forEach(k => (ba.dataset.on === "1" ? rkOff.delete(k) : rkOff.add(k))); rkSaveOff(); renderRk(); return; }
  const v = e.target.closest("[data-calvid]");
  if (v) { goScreen("video"); setTimeout(() => { const el = document.querySelector(`[data-vkey="${CSS.escape(v.dataset.calvid)}"]`); if (el) el.scrollIntoView({ behavior: "smooth", block: "center" }); }, 80); }
});
$("rkMake").addEventListener("click", async () => {
  KKAVid.unlockAudio();
  const vk = rkItems().vid.filter(rkOn);
  if (vk.length && !(await fetchVids(vk, "Video siap. Membuat video progres…"))) return;
  const [, , title] = rkRange(), portrait = $("rkFmt").value === "port", mv = $("rkMusic").value;
  const music = ["semangat", "tenang", "megah"].includes(mv) ? { kind: "gen", style: mv } : null;
  KKAVid.makeReport(rkScenes(false), { portrait, music, onSaved: nv => saveVideo({ ...nv, title: `Video progres ${title}${portrait ? " (tegak 9:16)" : ""}`, report: true },
    "Video progres tersimpan di menu Video (paling atas)."), onError: m => toast(m) });
});
$("rkGal").addEventListener("click", () => { const it = rkItems(), [, , title] = rkRange(); saveToGallery([...it.room, ...it.keg].filter(rkOn).map(phItem), `Rekap ${title}`); });
$("rkZip").addEventListener("click", async () => {
  const it = rkItems(), [, , title] = rkRange(), root = `Rekap ${title} - ${clean(profil.nama || "Sekolah")}`;
  const entries = [...it.room, ...it.keg].filter(rkOn).map(k => { const ph = photos.get(k), q = parseKey(k);
    const sub = q.keg ? `Foto kegiatan/${kegFolder(ph)}${kegSub(ph)}` : `Foto ruangan/${clean(roomName(q.pid))}`;
    return { path: `${root}/${sub}/${fname(k)}`, blob: ph.blob, date: new Date(ph.t) }; });
  if (!entries.length) return;
  toast("Menyusun ZIP…"); download(`${root}.zip`, await window.makeZip(entries));
});

/* ---------- Musik latar video ---------- */
let musicFile = null; // lagu dari HP: hanya untuk sesi ini (tidak disimpan)
const MUSIC_GEN = ["semangat", "tenang", "megah"];
try { const mv = localStorage.getItem("kka-music"); if (mv && mv !== "file") $("mkMusic").value = mv; } catch (e) {}
function musicHint() {
  const v = $("mkMusic").value;
  $("mkMusicPlay").hidden = !MUSIC_GEN.includes(v);
  $("mkMusicHint").textContent = v === "file" ? (musicFile ? `Lagu: ${musicFile.name}. Lagu orang lain bisa dibisukan/diblokir TikTok, YouTube, Facebook karena hak cipta.` : "Belum ada lagu dipilih.")
    : v === "none" ? "Video tanpa musik (suara asli video tetap ada)."
    : "Musik dibuat langsung oleh aplikasi: bebas hak cipta, aman untuk semua media sosial. Saat video bersuara diputar, musik otomatis mengecil.";
}
$("mkMusic").addEventListener("change", () => {
  const v = $("mkMusic").value;
  if (v === "file" && !musicFile) { $("mkMusicFile").value = ""; $("mkMusicFile").click(); }
  try { localStorage.setItem("kka-music", v); } catch (e) {}
  musicHint();
});
$("mkMusicFile").addEventListener("change", async e => {
  const f = e.target.files && e.target.files[0];
  if (!f) { if (!musicFile) $("mkMusic").value = "semangat"; return musicHint(); }
  try { musicFile = { name: f.name, blob: new Blob([await f.arrayBuffer()], { type: f.type || "audio/mpeg" }) }; } catch (er) { toast("Lagu tidak bisa dibaca."); }
  musicHint();
});
$("mkMusicPlay").addEventListener("click", () => {
  const on = KKAVid.previewMusic($("mkMusic").value);
  $("mkMusicPlay").textContent = on ? "■ Hentikan contoh" : "▶ Dengarkan contoh musik";
  if (on) setTimeout(() => { $("mkMusicPlay").textContent = "▶ Dengarkan contoh musik"; }, 11000);
});
function musicOpt() {
  const v = $("mkMusic").value;
  if (MUSIC_GEN.includes(v)) return { kind: "gen", style: v };
  if (v === "file" && musicFile) return { kind: "file", blob: musicFile.blob };
  return null;
}
musicHint();

// Langsung ke pembuat video dengan isi "Gabungan video pilihan"
function vidToMix() {
  if (!mixKeys().length) return toast("Belum ada video yang dicentang \"Masuk video gabungan\". Unggah video dari galeri atau rekam dulu.");
  renderVid(); $("mkScope").value = "vb"; $("mkClip").value = "full"; updateEstimate();
  $("mkScope").closest(".card-s").scrollIntoView({ behavior: "smooth", block: "start" });
  toast(`${mixKeys().length} video siap digabung. Isi judul, pilih format, lalu ketuk "🎬 Buat video".`);
}
$("vidMixBtn").addEventListener("click", vidToMix);
$("vidMixBtn2").addEventListener("click", vidToMix);
$("mkFmt").addEventListener("change", () => { try { localStorage.setItem("kka-mkfmt", $("mkFmt").value); } catch (e) {} });
$("mkScope").addEventListener("change", () => { if ($("mkScope").value === "vb") $("mkClip").value = "full"; updateEstimate(); });

/* ---------- Susun sendiri: pilih foto & video dari ruangan mana saja / tahap mana saja, urutan bebas ---------- */
let own = []; try { own = JSON.parse(localStorage.getItem("kka-own") || "[]"); } catch (e) {}
let ownRoom = "";
const saveOwn = () => { try { localStorage.setItem("kka-own", JSON.stringify(own)); } catch (e) {} };
const ownValid = k => (k.startsWith("#vid|") ? videos.has(k) : photos.has(k));
const ownStOf = k => { if (k.startsWith("#vid|")) { const v = videos.get(k); return v && v.room ? v.st : null; } const q = parseKey(k); return q.keg ? null : q.st; };
const ownStLbl = st => (st === null || st === undefined ? "" : isDS(st) ? dsShort(st) : pn(st) + "%");
function ownInfo(k) { // { room, label, badge, color, thumb, vid }
  if (k.startsWith("#vid|")) { const v = videos.get(k), p = v.room && paket.find(x => x.id === v.room), sh = p && shotOf(p, v);
    return { room: p ? p.nama : "", label: p ? `${p.nama}${sh ? " · " + sh.t : ""}` : v.title || "Video", st: v.room ? v.st : null, vid: v }; }
  const ph = photos.get(k), q = parseKey(k);
  if (q.keg) return { room: "", label: ph.cap || "Kegiatan", st: null, ph, keg: true };
  const p = paket.find(x => x.id === q.pid);
  return { room: p ? p.nama : "", label: `${p ? p.nama : ""} · ${(angleOf(q.ak, q.st) || {}).l || q.ak}`, st: q.st, ph };
}
function ownItemsFor(room) { // semua foto & video satu ruangan (atau kegiatan / video lain), urut tahap lalu sudut
  if (room === "#keg") return kegKeys().sort((a, b) => photos.get(a).t - photos.get(b).t);
  if (room === "#vid") return freeVids().map(([k]) => k);
  const ord = st => (isDS(st) ? (dsDate(st) || 0) : st === 0 ? -1 : 0), ks = [];
  for (const [k] of photos) { const q = parseKey(k); if (!q.keg && q.pid === room) ks.push(k); }
  for (const [k, v] of videos) if (v.room === room) ks.push(k);
  const stOf = ownStOf, akIx = k => { const ak = k.startsWith("#vid|") ? "~" : parseKey(k).ak, i = BA_FIRST.indexOf(ak); return i < 0 ? 50 : i; };
  return ks.sort((a, b) => { const sa = stOf(a), sb = stOf(b);
    const ka = isDS(sa) ? 1e15 + dsDate(sa) : sa, kb = isDS(sb) ? 1e15 + dsDate(sb) : sb; return ka - kb || akIx(a) - akIx(b); });
}
function renderOwn() {
  own = own.filter(ownValid);
  const rooms = [...paket.filter(p => ownItemsFor(p.id).length).map(p => [p.id, p.nama]), ...(kegKeys().length ? [["#keg", "Foto kegiatan"]] : []), ...(freeVids().length ? [["#vid", "Video lainnya (galeri/rekaman bebas)"]] : [])];
  if (!rooms.some(([id]) => id === ownRoom)) ownRoom = rooms.length ? rooms[0][0] : "";
  $("ownRoom").innerHTML = rooms.map(([id, l]) => `<option value="${esc(id)}"${id === ownRoom ? " selected" : ""}>${esc(l)}</option>`).join("");
  const th = (k, n) => { const i = ownInfo(k), u = i.vid ? i.vid.url : i.ph.url;
    return `<button type="button" class="owth${n ? " on" : ""}" data-own="${esc(k)}" aria-pressed="${!!n}" aria-label="${esc(i.label)}">
      ${i.vid ? (u ? `<video src="${u}#t=0.5" muted playsinline preload="metadata"></video>` : `<span class="cl">☁</span>`) + `<span class="vt">▶</span>` : `<img src="${u}" alt="" loading="lazy">`}
      ${n ? `<span class="no">${n}</span>` : ""}<small>${esc(ownStLbl(i.st) || (i.keg ? i.label : i.vid ? i.vid.title || "Video" : ""))}</small></button>`; };
  // pemilih: dikelompokkan per tahap
  const items = ownRoom ? ownItemsFor(ownRoom) : [], groups = [];
  for (const k of items) { const st = ownStOf(k), g = groups[groups.length - 1]; if (g && g.st === st) g.ks.push(k); else groups.push({ st, ks: [k] }); }
  $("ownPick").innerHTML = groups.map(g => `${g.st !== null ? `<p class="owg">${esc(g.st === 0 ? "0% · kondisi awal" : isDS(g.st) ? dsLong(g.st) : stageName(g.st))}</p>` : ""}<div class="owgrid">${g.ks.map(k => th(k, own.indexOf(k) + 1)).join("")}</div>`).join("")
    || `<p class="hint">Belum ada foto atau video.</p>`;
  $("ownList").innerHTML = own.map((k, i) => { const inf = ownInfo(k);
    return `<li><span class="no">${i + 1}</span><span class="t"><b>${esc(inf.label)}</b><small>${inf.vid ? "Video" : "Foto"}${ownStLbl(inf.st) ? " · " + esc(ownStLbl(inf.st)) : ""}</small></span>
      <span class="mv"><button type="button" data-ownup="${i}" ${i ? "" : "disabled"} aria-label="Naikkan">▲</button><button type="button" data-owndn="${i}" ${i < own.length - 1 ? "" : "disabled"} aria-label="Turunkan">▼</button><button type="button" data-ownx="${i}" aria-label="Hapus dari urutan">✕</button></span></li>`; }).join("")
    || `<li class="sep">Urutan masih kosong. Ketuk foto/video di bawah: yang diketuk pertama jadi nomor 1.</li>`;
  $("ownCount").textContent = own.length ? `${own.length} dipilih` : "";
}
$("ownRoom").addEventListener("change", e => { ownRoom = e.target.value; renderOwn(); });
$("ownPick").addEventListener("click", e => { const b = e.target.closest("[data-own]"); if (!b) return;
  const k = b.dataset.own, i = own.indexOf(k); if (i >= 0) own.splice(i, 1); else own.push(k); saveOwn(); updateEstimate(); });
$("ownList").addEventListener("click", e => { const u = e.target.closest("[data-ownup]"), d = e.target.closest("[data-owndn]"), x = e.target.closest("[data-ownx]");
  if (u) { const i = +u.dataset.ownup; [own[i - 1], own[i]] = [own[i], own[i - 1]]; }
  else if (d) { const i = +d.dataset.owndn; [own[i + 1], own[i]] = [own[i], own[i + 1]]; }
  else if (x) own.splice(+x.dataset.ownx, 1); else return;
  saveOwn(); updateEstimate(); });
$("ownAllRoom").addEventListener("click", () => { ownItemsFor(ownRoom).forEach(k => { if (!own.includes(k)) own.push(k); }); saveOwn(); updateEstimate(); });
$("ownClear").addEventListener("click", e => { const b = e.currentTarget;
  if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = "Yakin? Ketuk lagi"; setTimeout(() => { delete b.dataset.armed; b.textContent = "Kosongkan urutan"; }, 3500); return; }
  delete b.dataset.armed; b.textContent = "Kosongkan urutan"; own = []; saveOwn(); updateEstimate(); });
["ownTitles"].forEach(id => $(id).addEventListener("change", updateEstimate));
$("mkTitle").addEventListener("input", () => {});
$("mkSec").addEventListener("change", updateEstimate);
$("mkClip").addEventListener("change", updateEstimate);
$("mkVer").addEventListener("change", updateEstimate);
$("mkKegVid").addEventListener("change", updateEstimate);
$("mkKeg").addEventListener("change", updateEstimate);
$("mkLogo").addEventListener("change", updateEstimate);
$("mkBtn").addEventListener("click", async () => {
  KKAVid.unlockAudio();
  const scope0 = $("mkScope").value;
  if (scope0.startsWith("rv")) { // klip dari HP lain diambil dulu dari Drive
    const sts = rvScopeSts(scope0);
    const need = [...videos.entries()].filter(([, v]) => v.room && sts.includes(v.st) && !v.skip).map(([k]) => k);
    if (!(await fetchVids(need, "Video ruangan siap. Membuat video utuh…"))) return;
  }
  if (scope0 === "own" && !(await fetchVids(own.filter(k => k.startsWith("#vid|") && videos.has(k)), "Video siap. Membuat video…"))) return;
  if ((scope0 === "vb" || (scope0 === "keg" && $("mkKegVid").checked)) && !(await fetchVids(mixKeys(), "Video siap. Membuat video gabungan…"))) return;
  const scope = $("mkScope").value, sc = reportScenes(scope, +$("mkSec").value);
  const label = scope === "rv:all" ? "Video utuh – perjalanan 0% → 100% (medsos)" : scope.startsWith("rv:0~") ? `Video utuh – 0% → ${isDS(rvScopeSts(scope)[1]) ? dsLong(rvScopeSts(scope)[1]) : stageName(rvScopeSts(scope)[1])}`
    : scope.startsWith("rv:") && isDS(+scope.split(":")[1]) ? `Video utuh – ruangan ${dsLong(+scope.split(":")[1])}` : scope.startsWith("rv:") ? `Video utuh – ruangan ${stageName(+scope.split(":")[1]).toLowerCase()} (medsos)`
    : scope === "vb" ? `Video gabungan – ${$("mkTitle").value.trim() || "video pilihan"}`
    : scope === "own" ? `Video susunan sendiri${$("mkTitle").value.trim() ? " – " + $("mkTitle").value.trim() : ""}`
    : scope === "ba" ? "Video sebelum & sesudah (before–after)"
    : scope === "cmp" ? "Video laporan – perbandingan 0% → 100%" : scope === "keg" ? `Video gabungan – kegiatan${$("mkTitle").value.trim() ? " – " + $("mkTitle").value.trim() : ""}` : `Video laporan – ${stageName(+scope).toLowerCase()}`;
  const portrait = $("mkFmt").value === "port";
  KKAVid.makeReport(sc, { portrait, music: musicOpt(), onSaved: v => saveVideo({ ...v, title: label + (portrait ? " (tegak 9:16)" : ""), report: true }), onError: m => toast(m) });
});

// ---------- Cap foto ----------
async function loadImage(file) {
  if (window.createImageBitmap) {
    try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch (e) {}
  }
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
}
/* Waktu pengambilan: tanggal file dari kamera. Foto yang baru dipotret = waktu sekarang;
   foto lama dari galeri tetap memakai tanggal aslinya (dan diberi peringatan). */
function takenTime(file) {
  const lm = file.lastModified;
  return lm && lm > Date.UTC(2020, 0, 1) && lm <= Date.now() + 6e4 ? lm : Date.now();
}
/* Lokasi untuk foto:
   1) GPS HP bila akurat (≤ 50 m)            → src "gps"
   2) koordinat sekolah bila diisi           → src "sekolah" (GPS HP dicatat di acc bila ada)
   3) GPS HP yang kurang akurat              → src "gps" dengan ±akurasi apa adanya
   Lokasi lebih tua dari 5 menit dianggap tidak ada. */
/* Tambahan: lokasi HP yang berjarak > 3 km dari koordinat sekolah dianggap salah (mis. terbaca di Sarawak
   karena lokasi perkiraan jaringan), dan lokasi perkiraan (akurasi ≥ 500 m) tidak pernah dicetak. */
const farFromSchool = g => { const sk = schoolKoor(); return sk && g ? KKA.distanceM(g, sk) : 0; };
function currentGps() {
  const live = fix && Date.now() - fix.t < 300000 ? fix : null;
  const far = live ? farFromSchool(live) : 0;
  if (live && live.acc <= KKA.LIMIT.gpsAcc && far <= KKA.LIMIT.schoolFar) return { ...live, src: "gps" };
  const sk = schoolKoor();
  if (sk) return { lat: sk.lat, lng: sk.lng, acc: null, phoneAcc: live ? live.acc : null, phoneFar: live ? Math.round(far) : null, src: "sekolah" };
  if (live && live.acc >= KKA.LIMIT.approx) return null; // lokasi perkiraan: lebih baik tidak dicetak
  return live ? { ...live, src: "gps" } : null;
}

/* opts.cover = true: gambar sumber sudah bercap (foto lama), jadi cap lama ditutup penuh dulu.
   Selain itu, salinan foto TANPA cap ikut disimpan (orig) agar cap bisa dicetak ulang dengan bersih. */
/* Penanda tersembunyi (komentar JPEG) pada foto yang dicap aplikasi ini, agar bila diunggah ulang dari galeri
   aplikasi tahu foto itu sudah ber-stamp dan tidak menempel cap kedua. */
const STAMP_MARK = "KameraRevitSD:stamped";
async function tagJpeg(blob) {
  try {
    const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
    if (head[0] !== 0xFF || head[1] !== 0xD8) return blob;
    const txt = new TextEncoder().encode(STAMP_MARK), seg = new Uint8Array(4 + txt.length);
    seg.set([0xFF, 0xFE, (txt.length + 2) >> 8, (txt.length + 2) & 255]); seg.set(txt, 4);
    return new Blob([blob.slice(0, 2), seg, blob.slice(2)], { type: "image/jpeg" });
  } catch (e) { return blob; }
}
// Aplikasi kamera ber-stamp yang dikenali dari data EXIF fotonya
const STAMP_APPS = /gps\s*map\s*camera|timestamp\s*camera|geotag|gps\s*camera|map\s*camera|kamera\s*gps|solocator|note\s*cam|open\s*camera.*stamp/i;
/* Deteksi stamp dari gambarnya langsung (GPS Map Camera, Timemark, dll.):
   stamp = beberapa baris tulisan terang di atas kotak gelap, rata kiri/kanan, di separuh bawah foto.
   Dicari baris-baris tulisan (banyak tepi terang→gelap dalam satu baris piksel) yang ujung kiri
   atau kanannya sejajar. Tekstur alami (rumput, papan) ditolak bila pola serupa juga ada di separuh atas. */
function textLines(lum, W, y0, y1) {
  const n = y1 - y0, H = lum.length / W;
  const e = new Uint8Array(W * n), tr = new Uint8Array(n);
  for (let y = 0; y < n; y++) {
    const o = (y0 + y) * W; let cnt = 0, dk = 0;
    for (let x = 0; x < W; x++) {
      const v = lum[o + x];
      if (v < 100) dk++;
      if (v >= 160) {
        let hit = false;
        for (let d = 1; d <= 2 && !hit; d++) {
          if (x - d >= 0 && lum[o + x - d] <= v - 70) hit = true;
          else if (x + d < W && lum[o + x + d] <= v - 70) hit = true;
        }
        if (hit) { e[y * W + x] = 1; cnt++; }
      }
    }
    tr[y] = cnt >= Math.max(4, W * 0.012) && dk > 0.3 * W ? 1 : 0;
  }
  const lines = [];
  for (let y = 0; y < n; y++) {
    if (!tr[y]) continue;
    const s = y;
    while (y < n && (tr[y] || (y + 1 < n && tr[y + 1]))) y++;
    const h = y - s;
    if (h < H * 0.005 || h > H * 0.07) continue;
    // kolom yang berisi tepi tulisan → ambil potongan bersambung terpanjang (jeda antarkata kecil)
    let best = null, a0 = -1, pv = -1, gap = W * 0.025, cols = 0;
    for (let x = 0; x < W; x++) {
      let any = 0; for (let yy = s; yy < y; yy++) if (e[yy * W + x]) { any = 1; break; }
      if (!any) continue; cols++;
      if (a0 < 0) a0 = x; else if (x - pv > gap) { if (!best || pv - a0 > best[1] - best[0]) best = [a0, pv]; a0 = x; }
      pv = x;
    }
    if (a0 >= 0 && (!best || pv - a0 > best[1] - best[0])) best = [a0, pv];
    if (cols >= 4 && best && best[1] - best[0] >= W * 0.12) lines.push([s, y, best[0], best[1]]);
  }
  let top = 0;
  for (const side of [2, 3]) for (const L of lines) {
    const g = lines.filter(M => Math.abs(M[side] - L[side]) <= W * 0.02);
    let ok = 1; for (let i = 1; i < g.length; i++) if (g[i][0] - g[i - 1][1] <= H * 0.06) ok++;
    top = Math.max(top, ok);
  }
  return top;
}
function looksStamped(img) {
  try {
    // perkecil bertahap (½ tiap langkah) agar tulisan kecil tetap terbaca, sampai lebar ≤ 1000 px
    let src = img, w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    while (w > 2000) {
      const c = document.createElement("canvas"); c.width = Math.round(w / 2); c.height = Math.round(h / 2);
      c.getContext("2d").drawImage(src, 0, 0, c.width, c.height); src = c; w = c.width; h = c.height;
    }
    const W = Math.min(1000, w), H = Math.round(h * W / w);
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d", { willReadFrequently: true });
    x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H).data, lum = new Uint8Array(W * H);
    for (let i = 0, j = 0; j < lum.length; i += 4, j++) {
      const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      const L = (r * 299 + g * 587 + b * 114) / 1000;
      lum[j] = L >= 160 && mx - mn >= 70 ? 159 : L; // tulisan stamp putih/abu, bukan warna mencolok
    }
    const bot = textLines(lum, W, Math.floor(H * 0.5), H), top = textLines(lum, W, 0, Math.floor(H * 0.5));
    return bot >= 4 && top <= 2;
  } catch (e) { return false; }
}
async function hasOwnStamp(file) {
  try { return new TextDecoder("latin1").decode(await file.slice(0, 65536).arrayBuffer()).includes(STAMP_MARK); } catch (e) { return false; }
}
async function stamp(img, takenAt, gps, p, a, opts = {}) {
  const res = await stampInner(img, takenAt, gps, p, a, opts);
  res.blob = await tagJpeg(res.blob);
  return res;
}
async function stampInner(img, takenAt, gps, p, a, opts = {}) {
  const sc = Math.min(1, 1920 / Math.max(img.width, img.height));
  const W = Math.round(img.width * sc), H = Math.round(img.height * sc);
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d");
  x.drawImage(img, 0, 0, W, H);
  const orig = opts.cover ? null : await new Promise(r => c.toBlob(r, "image/jpeg", 0.85));
  const when0 = new Date(takenAt);
  if ((profil.gaya || "lengkap") === "lengkap" && gps && window.KKAGeo) {
    await stampFull(x, W, H, when0, gps, p, a, opts);
    const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.85));
    const res = { blob, t: when0.getTime(), lat: gps.lat, lng: gps.lng, acc: gps.acc, sv: "lengkap2" };
    if (orig) res.orig = orig;
    return res;
  }

  /* Cap ringkas: 3 baris, tinggi ±15% foto berapa pun rasionya (4:3, 16:9, 20:9, portrait).
     Ukuran huruf mengikuti sisi TERPENDEK foto agar foto lebar tidak tertutup. */
  const u = Math.min(W, H) / 720;
  const pad = Math.round(14 * u), left = Math.round(22 * u), maxW = W - left - pad;
  const tFs = Math.round(26 * u), bFs = Math.round(18 * u), lh = Math.round(bFs * 1.4);
  const when = new Date(takenAt);
  const tglPendek = when.toLocaleDateString("id-ID", { weekday: "long", day: "2-digit", month: "short", year: "numeric" });
  const gpsTxt = !gps ? "GPS tidak tersedia"
    : gps.src === "sekolah" ? `Koord. sekolah ${gps.lat.toFixed(6)}, ${gps.lng.toFixed(6)}`
    : gps.src === "foto" ? `GPS foto ${gps.lat.toFixed(6)}, ${gps.lng.toFixed(6)}`
    : `GPS ${gps.lat.toFixed(6)}, ${gps.lng.toFixed(6)} (±${gps.acc} m)`;
  const lines = [
    [profil.nama || "-", "NPSN " + (profil.npsn || "-"), profil.wil].filter(Boolean).join("  ·  "),
    `${tglPendek}  ${two(when.getHours())}:${two(when.getMinutes())} ${zoneLabel(when)}  ·  ${gpsTxt}`,
  ];
  const bandH = pad * 2 + Math.round(tFs * 1.15) + lh * lines.length;
  const top = H - bandH;
  // Latar gradasi: makin ke bawah makin gelap, foto tetap terlihat di bagian atas pita
  const gr = x.createLinearGradient(0, top - 24 * u, 0, H);
  gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.25, "rgba(0,0,0,.62)"); gr.addColorStop(1, "rgba(0,0,0,.78)");
  x.fillStyle = gr; x.fillRect(0, top - 24 * u, W, bandH + 24 * u);
  if (opts.cover) { x.fillStyle = "rgb(18,20,19)"; x.fillRect(0, top - 6 * u, W, bandH + 6 * u); }
  x.fillStyle = "#f2b705"; x.fillRect(0, top + pad * 0.6, Math.round(6 * u), bandH - pad * 1.2);
  x.shadowColor = "rgba(0,0,0,.6)"; x.shadowBlur = 3 * u;
  // Baris 1: sudut — paket (kuning) + label program di kanan bila muat
  let y = top + pad + tFs;
  x.font = `800 ${tFs}px Arial, sans-serif`; x.fillStyle = "#f2b705"; x.textAlign = "left";
  const title = opts.title || `${a.l.toUpperCase()} — ${p.nama.toUpperCase()}`;
  x.fillText(title, left, y, maxW);
  const tag = (opts.tag || "KONDISI AWAL 0%") + " · REVITALISASI SD 2026";
  x.font = `700 ${Math.round(bFs * 0.8)}px Arial, sans-serif`;
  const titleW = (x.font = `800 ${tFs}px Arial, sans-serif`, x.measureText(title).width);
  x.font = `700 ${Math.round(bFs * 0.8)}px Arial, sans-serif`;
  const tagW = x.measureText(tag).width;
  const tagOnTitle = left + titleW + 30 * u + tagW <= W - pad;
  if (tagOnTitle) { x.fillStyle = "rgba(255,255,255,.85)"; x.textAlign = "right"; x.fillText(tag, W - pad, y); x.textAlign = "left"; }
  else lines[0] += "  ·  " + (opts.tag || "KONDISI AWAL 0%");
  // Baris 2–3: identitas, waktu & GPS
  x.fillStyle = "#ffffff"; x.font = `500 ${bFs}px Arial, sans-serif`;
  y += Math.round(tFs * 0.15);
  for (const l of lines) { y += lh; x.fillText(l, left, y - lh * 0.22, maxW); }
  x.shadowBlur = 0;

  const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.85));
  const res = { blob, t: when.getTime(), lat: gps ? gps.lat : null, lng: gps ? gps.lng : null, acc: gps ? gps.acc : null, sv: "ringkas" };
  if (orig) res.orig = orig;
  return res;
}

// Judul & label cap untuk sebuah kunci foto
function stampCtx(k, cap, away) {
  const q = parseKey(k);
  if (away === undefined) away = !!(photos.get(k) || {}).away;
  if (q.keg) { const ph = photos.get(k) || {}, rm = ph.room && roomName(ph.room);
    return { p: { nama: cap || "Kegiatan" }, a: { l: "Kegiatan", k: "keg" }, opts: { title: rm ? `${kegAngle(ph)} — ${rm} — ${cap || ""}`.toUpperCase() : `KEGIATAN — ${(cap || "").toUpperCase()}`,
      tag: "DOKUMENTASI KEGIATAN" + (ph.tm ? " · WAKTU INPUT MANUAL" : ""), away } }; }
  const ph = photos.get(k) || {}, p0 = paket.find(x => x.id === q.pid);
  return { p: ph.ket && p0 ? { ...p0, nama: `${p0.nama} — ${ph.ket}` } : p0, a: angleOf(q.ak, q.st), opts: { tag: stageTag(q.st) + (ph.tm ? " · WAKTU INPUT MANUAL" : "") } };
}

/* Cap LENGKAP: peta mini + alamat + Lat/Long + Plus Code + waktu + identitas sekolah.
   Tinggi ±20% foto; ukuran mengikuti sisi terpendek foto. */
function wrapText(x, text, maxW, maxLines) {
  const words = String(text).split(/\s+/), out = []; let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (x.measureText(t).width <= maxW || !cur) cur = t; else { out.push(cur); cur = w; }
  }
  if (cur) out.push(cur);
  if (out.length > maxLines) { out.length = maxLines; out[maxLines - 1] += "…"; }
  return out;
}
async function addressFor(gps, away) {
  if (!away && profil.alamat && profil.alamat.trim()) return { text: profil.alamat.trim(), exact: true };
  if (!gps) return { text: "", exact: false };
  const found = await Promise.race([KKAGeo.reverse(gps.lat, gps.lng), new Promise(r => setTimeout(() => r(null), 3500))]);
  return found ? { text: found, exact: true } : { text: profil.wil || "", exact: false };
}
/* Cap gaya kamera GPS: kotak peta (satelit/jalan) terpisah + kartu teks:
   judul kecamatan/provinsi + bendera, Plus Code & alamat, Lat/Long, tanggal (AM/PM GMT), Note (sudut, ruang, tahap, sekolah). */
const niceTag = t => String(t || "").toLowerCase().replace(/(^|\s|\()\S/g, c => c.toUpperCase()).replace(/Sd\b/g, "SD");
async function stampFull(x, W, H, when, gps, p, a, opts) {
  const ad = await addressFor(gps, opts.away);
  const what = opts.title ? niceTag(opts.title) : `${a.l} — ${p.nama}`;
  const note = `${what} · ${niceTag(opts.tag || "KONDISI AWAL 0%")} · ${profil.nama || "-"} (NPSN ${profil.npsn || "-"})`;
  await KKAGeo.drawCard(x, W, H, { lat: gps.lat, lng: gps.lng, acc: gps.acc, src: gps.src, addr: ad.exact ? ad.text : "",
    fallbackHead: ad.text || "Indonesia", when, note, app: "Kamera Revit SD", cover: opts.cover });
}

// ---------- Cetak ulang cap untuk foto tanpa koordinat ----------
const noKoorKeys = () => [...photos.entries()]
  .filter(([k, ph]) => ph.lat == null && !ph.raw && (k.startsWith("#keg|") || inPaket(k))).map(([k]) => k);
function renderFix() {
  const n = noKoorKeys().length, sk = schoolKoor();
  $("fixBox").hidden = n === 0;
  if (!n) return;
  $("fixText").textContent = sk
    ? `${n} foto tersimpan tanpa koordinat. Cetak koordinat sekolah ke foto-foto itu? Tanggal & jam asli tidak berubah.`
    : `${n} foto tersimpan tanpa koordinat. Kolom "Koordinat sekolah" masih kosong: isi dulu (lintang, bujur dari Dapodik atau Google Maps), lalu tombol cetak akan aktif.`;
  $("fixBtn").hidden = !sk; $("fixBtn").disabled = !sk;
  $("fixFill").hidden = !!sk;
  $("fixBtn").textContent = `Cetak koordinat sekolah ke ${n} foto`;
}
$("fixFill").addEventListener("click", () => goScreen("atur", "pKoor"));
// Tombol cetak langsung aktif begitu koordinat valid diketik (tanpa harus keluar dari kolom)
$("pKoor").addEventListener("input", () => { renderFix(); renderWrongLoc(); renderKoorWarn(); });
$("fixBtn").addEventListener("click", async () => {
  const sk = schoolKoor(); if (!sk) return;
  const keys = noKoorKeys(); let ok = 0;
  $("fixBtn").disabled = true;
  for (const k of keys) {
    const ph = photos.get(k);
    const c = stampCtx(k, ph.cap);
    try {
      const src = ph.orig || ph.blob;
      const img = await createImageBitmap(src);
      const res = await stamp(img, ph.t, { ...sk, acc: null, src: "sekolah" }, c.p, c.a, { ...c.opts, cover: !ph.orig });
      URL.revokeObjectURL(ph.url);
      const warn = (ph.warn || []).filter(w => !/GPS|koordinat/i.test(w)).concat("GPS HP tidak tersedia saat memotret; dicetak koordinat sekolah.");
      photos.set(k, { ...ph, gal: undefined, blob: res.blob, sv: res.sv, lat: sk.lat, lng: sk.lng, acc: null, warn,
        synced: false, gs: false, prevPath: ph.synced ? ph.path : ph.prevPath, url: URL.createObjectURL(res.blob) });
      persist(k); ok++;
    } catch (e) {}
  }
  render(); toast(`${ok} foto diperbarui dengan koordinat sekolah.`); cloudSoon(1500);
});

// ---------- Perbaiki foto yang lokasinya salah (mis. terbaca di Malaysia) ----------
/* Foto dianggap salah lokasi bila berjarak > 3 km dari koordinat sekolah (termasuk foto yang dicap dengan
   koordinat sekolah lama yang keliru), atau lokasinya dari HP dengan akurasi perkiraan (≥ 500 m).
   Pemeriksaan jarak tidak dilakukan selama koordinat sekolah sendiri dicurigai salah. */
const wrongLocKeys = () => {
  const sk = koorSuspect() ? null : schoolKoor();
  return [...photos.entries()].filter(([k, ph]) => (k.startsWith("#keg|") || inPaket(k)) && ph.lat != null && !ph.away && !ph.raw &&
    ((sk && KKA.distanceM({ lat: ph.lat, lng: ph.lng }, sk) > KKA.LIMIT.schoolFar) || (ph.acc != null && ph.acc >= KKA.LIMIT.approx))).map(([k]) => k);
};
function renderWrongLoc() {
  const keys = wrongLocKeys(), n = keys.length, sk = schoolKoor();
  $("locBox").hidden = !n || screen === "atur";
  if (!n) return;
  let maxKm = 0;
  if (sk) keys.forEach(k => { const ph = photos.get(k); maxKm = Math.max(maxKm, KKA.distanceM(ph, sk) / 1000); });
  $("locText").textContent = sk
    ? `${n} foto tercatat di lokasi yang salah${maxKm > 3 ? ` (sampai ${maxKm.toFixed(0)} km dari sekolah)` : " (lokasi perkiraan)"}. Perbaiki dengan koordinat sekolah? Tanggal & jam asli tidak berubah.`
    : `${n} foto memakai lokasi perkiraan yang tidak akurat. Isi "Koordinat sekolah" dulu, lalu perbaiki lokasinya.`;
  $("locBtn").hidden = !sk; $("locFill").hidden = !!sk;
  $("locBtn").textContent = `Perbaiki lokasi ${n} foto`; $("locBtn").disabled = restamping;
}
$("locFill").addEventListener("click", () => goScreen("atur", "pKoor"));
$("locBtn").addEventListener("click", async e => {
  const sk = koorSuspect() ? null : schoolKoor(), keys = wrongLocKeys(); if (!sk || !keys.length || restamping) return;
  const btn = e.currentTarget; restamping = true; let ok = 0, i = 0;
  for (const k of keys) {
    i++; btn.textContent = `Memperbaiki ${i}/${keys.length}…`;
    const ph = photos.get(k), c = stampCtx(k, ph.cap);
    try {
      const img = await createImageBitmap(ph.orig || ph.blob);
      const res = await stamp(img, ph.t, { ...sk, acc: null, src: "sekolah" }, c.p, c.a, { ...c.opts, cover: !ph.orig });
      URL.revokeObjectURL(ph.url);
      const warn = (ph.warn || []).filter(w => !/GPS|koordinat|Lokasi/i.test(w)).concat(ph.acc == null ? "Lokasi diperbaiki dengan koordinat sekolah yang benar." : "Lokasi HP saat memotret tidak akurat; diperbaiki dengan koordinat sekolah.");
      photos.set(k, { ...ph, gal: undefined, blob: res.blob, sv: res.sv, lat: sk.lat, lng: sk.lng, acc: null, warn, up: undefined,
        synced: false, gs: false, prevPath: ph.synced ? ph.path : ph.prevPath, url: URL.createObjectURL(res.blob) });
      persist(k); ok++;
    } catch (er) {}
  }
  restamping = false; render();
  toast(`${ok} foto diperbaiki lokasinya. Unggah ulang ke Drive bila sebelumnya sudah terkirim.`); cloudSoon(1500);
});

// ---------- Perbarui cap foto lama ke gaya yang dipilih ----------
/* Foto dianggap "cap lama" bila gaya capnya berbeda dari pilihan sekarang (foto versi lama tidak punya tanda gaya).
   Cetak ulang memakai salinan tanpa cap (bersih) bila ada; bila tidak, cap lama ditutup lalu dicetak cap baru.
   Tanggal/jam & koordinat asli foto tetap dipakai. */
const curStyle = () => ((profil.gaya || "lengkap") === "lengkap" ? "lengkap2" : "ringkas"); // lengkap2 = gaya kamera GPS (v1.9)
const oldStampKeys = () => [...photos.entries()]
  .filter(([k, ph]) => (k.startsWith("#keg|") || inPaket(k)) && !ph.raw && ph.sv !== curStyle() && (ph.lat != null || schoolKoor())).map(([k]) => k);
function renderOldStamp() {
  const keys = oldStampKeys(), n = keys.length;
  const clean = keys.filter(k => photos.get(k).orig).length;
  $("oldBox").hidden = n === 0 || screen === "atur";
  $("oldInfo").textContent = n
    ? `${n} foto masih memakai cap lama.` + (n - clean ? ` ${clean} bisa dicetak ulang bersih; ${n - clean} foto dari versi awal akan ditutup cap lamanya dengan latar gelap.` : "")
    : "Semua foto sudah memakai cap terbaru.";
  $("oldText").textContent = `${n} foto masih memakai cap lama. Perbarui ke cap ${curStyle() === "lengkap2" ? "baru (peta & alamat seperti kamera GPS)" : "ringkas"}? Tanggal & jam asli tidak berubah.`;
  for (const id of ["oldBtn", "oldBtn2"]) { $(id).textContent = `Perbarui cap ${n} foto`; $(id).disabled = !n || restamping; }
}
let restamping = false;
async function restampOld(btn) {
  const keys = oldStampKeys(); if (!keys.length || restamping) return;
  restamping = true; let ok = 0, i = 0;
  for (const k of keys) {
    i++; btn.textContent = `Memperbarui ${i}/${keys.length}…`;
    const ph = photos.get(k), c = stampCtx(k, ph.cap);
    const sk = schoolKoor();
    const gps = ph.lat != null ? { lat: ph.lat, lng: ph.lng, acc: ph.acc ?? null, src: ph.acc == null ? (ph.away ? "foto" : "sekolah") : "gps" }
      : ph.away ? null : { ...sk, acc: null, src: "sekolah" };
    try {
      const img = await createImageBitmap(ph.orig || ph.blob);
      const res = await stamp(img, ph.t, gps, c.p, c.a, { ...c.opts, cover: !ph.orig });
      URL.revokeObjectURL(ph.url);
      photos.set(k, { ...ph, gal: undefined, blob: res.blob, sv: res.sv, lat: gps.lat, lng: gps.lng, acc: gps.acc, up: undefined,
        synced: false, gs: false, prevPath: ph.synced ? ph.path : ph.prevPath, url: URL.createObjectURL(res.blob) });
      persist(k); ok++;
    } catch (e) {}
  }
  restamping = false; render();
  toast(`${ok} foto diperbarui ke cap terbaru. Unggah ulang ke Drive bila sebelumnya sudah terkirim.`); cloudSoon(1500);
}
/* Ubah judul kegiatan untuk satu kelompok foto: keterangan, cap (dicetak ulang dari foto asli), nama file,
   dan folder Drive (Kegiatan/<judul baru>) ikut berubah. Tanggal & lokasi foto tidak berubah. */
async function retitleKeg(oldF, newCap, btn, days) {
  if (!newCap) return toast("Judul tidak boleh kosong.");
  const keys = kegKeys().filter(k => kegFolder(photos.get(k)) === oldF && (!days || days.includes(tgl(photos.get(k).t))));
  if (!keys.length || restamping) return;
  if (newCap === (photos.get(keys[0]).cap || "")) { render(); return; }
  restamping = true; let ok = 0, i = 0;
  for (const k of keys) {
    i++; if (btn) btn.textContent = `Memperbarui ${i}/${keys.length}…`;
    const ph = photos.get(k), c = stampCtx(k, newCap);
    if (ph.raw) { photos.set(k, { ...ph, cap: newCap, gs: false }); persist(k); ok++; continue; } // foto ber-stamp asli: cap tidak dicetak ulang
    const sk = schoolKoor();
    const gps = ph.lat != null ? { lat: ph.lat, lng: ph.lng, acc: ph.acc ?? null, src: ph.acc == null ? (ph.away ? "foto" : "sekolah") : "gps" }
      : ph.away ? null : sk ? { ...sk, acc: null, src: "sekolah" } : null;
    try {
      const img = await createImageBitmap(ph.orig || ph.blob);
      const res = await stamp(img, ph.t, gps, c.p, c.a, { ...c.opts, cover: !ph.orig });
      URL.revokeObjectURL(ph.url);
      photos.set(k, { ...ph, cap: newCap, gal: undefined, blob: res.blob, sv: res.sv, up: undefined,
        synced: false, gs: false, url: URL.createObjectURL(res.blob) });
      persist(k); ok++;
    } catch (e) {
      photos.set(k, { ...ph, cap: newCap, gs: false }); persist(k); // cap tidak bisa dicetak ulang: judul tetap diganti
    }
  }
  restamping = false; if (!days) $("kegCap").value = newCap; render(); cloudSoon(1500);
  toast(`Judul ${keys.length} foto diganti menjadi "${newCap}"${ok < keys.length ? ` (${keys.length - ok} tanpa cetak ulang cap)` : ""}. Folder Drive ikut berpindah saat sinkron.`);
}
$("oldBtn").addEventListener("click", e => restampOld(e.currentTarget));
$("oldBtn2").addEventListener("click", e => restampOld(e.currentTarget));

// ---------- Ambil → periksa → simpan ----------
let pending = null; // {key, rec, url}
const labelOf = k => {
  const q = parseKey(k);
  if (q.keg) return "Kegiatan " + ((photos.get(k) || {}).cap || pendingCap || "");
  const p = paket.find(x => x.id === q.pid), a = angleOf(q.ak, q.st);
  return p && a ? `${a.l} ${p.nama}${q.st ? " " + pn(q.st) + "%" : ""}` : k;
};
$("picker").addEventListener("change", e => {
  const f = e.target.files && e.target.files[0];
  if (f && target) processFile(f, target, 0);
});
/* ---------- Kegiatan di luar sekolah (mis. pengambilan dana di bank, survei toko material) ----------
   Lokasi HP dipakai apa adanya (tidak diganti koordinat sekolah) dan alamat dicari dari lokasi itu. */
var kegAway = false;
try { kegAway = sessionStorage.getItem("kka-kegaway") === "1"; } catch (e) {}
function setKegAway(v) {
  kegAway = v; try { sessionStorage.setItem("kka-kegaway", v ? "1" : "0"); } catch (e) {}
  $("kegAway").classList.toggle("on", v); $("kegAtSchool").classList.toggle("on", !v); renderKegLoc();
}
$("kegAway").addEventListener("click", () => { setKegAway(true); refreshGps(); toast("Lokasi kegiatan: di luar sekolah. Stamp memakai lokasi & alamat HP saat memotret."); });
$("kegAtSchool").addEventListener("click", () => { setKegAway(false); toast("Lokasi kegiatan: di sekolah."); });
function awayGps() {
  const live = fix && Date.now() - fix.t < 300000 ? fix : null;
  return live && live.acc < KKA.LIMIT.approx ? { ...live, src: "gps" } : null;
}
function renderKegLoc() {
  const live = fix && Date.now() - fix.t < 300000 ? fix : null, far = live ? farFromSchool(live) : 0;
  $("kegLocHint").textContent = kegAway
    ? (live && live.acc < KKA.LIMIT.approx ? `Stamp memakai lokasi HP saat ini (±${live.acc} m) dan alamatnya, bukan alamat sekolah.` : "Menunggu GPS HP… Bila GPS tidak terkunci, koordinat tidak dicetak. Berdirilah di tempat terbuka.")
    : live && live.acc <= KKA.LIMIT.gpsAcc && far > KKA.LIMIT.schoolFar
      ? `📍 HP Anda ${(far / 1000).toFixed(far >= 10000 ? 0 : 1)} km dari sekolah. Bila kegiatan ini memang di luar sekolah, pilih "Di luar sekolah".`
      : "Pilih \"Di luar sekolah\" untuk kegiatan di bank, kantor dinas, toko material, dll.";
  $("kegLocHint").classList.toggle("warnc", !kegAway && live && live.acc <= KKA.LIMIT.gpsAcc && far > KKA.LIMIT.schoolFar);
}
setKegAway(kegAway);

/* ---------- Unggah foto manual dari galeri ----------
   EXIF JPEG: tanggal asli (DateTimeOriginal) & GPS bila ada. HEIC/PNG atau foto tanpa EXIF: tanggal file & koordinat sekolah. */
async function readExif(file) {
  try {
    const buf = await file.slice(0, 256 * 1024).arrayBuffer(), dv = new DataView(buf);
    if (dv.getUint16(0) !== 0xFFD8) return null;
    let o = 2;
    while (o + 4 < dv.byteLength) {
      const m = dv.getUint16(o), len = dv.getUint16(o + 2);
      if (m === 0xFFE1 && dv.getUint32(o + 4) === 0x45786966) { // "Exif"
        const t0 = o + 10, le = dv.getUint16(t0) === 0x4949;
        const u16 = x => dv.getUint16(x, le), u32 = x => dv.getUint32(x, le);
        const ifd = off => { const n = u16(t0 + off), e = {}; for (let i = 0; i < n; i++) { const p = t0 + off + 2 + i * 12; e[u16(p)] = { type: u16(p + 2), cnt: u32(p + 4), val: p + 8 }; } return e; };
        const str = en => { const off = en.cnt > 4 ? t0 + u32(en.val) : en.val; let s = ""; for (let i = 0; i < en.cnt - 1; i++) s += String.fromCharCode(dv.getUint8(off + i)); return s; };
        const rat3 = en => { const off = t0 + u32(en.val); const r = i => u32(off + i * 8) / (u32(off + i * 8 + 4) || 1); return r(0) + r(1) / 60 + r(2) / 3600; };
        const out = {}, i0 = ifd(u32(t0 + 4));
        const txt = en => { try { return en && en.type === 2 ? str(en) : ""; } catch (e) { return ""; } };
        out.tags = [i0[0x0131], i0[0x010E], i0[0x010F], i0[0x0110], i0[0x013B]].map(txt).join(" | ");
        if (i0[0x8769]) { const ei = ifd(u32(i0[0x8769].val)), d = ei[0x9003] || ei[0x9004];
          const mm = d && str(d).match(/(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/);
          if (mm) { const t = new Date(+mm[1], +mm[2] - 1, +mm[3], +mm[4], +mm[5], +mm[6]).getTime(); if (t > Date.UTC(2015, 0, 1) && t <= Date.now() + 6e4) out.t = t; }
          if (ei[0x9286]) { try { const en = ei[0x9286], off = en.cnt > 4 ? t0 + u32(en.val) : en.val; let c = ""; for (let i = 8; i < Math.min(en.cnt, 200); i++) { const ch = dv.getUint8(off + i); if (ch) c += String.fromCharCode(ch); } out.tags += " | " + c; } catch (e) {} } }
        if (i0[0x8825]) { const g = ifd(u32(i0[0x8825].val));
          if (g[2] && g[4]) { let lat = rat3(g[2]), lng = rat3(g[4]);
            if (g[1] && str({ ...g[1], cnt: 2 }) === "S") lat = -lat; if (g[3] && str({ ...g[3], cnt: 2 }) === "W") lng = -lng;
            if (lat || lng) { out.lat = lat; out.lng = lng; } } }
        return out;
      }
      if ((m & 0xFF00) !== 0xFF00) break;
      o += 2 + len;
    }
  } catch (e) {}
  return null;
}
// Lokasi foto galeri: GPS di EXIF bila wajar (≤ 3 km dari sekolah bila koordinat sekolah diisi), selain itu koordinat sekolah
function galGps(ex, away) {
  if (away) return ex && ex.lat != null ? { lat: ex.lat, lng: ex.lng, acc: null, src: "foto" } : null;
  const sk = schoolKoor();
  if (ex && ex.lat != null && (!sk || KKA.distanceM(ex, sk) <= KKA.LIMIT.schoolFar)) return { lat: ex.lat, lng: ex.lng, acc: null, src: "foto" };
  return sk ? { lat: sk.lat, lng: sk.lng, acc: null, src: "sekolah", gal: true } : null;
}
let galTarget = null;
$("galPick").addEventListener("change", e => {
  const f = e.target.files && e.target.files[0]; e.target.value = "";
  if (f && galTarget) processFile(f, galTarget, 0, { exif: null });
});
// Kegiatan: banyak foto sekaligus, langsung disimpan (catatan pemeriksaan tetap dicatat di tiap foto)
$("galMulti").addEventListener("change", async e => {
  const files = [...(e.target.files || [])]; e.target.value = "";
  const cap = pendingCap; if (!files.length || !cap) return;
  let ok = 0, fail = 0, nRaw = 0;
  for (const [i, f] of files.entries()) {
    toast(`Mengimpor foto ${i + 1}/${files.length}…`);
    try {
      const key = "#keg|" + Date.now().toString(36) + i;
      const img = await loadImage(f), info = KKA.analyze(img);
      const ex = await readExif(f), takenAt = ex && ex.t ? ex.t : takenTime(f), gps = galGps(ex, kegAway);
      const capF = H_RE.test(cap) ? withH(cap, takenAt) : cap; // foto galeri dari hari lain: nomor H mengikuti tanggal fotonya
      const c = stampCtx(key, capF, kegAway);
      // otomatis: stamp aplikasi ini, aplikasi kamera ber-stamp (EXIF), atau stamp yang terlihat di gambarnya
      const useRaw = await hasOwnStamp(f) || !!(ex && ex.tags && STAMP_APPS.test(ex.tags)) || looksStamped(img);
      if (useRaw) nRaw++;
      const others = [...photos.entries()].filter(([k]) => k.startsWith("#keg|")).map(([k, ph]) => ({ label: labelOf(k), hash: ph.hash, lat: ph.lat, lng: ph.lng }));
      const checks = KKA.runChecks({ info, takenAt, gps, others, allowPortrait: true });
      const res = useRaw ? await rawRec(f, takenAt, gps, img) : await stamp(img, takenAt, gps, c.p, c.a, c.opts);
      photos.set(key, { ...res, hash: info.hash, warn: checks.filter(x => !x.ok && !/dari galeri/.test(x.text)).map(x => x.text), cap: capF, away: kegAway || undefined, synced: false, gs: false, url: URL.createObjectURL(res.blob) });
      persist(key); ok++;
    } catch (err) { fail++; }
  }
  render(); cloudSoon(1500);
  toast(`${ok} foto kegiatan ditambahkan ke "${cap}"${nRaw ? ` (${nRaw === ok ? "semua" : nRaw} sudah ber-stamp, disimpan apa adanya)` : ""}${fail ? `, ${fail} gagal dibaca (pakai JPG/PNG)` : ""}.`);
});
$("kegGal").addEventListener("click", () => {
  const cap = $("kegCap").value.trim();
  if (!cap) { toast("Isi keterangan kegiatan dulu, mis. \"H2 pembongkaran\"."); $("kegCap").focus(); return; }
  pendingCap = cap; $("galMulti").click();
});
// Putar gambar searah jarum jam (derajat kelipatan 90)
function rotated(img, deg) {
  if (!deg) return img;
  const c = document.createElement("canvas"), swap = deg % 180 !== 0;
  c.width = swap ? img.height : img.width; c.height = swap ? img.width : img.height;
  const x = c.getContext("2d");
  x.translate(c.width / 2, c.height / 2); x.rotate(deg * Math.PI / 180);
  x.drawImage(img, -img.width / 2, -img.height / 2);
  return c;
}
async function processFile(f, key, turn, gal) {
  const q = parseKey(key);
  const cap = q.keg ? pendingCap : "";
  const away = !!(q.keg && kegAway);
  const c = stampCtx(key, cap, away);
  const p = c.p, a = c.a;
  try {
    toast("Memeriksa foto…");
    const img = rotated(await loadImage(f), turn);
    const info = KKA.analyze(img);
    // Dari galeri: tanggal & lokasi diambil dari EXIF foto bila ada (bukan lokasi HP saat ini)
    const ex = gal ? (gal.exif || await readExif(f)) : null;
    const takenAt = ex && ex.t ? ex.t : takenTime(f);
    const gps = gal ? galGps(ex, away) : away ? awayGps() : currentGps();
    // Foto kembar diperiksa dalam paket yang sama (beberapa ruang kelas bisa berada di gedung yang sama)
    // Foto kembar: dibandingkan dengan foto lain di paket & tahap yang sama (foto kegiatan: sesama kegiatan)
    const others = [...photos.entries()]
      .filter(([k]) => { if (k === key) return false; const o = parseKey(k); return q.keg ? o.keg : !o.keg && o.pid === q.pid && o.st === q.st; })
      .map(([k, ph]) => ({ label: labelOf(k), hash: ph.hash, lat: away ? null : ph.lat, lng: away ? null : ph.lng }));
    const checks = KKA.runChecks({ info, takenAt, gps: gps && away ? { ...gps, away: true } : gps, others, allowPortrait: q.keg });
    // Foto galeri yang sudah ber-stamp terdeteksi otomatis: stamp aplikasi ini, aplikasi kamera ber-stamp (EXIF),
    // atau stamp yang terlihat di gambarnya. Tombol di layar tinjau hanya untuk mengoreksi foto ini bila tebakan keliru.
    const own = gal && await hasOwnStamp(f);
    const app = gal && ex && ex.tags && STAMP_APPS.test(ex.tags) ? (ex.tags.match(STAMP_APPS) || [""])[0] : "";
    const seen = gal && !own && !app && gal.raw === undefined && looksStamped(img);
    const useRaw = gal && (own || (gal.raw !== undefined ? gal.raw : (!!app || seen)));
    const res = useRaw ? await rawRec(f, takenAt, gps, img) : await stamp(img, takenAt, gps, p, a, c.opts);
    const warn = checks.filter(c => !c.ok).map(c => c.text);
    if (pending) URL.revokeObjectURL(pending.url);
    pending = { key, rec: { ...res, hash: info.hash, warn, cap: cap || undefined, away: away || undefined }, url: URL.createObjectURL(res.blob), raw: f, turn, gal, info, takenAt, gps, isRaw: !!useRaw };
    showReview(p, a, checks);
    if (own) toast("Foto ini sudah ber-stamp dari Kamera Revit SD — disimpan apa adanya, tanpa cap tambahan.");
    else if (useRaw && gal.raw === undefined) toast(app ? `Foto dari ${app} — sudah ber-stamp, disimpan apa adanya.` : "Foto ini sudah ada stamp-nya — disimpan apa adanya, tanpa stamp tambahan.");
  } catch (err) {
    toast("Foto tidak bisa dibaca. Coba ambil ulang atau pilih format JPG/PNG.");
  }
}
// Foto yang sudah ber-stamp: disimpan apa adanya (tanpa cap baru); tanggal & GPS dari foto/EXIF
/* Isi file disalin ke memori saat itu juga: di Android, file dari galeri hanya "dipinjam" dan bisa
   tidak terbaca lagi setelah pemilih ditutup (foto jadi kosong/rusak). Bila bukan JPEG yang bisa
   dibuka (mis. HEIC), gambar disimpan ulang sebagai JPEG kualitas tinggi tanpa stamp tambahan. */
const canDecode = blob => (window.createImageBitmap ? createImageBitmap(blob).then(b => { b.close && b.close(); return true; }, () => false)
  : new Promise(r => { const i = new Image(), u = URL.createObjectURL(blob); i.onload = () => { URL.revokeObjectURL(u); r(true); }; i.onerror = () => { URL.revokeObjectURL(u); r(false); }; i.src = u; }));
async function rawRec(file, takenAt, gps, img) {
  let blob = null;
  try {
    const buf = await file.arrayBuffer(), h = new Uint8Array(buf, 0, 3);
    if (h[0] === 0xFF && h[1] === 0xD8 && h[2] === 0xFF) blob = new Blob([buf], { type: "image/jpeg" });
  } catch (e) {}
  if (blob && !(await canDecode(blob))) blob = null;
  if (!blob && img) {
    const sc = Math.min(1, 4096 / Math.max(img.width, img.height));
    const c = document.createElement("canvas"); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.92));
  }
  if (!blob || !blob.size) throw new Error("foto tidak terbaca");
  return { blob, t: takenAt, lat: gps ? gps.lat : null, lng: gps ? gps.lng : null, acc: gps ? gps.acc ?? null : null, sv: "asli", raw: true };
}
// Layar tinjau (foto galeri): pilih "sudah ada stamp" ↔ "tambahkan stamp"
$("rRawBtn").addEventListener("click", async () => {
  if (!pending || !pending.gal) return;
  const { raw, key, turn, gal, isRaw } = pending;
  URL.revokeObjectURL(pending.url); pending = null;
  processFile(raw, key, turn, { ...gal, raw: !isRaw });
});
// Bila foto terlanjur menyamping, putar 90° lalu periksa ulang
$("rRotate").addEventListener("click", () => {
  if (!pending) return;
  const { raw, key, turn, gal } = pending;
  URL.revokeObjectURL(pending.url); pending = null;
  processFile(raw, key, ((turn || 0) + 90) % 360, gal);
});
function showReview(p, a, checks) {
  const nWarn = checks.filter(c => !c.ok).length;
  const blocked = checks.some(c => c.block);
  pending.blocked = blocked;
  const q = parseKey(pending.key);
  $("rTitle").textContent = q.keg ? `Kegiatan — ${p.nama}` : `${a.l} — ${p.nama}${q.st ? " · " + pn(q.st) + "%" : ""}`;
  $("rImg").src = pending.url;
  $("rRawBtn").hidden = !pending.gal;
  $("rRawBtn").textContent = pending.isRaw ? "🏷️ Tambahkan stamp" : "🏷️ Foto sudah ada stamp (simpan apa adanya)";
  $("rChecks").innerHTML = checks
    .sort((x, y) => x.ok - y.ok)
    .sort((x, y) => (y.block ? 1 : 0) - (x.block ? 1 : 0))
    .map(c => `<li class="${c.ok ? "" : "w"}${c.block ? " b" : ""}">${esc(c.text)}</li>`).join("");
  // Bila ada peringatan, tombol utama menjadi "Ambil ulang"
  $("rSave").hidden = blocked;
  $("rSave").textContent = nWarn ? "Tetap simpan" : "Simpan foto";
  $("rSave").className = "btn" + (nWarn ? "" : " primary");
  $("rRetake").className = "btn" + (nWarn ? " primary" : "");
  $("toast").hidden = true;
  $("review").hidden = false;
  (nWarn ? $("rRetake") : $("rSave")).focus();
}
function closeReview() {
  $("review").hidden = true;
  if (pending) { URL.revokeObjectURL(pending.url); pending = null; }
}
$("rSave").addEventListener("click", () => {
  if (!pending || pending.blocked) return;
  const { key, rec, url } = pending;
  const old = photos.get(key);
  if (old) URL.revokeObjectURL(old.url);
  const prevPath = old ? (old.synced ? old.path : old.prevPath) || null : null;
  photos.set(key, { ...rec, up: undefined, synced: false, gs: false, gid: old ? old.gid : undefined, gidP: old ? old.gidP : undefined, path: null, prevPath, url });
  pending = null;
  $("review").hidden = true;
  persist(key); render();
  toast(`${labelOf(key)} tersimpan${rec.orig && !rec.raw ? " — 2 versi: dengan & tanpa stamp" : ""}`);
  if (autoGal && !IS_IOS) { download(fname(key), rec.blob, true); photos.get(key).gal = Date.now(); persist(key); }
  cloudSoon(1500);
});
$("rRetake").addEventListener("click", () => { const k = pending ? pending.key : target; closeReview(); openCamera(k); });
$("rCancel").addEventListener("click", closeReview);

// ---------- Nama file & unduhan ----------
/* Contoh: 2026-11-03 09.12 - Kelas 1 - Tampak Depan.jpg */
function fname(k) {
  const q = parseKey(k), ph = photos.get(k);
  if (q.keg) return `${tgl(ph.t)} ${jam(ph.t)}.${two(new Date(ph.t).getSeconds())} - ${ph.room ? "" : "Kegiatan - "}${clean(ph.cap || "Kegiatan")}${ph.room ? ` - ${clean(roomName(ph.room))} - ${kegAngle(ph)}` : ""}.jpg`;
  const p = paket.find(x => x.id === q.pid), a = angleOf(q.ak, q.st);
  return `${tgl(ph.t)} ${jam(ph.t)} - ${clean(p.nama)} - ${a.l}${q.st && !isDS(q.st) ? " - " + pn(q.st) + "%" : ""}.jpg`;
}
/* ---------- Simpan ke galeri HP ----------
   iPhone/iPad: lewat menu Bagikan → "Simpan Gambar/Video" (masuk ke app Foto); maks. 10 file per kali.
   Android/komputer: diunduh → tampil di Galeri (album Download). */
const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let galQ = null;
// Item galeri membawa rujukan rekaman agar yang sudah pernah disimpan tidak tersimpan dua kali
const phItem = k => { const ph = photos.get(k); return { name: fname(k), blob: ph.blob, t: ph.t, ref: { kind: "p", k } }; };
// Versi tanpa stamp (foto asli yang disimpan saat memotret); null bila tidak ada (mis. foto galeri yang sudah ber-stamp)
const phPlainItem = k => { const ph = photos.get(k); return ph && ph.orig && !ph.raw ? { name: fname(k).replace(/\.jpg$/, " - tanpa stamp.jpg"), blob: ph.orig, t: ph.t, ref: { kind: "p", k, plain: true } } : null; };
function savePlain(keys, label) {
  const items = keys.map(phPlainItem).filter(Boolean), miss = keys.length - items.length;
  if (!items.length) return toast(keys.length === 1 ? "Foto ini tidak punya versi tanpa stamp (dari galeri yang sudah ber-stamp, atau dari HP lain yang belum diperbarui)." : "Foto-foto ini tidak punya versi tanpa stamp.");
  saveToGallery(items, label);
  if (miss) setTimeout(() => toast(`${miss} foto dilewati: tidak punya versi tanpa stamp (dari galeri yang sudah ber-stamp, atau belum terambil dari HP lain).`), 2500);
}
const vidItems = (k, name) => { const v = videos.get(k);
  return [{ name, blob: v.blob, t: v.t, ref: { kind: "v", k } }, ...(v.plain ? [{ name: name.replace(/(\.\w+)$/, " - polos$1"), blob: v.plain, t: v.t, ref: { kind: "v", k } }] : [])]; };
const recOf = r => (r.kind === "p" ? photos.get(r.k) : videos.get(r.k));
function markGal(items) {
  const now = Date.now(), done = new Set();
  for (const it of items) { if (!it.ref) continue; const id = it.ref.kind + it.ref.k + (it.ref.plain ? "P" : ""); if (done.has(id)) continue; done.add(id);
    const r = recOf(it.ref); if (!r) continue; r[it.ref.plain ? "galP" : "gal"] = now; it.ref.kind === "p" ? persist(it.ref.k) : persistVid(it.ref.k); }
  render();
}
function saveToGallery(all, label, force) {
  if (!all.length) return toast("Belum ada file untuk disimpan.");
  const galOf = it => (recOf(it.ref) || {})[it.ref.plain ? "galP" : "gal"];
  const items = force ? all : all.filter(it => !(it.ref && galOf(it)));
  const skipped = all.length - items.length;
  if (!items.length) {
    const g0 = all[0].ref && galOf(all[0]);
    return toast(all.length === 1 && g0 ? `Sudah pernah disimpan ke galeri (${tgl(g0)} ${jam(g0)}).` : `Semua (${all.length}) sudah pernah disimpan ke galeri.`,
      "Simpan ulang", () => saveToGallery(all, label, true));
  }
  const files = items.map(it => new File([it.blob], it.name, { type: it.blob.type || (/\.mp4$/i.test(it.name) ? "video/mp4" : "image/jpeg"), lastModified: it.t || Date.now() }));
  const note = skipped ? ` ${skipped} yang sudah pernah disimpan dilewati.` : "";
  if (IS_IOS && navigator.canShare && navigator.canShare({ files: files.slice(0, 1) })) {
    galQ = { files, items, i: 0, label, note }; return galNext();
  }
  files.forEach((f, i) => setTimeout(() => download(f.name, f, true), i * 450));
  markGal(items);
  toast((files.length > 1 ? `${files.length} file disimpan ke folder Download (tampil di Galeri). Bila diminta, izinkan "unduh banyak file".` : "Disimpan ke folder Download (tampil di Galeri).") + note);
}
function galNext() {
  const q = galQ; if (!q) return;
  const part = q.files.slice(q.i, q.i + 10), n = Math.ceil(q.files.length / 10), no = q.i / 10 + 1;
  navigator.share({ files: part, title: q.label || "Simpan ke Foto" }).then(() => {
    markGal(q.items.slice(q.i, q.i + 10));
    q.i += 10;
    if (q.i < q.files.length) toast(`Bagian ${no}/${n} tersimpan. Lanjutkan bagian berikutnya.`, `Lanjut ${no + 1}/${n}`, galNext);
    else { galQ = null; toast("Tersimpan. Cek di app Foto." + (q.note || "")); }
  }).catch(e => { if (e && e.name !== "AbortError") toast("Gagal membuka menu: " + e.message); });
  if (no === 1) toast(`Pilih "Simpan ${part.length} ${/video/.test(part[0].type) ? "Video" : "Gambar"}" di menu yang terbuka.`);
}
let autoGal = false;
try { autoGal = localStorage.getItem("kka-autogal") === "1"; } catch (e) {}
$("optAutoGal").checked = autoGal;
$("optAutoGal").addEventListener("change", e => { autoGal = e.target.checked; try { localStorage.setItem("kka-autogal", autoGal ? "1" : "0"); } catch (er) {}
  toast(autoGal ? (IS_IOS ? "Di iPhone simpan otomatis tidak didukung Safari; pakai tombol Simpan ke galeri." : "Setiap foto/video baru juga disimpan ke Galeri (folder Download).") : "Simpan otomatis ke galeri dimatikan."); });
function download(filename, blob, quiet) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  if (!quiet) toast("Diunduh: " + filename);
}

let vKey = null;
let vPlainUrl = null, vShowPlain = false;
function openViewer(k) {
  vKey = k; vShowPlain = false; if (vPlainUrl) { URL.revokeObjectURL(vPlainUrl); vPlainUrl = null; }
  $("vImg").src = photos.get(k).url; $("vImg").alt = fname(k);
  const two = !!phPlainItem(k);
  $("vSavePlain").hidden = !two; $("vFlip").hidden = !two; $("vFlip").textContent = "👁 Lihat tanpa stamp";
  $("viewer").hidden = false;
}
// Bandingkan dua versi foto: dengan stamp ↔ tanpa stamp
$("vFlip").onclick = () => {
  const ph = photos.get(vKey); if (!ph || !ph.orig) return;
  vShowPlain = !vShowPlain;
  if (vShowPlain && !vPlainUrl) vPlainUrl = URL.createObjectURL(ph.orig);
  $("vImg").src = vShowPlain ? vPlainUrl : ph.url;
  $("vFlip").textContent = vShowPlain ? "👁 Lihat dengan stamp" : "👁 Lihat tanpa stamp";
};
$("vClose").onclick = () => ($("viewer").hidden = true);
$("viewer").addEventListener("click", e => { if (e.target.id === "viewer") $("viewer").hidden = true; });
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  $("viewer").hidden = true; $("guide").hidden = true;
  if (!$("review").hidden) closeReview();
});
$("vSave").onclick = () => saveToGallery([phItem(vKey)], "Simpan foto");
$("vSavePlain").onclick = () => savePlain([vKey], "Simpan foto tanpa stamp");
$("galPlainBtn").onclick = () => savePlain(viewKeys(), "Simpan tanpa stamp");
$("galAllBtn").onclick = () => saveToGallery(viewKeys().map(phItem),
  screen === "kegiatan" ? "Foto kegiatan" : stageName(view));
$("vShare").onclick = () => shareKeys([vKey], labelOf(vKey));
$("vDel").onclick = () => {
  const b = $("vDel");
  if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = "Yakin hapus?"; setTimeout(() => { delete b.dataset.armed; b.textContent = "Hapus"; }, 3000); return; }
  delete b.dataset.armed; b.textContent = "Hapus";
  const ph = photos.get(vKey); if (ph) URL.revokeObjectURL(ph.url);
  cloudForget(photos.get(vKey)); photos.delete(vKey); dbPut(vKey, null); $("viewer").hidden = true; render(); toast("Foto dihapus.");
};

/* ZIP: Foto Kondisi Awal - <Sekolah>/<Nama paket>/<tanggal jam - paket - sudut>.jpg */
function viewKeys() {
  if (screen === "kegiatan") return kegShownKeys();
  const out = [];
  for (const p of paket) for (const a of ALL_ANGLES) { const k = KEY(p.id, a.k, view); if (photos.has(k)) out.push(k); }
  return out;
}
// plain: versi tanpa stamp (foto asli). Foto galeri yang disimpan apa adanya (raw) ikut sebagaimana aslinya.
async function makeViewZip(plain) {
  const rootName = (screen === "kegiatan" ? `Foto Kegiatan${kegWeek ? ` Minggu ke-${kegWeek}` : ""} - ${clean(profil.nama || "Sekolah")}`
    : view === 0 ? `Foto Kondisi Awal - ${clean(profil.nama || "Sekolah")}` : isDS(view) ? `Foto ${dsIso(view)} - ${clean(profil.nama || "Sekolah")}` : `Foto Progres ${pn(view)}% - ${clean(profil.nama || "Sekolah")}`) + (plain ? " (tanpa stamp)" : "");
  const entries = []; let first = Infinity, miss = 0, asis = 0;
  for (const k of viewKeys()) {
    const ph = photos.get(k), q = parseKey(k);
    let blob = ph.blob, name = fname(k);
    if (plain) {
      if (ph.raw) asis++;
      else if (ph.orig) { blob = ph.orig; name = name.replace(/\.jpg$/, " - tanpa stamp.jpg"); }
      else { miss++; continue; }
    }
    first = Math.min(first, ph.t);
    const sub = q.keg ? kegFolder(ph) + kegSub(ph) + "/" : clean(paket.find(x => x.id === q.pid).nama) + "/";
    entries.push({ path: `${rootName}/${sub}${name}`, blob, date: new Date(ph.t) });
  }
  if (!entries.length) return toast("Foto-foto ini tidak punya versi tanpa stamp.");
  toast("Menyusun ZIP…");
  const blob = await window.makeZip(entries);
  download(`${rootName} - ${tgl(first)}.zip`, blob);
  if (plain && (miss || asis)) setTimeout(() => toast(`${entries.length} foto di ZIP.${miss ? ` ${miss} dilewati (tidak punya versi tanpa stamp).` : ""}${asis ? ` ${asis} foto galeri disertakan apa adanya.` : ""}`), 1800);
}
$("zipBtn").onclick = () => makeViewZip(false);
$("zipPlainBtn").onclick = () => makeViewZip(true);

// ---------- Unggah ke Drive (menu Bagikan bawaan HP) ----------
/* Membuka menu Bagikan iPhone/Android berisi foto-foto ini. Pilih "Drive", lalu pilih folder tujuan.
   Tidak menyimpan ke galeri. Foto yang sudah dibagikan ditandai "✓ Drive". */
/* Chrome Android menolak berbagi > 10 file atau > ~50 MB sekaligus ("Permission denied").
   Maka foto dikirim per bagian (maks. 10 foto / 40 MB); bagian berikutnya dikirim dengan satu ketukan lagi. */
const SHARE_MAX_FILES = 10, SHARE_MAX_BYTES = 40 * 1024 * 1024;
let shareQ = null; // { batches, i, title, all }
function splitBatches(keys) {
  const out = []; let cur = [], bytes = 0;
  for (const k of keys) {
    const sz = photos.get(k).blob.size;
    if (cur.length && (cur.length >= SHARE_MAX_FILES || bytes + sz > SHARE_MAX_BYTES)) { out.push(cur); cur = []; bytes = 0; }
    cur.push(k); bytes += sz;
  }
  if (cur.length) out.push(cur);
  return out;
}
function shareKeys(keys, title) {
  if (!keys.length) return toast("Belum ada foto untuk diunggah.");
  shareQ = { batches: splitBatches(keys), i: 0, title, all: keys.join("\n") };
  shareNext();
}
function shareNext() {
  const q = shareQ; if (!q) return;
  const keys = q.batches[q.i], n = q.batches.length;
  const files = keys.map(k => { const ph = photos.get(k); return new File([ph.blob], fname(k), { type: "image/jpeg", lastModified: ph.t }); });
  if (!navigator.share || !navigator.canShare || !navigator.canShare({ files })) {
    shareQ = null; renderShareBtn();
    return toast("HP/browser ini belum mendukung kirim langsung. Pakai Unduh (.zip), lalu unggah lewat aplikasi Drive.");
  }
  const title = n > 1 ? `${q.title} (bagian ${q.i + 1}/${n})` : q.title;
  navigator.share({ files, title }).then(() => {
    const now = Date.now();
    keys.forEach(k => { const ph = photos.get(k); if (ph) { ph.up = now; persist(k); } });
    q.i++;
    if (q.i < n) {
      render(); renderShareBtn();
      toast(`Bagian ${q.i}/${n} terkirim (${keys.length} foto). Lanjutkan bagian berikutnya.`, `Lanjut ${q.i + 1}/${n}`, shareNext);
    } else {
      const total = q.batches.reduce((a, b) => a + b.length, 0);
      shareQ = null; render(); renderShareBtn(); toast(`${total} foto dibagikan. Periksa di Google Drive.`);
    }
  }).catch(e => {
    if (e && e.name === "AbortError") return;
    toast(e && e.name === "NotAllowedError"
      ? "Menu Bagikan ditolak HP. Coba ketuk lagi, atau unggah per ruang lewat tombol \"Unggah ke Drive\" di tiap kelas."
      : "Gagal membuka menu Bagikan: " + (e && e.message));
  });
}
function renderShareBtn() {
  const b = $("shareAllBtn"), q = shareQ;
  if (q && q.i > 0 && q.i < q.batches.length && q.all === viewKeys().join("\n")) b.textContent = `Lanjut unggah ${q.i + 1}/${q.batches.length}`;
  else b.textContent = "Unggah ke Drive";
}
$("shareAllBtn").onclick = () => {
  const keys = viewKeys();
  if (shareQ && shareQ.i > 0 && shareQ.all === keys.join("\n")) return shareNext(); // lanjutkan bagian berikutnya
  shareKeys(keys, screen === "kegiatan" ? "Foto kegiatan" : stageName(view));
};

// ---------- Sinkronisasi Supabase ----------
/* ---------- Sinkron antar-HP: akun Google + Google Drive ----------
   Semua HP yang masuk dengan akun Google yang sama memakai satu folder Drive:
     Kamera Revit SD - <Sekolah> (NPSN …)/
       FOTO_REVITSD_<persen>/<Ruang>/…jpg
       VIDEO_REVITSD_<persen>/<Ruang>/01 - <Ruang>.mp4        (video bercap, atau polos bila "polos saja")
       VIDEO_REVITSD_<persen> (polos)/<Ruang>/01 - <Ruang>.mp4 (salinan polos dari mode dua versi)
       Kegiatan/<judul kegiatan>/, Video lainnya/, _data-aplikasi.json (daftar ruang, tahap, profil)
   Tiap file diberi appProperties (npsn, kind, k = kunci di aplikasi, dst.) agar HP lain bisa memetakannya kembali.
   Catatan: dideklarasikan dengan function/var karena saveState() & persist() bisa terpanggil sebelum blok ini dijalankan. */
const isNetErr = e => /fetch|network|timeout|abort|Load failed|Failed to fetch/i.test((e && e.message) || "") || (e && (e.name === "TimeoutError" || e.name === "AbortError"));
var cloudBusy = false, cloudAgain = false, cloudTimer = null, cloudApplying = false, cloudMsg = "", cloudProg = "", cloudLast = 0, cloudForce = false;
function cloudOn() { return !!(window.GD && GD.enabled && GD.known); }
function cloudSoon(ms) { if (!cloudOn() || cloudApplying) return; clearTimeout(cloudTimer); cloudTimer = setTimeout(() => cloudSync(false), ms || 4000); }
function cloudStateSoon() { cloudSoon(6000); }
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} }
function stateHash() { return JSON.stringify({ paket, stages: STAGES, profil }); }
const numOr = v => (v === undefined || v === "" || v === "null" ? null : +v);
const sv = v => (v == null ? "" : String(v));
function cloudPending() {
  let n = 0;
  for (const [k, ph] of photos) if (!ph.gs && (inPaket(k) || k.startsWith("#keg|"))) n++;
  for (const [, v] of videos) if (v.blob && !v.gs && (!v.room || paket.some(p => p.id === v.room))) n++;
  try { n += JSON.parse(lsGet("kka-gtomb") || "[]").length; } catch (e) {}
  return n;
}
function applyRemoteState(j) {
  cloudApplying = true;
  try {
    if (Array.isArray(j.paket) && j.paket.length) paket = j.paket;
    if (Array.isArray(j.stages) && j.stages.length) { STAGES = j.stages.filter(n => n >= 0); saveStages(); }
    if (j.profil) profil = { ...profil, ...j.profil };
    saveState();
    for (const [id, k] of Object.entries(fmap)) $(id).value = profil[k] || "";
    $("pGaya").value = profil.gaya || "lengkap"; $("pPeta").value = profil.peta || "satelit";
    if (window.KKAGeo && KKAGeo.setSource) KKAGeo.setSource(profil.peta || "satelit");
    renderHeader(); if (typeof renderLogo === "function") renderLogo();
  } finally { cloudApplying = false; }
}

async function cloudSync(manual) {
  if (!cloudOn()) return;
  if (cloudBusy) { cloudAgain = true; return; }
  if (!GD.valid) { cloudMsg = "Sesi Google berakhir — ketuk Masuk lagi."; renderCloud(); return; }
  if (!navigator.onLine) { cloudMsg = "Tidak ada internet — dikirim otomatis saat online."; renderCloud(); if (manual) toast(cloudMsg); return; }
  const npsn = (profil.npsn || "").trim();
  if (!npsn || !profil.nama) { cloudMsg = "Isi nama sekolah dan NPSN dulu."; renderCloud(); if (manual) toast(cloudMsg); return; }
  cloudBusy = true; cloudProg = "Memeriksa Drive…"; renderCloud();
  let wake = null; try { if (navigator.wakeLock) wake = await navigator.wakeLock.request("screen"); } catch (e) {}
  let up = 0, down = 0, gone = 0, kept = 0; const skipped = [];
  try {
    if (!GD.email) await GD.me();
    // Kunci sinkron = akun Google + NPSN. Bila akun atau sekolah berganti: mulai folder baru, semua dikirim ulang
    // (dan TIDAK ada foto lokal yang dihapus karena tidak ditemukan di akun baru).
    const syncKey = GD.email + "|" + npsn, prevKey = lsGet("kka-gnpsn");
    if (prevKey === npsn) lsSet("kka-gnpsn", syncKey); // format lama (hanya NPSN): anggap akun yang sama
    else if (prevKey !== syncKey) {
      GD.forgetFolders();
      for (const [k, ph] of photos) { ph.gs = false; ph.gid = undefined; persist(k); }
      for (const [k, v] of videos) { v.gs = false; v.gid = v.gidP = undefined; persistVid(k); }
      lsSet("kka-gstateh", null); lsSet("kka-gstatet", null); lsSet("kka-gtomb", null);
      lsSet("kka-gnpsn", syncKey);
      if (prevKey) toast(`Akun Google berganti ke ${GD.email}. Semua foto & video di HP ini dikirim ke Drive akun ini.`);
    }
    const rootName = `Kamera Revit SD - ${profil.nama} (NPSN ${npsn})`;
    const F = path => GD.folder(npsn, path, rootName);
    // ---- 0) Buang dulu file Drive dari foto/video yang dihapus di HP ini (agar tidak tertarik kembali)
    let tomb = []; try { tomb = JSON.parse(lsGet("kka-gtomb") || "[]"); } catch (e) {}
    while (tomb.length) { await GD.trash(tomb[0]); tomb.shift(); lsSet("kka-gtomb", JSON.stringify(tomb)); }
    const remote = await GD.list({ kka: "file", npsn });
    try { await GD.syncFolders(npsn); } catch (e) { if (e instanceof GD.AuthError) throw e; } // lupakan folder yang sudah dirapikan

    // ---- 1) Tarik daftar ruang/tahap/profil dari HP lain
    const stF = remote.find(f => f.appProperties.kind === "state");
    const sentH = lsGet("kka-gstateh");
    if (stF && stF.modifiedTime !== lsGet("kka-gstatet") && (sentH == null || sentH === stateHash())) {
      const j = JSON.parse(await (await GD.download(stF.id)).text());
      applyRemoteState(j);
      lsSet("kka-gstatet", stF.modifiedTime); lsSet("kka-gstateh", stateHash());
    }

    // ---- 2) Tarik foto/video baru dari HP lain
    const byK = new Map();
    for (const f of remote) {
      const a = f.appProperties; if (a.kind === "state" || !a.k) continue;
      const e = byK.get(a.k) || {}; e[a.var === "plain" ? "plain" : "main"] = f; byK.set(a.k, e);
    }
    let pullTotal = 0;
    for (const [k, e] of byK) { const a = e.main && e.main.appProperties; if (!a) continue;
      if (a.kind === "photo" ? !(photos.get(k) && photos.get(k).gid === e.main.id) : !videos.get(k)) pullTotal++; }
    const pullOne = async (k, e) => {
      await pullMain(k, e);
      // versi tanpa stamp foto kegiatan dari HP lain (kecil; diambil sekalian)
      const ph = photos.get(k), fp = e.plain;
      if (fp && ph && fp.appProperties.kind === "photo" && !ph.raw && ph.gidP !== fp.id && ph.gid === (e.main && e.main.id)) {
        try { ph.orig = await GD.download(fp.id); ph.gidP = fp.id; persist(k); } catch (er) { if (er instanceof GD.AuthError) throw er; }
      }
    };
    const pullMain = async (k, e) => {
      const f = e.main; if (!f) return; const a = f.appProperties;
      if (a.kind === "photo") {
        if (!photos.has(k)) { // file yang sama pindah kunci di HP lain (mis. tahap 4% → 5%): ganti kunci di sini juga
          const old = [...photos.entries()].find(([kk, r]) => r.gid === f.id && kk !== k && r.gs); // hanya bila tidak ada ubahan lokal yang belum terkirim
          if (old) { photos.delete(old[0]); dbPut(old[0], null); photos.set(k, { ...old[1], gmod: "" }); persist(k); }
        }
        const loc = photos.get(k);
        if (loc && loc.gid === f.id && (!loc.gs || loc.gmod === f.modifiedTime)) return;
        if (loc && !loc.gs) { // diubah di HP ini dan belum terkirim: perubahan lokal yang dipakai
          if (!loc.gid && loc.t >= +a.t) { loc.gid = f.id; persist(k); return; }
          if (loc.gid) return;
        }
        cloudProg = `Mengambil foto dari HP lain… ${down + 1}/${pullTotal}`; renderCloud();
        const blob = await GD.download(f.id);
        if (loc && loc.url) URL.revokeObjectURL(loc.url);
        photos.set(k, { blob, t: +a.t || Date.now(), lat: numOr(a.lat), lng: numOr(a.lng), acc: numOr(a.acc), sv: a.sv || undefined, cap: a.cap || undefined,
          gid: f.id, gmod: f.modifiedTime, gs: true, gpath: a.gp || undefined, away: a.aw === "1" || undefined, raw: a.raw === "1" || undefined, room: a.room || undefined, ak: a.ak || undefined, url: URL.createObjectURL(blob) });
        persist(k); down++; paint();
      } else if (a.kind === "video") {
        const loc = videos.get(k);
        if (loc) {
          if (!loc.gs && !loc.gid) { loc.gid = f.id; loc.gidP = e.plain && e.plain.id; }
          else if (loc.gs && !loc.metaDirty && ((a.shot || "") !== (loc.shot || "") || (a.st !== undefined && a.st !== "" && +a.st !== loc.st) || (!loc.room && a.title && a.title !== loc.title))) {
            loc.shot = a.shot || undefined; if (a.st !== undefined && a.st !== "") loc.st = +a.st; if (a.title) loc.title = a.title; persistVid(k); }
          return;
        }
        // Video TIDAK diunduh di sini (besar): cukup datanya; isi video diambil saat diputar/dibagikan/dipakai (lihat fetchVids)
        videos.set(k, { blob: undefined, remote: true, size: +f.size || 0, sizeP: e.plain ? +e.plain.size || 0 : 0, hasPlain: !!e.plain,
          nostamp: a.ns === "1" || undefined, t: +a.t || Date.now(), dur: +a.dur || 0, title: a.title || "Video",
          mime: f.mimeType || "video/mp4", ext: a.ext || "mp4", room: a.room || undefined, shot: a.shot || undefined, native: a.nat === "1" || undefined, st: a.st !== undefined && a.st !== "" ? +a.st : undefined,
          gid: f.id, gidP: e.plain ? e.plain.id : undefined, gs: true, fixed: 1 });
        persistVid(k); down++; paint();
      }
    };
    // foto (kecil) diambil dulu, baru video; tampilan diperbarui bertahap selama mengunduh
    const pulls = [...byK].sort((x, y) => ((x[1].main || {}).appProperties?.kind === "video") - ((y[1].main || {}).appProperties?.kind === "video"));
    let lastPaint = 0;
    const paint = () => { if (Date.now() - lastPaint > 1500) { lastPaint = Date.now(); render(); } };
    // satu file yang bermasalah tidak boleh menghentikan sinkron file lain
    await Promise.all([0, 1, 2].map(async () => { while (pulls.length) { const [k, e] = pulls.shift();
      try { await pullOne(k, e); } catch (er) { if (er instanceof GD.AuthError || isNetErr(er)) throw er; skipped.push(`unduh ${k}: ${er.message}`); } } }));

    // ---- 3) Yang sudah dihapus di HP lain ikut dihapus di sini
    // Hanya dihapus bila file Drive-nya ada di Sampah DAN dihapus lewat aplikasi (tanda del=1).
    // File yang dibuang/dirapikan langsung di Drive TIDAK menghapus foto di HP: fotonya dikirim ulang.
    // File yang tidak dikenal akun ini (404) juga tidak menghapus apa pun: dikirim ulang ke akun ini.
    const ids = new Set(remote.map(f => f.id));
    const cand = [...[...photos].map(([k, r]) => ["p", k, r]), ...[...videos].map(([k, r]) => ["v", k, r])]
      .filter(([, , r]) => r.gs && r.gid && !ids.has(r.gid));
    for (const [kind, k, r] of cand) {
      let trashed = false, byApp = false;
      try { const st = await GD.stat(r.gid); trashed = !!st.trashed; byApp = !!(st.appProperties && st.appProperties.del === "1"); }
      catch (e) { if (e instanceof GD.AuthError) throw e; if (e.status === 404 && r.blob) { r.gs = false; r.gid = r.gidP = undefined; kind === "p" ? persist(k) : persistVid(k); } continue; }
      if (!trashed) continue;
      if (!byApp) { // dibuang langsung di Drive: foto/video di HP tetap disimpan dan dikirim ulang sebagai file baru
        if (r.blob) { r.gs = false; r.gid = r.gidP = undefined; r.gpath = undefined; kind === "p" ? persist(k) : persistVid(k); kept++; }
        continue;
      }
      if (r.url) URL.revokeObjectURL(r.url);
      (kind === "p" ? photos : videos).delete(k); dbPut(k, null); gone++;
    }

    // ---- 5+6) Kirim foto & video baru — 3 sekaligus agar cepat; video ruangan didahulukan agar tidak menunggu semua foto
    const jobs = [];
    for (const [k, v] of [...videos]) {
      if (!v.blob) continue; // video yang belum diambil dari Drive tidak bisa dikirim
      if (v.gs && v.reup) { jobs.push({ rank: 0, run: async () => { // ganti isi file Drive dengan video yang sudah diperbaiki
        for (const [id, b] of [[v.gid, v.blob], [v.gidP, v.plain]]) if (id && b) { try { await GD.put(b, {}, id); } catch (e) { if (e.status !== 404) throw e; } }
        v.reup = undefined; persistVid(k); } }); continue; }
      if (v.gs && v.metaDirty && v.room && paket.some(x => x.id === v.room)) { jobs.push({ rank: 0, run: () => upVideoMeta(k, v) }); continue; }
      if (v.gs && v.metaDirty && !v.room) { jobs.push({ rank: 0, run: async () => { // judul video bebas diganti: nama file & keterangan di Drive
        const name = vidName(k), meta = t => ({ name: t, appProperties: { title: sv(v.title).slice(0, 90) } });
        for (const [id, nm] of [[v.gid, name], [v.gidP, name.replace(/(\.\w+)$/, " - polos$1")]]) if (id) { try { await GD.patch(id, meta(nm)); } catch (e) { if (e.status !== 404) throw e; } }
        v.metaDirty = undefined; persistVid(k); } }); continue; }
      if (v.gs) continue;
      if (v.room && !paket.some(x => x.id === v.room)) continue;
      jobs.push({ rank: v.room ? 0 : 2, run: () => upVideo(k, v) });
    }
    for (const [k, ph] of [...photos]) {
      if (ph.gs && ph.gid && k.startsWith("#keg|") && ph.gpath !== `Kegiatan/${kegFolder(ph)}${kegSub(ph)}`) { // pindahkan ke folder judulnya
        jobs.push({ rank: 1, run: async () => { const path = `Kegiatan/${kegFolder(ph)}${kegSub(ph)}`;
          try { const mv = await GD.move(ph.gid, await F(path)); if (mv && mv.modifiedTime) ph.gmod = mv.modifiedTime; } catch (e) { if (e.status !== 404) throw e; }
          if (ph.gidP || ph.orig) await upPlain(k, ph);
          ph.gpath = path; persist(k); } });
        continue;
      }
      if (ph.gs && (inPaket(k) || k.startsWith("#keg|")) && ph.orig && !ph.raw && !ph.gidP) { jobs.push({ rank: 3, run: () => upPlain(k, ph) }); continue; } // foto lama: lengkapi versi tanpa stamp
      if (ph.gs || ph.bad || !(inPaket(k) || k.startsWith("#keg|"))) continue;
      jobs.push({ rank: 1, run: () => upPhoto(k, ph) });
    }
    jobs.sort((x, y) => x.rank - y.rank);
    const total = jobs.length;
    const tick = () => { cloudProg = `Mengirim ke Drive… ${up}/${total}`; renderCloud(); };
    async function upPhoto(k, ph) {
      const q = parseKey(k);
      const path = q.keg ? `Kegiatan/${kegFolder(ph)}${kegSub(ph)}` : isDS(q.st) ? `FOTO_HARIAN/${dsIso(q.st)}/${clean(paket.find(p => p.id === q.pid).nama)}` : `FOTO_REVITSD_${pn(q.st)}/${clean(paket.find(p => p.id === q.pid).nama)}`;
      const props = { kka: "file", npsn, kind: "photo", k, t: sv(ph.t), lat: sv(ph.lat), lng: sv(ph.lng), acc: sv(ph.acc), sv: sv(ph.sv), cap: sv(ph.cap).slice(0, 90), gp: path.slice(0, 100), aw: ph.away ? "1" : "", raw: ph.raw ? "1" : "", room: sv(ph.room), ak: sv(ph.ak) };
      const meta = { name: fname(k), appProperties: props };
      let r = null;
      if (ph.gid) {
        try {
          r = await GD.put(ph.blob, meta, ph.gid);
          if (ph.gpath && ph.gpath !== path) { // judul/ruang berubah: pindah folder
            const mv = await GD.move(ph.gid, await F(path)); if (mv && mv.modifiedTime) r.modifiedTime = mv.modifiedTime; }
        } catch (e) { if (e.status !== 404) throw e; }
      }
      if (!r) r = await GD.put(ph.blob, { ...meta, parents: [await F(path)], mimeType: "image/jpeg" });
      await upPlain(k, ph, props, true);
      const cur = photos.get(k);
      if (cur === ph) { ph.gid = r.id; ph.gmod = r.modifiedTime; ph.gs = true; ph.gpath = path; persist(k); }
      else if (cur && !cur.gid) { cur.gid = r.id; persist(k); } // diganti saat sedang dikirim: versi baru akan memperbarui file yang sama
    }
    /* Versi tanpa stamp ikut dikirim agar aman dan bisa diunduh dari HP lain:
       foto persen → "FOTO_REVITSD_<persen> (tanpa stamp)/<ruang>", foto kegiatan → "Kegiatan (tanpa stamp)/<judul>" */
    const plainPath = (k, ph) => { const q = parseKey(k); if (q.keg) return `Kegiatan (tanpa stamp)/${kegFolder(ph)}${kegSub(ph)}`;
      const p = paket.find(x => x.id === q.pid); return p ? (isDS(q.st) ? `FOTO_HARIAN (tanpa stamp)/${dsIso(q.st)}/${clean(p.nama)}` : `FOTO_REVITSD_${pn(q.st)} (tanpa stamp)/${clean(p.nama)}`) : null; };
    async function upPlain(k, ph, props, content) {
      if (!ph.orig || ph.raw) return;
      const pathP = plainPath(k, ph); if (!pathP) return;
      const metaP = { name: fname(k).replace(/\.jpg$/, " - tanpa stamp.jpg"), appProperties: { ...(props || { kka: "file", npsn, kind: "photo", k, t: sv(ph.t), cap: sv(ph.cap).slice(0, 90) }), var: "plain", gp: pathP.slice(0, 100) } };
      let done = false;
      if (ph.gidP) {
        try { content ? await GD.put(ph.orig, metaP, ph.gidP) : await GD.patch(ph.gidP, metaP); await GD.move(ph.gidP, await F(pathP)); done = true; } catch (e) { if (e.status !== 404) throw e; }
      }
      if (!done) ph.gidP = (await GD.put(ph.orig, { ...metaP, parents: [await F(pathP)], mimeType: "image/jpeg" })).id;
      persist(k);
    }
    async function upVideoMeta(k, v) { // label sudut berubah: perbarui nama file & keterangan di Drive
      const p = paket.find(x => x.id === v.room);
      const idx = Math.max(0, roomClips(v.room, v.st).findIndex(([kk]) => kk === k));
      const name = rvName(p, idx, v, "stamp");
      const meta = { name, appProperties: { shot: sv(v.shot), title: sv(v.title).slice(0, 90), st: sv(v.st) } };
      const path = `${rvFolder(v.st)}/${clean(p.nama)}`, pathP = `${rvFolderP(v.st)}/${clean(p.nama)}`;
      for (const [id, pth] of [[v.gid, path], [v.gidP, pathP]]) if (id) {
        try { await GD.patch(id, meta); await GD.move(id, await F(pth)); } catch (e) { if (e.status !== 404) throw e; }
      }
      v.metaDirty = undefined; persistVid(k);
    }
    async function upVideo(k, v) {
      let path, pathP, name, nameP;
      if (v.room) {
        const p = paket.find(x => x.id === v.room);
        const idx = Math.max(0, roomClips(v.room, v.st).findIndex(([kk]) => kk === k));
        path = `${rvFolder(v.st)}/${clean(p.nama)}`; pathP = `${rvFolderP(v.st)}/${clean(p.nama)}`;
        name = rvName(p, idx, v, "stamp"); nameP = name;
      } else { path = "Video lainnya"; pathP = "Video lainnya/polos"; name = vidName(k); nameP = name.replace(/(\.\w+)$/, " - polos$1"); }
      const base = { kka: "file", npsn, kind: "video", k, t: sv(v.t), dur: sv(Math.round((v.dur || 0) * 10) / 10), title: sv(v.title).slice(0, 90),
        ext: sv(v.ext), room: sv(v.room), st: sv(v.st), ns: v.nostamp ? "1" : "", shot: sv(v.shot), nat: v.native ? "1" : "" };
      if (!v.gid) { v.gid = (await GD.put(v.blob, { name, parents: [await F(path)], appProperties: { ...base, var: "main" } })).id; persistVid(k); }
      if (v.plain && !v.gidP) { v.gidP = (await GD.put(v.plain, { name: nameP, parents: [await F(pathP)], appProperties: { ...base, var: "plain" } })).id; persistVid(k); }
      if (videos.get(k) === v) { v.gs = true; persistVid(k); }
    }
    tick();
    let firstErr = null;
    const worker = async () => {
      while (jobs.length && !firstErr) {
        const j = jobs.shift();
        try { await j.run(); up++; tick(); }
        catch (e) { // sesi habis / sinyal putus: hentikan & coba lagi nanti; kesalahan lain: lewati file itu saja
          if (e instanceof GD.AuthError || isNetErr(e)) firstErr = firstErr || e; else { skipped.push(e.message || String(e)); console.warn("sinkron dilewati:", e); } }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (firstErr) throw firstErr;

    // ---- 7) Kirim daftar ruang/tahap/profil bila berubah
    const h = stateHash();
    if (!stF || h !== lsGet("kka-gstateh")) {
      const blob = new Blob([JSON.stringify({ paket, stages: STAGES, profil, t: Date.now() })], { type: "application/json" });
      const meta = { name: "_data-aplikasi.json", appProperties: { kka: "file", npsn, kind: "state", k: "state" } };
      const r = stF ? await GD.put(blob, meta, stF.id) : await GD.put(blob, { ...meta, parents: [await F("")] });
      lsSet("kka-gstateh", h); lsSet("kka-gstatet", r.modifiedTime);
    }
    // ---- 8) Rapikan Drive: folder kosong dibuang (saat ada perubahan, sinkron manual, atau tiap 6 jam)
    let tidy = 0;
    if (manual || up || gone || Date.now() - (+lsGet("kka-gtidy") || 0) > 6 * 3600e3) {
      try { tidy = await GD.cleanEmpty(npsn); lsSet("kka-gtidy", String(Date.now())); }
      catch (e) { if (e instanceof GD.AuthError) throw e; console.warn("rapikan folder:", e); }
    }
    cloudLast = Date.now();
    cloudMsg = up || down || gone || kept ? [up && `${up} terkirim`, down && `${down} baru dari HP lain`, gone && `${gone} dihapus`, kept && `${kept} yang dibuang di Drive dikirim ulang (masih ada di HP)`].filter(Boolean).join(" · ") : "Sudah sama dengan Drive";
    if (tidy) cloudMsg += ` · ${tidy} folder kosong dirapikan`;
    if (skipped.length) { cloudMsg += ` · ${skipped.length} file gagal (dicoba lagi nanti): ${skipped[0].slice(0, 80)}`; cloudSoon(120000); }
    if (down) toast(`${down} foto/video baru dari HP lain.`);
    else if (manual) toast(cloudMsg + ".");
  } catch (e) {
    const net = isNetErr(e);
    cloudMsg = e instanceof GD.AuthError ? "Sesi Google berakhir — ketuk Masuk lagi."
      : net ? "Sinyal lemah/terputus — foto aman di HP, dikirim otomatis saat sinyal kembali." : "Gagal sinkron: " + e.message;
    if (net) cloudSoon(60000); // coba lagi otomatis
    if (manual) toast(cloudMsg);
  } finally {
    cloudBusy = false; cloudProg = ""; renderCloud(); render();
    if (wake) wake.release().catch(() => {});
    if (cloudAgain) { cloudAgain = false; cloudSoon(1500); }
  }
}

function renderCloud() {
  if (!window.GD) return;
  $("cloudOff").hidden = GD.enabled;
  $("cloudLogin").hidden = !GD.enabled || GD.known;
  $("cloudIn").hidden = !GD.enabled || !GD.known;
  if (!GD.enabled || !GD.known) return;
  const pend = cloudPending();
  $("cloudUser").textContent = GD.email || "Akun Google";
  $("cloudDot").className = "dot " + (!GD.valid ? "err" : cloudBusy ? "wait" : pend ? "wait" : "on");
  $("cloudState").textContent = !GD.valid ? "Sesi berakhir — ketuk Masuk lagi untuk melanjutkan sinkron."
    : cloudBusy ? cloudProg || "Menyinkronkan…"
    : [pend ? `${pend} antre dikirim` : "Semua tersinkron", cloudMsg && cloudMsg !== "Sudah sama dengan Drive" ? cloudMsg : "",
      cloudLast ? "terakhir " + jam(cloudLast) : ""].filter(Boolean).join(" · ");
  $("cloudRelogin").hidden = GD.valid;
  /* Token Google hanya berlaku ±1 jam: bila habis, sinkron berhenti diam-diam. Tampilkan pita peringatan
     di semua layar selama ada foto/video yang belum terkirim, satu ketukan untuk masuk lagi. */
  $("relogBar").hidden = GD.valid || !pend;
  if (!GD.valid && pend) $("relogMsg").textContent = `Sesi Google berakhir — ${pend} foto/video belum terkirim ke Drive.`;
  $("cloudSyncBtn").hidden = !GD.valid; $("cloudSyncBtn").disabled = cloudBusy;
  $("cloudSwitch").hidden = !GD.valid;
  { const rem = [...videos.values()].filter(v => v.remote && !v.blob);
    $("cloudVidAll").hidden = !GD.valid || !rem.length;
    $("cloudVidAll").textContent = `Ambil semua video ke HP ini (${rem.length} · ${(rem.reduce((a, v) => a + (v.size || 0) + (v.sizeP || 0), 0) / 1048576).toFixed(0)} MB)`; }
  // pilihan folder untuk tautan portal
  const sel = $("cloudFolder"), prev = sel.value;
  sel.innerHTML = STAGES.flatMap(st => [`FOTO_REVITSD_${pn(st)}`, `VIDEO_REVITSD_${pn(st)}`, `VIDEO_REVITSD_${pn(st)} (polos)`])
    .concat(["Kegiatan"]).map(x => `<option>${esc(x)}</option>`).join("");
  if (prev) sel.value = prev;
}
function cloudLoginGo() {
  if (pending || !$("review").hidden) { toast("Simpan atau batalkan foto yang sedang ditinjau dulu."); return; }
  GD.login(cloudForce);
}
$("cloudLoginBtn").addEventListener("click", () => { cloudForce = true; cloudLoginGo(); });
$("cloudRelogin").addEventListener("click", cloudLoginGo);
$("cloudSyncBtn").addEventListener("click", () => cloudSync(true));
$("relogBtn").addEventListener("click", () => {
  if (pending || !$("review").hidden) return toast("Simpan atau batalkan foto yang sedang ditinjau dulu.");
  try { sessionStorage.setItem("kka-relog", screen); } catch (er) {}
  lsSet("kka-autofail", null);
  GD.login(); // kembali ke aplikasi otomatis, lalu sinkron berlanjut
});
$("cloudOut").addEventListener("click", e => {
  const b = e.currentTarget;
  if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = "Yakin keluar?"; setTimeout(() => { delete b.dataset.armed; b.textContent = "Keluar"; }, 3000); return; }
  GD.logout(); lsSet("kka-gnpsn", null); cloudMsg = ""; renderCloud(); render();
  toast("Sudah keluar dari Google. Foto di HP ini tetap ada.");
});
$("cloudLinkBtn").addEventListener("click", async () => {
  const npsn = (profil.npsn || "").trim(); if (!npsn || !profil.nama) return toast("Isi nama sekolah dan NPSN dulu.");
  if (!GD.valid) return toast("Masuk Google lagi dulu.");
  const b = $("cloudLinkBtn"); b.disabled = true;
  try {
    const id = await GD.folder(npsn, $("cloudFolder").value, `Kamera Revit SD - ${profil.nama} (NPSN ${npsn})`);
    const url = await GD.makePublic(id);
    $("cloudLink").value = url; $("cloudLinkRow").hidden = false; $("cloudOpen").href = url;
    try { await navigator.clipboard.writeText(url); toast("Link folder disalin (siapa saja yang memiliki link dapat melihat)."); }
    catch (e) { $("cloudLink").select(); toast("Link siap — salin dari kotak di bawah tombol."); }
  } catch (e) { toast("Gagal membuat link: " + e.message); }
  b.disabled = false;
});
$("cloudLink").addEventListener("focus", e => e.target.select());
/* Ganti akun Google dalam satu ketukan: pastikan HP ini sudah memegang semua data dari akun lama,
   lalu keluar dan langsung masuk ke akun baru. Semua foto & video di HP ini otomatis dikirim ke Drive akun baru. */
$("cloudSwitch").addEventListener("click", e => {
  const b = e.currentTarget;
  if (cloudBusy) return toast("Tunggu sinkron selesai dulu.");
  const errored = /Gagal|berakhir|internet/i.test(cloudMsg || "");
  if (!GD.valid || errored || !cloudLast || Date.now() - cloudLast > 10 * 60000) {
    toast("Sinkronkan dulu sampai \"Semua tersinkron\", agar semua foto & video dari akun lama sudah ada di HP ini.");
    if (GD.valid) cloudSync(true); return;
  }
  if (cloudPending()) return toast(`Masih ada ${cloudPending()} file antre. Tunggu sampai semua tersinkron.`);
  if (!b.dataset.armed) {
    b.dataset.armed = 1; b.textContent = "Ketuk lagi: keluar & masuk akun baru";
    toast(`HP ini memegang ${photos.size} foto & ${videos.size} video. Setelah masuk akun baru, semuanya dikirim ke Drive akun baru. Akun lama tidak dipakai lagi di HP ini.`);
    setTimeout(() => { delete b.dataset.armed; b.textContent = "Ganti akun Google"; }, 6000); return;
  }
  if (pending || !$("review").hidden) return toast("Simpan atau batalkan foto yang sedang ditinjau dulu.");
  GD.logout(); lsSet("kka-gnpsn", null);
  try { sessionStorage.setItem("kka-switching", "1"); } catch (er) {}
  GD.login(true); // pilih akun baru di halaman Google
});

// Pemicu sinkron: saat dibuka, kembali online, aplikasi tampil lagi, dan berkala tiap 2 menit
(function cloudBoot() {
  if (!window.GD || !GD.enabled) { renderCloud(); return; }
  if (GD.loginError) { cloudForce = true; lsSet("kka-autofail", String(Date.now())); // jangan coba otomatis lagi untuk sementara
    try { const rl = sessionStorage.getItem("kka-relog"); if (rl) goScreen(rl); } catch (er) {}
    toast(GD.loginError === "access_denied" ? "Masuk Google dibatalkan." : "Perlu memilih akun Google lagi — ketuk Masuk Google."); }
  let sw = false; try { sw = sessionStorage.getItem("kka-switching") === "1"; sessionStorage.removeItem("kka-switching"); } catch (e) {}
  let relog = null; try { relog = sessionStorage.getItem("kka-relog"); sessionStorage.removeItem("kka-relog"); } catch (er) {}
  if (GD.justLoggedIn && relog) { goScreen(relog); toast("Masuk Google lagi berhasil. Mengirim foto & video ke Drive…"); }
  else if (GD.justLoggedIn) { goScreen("atur"); toast(sw ? "Akun baru tersambung. Semua foto & video dikirim ke Drive akun baru — biarkan aplikasi terbuka." : "Berhasil masuk Google. Menyinkronkan…"); setTimeout(() => $("cloudPanel").scrollIntoView({ block: "center" }), 300); }
  renderCloud();
  if (cloudOn() && GD.valid) setTimeout(() => cloudSync(false), GD.justLoggedIn ? 300 : 1500);
  /* Izin Google (token) hanya berlaku ±1 jam. Saat aplikasi dibuka/kembali dibuka dan izinnya habis (atau
     tinggal <10 menit), aplikasi memperbarui sendiri: membuka halaman Google sebentar tanpa perlu memilih
     akun (prompt=none), lalu kembali ke layar semula dan sinkron. Tidak dilakukan saat kamera/rekam/tinjau
     terbuka, saat offline, atau bila percobaan terakhir gagal (<1 jam) — maka pita "Masuk Google" tampil. */
  function autoRelogin() {
    if (!GD.enabled || !GD.known || !navigator.onLine || document.visibilityState !== "visible") return false;
    if (GD.valid && GD.expiresIn > 10 * 60000) return false;
    if (document.documentElement.classList.contains("vf-open") || pending || !$("review").hidden || restamping || cloudBusy) return false;
    if (Date.now() - (+lsGet("kka-autofail") || 0) < 3600000) return false;
    let last = 0; try { last = +sessionStorage.getItem("kka-autorelog") || 0; sessionStorage.setItem("kka-autorelog", String(Date.now())); } catch (er) {}
    if (Date.now() - last < 120000) return false; // cegah berulang-ulang
    try { sessionStorage.setItem("kka-relog", screen); } catch (er) {}
    GD.login(); return true;
  }
  if (!GD.justLoggedIn && !GD.loginError) setTimeout(autoRelogin, 1200);
  window.addEventListener("online", () => { if (!autoRelogin()) cloudSoon(1000); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { if (autoRelogin()) return; if (Date.now() - cloudLast > 60000) cloudSoon(800); } renderCloud(); });
  setInterval(() => { if (document.visibilityState === "visible" && cloudOn() && GD.valid) cloudSync(false); else renderCloud(); }, 120000);
})();

// ---------- Pasang sebagai aplikasi (PWA) ----------
let deferredPrompt = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredPrompt = e; $("installBtn").hidden = false; });
$("installBtn").addEventListener("click", async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; $("installBtn").hidden = true;
});
// ---------- Pembaruan aplikasi ----------
/* Saat versi baru diunggah ke Netlify, service worker baru aktif sendiri.
   Bila halaman ini masih versi lama, tampilkan banner "Versi baru tersedia". */
$("ver").textContent = APP_VERSION;
if ("serviceWorker" in navigator && window.isSecureContext) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("sw.js").then(reg => {
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
  }).catch(() => {});
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadController) $("updBar").hidden = false; });
}
$("updBtn").addEventListener("click", () => {
  if (pending || !$("review").hidden) { toast("Simpan atau batalkan foto yang sedang ditinjau dulu."); return; }
  location.reload();
});

// ---------- Mulai ----------
renderStageEd(); render(); renderCloud();
openDb().then(async d => {
  idb = d; await dbLoad();
  // Tahap yang masih punya foto tidak boleh hilang dari daftar
  const used = [...photos.keys()].map(parseKey).filter(q => !q.keg && !isDS(q.st)).map(q => q.st);
  const merged = [...new Set([...STAGES, ...used])].sort((a, b) => a - b);
  if (merged.length !== STAGES.length) { STAGES = merged; saveStages(); }
  renderStageEd(); render(); renderCloud();
  await checkBadPhotos();
  cloudSoon(1500);
  repairVideos();
});
/* Foto yang isinya tidak terbaca lagi (file galeri "pinjaman" di Android pada versi sebelum 2.17.4):
   ditandai agar operator memilih ulang, dan tidak dikirim ke Drive (pengiriman akan gagal terus). */
async function checkBadPhotos() {
  let n = 0;
  for (const [k, ph] of [...photos]) {
    if (ph.gs || !ph.blob) continue;
    let ok = false;
    try { ok = ph.blob.size > 0 && await canDecode(ph.blob); } catch (e) {}
    if (!ok) { ph.bad = true; n++; }
  }
  if (n) { render(); toast(`${n} foto tidak terbaca (rusak). Ketuk "Galeri" pada foto bertanda merah untuk memilih ulang.`); }
}
/* Video lama (sebelum v2.5.0) tersimpan tanpa keterangan durasi → galeri menampilkan 00:00 dan tidak bisa digeser.
   Diperbaiki sekali di latar; salinan di Drive ikut diganti isinya saat sinkron. */
async function repairVideos() {
  if (!window.KKAFix) return;
  let n = 0;
  for (const [k, v] of [...videos]) {
    if (v.fixed || !v.blob) continue;
    try {
      if (await KKAFix.needsFix(v.blob)) { v.blob = await KKAFix.fix(v.blob, v.dur); if (v.url) { URL.revokeObjectURL(v.url); v.url = null; } n++; if (v.gid) v.reup = true; }
      if (v.plain && await KKAFix.needsFix(v.plain)) { v.plain = await KKAFix.fix(v.plain, v.dur); if (v.purl) { URL.revokeObjectURL(v.purl); v.purl = null; } if (v.gidP) v.reup = true; }
      v.fixed = 1; persistVid(k);
    } catch (e) {}
  }
  if (n) { render(); toast(`${n} video lama diperbaiki: durasi kini terbaca. Unduh/bagikan ulang bila perlu.`); cloudSoon(2000); }
}
