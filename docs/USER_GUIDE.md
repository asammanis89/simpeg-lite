# SIMPEG Lite — Panduan Pengguna

> Demo portofolio independen. Bukan sistem resmi pemerintah. Semua data adalah data sintetis — jangan memasukkan data pribadi asli.

## Akun demo
Kata sandi semua akun demo: `Demo12345`

| Peran | Email | Yang bisa dilakukan |
|---|---|---|
| Administrator | `admin@simpeg-demo.test` | Semua fitur, termasuk manajemen akun, data master, log aktivitas, pemulihan data demo |
| Operator Kepegawaian | `operator@simpeg-demo.test` | Kelola data pegawai, riwayat, dokumen, ekspor |
| Pegawai | `pegawai@simpeg-demo.test` | Melihat profil dan dokumen sendiri |

Di mode demo, kata sandi/peran/status ketiga akun ini dikunci agar tetap bisa dipakai semua pengunjung.

## 1. Masuk dan keluar
1. Buka halaman utama, klik salah satu kartu akun demo (email dan sandi terisi otomatis), lalu **Masuk**.
2. Setelah 5 kali gagal dalam 1 menit, login dikunci sementara.
3. Klik **Keluar** di kanan atas untuk mengakhiri sesi. Sesi otomatis berakhir setelah 8 jam.

## 2. Dasbor
- Admin/Operator: jumlah pegawai, pegawai aktif, unit kerja, perkiraan pensiun ≤ 12 bulan (simulasi usia 58 tahun),
  grafik per unit, jenis kepegawaian, pendidikan, jenis kelamin, status. Admin juga melihat aktivitas terbaru.
- Pegawai: ringkasan jabatan, golongan, jumlah pelatihan, dan dokumen.

## 3. Data Pegawai
- **Cari** nama atau ID (`DEMO-…`); **saring** per unit, jenis, status; **urutkan**. Filter tersimpan di alamat (URL), jadi bisa dibagikan.
- **Excel / PDF**: mengekspor seluruh hasil filter (maks. 5.000 baris).
- **Tambah Pegawai**: isi formulir; kolom bertanda * wajib. ID harus berformat `DEMO-` + 10 digit. Golongan wajib untuk PNS/PPPK.
- **Hapus** (khusus admin): data disembunyikan (soft delete) dan akun pegawai tersebut dinonaktifkan.

## 4. Profil pegawai
Tab **Profil, Riwayat Jabatan, Pendidikan, Pelatihan, Dokumen**. Tombol **Unduh PDF** membuat profil ringkas.
- **Riwayat jabatan → Tambah**: centang *Jadikan jabatan saat ini* agar jabatan aktif sebelumnya otomatis ditutup
  (tanggal selesai = sehari sebelum tanggal mulai baru) dan unit/jabatan pegawai ikut diperbarui.
- **Dokumen → Unggah**: PDF, JPG, atau PNG maksimal 2 MB. Pegawai pemilik dapat mengunduh dokumennya sendiri.

## 5. Data master (Unit Kerja, Jabatan)
Admin dapat menambah, mengubah, dan menghapus. Unit/jabatan yang masih dipakai pegawai tidak dapat dihapus.
Operator hanya dapat melihat.

## 6. Manajemen Akun (admin)
Tambah akun, pilih peran, tautkan akun Pegawai ke data pegawai, aktif/nonaktifkan, atau setel ulang kata sandi.
Admin tidak dapat menurunkan peran, menonaktifkan, atau menghapus akunnya sendiri.

## 7. Log Aktivitas (admin)
Mencatat masuk/keluar, gagal masuk, tambah/ubah/hapus data, unggah/unduh dokumen, dan ekspor, lengkap dengan waktu dan IP.
Untuk perubahan, klik *Perubahan* untuk melihat kolom apa yang berubah. Kata sandi tidak pernah dicatat.

## 8. Akun & Kata Sandi
Ganti kata sandi akun sendiri (minimal 8 karakter, huruf dan angka). Sesi di perangkat lain akan diakhiri.

## 9. Pulihkan data demo (admin, mode demo)
Tombol di Dasbor menghapus semua perubahan dan membuat ulang data sintetis awal. Semua pengguna akan keluar.

## Tampilan Situs (khusus administrator)
Menu **Tampilan Situs** dipakai untuk mengganti banner dasbor dan halaman masuk.
1. Pilih atau seret foto ke kotak **Foto banner**. Format JPG, PNG, atau WebP, maksimal 2 MB.
2. Ubah **Judul** dan **Keterangan**, lalu tekan **Simpan**. Kolom yang dikosongkan kembali ke teks bawaan.
3. Tekan **Lihat hasil** untuk membuka dasbor dan halaman masuk.
4. **Kembalikan ke bawaan** menghapus semua perubahan.

Karena ini demo publik, perubahan hanya tersimpan di browser yang Anda pakai (IndexedDB/localStorage).
Pengunjung lain tetap melihat tampilan bawaan, dan perubahan hilang bila data situs di browser dihapus.

## Tema terang dan gelap
Tombol bulan/matahari di bagian atas mengganti tema. Pilihan disimpan di browser; kunjungan pertama mengikuti pengaturan perangkat.
