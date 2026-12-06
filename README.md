# Workspace Tim Development RDN (versi GitHub Pages)

Web workspace tim: papan tugas, pengumuman, kalender, link, **lokasi dengan peta Google Maps**, dan **peta coretan** bersama.
Semuanya **gratis tanpa kartu kredit**:

| Bagian | Layanan | Biaya |
|---|---|---|
| Hosting web | GitHub Pages | Gratis |
| Login Google + database bersama | Firebase (paket Spark) | Gratis, tanpa kartu |
| Peta lokasi | Google Maps sematan (iframe) | Gratis, tanpa API key |
| Peta coretan | OpenStreetMap + citra satelit Esri (Leaflet) | Gratis, tanpa API key |

## Isi folder

| File | Fungsi |
|---|---|
| `index.html` | Tampilan halaman |
| `app.js` | Logika aplikasi (login, data, peta) |
| `firebase-config.js` | **Wajib diisi** dengan konfigurasi Firebase kamu |
| `firestore.rules` | Aturan keamanan: siapa saja yang boleh akses (daftar email tim) |
| `data-awal.json` | Data dari workspace lama (lokasi tapin + contoh tugas/agenda) untuk diimpor sekali |

---

## Langkah 1 — Buat repositori GitHub & aktifkan Pages

1. Buka github.com → **New repository** → beri nama, misalnya `workspace-rdn` → **Create repository**.
   Di akun GitHub gratis, GitHub Pages butuh repositori **Public**. Tidak masalah: kodenya memang boleh publik, sedangkan **data tim tetap terkunci** oleh `firestore.rules`.
2. Upload semua file di folder ini (tombol **Add file → Upload files**, atau `git push`).
3. Buka **Settings → Pages** → *Source*: **Deploy from a branch** → Branch: **main**, folder **/ (root)** → **Save**.
4. Tunggu 1–2 menit. Alamat web kamu: `https://USERNAME.github.io/workspace-rdn/`

## Langkah 2 — Buat proyek Firebase (gratis)

1. Buka **console.firebase.google.com** → **Create a project** → beri nama (misal `workspace-rdn`) → Google Analytics boleh dimatikan → **Create**.
2. Di halaman proyek, klik ikon **Web `</>`** (Add app) → beri nama → **Register app**.
3. Firebase menampilkan kode berisi `const firebaseConfig = { ... }`. Salin nilai-nilainya ke file **`firebase-config.js`** (ganti semua yang berawalan `ISI_`).

## Langkah 3 — Aktifkan login Google

1. Firebase Console → **Build → Authentication** → **Get started**.
2. Tab **Sign-in method** → pilih **Google** → **Enable** → pilih email dukungan → **Save**.
3. Tab **Settings → Authorized domains** → **Add domain** → isi `USERNAME.github.io` (tanpa `https://` dan tanpa nama repo).

## Langkah 4 — Buat database & pasang aturan keamanan

1. Firebase Console → **Build → Firestore Database** → **Create database**.
2. Lokasi: pilih **asia-southeast2 (Jakarta)** → mode **Production** → **Create**.
3. Buka tab **Rules**, hapus isinya, lalu tempel seluruh isi file **`firestore.rules`**.
4. Ganti daftar email contoh dengan **email Gmail semua anggota tim** (huruf kecil semua), lalu klik **Publish**.

## Langkah 5 — Push & buka

1. Commit `firebase-config.js` yang sudah diisi, lalu push ke GitHub.
2. Buka `https://USERNAME.github.io/workspace-rdn/` → **Masuk dengan Google** → isi profil.
3. **Sekali saja:** klik profil kamu (kiri bawah) → **Impor data awal** (klik dua kali untuk konfirmasi) untuk memindahkan lokasi *tapin* dan data contoh dari workspace lama. Data bertanda "Contoh" boleh dihapus.

---

## Cara pakai peta

**Lokasi (Google Maps)**
- Klik **Tambah lokasi**, tempel **link Google Maps** atau **koordinat** (klik kanan titik di Google Maps → klik angka koordinatnya untuk menyalin).
- Peta Google tampil langsung di halaman, bisa ganti **Peta / Satelit**, plus tombol **Buka di Google Maps** dan **Petunjuk arah**.
- Supaya tampil persis seperti di Google Maps (dengan nama tempat): di Google Maps buka tempatnya → **Bagikan → Sematkan peta → Salin HTML**, lalu tempel di kolom *Kode sematkan*.

**Peta coretan**
- Buat **Lembar baru** (geser peta dulu ke area yang mau dicoret).
- Alat: Geser, Pena, Rute (klik titik demi titik, klik dua kali untuk selesai), Garis, Kotak, Lingkaran, Pin, Teks, Hapus, Undo, 6 warna, 3 ketebalan.
- Ganti latar **Peta jalan / Satelit** lewat pilihan di samping tombol Lembar.
- Lokasi dari tab Lokasi ikut tampil sebagai pin hitam (klik untuk link Google Maps).
- Coretan bisa sebanyak apa pun tanpa biaya; semua anggota melihatnya langsung.

> Peta Google sematan memang tidak bisa dicoret (isinya milik Google), karena itu coretan memakai peta OpenStreetMap yang gratis tanpa API key.

## Project Manager, proyek & anggaran

- Email Project Manager ditulis di **dua tempat** yang harus sama: `PM_EMAILS` di `app.js` dan fungsi `isPM()` di `firestore.rules`.
- Hanya PM yang bisa: membuat/mengubah **pengumuman**, membuat **proyek baru**, mengubah **anggaran & rincian biaya**, memilih peran "Project Manager", dan menjalankan *Impor data awal*.
- Anggota lain tetap bisa melihat semua proyek & anggaran, menulis catatan biasa, dan menghubungkan tugas ke proyek.
- Anggaran dan rincian tetap bisa diubah setelah proyek berstatus **Selesai**; setiap perubahan tercatat di **Riwayat perubahan**.

## Menambah atau menghapus anggota

Edit daftar email di Firebase Console → Firestore Database → **Rules** → **Publish**. Tidak perlu push ulang ke GitHub.

## Batas gratis

- **Firebase Spark**: kuota harian baca/tulis dan penyimpanan yang cukup besar untuk tim kecil. Kalau suatu hari terlampaui, data berhenti tersimpan sampai kuota reset besok — tidak ada tagihan karena tidak ada kartu terdaftar.
- **Google Maps sematan & OpenStreetMap**: tanpa API key, tanpa tagihan. Gunakan sewajarnya (tile OpenStreetMap tidak untuk lalu lintas sangat besar).

## Kalau ada masalah

| Gejala | Solusi |
|---|---|
| "Belum terhubung ke Firebase" | `firebase-config.js` belum diisi (Langkah 2). |
| "Akses belum dibuka" | Email belum ada di daftar `firestore.rules` (Langkah 4), atau aturan belum di-*Publish*. |
| Error *unauthorized-domain* saat login | Tambahkan `USERNAME.github.io` di Authorized domains (Langkah 3). |
| Halaman berhenti di "Memuat…" | Buka lewat alamat GitHub Pages, bukan dobel-klik file `index.html` di komputer. |
| Popup login tidak muncul | Izinkan popup untuk situs ini di browser. |
| Peta kosong | Periksa koneksi internet; beberapa jaringan kantor memblokir google.com atau openstreetmap.org. |

Mencoba di komputer sendiri sebelum push: jalankan `python -m http.server 8000` di folder ini, buka `http://localhost:8000`, dan tambahkan `localhost` di Authorized domains (biasanya sudah ada).
