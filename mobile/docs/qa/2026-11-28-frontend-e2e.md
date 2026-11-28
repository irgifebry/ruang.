# QA: E2E frontend native (Expo web preview) — 28 Nov 2026

## Metode

- Satu tab Orca yang sudah terbuka (`d9f2f2c9-8127-4079-becf-ca3af8412316`), **tanpa tab/browser baru**.
- Emulasi perangkat `iPhone 12` = **390 × 844**. Catatan: `orca set device` harus dijalankan **setelah** `goto`, karena navigasi penuh mereset viewport ke 500px.
- Alur: `localStorage.clear()` → splash/onboarding → 3 slide → `Lewati` → demo → 4 tab → form interaksi → auth/statik → percobaan login akun uji.
- Pengukuran memakai `getBoundingClientRect()` + `document.elementFromPoint()` agar hanya elemen yang benar-benar terlihat/disentuh yang dihitung. Ini penting karena Expo Router menyimpan layer layar lama di DOM; `innerText` tanpa filter masih menampilkan "Ringkasan" saat sudah di `/settings`.
- Screenshot Orca pada emulasi device ber-artefak pengulangan 2 × 2; screenshot dipakai hanya sebagai konfirmasi visual, bukan sebagai ukuran.

## Yang lolos

| Alur | Hasil |
| --- | --- |
| Onboarding | 3 slide, `Lanjut` di kanan, tombol lokal `Kembali` kembali ke slide sebelumnya (`scrollLeft` 700 → 350), ketiga label CTA terpusat (`btnCx = txtCx = 195`). |
| `Lewati` | Menandai flag `ruang.onboarding.seen` dan mendarat di `/` dengan tombol `Keluar demo`. |
| Demo | `Catat pengeluaran`, `Catat transaksi`, `Ubah/Hapus`, `Tambah kategori`, dan radio warna semuanya disabled. Tidak ada data yang ditulis. |
| Dashboard | Toggle `HARI`/`BULAN` berfungsi (highlight pindah). |
| Transaksi | Pencarian "Kopi" menyisakan satu baris yang terlihat. |
| Bantuan | Akordeon FAQ membuka isi jawaban. |
| Navigasi | 4 tab berpindah rute; `Kembali` di `/login` → `/onboarding`; tombol back 105 × 44 di semua layar non-tab. |
| Layout | `scrollWidth = 390` di semua layar yang diuji — **tidak ada overflow horizontal**. Tab bar terlihat (y 787–836), konten scroll tidak tertutup tab bar. |
| Ikon tab | glyph `wallet` kini 2 path (badan `19.1 × 17.5`), SVG `28px`, keempat ikon sejajar dengan label. |

## Temuan yang perlu direvisi

### ~~P1 — Data demo tidak konsisten~~ — DICABUT (false positive)

Pemeriksaan awal menekan filter `Pemasukan` saat kolom carian masih berisi "Kopi", sehingga wajar jika hasilnya 0. Verifikasi ulang dengan carian kosong menunjukkan **`2 PEMASUKAN`** (`Pemasukan bulanan`, `Bonus proyek`), sesuai Ringkasan dan Riwayat (`Rp 14.000.000`). **Tidak ada bug data demo; tidak perlu perbaikan.**

### P1 — Target sentuh di bawah 44 × 44 (di banyak layar)

| Layar | Elemen | Ukuran terukur |
| --- | --- | --- |
| Semua tab | `Keluar demo` | 100 × **31** |
| Ringkasan | `Atur anggaran` | 96 × **14** |
| Ringkasan | filter `Semua` | 55 × **14** |
| Ringkasan | `＋ Catat pengeluaran` | 176 × **42** |
| Transaksi | `Catat transaksi` | 163 × **42** |
| Pengaturan | `Buka transaksi` | 160 × **42** |
| Pengaturan | input nama/batas kategori | 270 × **37** |
| Login / Daftar | input email & password | 308 × **37** |
| Reset password | input | 300 × **37** |
| Bantuan | baris FAQ | 350 × **22** |
| Login | `Lupa kata sandi?` | 95 × **14** |
| Login / Daftar | `Belum punya akun? Daftar di sini` / `Sudah punya akun? Masuk di sini` | ~184 × **31** |
| Onboarding | `Lewati` | 41 × **17** |
| Onboarding | `Lanjut` | 96 × **42** |

Rekomendasi: minimum 44 × 44 untuk semua kontrol interaktif; untuk teks tautan kecil, perbesar area sentuh dengan padding tanpa mengubah ukuran font.

### P2 — Validasi form terlalu umum

- `/login` dikirim kosong → `Email atau kata sandi tidak cocok. Periksa lagi lalu coba masuk.` (padahal kedua field kosong).
- `/register` dikirim kosong → `Isi email dan kata sandi dengan benar.`

Tidak ada pesan per-field, `aria-invalid`, atau fokus otomatis ke field yang salah. Rekomendasi: validasi lokal per field dengan pesan spesifik dan fokus ke field pertama yang invalid.

### P2 — Input tidak punya label yang bisa diakses

Nama aksesibel input berasal dari placeholder saja: `nama@email.com`, `Minimal 8 karakter`, `Cari transaksi`, `Contoh: Kesehatan`, `0`. Pembaca layar tidak mendapat label permanen setelah teks diketik. Rekomendasi: `<Text>` label terhubung atau `accessibilityLabel` eksplisit.

### P2 — Teks 10px di Ringkasan/Riwayat

Terukur: `TOTAL ALOKASI`, sumbu grafik `1/4/7/10/...`, `Total pengeluaran`, `Total tersisa`, `Bulan terbaru`, `Rata-rata / bulan`, `MASUK`, `KELUAR · 30% masuk` semuanya `fontSize: 10`. Sulit dibaca di layar 390px. Rekomendasi: naikkan ke 11–12px atau pakai token tipografi yang sama dengan label lain.

### P3 — Semantik kontrol demo

`Tambah kategori` saat demo dirender sebagai `generic [disabled] clickable`, bukan `button`. Pembaca layar tidak mengumumkannya sebagai tombol. Rekomendasi: tetap pakai `Pressable`/`Button` dengan `disabled` dan `accessibilityState`.

### ~~P3 — Layar butuh sesi tidak bisa diverifikasi E2E~~ — DICABUT (salah cara uji)

`goto` penuh membuat state `DemoProvider` hilang, jadi `/settings/profile` tampak redirect ke `/login`. Bila dinavigasi **dari dalam aplikasi** (Pengaturan → `Profil`) saat demo, layar terbuka normal: `Keluar demo / Kembali / Profil / Mode demo — perubahan tidak disimpan / Identitas / ...` pada `scrollWidth = 390`. Semua panel write sudah disabled. `/oauth-consent` memang butuh sesi dan parameter OAuth; ini bukan bug UI. Percobaan login akun uji gagal (kredensial tidak berlaku), tetapi tidak diperlukan untuk memverifikasi Profil karena demo sudah cukup.

## Catatan tooling (bukan bug aplikasi)

- `orca set device` harus dipanggil ulang setelah setiap `goto` penuh.
- Navigator menyimpan screen lama di DOM; pengukuran wajib difilter dengan `elementFromPoint`, kalau tidak angka "small targets"/"tiny text" akan tercampur dari halaman sebelumnya.
- Screenshot device Orca menampilkan konten 2 × 2; pakai snapshot/DOM untuk verifikasi struktural.

## Lampiran data mentah

- `/private/var/folders/qz/fzlplqss3kq2zwdplnszgv9r0000gn/T/opencode/e2e-uiux.jsonl`
- `/private/var/folders/qz/fzlplqss3kq2zwdplnszgv9r0000gn/T/opencode/e2e-uiux-visible.jsonl`
