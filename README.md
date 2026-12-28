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

## Hosting

Untuk GitHub Pages, gunakan hasil `pnpm build` sebagai artefak publikasi. Source `index.html` adalah entry Vite dan memerlukan proses build untuk hosting statis.

Lisensi adapter tercantum di `LICENSE-OpenKey.txt`.
