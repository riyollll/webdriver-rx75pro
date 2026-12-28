# RX75 Pro Web Studio

Aplikasi keyboard RX75 Pro dengan **Preact** dan **Vite**. Source komponen, pratinjau LED, pengaturan lokal, dan CSS berada di `src/`.

## Pengembangan

Gunakan Node.js 24 dan pnpm 11.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Buka alamat localhost yang ditampilkan Vite. Untuk membangun dan memeriksa hasilnya

```sh
pnpm test
pnpm build
pnpm preview
```

Hasil build berada di `dist/`. Sajikan isi direktori tersebut melalui hosting HTTPS. WebHID memerlukan browser desktop yang mendukungnya, seperti Chrome atau Edge, dan izin perangkat. Pengaturan fisik serta kesesuaian efek masih perlu diuji pada keyboard.

## Struktur

- `src/app.js` mengatur antarmuka dan alur aplikasi.
- `src/led-preview.js` menampilkan pratinjau LED.
- `src/studio-tools.js` mengelola profil, macro, dan pengaturan lokal.
- `src/rx-protocol.js` memuat adapter perangkat yang sudah digunakan proyek.
- `src/styles.css` berisi gaya antarmuka.
- `tests/` berisi pengujian interaksi Preact.

## Fitur dan batas perangkat

- Pratinjau mencakup efek bawaan dan pola lokal dari susunan ET/Cartoon RX75.
- Editor lokal mendukung warna per tombol, grup, kombinasi tombol, tiga layer, lima slot game, folder macro, pengulangan, gerakan mouse, dan impor/ekspor JSON.
- Profil dapat disimpan tanpa keyboard. Build produksi menyediakan PWA dan cache offline setelah kunjungan pertama.
- Cadangan layer dapat dimuat, diedit, diuji secara lokal, dan diekspor sebagai draf. Hasil remap terlihat pada pratinjau keyboard.
- Pengiriman efek kreatif, remap, macro, slot game, dan reset pabrik ke perangkat belum tersedia. Format penulisan untuk fitur tersebut belum terverifikasi pada RX75 Pro. Arah pratinjau juga belum dikirim ke perangkat.
- Pembacaan firmware dan kesetaraan animasi 1:1 masih memerlukan verifikasi perangkat. Pengaturan daya dan warna per tombol bersifat eksperimental.

## Hosting

Untuk GitHub Pages, gunakan hasil `pnpm build` sebagai artefak publikasi. Source `index.html` adalah entry Vite dan memerlukan proses build untuk hosting statis.

Lisensi adapter tercantum di `LICENSE-OpenKey.txt`.
