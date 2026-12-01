<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/brand/logo-on-dark.svg">
  <img src="public/brand/logo.svg" alt="SIMPEG Lite" height="64">
</picture>

### Semua data pegawai unit kerja dalam satu aplikasi

Aplikasi web kepegawaian: data pegawai, riwayat jabatan, pendidikan, pelatihan, dokumen, statistik, dan ekspor Excel/PDF.

[**Coba demo langsung →**](https://simpeg-lite-demo.space.fast/) &nbsp;·&nbsp; [Tentang aplikasi](https://simpeg-lite-demo.space.fast/tentang.html) &nbsp;·&nbsp; [Panduan pengguna](docs/USER_GUIDE.md) &nbsp;·&nbsp; [Dokumentasi teknis](#dokumentasi)

![Demo live](https://img.shields.io/badge/demo-live-E0A526?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-262626?style=flat-square&logo=typescript&logoColor=white)
![Hono](https://img.shields.io/badge/Hono-262626?style=flat-square&logo=hono&logoColor=white)
![Bootstrap](https://img.shields.io/badge/Bootstrap_5.3-262626?style=flat-square&logo=bootstrap&logoColor=white)
![Tes](https://img.shields.io/badge/tes-57%2F57_lulus-E0A526?style=flat-square)

<img src="docs/screenshots/02-dasbor.webp" alt="Dasbor SIMPEG Lite tema gelap: banner, kartu jumlah pegawai, grafik per unit kerja dan jenis kepegawaian" width="100%">

</div>

> **Demo portofolio independen.** Bukan sistem resmi pemerintah, tidak berafiliasi dengan instansi mana pun, dan tidak terhubung
> ke platform resmi. Semua data **sintetis** (NIP palsu `DEMO-##########`, email `.test`). Jangan masukkan data pribadi asli.

## Apa ini?

Bagian kepegawaian di unit kerja kecil sering mengelola data pegawai dengan banyak file Excel yang terpisah. SIMPEG Lite
menyatukannya: profil pegawai, riwayat jabatan, pendidikan, pelatihan, dan dokumen ada di satu tempat. Daftarnya bisa dicari
dan disaring, lalu diekspor. Dasbor menampilkan statistik yang dihitung langsung dari data, dan setiap perubahan tercatat
di log aktivitas.

## Alur kerjanya

<img src="docs/screenshots/00-alur.webp" alt="Alur: isi data pegawai, lengkapi riwayat, simpan dokumen, pantau dasbor, ekspor laporan" width="100%">

## Fitur andalan

### Data pegawai yang mudah dicari
Cari nama atau NIP, saring per unit, jenis, dan status, lalu ekspor hasilnya ke Excel atau PDF.

<img src="docs/screenshots/04-data-pegawai.webp" alt="Daftar pegawai dengan pencarian, filter, dan tombol ekspor" width="100%">

### Satu profil, semua riwayat
Jabatan, pendidikan, pelatihan, dan dokumen pegawai tersusun dalam tab di satu halaman.

<img src="docs/screenshots/05-profil-pegawai.webp" alt="Profil pegawai dengan tab riwayat" width="100%">

### Dasbor yang dihitung otomatis
Jumlah pegawai, sebaran per unit, jenis kepegawaian, pendidikan, dan status langsung dari data.

<img src="docs/screenshots/03-dasbor-terang.webp" alt="Dasbor dalam tema terang" width="100%">

## Tampilan lain

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/screenshots/01-masuk.webp" alt="Halaman masuk"><br><sub><b>Halaman masuk</b> — Pilih akun demo, langsung masuk.</sub></td>
    <td width="50%" align="center" valign="top"><img src="docs/screenshots/06-hp.webp" alt="Tampilan di HP" width="240"><br><sub><b>Di HP</b> — Tampilan HP: menu samping jadi laci, tombol yang tidak muat masuk ke menu "Lainnya".</sub></td>
  </tr>
</table>

## Fitur utama

| | |
|---|---|
| **Data pegawai** | tambah, ubah, nonaktifkan; validasi di form dan di server |
| **Riwayat** | jabatan (dengan "jadikan jabatan aktif"), pendidikan, pelatihan |
| **Dokumen** | PDF/JPG/PNG hingga 2 MB, jenis file dicek dari isinya, unduh hanya untuk yang berhak |
| **Pencarian & filter** | kata kunci, unit, jenis kepegawaian, status, urutan; tersimpan di URL |
| **Ekspor** | daftar ke Excel dan PDF sesuai filter, lembar profil PDF |
| **Dasbor** | jumlah pegawai, grafik per unit, jenis, pendidikan, jenis kelamin, status |
| **Hak akses** | administrator, operator kepegawaian, pegawai |
| **Log aktivitas** | siapa mengubah apa, termasuk kolom yang berubah |
| **Tampilan** | tema gelap/terang, animasi halus, halaman admin "Tampilan Situs" |

## Coba sendiri

1. Buka **https://simpeg-lite-demo.space.fast/**
2. Klik salah satu akun demo (kata sandi semua akun: `Demo12345`).

| Peran | Email | Yang bisa dicoba |
|---|---|---|
| Administrator | `admin@simpeg-demo.test` | semua fitur, akun, log, Tampilan Situs |
| Operator Kepegawaian | `operator@simpeg-demo.test` | kelola data pegawai dan riwayatnya |
| Pegawai | `pegawai@simpeg-demo.test` | melihat profil sendiri |

## Teknologi

| Bagian | Yang dipakai |
|---|---|
| Tampilan | TypeScript, Vite (multi-halaman), Bootstrap 5.3, Chart.js, GSAP |
| Server | Hono di Spacefast Functions, validasi dengan zod |
| Database | Space DB (MySQL) di produksi, SQLite di komputer lokal |
| Ekspor | jsPDF, write-excel-file |

## Kualitas & keamanan

- **57 tes otomatis** lulus (SQLite); rangkaian tes API juga diuji di MariaDB 10.4.
- Diuji di browser pada layar desktop dan HP, lalu dicek ulang di situs live.
- Kata sandi di-hash (PBKDF2), sesi aman, perlindungan CSRF, batas percobaan login, unduhan dokumen dicek hak aksesnya.

Detail: [laporan uji](docs/TEST_REPORT.md) · [review keamanan](docs/SECURITY_REVIEW.md)

## Jalankan di komputer

Butuh Node.js 22.5 atau lebih baru.

```bash
npm install
npm run dev     # API http://127.0.0.1:8787 (SQLite, data demo terisi otomatis) + web http://localhost:5173
```

Hapus `.data/simpeg.sqlite` untuk mengulang dari data demo awal.

## Dokumentasi

[Spesifikasi produk](docs/PRODUCT_SPEC.md) · [Arsitektur](docs/ARCHITECTURE.md) · [Database](docs/DATABASE_DESIGN.md) ·
[API](docs/API_DOCUMENTATION.md) · [Sistem desain](docs/DESIGN_SYSTEM.md) · [Panduan pengguna](docs/USER_GUIDE.md) ·
[Laporan uji](docs/TEST_REPORT.md) · [Review keamanan](docs/SECURITY_REVIEW.md) · [Deployment](docs/DEPLOYMENT.md) ·
[Atribusi open source](OPEN_SOURCE_ATTRIBUTIONS.md)

Bagian dari [portofolio 10 aplikasi web layanan publik](https://github.com/asammanis89/government-portfolio).
Foto banner: Geio Tischler / Unsplash.

## Lisensi

Belum ada lisensi. Lisensi pustaka pihak ketiga: lihat [OPEN_SOURCE_ATTRIBUTIONS.md](OPEN_SOURCE_ATTRIBUTIONS.md).
