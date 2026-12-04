# RESTO POS — starter aplikasi web

Starter Next.js + Supabase untuk kasir restoran/warung makan.

## Yang tersedia
- Login Supabase Auth.
- Peran admin/kasir melalui `profiles`.
- Kasir, keranjang, diskon, metode pembayaran, barcode (scanner bertindak sebagai keyboard).
- Menu, riwayat pesanan, input biaya, ringkasan omzet.
- SQL database untuk produk, bahan baku, resep, transaksi, pengeluaran, pergerakan stok.
- Fungsi transaksi atomik `create_order` di database.

## Persiapan
1. Buat project baru di https://supabase.com.
2. Buka SQL Editor dan jalankan `supabase/schema.sql`.
3. Di Authentication > Users, buat akun admin dan kasir dengan email/password.
4. Salin UUID masing-masing user. Tambahkan profil lewat SQL Editor:
   ```sql
   insert into public.profiles(id,full_name,role)
   values ('UUID_ADMIN','Pemilik','admin'),
          ('UUID_KASIR','Kasir 1','cashier');
   ```
5. Salin `.env.example` menjadi `.env.local`, lalu isi Project URL dan anon/public key dari Supabase Project Settings > API.
6. Pasang Node.js 20+, lalu jalankan:
   ```bash
   npm install
   npm run dev
   ```
7. Buka http://localhost:3000.

## Deploy
Deploy project ke Vercel atau hosting Node.js. Isi environment variables yang sama pada dashboard hosting. Jangan pernah memasukkan Supabase `service_role` key ke browser.

## Catatan sebelum produksi
Ini starter teknis, bukan sistem POS tersertifikasi/siap operasional tanpa pengujian. Lakukan review keamanan RLS, uji beban dan pemulihan backup, serta uji transaksi paralel sebelum dipakai sungguhan. Lengkapi resep tiap menu di tabel `recipes` dan bahan di `ingredients` agar pengurangan bahan baku berjalan. Laporan laba rugi final harus memakai HPP aktual resep dan biaya dalam rentang tanggal; tampilan ringkasan di starter ini masih sederhana. Cetak thermal Bluetooth perlu integrasi perangkat/browser atau aplikasi pendamping sesuai model printer. Scanner USB/Bluetooth yang mengirim input keyboard dapat dipakai pada kolom barcode.
