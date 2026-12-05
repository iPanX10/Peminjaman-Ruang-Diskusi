const express = require('express');
const cors = require('cors');
const pool = require('./config/db');

const app = express();
app.use(cors());
app.use(express.json());

// Mengacak nomor loker (1-30) yang tidak sedang kosong
function acakLokerTersedia(lokerTerpakai, jumlahButuh) {
  const semuaLoker = Array.from({ length: 30 }, (_, i) => i + 1);
  const tersedia = semuaLoker.filter((no) => !lokerTerpakai.includes(no));

  if (tersedia.length < jumlahButuh) {
    throw new Error('Kapasitas loker tersedia tidak mencukupi!');
  }

  // Algoritma Fisher-Yates Shuffle (acak array loker tersedia)
  for (let i = tersedia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [tersedia[i], tersedia[j]] = [tersedia[j], tersedia[i]];
  }

  return tersedia.slice(0, jumlahButuh);
}

// 1. READ: Ambil status 5 ruang, 30 loker, dan daftar peminjaman aktif
app.get('/api/status-panel', async (req, res) => {
  try {
    const [peminjamanRows] = await pool.query(
      "SELECT * FROM peminjaman WHERE status = 'Aktif' ORDER BY waktu_pinjam DESC"
    );
    const [anggotaRows] = await pool.query(
      `SELECT a.* FROM anggota_peminjam a 
       JOIN peminjaman p ON a.peminjaman_id = p.id 
       WHERE p.status = 'Aktif'`
    );

    const dataAktif = peminjamanRows.map((p) => ({
      ...p,
      anggota: anggotaRows.filter((a) => a.peminjaman_id === p.id)
    }));

    const ruangTerpakai = peminjamanRows.map((p) => p.ruang_diskusi);
    const lokerTerpakai = [...new Set(anggotaRows.map((a) => a.nomor_loker))];

    res.json({ dataAktif, ruangTerpakai, lokerTerpakai });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 2. CREATE: Tambah peminjaman baru & acak nomor loker
app.post('/api/peminjaman', async (req, res) => {
  const { ruang_diskusi, anggota } = req.body;

  if (!anggota || anggota.length < 4) {
    return res.status(400).json({ message: 'Minimal harus 4 mahasiswa untuk menggunakan ruang diskusi!' });
  }

  for (const mhs of anggota) {
    if (!mhs.nama || mhs.nama.trim().length === 0 || mhs.nama.length > 100) {
      return res.status(400).json({ message: 'Nama wajib diisi (maksimal 100 karakter).' });
    }
    if (!/^\d{8}$/.test(mhs.npm)) {
      return res.status(400).json({ message: `NPM "${mhs.npm}" harus tepat 8 digit angka.` });
    }
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [cekRuang] = await conn.query(
      "SELECT id FROM peminjaman WHERE ruang_diskusi = ? AND status = 'Aktif'",
      [ruang_diskusi]
    );
    if (cekRuang.length > 0) {
      throw new Error(`Ruang Diskusi ${ruang_diskusi} sedang digunakan!`);
    }

    const [lokerRows] = await conn.query(
      `SELECT DISTINCT a.nomor_loker FROM anggota_peminjam a
       JOIN peminjaman p ON a.peminjaman_id = p.id WHERE p.status = 'Aktif'`
    );
    const lokerTerpakai = lokerRows.map((r) => r.nomor_loker);

    // 1 loker maksimal untuk 2 mahasiswa
    const jumlahLokerButuh = Math.ceil(anggota.length / 2);
    const lokerTerpilih = acakLokerTersedia(lokerTerpakai, jumlahLokerButuh);

    const [insertPinjam] = await conn.query(
      "INSERT INTO peminjaman (ruang_diskusi, status) VALUES (?, 'Aktif')",
      [ruang_diskusi]
    );
    const peminjamanId = insertPinjam.insertId;

    for (let i = 0; i < anggota.length; i++) {
      const nomorLoker = lokerTerpilih[Math.floor(i / 2)];
      await conn.query(
        'INSERT INTO anggota_peminjam (peminjaman_id, nama, npm, nomor_loker) VALUES (?, ?, ?, ?)',
        [peminjamanId, anggota[i].nama.trim(), anggota[i].npm, nomorLoker]
      );
    }

    await conn.commit();
    res.status(201).json({ message: 'Peminjaman berhasil disimpan!', lokerTerpilih });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ message: err.message });
  } finally {
    conn.release();
  }
});

// 3. UPDATE: Edit data peminjaman aktif
app.put('/api/peminjaman/:id', async (req, res) => {
  const { id } = req.params;
  const { ruang_diskusi, anggota } = req.body;

  if (!anggota || anggota.length < 4) {
    return res.status(400).json({ message: 'Minimal tetap harus 4 mahasiswa!' });
  }

  for (const mhs of anggota) {
    if (!mhs.nama || mhs.nama.trim().length === 0 || mhs.nama.length > 100) {
      return res.status(400).json({ message: 'Nama wajib diisi (maksimal 100 karakter).' });
    }
    if (!/^\d{8}$/.test(mhs.npm)) {
      return res.status(400).json({ message: `NPM "${mhs.npm}" harus tepat 8 digit angka.` });
    }
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [oldAnggota] = await conn.query(
      'SELECT DISTINCT nomor_loker FROM anggota_peminjam WHERE peminjaman_id = ?',
      [id]
    );
    let lokerKelompok = oldAnggota.map((r) => r.nomor_loker);
    const jumlahLokerButuh = Math.ceil(anggota.length / 2);

    if (jumlahLokerButuh > lokerKelompok.length) {
      const [allUsedRows] = await conn.query(
        `SELECT DISTINCT a.nomor_loker FROM anggota_peminjam a
         JOIN peminjaman p ON a.peminjaman_id = p.id WHERE p.status = 'Aktif'`
      );
      const semuaTerpakai = allUsedRows.map((r) => r.nomor_loker);
      const tambahan = acakLokerTersedia(semuaTerpakai, jumlahLokerButuh - lokerKelompok.length);
      lokerKelompok = [...lokerKelompok, ...tambahan];
    } else {
      lokerKelompok = lokerKelompok.slice(0, jumlahLokerButuh);
    }

    await conn.query('UPDATE peminjaman SET ruang_diskusi = ? WHERE id = ?', [ruang_diskusi, id]);
    await conn.query('DELETE FROM anggota_peminjam WHERE peminjaman_id = ?', [id]);

    for (let i = 0; i < anggota.length; i++) {
      const nomorLoker = lokerKelompok[Math.floor(i / 2)];
      await conn.query(
        'INSERT INTO anggota_peminjam (peminjaman_id, nama, npm, nomor_loker) VALUES (?, ?, ?, ?)',
        [id, anggota[i].nama.trim(), anggota[i].npm, nomorLoker]
      );
    }

    await conn.commit();
    res.json({ message: 'Data peminjaman berhasil diperbarui!' });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ message: err.message });
  } finally {
    conn.release();
  }
});

// 4. DELETE / CHECKOUT: Selesaikan sesi peminjaman
app.patch('/api/peminjaman/:id/selesai', async (req, res) => {
  try {
    await pool.query("UPDATE peminjaman SET status = 'Selesai' WHERE id = ?", [req.params.id]);
    res.json({ message: 'Sesi selesai. Ruang diskusi dan loker kini tersedia kembali.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.listen(5000, () => console.log('Server Backend berjalan di http://localhost:5000'));