# Sistem Peminjaman Ruang Diskusi Perpustakaan

Aplikasi web *full-stack* berbasis antarmuka terpadu (*single-panel*) untuk mengelola peminjaman ruang diskusi dan pembagian nomor loker otomatis di Perpustakaan Universitas Gunadarma.

## Fitur Utama

- **Monitoring Real-Time:** Menampilkan tanggal & waktu aktif, kuota ketersediaan ruang (5 ruang), kuota loker (30 loker), serta status masing-masing ruangan (`Kosong` / `Terpakai`).
- **Pengacakan Nomor Loker Otomatis:** Mengacak nomor loker yang tersedia (1–30) menggunakan algoritma *Fisher-Yates Shuffle* dengan rasio **1 loker untuk maksimal 2 mahasiswa**.
- **Validasi Aturan Bisnis:**
  - Minimal **4 mahasiswa** dalam satu kelompok peminjaman.
  - Validasi format **NPM tepat 8 digit angka** (tanpa duplikasi dalam satu kelompok) dan nama maksimal 100 karakter.
- **Operasi CRUD Lengkap dalam Satu Panel:**
  - **Create:** Tambah data peminjaman baru dan pembagian loker otomatis.
  - **Read:** Pembaruan status ruangan, loker, dan daftar peminjaman aktif secara langsung.
  - **Update:** Edit data anggota kelompok atau pindah ruang diskusi dengan penyesuaian loker otomatis.
  - **Delete (*Soft Delete*):** Penyelesaian sesi peminjaman (`Selesai`) untuk mengosongkan kembali ruang dan loker sambil menjaga arsip riwayat di database.

## Teknologi yang Digunakan

- **Frontend:** ReactJS (Vite), Tailwind CSS, Axios
- **Backend:** Node.js, Express.js
- **Database:** MySQL (`mysql2`)

## Struktur Proyek

```text
├── backend/
│   ├── config/
│   │   └── db.js          # Konfigurasi koneksi pool MySQL
│   ├── server.js          # REST API & logika pengacakan loker
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.jsx        # Antarmuka utama 1 panel & integrasi API
│   │   ├── index.css      # Konfigurasi Tailwind CSS & styling kustom
│   │   └── main.jsx
│   ├── vite.config.js
│   └── package.json
└── README.md
