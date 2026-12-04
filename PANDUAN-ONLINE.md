# Panduan menerbitkan RESTO POS secara online

## Gambaran
- Aplikasi Next.js diterbitkan melalui Vercel.
- Database, login, dan penyimpanan transaksi menggunakan Supabase.
- HP dan komputer membuka alamat website yang sama.
- Semua perangkat membutuhkan koneksi internet untuk sinkronisasi real-time (fitur offline belum dibuat).

## A. Buat database Supabase
1. Buka https://supabase.com dan masuk/daftar.
2. Buat project baru. Simpan password database di tempat aman.
3. Pilih SQL Editor > New query.
4. Buka file `supabase/schema.sql` dari ZIP ini, salin seluruh isinya, lalu jalankan.
5. Buka Authentication > Users > Add user. Buat akun admin dan kasir menggunakan email/password.
6. Salin UUID masing-masing user, lalu jalankan SQL berikut dengan UUID yang benar:
   ```sql
   insert into public.profiles(id, full_name, role)
   values
   ('UUID-ADMIN', 'Pemilik', 'admin'),
   ('UUID-KASIR', 'Kasir', 'cashier');
   ```
7. Ambil Project URL dan publishable/anon key dari bagian Project Settings / API Keys. Jangan gunakan `service_role` key di browser.

## B. Terbitkan website melalui Vercel
1. Unggah folder project ini ke repository GitHub baru.
2. Masuk ke https://vercel.com, pilih Add New > Project, lalu impor repository GitHub.
3. Framework akan terdeteksi sebagai Next.js.
4. Pada Environment Variables, masukkan:
   - `NEXT_PUBLIC_SUPABASE_URL` = Project URL Supabase
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = publishable/anon key Supabase
5. Pilih Deploy. Setelah build berhasil, Vercel memberi URL `https://...vercel.app`.
6. Setiap pembaruan yang dikirim ke branch production Git akan memicu deployment baru.
7. Jika memakai domain sendiri, tambahkan melalui Project > Settings > Domains.

## C. Uji sebelum dipakai
- Login admin dan kasir dari perangkat berbeda.
- Pastikan kasir tidak dapat membuka menu admin dan laporan keuangan.
- Buat produk uji, transaksi kecil, dan periksa apakah transaksi muncul di perangkat lain.
- Uji barcode scanner: sebagian besar scanner USB/Bluetooth bertindak seperti keyboard dan mengirim Enter setelah kode.
- Uji printer thermal sesuai model. Tombol cetak browser belum sama dengan integrasi Bluetooth langsung.
- Uji backup dan pemulihan database.
- Jangan gunakan transaksi sungguhan sebelum kebijakan RLS, laporan HPP, resep bahan, dan proses tutup kas diuji.

## Batasan starter saat ini
Paket ini adalah starter untuk konfigurasi dan pengembangan, belum deployment aktif. Saya tidak dapat membuat akun Supabase/Vercel atau menerbitkan website tanpa akses dan tindakan pemilik akun. Modul resep bahan baku, stok bahan otomatis, laporan laba rugi per periode yang tervalidasi, tutup kas, audit log, printer Bluetooth langsung, dan mode offline masih perlu diselesaikan serta diuji sebelum produksi.
