# Back button Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tambahkan tombol back visual di delapan layar non-tab dengan fallback per layar, tanpa mengganggu tab, auth, atau demo.

**Architecture:** Satu komponen `BackButton` + hook `useAppBack(fallback)` memakai `router.canGoBack()`/`router.back()` dan `router.replace(fallback)`. Delapan layar memasangnya; onboarding memakai versi lokal yang kembali ke slide sebelumnya.

**Tech Stack:** Expo Router, React Native `Pressable`/`Animated`, Solar icon `arrow-left`, token `tokens(resolved)`, `node:test` source-level, Orca CLI browser.

**Spec:** `mobile/docs/superpowers/specs/2026-11-28-back-button-design.md`

## Global Constraints

- Tombol tidak muncul di empat tab Ringkasan/Transaksi/Riwayat/Pengaturan.
- `canGoBack() === true` → `router.back()`; kalau false → `router.replace(fallback)`.
- Fallback: `/login` → `/onboarding`; `/register`, `/reset-password`, `/help`, `/about`, `/oauth-consent` → `/login`; `/settings/profile` → `/settings`.
- Onboarding slide 2/3 kembali ke slide lokal, bukan router.
- Ikon Solar `arrow-left`, warna dari token, tidak ada hex baru, tidak ada library baru.
- Hardware back Android / swipe iOS tidak diubah.
- Semua layer dipin tes source-level; `expo export` tidak menangkap import undefined.
- Commit dan push ke `origin/main` setelah verifikasi. Jangan stage `next-env.d.ts` (perubahan lama di luar task ini).

## Review Focus

- Fallback loop: login → `/` → login. Pin: tes memeriksa fallback literal per layar dan tidak ada `/` sebagai fallback auth.
- `router.canGoBack()` sering false karena `replace`. Pin: tes komponen memanggil `canGoBack` dan `replace(fallback)`.
- Named import mismatch seperti bug Task 9/11/14. Pin: tes `back-button.test.mjs` mengecek eksport default/named dan pemakaian di delapan layar.
- Tombol muncul di tab atau mengganggu demo. Pin: tes source-level bahwa keempat file tab tidak mengandung `BackButton`.
- Onboarding tombol baru bentrok dengan teks "Kembali" lama. Pin: tes bahwa tidak ada teks "Kembali" lama yang berdiri sendiri dan `goTo(position - 1)` dipakai.

---

### Task 1: BackButton + integrasi delapan layar

**Files:**
- Create: `mobile/src/components/BackButton.jsx`, `mobile/tests/back-button.test.mjs`
- Modify: `mobile/app/login.jsx`, `register.jsx`, `reset-password.jsx`, `help.jsx`, `about.jsx`, `oauth-consent.jsx`, `app/settings/profile.jsx`, `src/screens/Onboarding.jsx`

**Interfaces:**
- Consumes: `useRouter()` dari expo-router, `tokens(resolved)`/`useTheme()`, `SolarIcon`, `Animated`.
- Produces: `BackButton({ fallback, label })` default + named export; `useAppBack(fallback)` → `{ canBack, goBack }`.

- [ ] **Step 1: Tulis tes yang gagal**

`mobile/tests/back-button.test.mjs`:
1. `BackButton.jsx` mengandung `router.canGoBack()`, `router.back()`, `router.replace(fallback)`.
2. Komponen memakai `SolarIcon` dengan `name="arrow-left"`, `Pressable`, `hitSlop`, dan `Animated.timing`.
3. Tidak ada hex literal; memakai `tokens(`.
4. Delapan file layar mengandung `<BackButton` dengan fallback yang benar sesuai tabel Global Constraints.
5. Keempat tab `(app)/index.jsx`, `transactions.jsx`, `history.jsx`, `settings/index.jsx` tidak mengandung `BackButton`.
6. `Onboarding.jsx` tidak lagi memakai teks "Kembali" lama dan memanggil `goTo(position - 1)`.

- [ ] **Step 2: Jalankan tes, pastikan gagal**

Run: `cd mobile && node --test tests/back-button.test.mjs`
Expected: FAIL.

- [ ] **Step 3: Implementasi**

Buat `BackButton.jsx`: baris pertama dengan `marginBottom: t.spacing.card`, ikon + teks, press-scale 120 ms `useNativeDriver: true`, `accessibilityRole="button"`, `accessibilityLabel={label}`. Pasang di delapan layar dengan fallback sesuai tabel. Di `Onboarding.jsx`, ganti tombol teks lama dengan `BackButton` lokal yang memanggil `goTo(position - 1)` dan tidak memakai router.

- [ ] **Step 4: Verifikasi**

Run: `cd mobile && npm test && npx expo export --platform ios --platform android`. Lalu di Orca CLI browser cek: `/login` → tekan back → `/onboarding`; `/register` → `/login`; `/settings/profile` → `/settings`; tab tidak punya tombol back; onboarding slide 2 → back ke slide 1.

- [ ] **Step 5: Commit dan push**

```bash
cd "/Volumes/Backup/Irgi/NyobaNyobaBikinAplikasiWeb/Web Manajemen Uang"
git add mobile/src/components/BackButton.jsx mobile/tests/back-button.test.mjs mobile/app mobile/src/screens/Onboarding.jsx
git diff --cached --check
git commit -m "feat(mobile): add native back button on non-tab screens"
git push origin main
```

Jangan stage `next-env.d.ts`.

## Self-Review

- Spec coverage: komponen, delapan layar, onboarding, tab exclusion, fallback, tes, Orca, commit. Lengkap.
- Step scan: tiap step punya hasil yang bisa dicek.
- Type consistency: `BackButton({ fallback, label })`, `useAppBack(fallback)`, fallback strings identik di spec dan tes.
- Review focus: kelima risiko punya tes.
- Proportion: plan pendek, tidak menulis body komponen penuh.
