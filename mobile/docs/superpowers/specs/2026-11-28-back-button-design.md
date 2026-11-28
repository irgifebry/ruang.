# Desain: tombol back native

## Intent

Karena semua header Expo Router disembunyikan, layar non-tab tidak punya
penanda visual untuk kembali. Android masih punya hardware back dan iOS swipe,
tapi itu tidak terlihat. Tambahkan tombol panah kiri atas yang konsisten di
layar berlapis, bukan di empat tab utama.

## Goals

- Tombol back muncul di `/login`, `/register`, `/reset-password`, `/help`,
  `/about`, `/settings/profile`, `/oauth-consent`, dan slide onboarding.
- Tombol memakai `router.canGoBack()` → `router.back()`; bila tidak ada riwayat,
  memakai fallback per layar yang definitively tidak bikin loop.
- Tidak muncul di Ringkasan/Transaksi/Riwayat/Pengaturan — tab bar sudah
  menjadi navigasi di sana.
- Ekspresi visual memakai ikon Solar Bold `arrow-left`, token warna, dan animasi
  tekan singkat; tidak ada library baru.

## Non-goals / anti-goals

- Tidak mengubah tab bar atau menambah back di tab.
- Tidak mengubah perilaku `AppShell`, auth, demo, atau deep link.
- Tidak menimpa hardware back Android / swipe iOS; tombol ini hanya tambahan.

## Constraints

- Banyak navigasi memakai `router.replace()`, jadi `canGoBack()` sering false —
  fallback wajib ada dan berbeda per layar.
- Fallback tidak boleh mengarah ke layar yang langsung meredirect balik ke
  layar asal (misalnya `/login` → `/` → `/login`).
- Slide onboarding sudah punya teks "Kembali"; tombol baru harus menggantikan
  atau menyatukannya, bukan berduaan.
- Setiap layar dan komponen baru dipin tes source-level; `expo export` tidak
  menangkap named import yang undefined.
- Tidak ada hex literal baru.

## Approaches

1. **BackButton bersama + fallback per layar (dipilih).** Satu komponen
   `src/components/BackButton.jsx`, satu hook `useAppBack(fallback)`, dipasang
   delapan layar. Paling konsisten dan biaya rendah.
2. **Mengaktifkan header bawaan Expo Router.** Cepat, tapi memunculkan lagi
   judul ganda dan baris putih yang baru saja dihilangkan. Ditolak.
3. **Back global di root layout.** Sulit menentukan fallback yang benar untuk
   tiap rute dan berisiko mengganggu tab. Ditolak.

## Keputusan desain

### Komponen

`BackButton({ fallback, label = 'Kembali' })`:
- `const router = useRouter();`
- `canBack = router.canGoBack?.() ?? false`
- `onPress`: `canBack ? router.back() : router.replace(fallback)`
- `Pressable` dengan `hitSlop={12}`, ikon `SolarIcon name="arrow-left"` warna
  `t.ink`, teks opsional, `accessibilityRole="button"`, dan press-scale
  `Animated.timing` 120 ms (native driver).
- Posisi: baris pertama di atas headline/konten tiap layar, dengan
  `marginBottom: t.spacing.card`.

### Fallback per layar

| Layar | Fallback |
| --- | --- |
| `/login` | `/onboarding` |
| `/register` | `/login` |
| `/reset-password` | `/login` |
| `/help`, `/about` | `/login` |
| `/settings/profile` | `/settings` |
| `/oauth-consent` | `/login` |
| Onboarding slide 2/3 | slide sebelumnya (tetap pakai state lokal, bukan router) |

### Integrasi

- Delapan file layar mendapat `<BackButton fallback="..." />`.
- `Onboarding.jsx`: ganti teks "Kembali" dengan tombol yang memanggil
  `goTo(position - 1)`; jangan memakai `router.back()` di sini.
- Tes `tests/back-button.test.mjs`: komponen ada, memanggil `canGoBack`/`back`/
  `replace`, tidak ada hex, dan delapan layar memasangnya dengan fallback yang
  benar.

## Yang diserahkan ke builder

- Apakah label teks ditampilkan atau hanya ikon (usulan: ikon + "Kembali"
  pada layar auth, ikon saja di onboarding).
- Detail `hitSlop` dan durasi animasi dalam rentang kecil.

## Verification

- `cd mobile && npm test`, `npx expo export --platform ios --platform android`.
- Orca CLI browser: buka tiap layar non-tab, tekan tombol → balik ke tempat
  yang diharapkan; pada tab tidak ada tombol back.
