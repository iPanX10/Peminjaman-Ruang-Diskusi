import { useState, useEffect } from 'react';
import axios from 'axios';

const API_URL = 'http://localhost:5000/api';

const initialAnggota = () => [
  { nama: '', npm: '' },
  { nama: '', npm: '' },
  { nama: '', npm: '' },
  { nama: '', npm: '' }
];

export default function App() {
  // Waktu & Tanggal Real-Time
  const [waktuSekarang, setWaktuSekarang] = useState(new Date());

  // Data dari Backend (MySQL)
  const [dataAktif, setDataAktif] = useState([]);
  const [ruangTerpakai, setRuangTerpakai] = useState([]);
  const [lokerTerpakai, setLokerTerpakai] = useState([]);

  // Form Input & Edit
  const [ruangDipilih, setRuangDipilih] = useState(1);
  const [anggota, setAnggota] = useState(initialAnggota());
  const [editId, setEditId] = useState(null);
  const [pesan, setPesan] = useState({ tipe: '', teks: '' });
  const [loading, setLoading] = useState(false);

  // Pembaruan Jam & Tanggal Real-Time per detik
  useEffect(() => {
    const timer = setInterval(() => setWaktuSekarang(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // READ: Ambil status 5 ruangan, 30 loker, dan daftar peminjaman aktif
  const fetchStatusPanel = async () => {
    try {
      const res = await axios.get(`${API_URL}/status-panel`);
      setDataAktif(res.data.dataAktif);
      setRuangTerpakai(res.data.ruangTerpakai);
      setLokerTerpakai(res.data.lokerTerpakai);

      if (!editId) {
        const kosongPertama = [1, 2, 3, 4, 5].find(
          (r) => !res.data.ruangTerpakai.includes(r)
        );
        if (kosongPertama) setRuangDipilih(kosongPertama);
      }
    } catch (err) {
      console.error('Gagal memuat data panel:', err);
    }
  };

  useEffect(() => {
    fetchStatusPanel();
  }, []);

  // Format Tanggal & Jam Indonesia
  const formatTanggal = waktuSekarang.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
  const formatJam = waktuSekarang.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });

  // Handler Input Nama & NPM
  const handleInputChange = (index, field, value) => {
    const updated = [...anggota];
    if (field === 'npm') {
      updated[index][field] = value.replace(/\D/g, '').slice(0, 8);
    } else {
      updated[index][field] = value.slice(0, 100);
    }
    setAnggota(updated);
  };

  const tambahBaris = () => {
    if (anggota.length < 10) {
      setAnggota([...anggota, { nama: '', npm: '' }]);
    }
  };

  const hapusBaris = (index) => {
    if (anggota.length > 4) {
      setAnggota(anggota.filter((_, i) => i !== index));
    }
  };

  const resetForm = () => {
    setEditId(null);
    setAnggota(initialAnggota());
    const kosongPertama = [1, 2, 3, 4, 5].find((r) => !ruangTerpakai.includes(r));
    if (kosongPertama) setRuangDipilih(kosongPertama);
  };

  // CREATE & UPDATE
  const handleSubmit = async (e) => {
    e.preventDefault();
    setPesan({ tipe: '', teks: '' });

    if (anggota.length < 4) {
      return setPesan({ tipe: 'error', teks: 'Minimal wajib 4 mahasiswa!' });
    }

    const npmSet = new Set();
    for (let i = 0; i < anggota.length; i++) {
      const { nama, npm } = anggota[i];
      if (!nama.trim()) {
        return setPesan({ tipe: 'error', teks: `Nama mahasiswa baris ke-${i + 1} wajib diisi.` });
      }
      if (npm.length !== 8) {
        return setPesan({ tipe: 'error', teks: `NPM baris ke-${i + 1} harus tepat 8 digit.` });
      }
      if (npmSet.has(npm)) {
        return setPesan({ tipe: 'error', teks: `NPM ${npm} tercatat ganda dalam satu form.` });
      }
      npmSet.add(npm);
    }

    setLoading(true);
    try {
      if (editId) {
        const res = await axios.put(`${API_URL}/peminjaman/${editId}`, {
          ruang_diskusi: Number(ruangDipilih),
          anggota
        });
        setPesan({ tipe: 'sukses', teks: res.data.message });
      } else {
        const res = await axios.post(`${API_URL}/peminjaman`, {
          ruang_diskusi: Number(ruangDipilih),
          anggota
        });
        setPesan({
          tipe: 'sukses',
          teks: `${res.data.message} Loker didapat: #${res.data.lokerTerpilih.join(', #')}`
        });
      }
      resetForm();
      fetchStatusPanel();
    } catch (err) {
      setPesan({
        tipe: 'error',
        teks: err.response?.data?.message || 'Terjadi kesalahan saat menyimpan data.'
      });
    } finally {
      setLoading(false);
    }
  };

  // Muat data peminjaman ke form kiri untuk diedit
  const handleEdit = (item) => {
    setEditId(item.id);
    setRuangDipilih(item.ruang_diskusi);
    setAnggota(item.anggota.map((a) => ({ nama: a.nama, npm: a.npm })));
    setPesan({ tipe: '', teks: '' });
  };

  // DELETE: Selesaikan sesi peminjaman
  const handleSelesai = async (id) => {
    if (!window.confirm('Selesaikan peminjaman ini? Ruang diskusi dan loker akan dikosongkan kembali.')) {
      return;
    }
    try {
      const res = await axios.patch(`${API_URL}/peminjaman/${id}/selesai`);
      setPesan({ tipe: 'sukses', teks: res.data.message });
      if (editId === id) resetForm();
      fetchStatusPanel();
    } catch (err) {
      setPesan({ tipe: 'error', teks: 'Gagal menyelesaikan sesi peminjaman.' });
    }
  };

  // Kelompokkan daftar mahasiswa 1 loker untuk 2 mahasiswa
  const kelompokkanPerLoker = (daftarAnggota) => {
    const mapLoker = {};
    daftarAnggota.forEach((mhs) => {
      if (!mapLoker[mhs.nomor_loker]) mapLoker[mhs.nomor_loker] = [];
      mapLoker[mhs.nomor_loker].push(mhs);
    });
    return Object.entries(mapLoker);
  };

  const jumlahRuangKosong = 5 - ruangTerpakai.length;
  const jumlahLokerKosong = 30 - lokerTerpakai.length;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 p-4 md:p-6 font-sans">
      <div className="max-w-7xl mx-auto space-y-5">
        
        {/* HEADER UTAMA */}
        <header className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
              SISTEM PEMINJAMAN RUANG DISKUSI
            </h1>
            <p className="text-sm text-slate-500 font-medium">
              Perpustakaan Universitas Gunadarma
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Jam & Tanggal Real-Time */}
            <div className="bg-slate-50 border border-slate-200 px-3.5 py-2 rounded-lg text-right">
              <div className="text-xs text-slate-500 font-medium">{formatTanggal}</div>
              <div className="text-sm font-bold text-slate-800 tabular-nums">{formatJam} WIB</div>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                {jumlahRuangKosong}/5 Ruang Tersedia
              </span>
              <span className="px-3 py-2 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                {jumlahLokerKosong}/30 Loker Tersedia
              </span>
            </div>
          </div>
        </header>

        {/* BARIS STATUS 5 RUANG DISKUSI */}
        <section className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[1, 2, 3, 4, 5].map((noRuang) => {
            const terpakai = ruangTerpakai.includes(noRuang);
            const terpilih = Number(ruangDipilih) === noRuang;
            return (
              <button
                key={noRuang}
                type="button"
                disabled={terpakai && !editId}
                onClick={() => !terpakai && setRuangDipilih(noRuang)}
                className={`p-3.5 rounded-xl border text-left transition flex items-center justify-between ${
                  terpakai
                    ? 'bg-amber-50/70 border-amber-300 cursor-not-allowed'
                    : terpilih
                    ? 'bg-white border-blue-600 ring-2 ring-blue-100 shadow-sm'
                    : 'bg-white border-slate-200 hover:border-blue-400 shadow-sm'
                }`}
              >
                <span className="font-bold text-slate-800 text-sm md:text-base">
                  Ruang {noRuang}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                    terpakai
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      terpakai ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                  />
                  {terpakai ? 'Terpakai' : 'Kosong'}
                </span>
              </button>
            );
          })}
        </section>

        <main className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          
          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">
                {editId ? `EDIT PEMINJAMAN (RUANG ${ruangDipilih})` : 'FORM PEMINJAMAN RUANG'}
              </h2>
              {editId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-slate-500 hover:text-slate-800 underline"
                >
                  Batal Edit
                </button>
              )}
            </div>

            {pesan.teks && (
              <div
                className={`mb-4 p-3 rounded-lg text-xs font-medium border ${
                  pesan.tipe === 'error'
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                {pesan.teks}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Pilih Ruang Diskusi
                </label>
                <select
                  value={ruangDipilih}
                  onChange={(e) => setRuangDipilih(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:border-blue-600"
                >
                  {[1, 2, 3, 4, 5].map((r) => (
                    <option
                      key={r}
                      value={r}
                      disabled={ruangTerpakai.includes(r) && !editId}
                    >
                      Ruang Diskusi {r} {ruangTerpakai.includes(r) && !editId ? '(Terpakai)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Header Label Nama & NPM Sejajar */}
              <div className="space-y-2.5">
                <div className="grid grid-cols-12 gap-2 text-xs font-semibold text-slate-600">
                  <div className="col-span-6">Nama</div>
                  <div className="col-span-5">NPM</div>
                  <div className="col-span-1"></div>
                </div>

                {anggota.map((mhs, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-6">
                      <input
                        type="text"
                        placeholder={`Nama mhs ${idx + 1}`}
                        maxLength={100}
                        value={mhs.nama}
                        onChange={(e) => handleInputChange(idx, 'nama', e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-600"
                        required
                      />
                    </div>
                    <div className="col-span-5">
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="50421xxx"
                        maxLength={8}
                        value={mhs.npm}
                        onChange={(e) => handleInputChange(idx, 'npm', e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm tabular-nums focus:outline-none focus:border-blue-600"
                        required
                      />
                    </div>
                    <div className="col-span-1 flex justify-center">
                      {anggota.length > 4 ? (
                        <button
                          type="button"
                          onClick={() => hapusBaris(idx)}
                          title="Hapus baris"
                          className="text-slate-400 hover:text-red-600 font-bold text-sm px-1.5 py-1"
                        >
                          ✕
                        </button>
                      ) : (
                        <span className="text-slate-300 text-xs select-none">•</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={tambahBaris}
                className="w-full py-2 px-3 border border-blue-600 text-blue-600 hover:bg-blue-50 rounded-lg text-sm font-semibold transition"
              >
                + Tambah Mahasiswa ({anggota.length} Orang)
              </button>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white rounded-lg text-sm font-bold shadow-sm transition"
              >
                {loading
                  ? 'Memproses...'
                  : editId
                  ? 'SIMPAN PERUBAHAN DATA'
                  : 'SIMPAN'}
              </button>
            </form>
          </section>

          {/* PANEL KANAN: DAFTAR PEMINJAMAN AKTIF */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">
                DAFTAR PEMINJAMAN AKTIF
              </h2>
              <span className="text-xs text-slate-500">
                1 Loker untuk maks. 2 mahasiswa
              </span>
            </div>

            {dataAktif.length === 0 ? (
              <div className="border border-dashed border-slate-300 rounded-xl p-10 text-center text-slate-400 text-sm">
                Belum ada ruang diskusi yang sedang dipinjam saat ini.
              </div>
            ) : (
              <div className="space-y-4">
                {dataAktif.map((item) => {
                  const grupLoker = kelompokkanPerLoker(item.anggota);
                  const waktuFormatted = new Date(item.waktu_pinjam).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit'
                  });

                  return (
                    <div
                      key={item.id}
                      className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 bg-slate-800 text-white text-xs font-bold rounded-md">
                            Ruang {item.ruang_diskusi}
                          </span>
                          <span className="text-xs text-slate-500 font-medium">
                            {item.anggota.length} Mahasiswa • Masuk pkl {waktuFormatted} WIB
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleEdit(item)}
                            className="px-3 py-1.5 bg-white border border-slate-300 hover:border-blue-500 text-slate-700 rounded-lg text-xs font-semibold transition"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelesai(item.id)}
                            className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-semibold transition"
                          >
                            Selesai
                          </button>
                        </div>
                      </div>

                      {/* Grid Kartu Loker Acak per 2 Mahasiswa */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {grupLoker.map(([nomorLoker, daftarMhs], idxLoker) => (
                          <div
                            key={nomorLoker}
                            className="bg-white border border-slate-200 rounded-lg p-3 shadow-2xs"
                          >
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-xs font-semibold text-slate-500">
                                Kelompok Loker
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-md text-xs font-bold text-white ${
                                  idxLoker % 2 === 0 ? 'bg-emerald-600' : 'bg-blue-600'
                                }`}
                              >
                                LOKER #{String(nomorLoker).padStart(2, '0')}
                              </span>
                            </div>
                            <ul className="space-y-1 text-sm text-slate-700">
                              {daftarMhs.map((mhs) => (
                                <li key={mhs.id} className="flex justify-between">
                                  <span className="font-medium truncate pr-2">{mhs.nama}</span>
                                  <span className="text-slate-500 tabular-nums text-xs self-center">
                                    {mhs.npm}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

        </main>
      </div>
    </div>
  );
}