# Data batas wilayah NTT

| File | Isi | Fitur |
|---|---|---|
| `ntt_kabkota.geojson` | Batas 22 kabupaten/kota Provinsi Nusa Tenggara Timur | 22 |
| `ntt_kecamatan.geojson` | Batas kecamatan Provinsi Nusa Tenggara Timur | 307 |

- **Sumber**: *Indonesia – Subnational Administrative Boundaries* (COD-AB, data BPS), Humanitarian Data Exchange — https://data.humdata.org/dataset/cod-ab-idn (berkas `idn_admin_boundaries.gdb.zip`, diunduh 2026-12-18).
- **Lisensi**: Creative Commons Attribution for Intergovernmental Organisations (CC BY-IGO). Cantumkan atribusi "Batas wilayah: BPS (HDX COD-AB)" pada produk yang memakai peta ini.
- **Atribut**: `adm2_pcode`, `adm2_name` (kab/kota), dan untuk kecamatan `adm3_pcode`, `adm3_name`. Nama kab/kota tanpa awalan "Kab."; kota ditulis "Kota Kupang".
- **Ejaan**: beberapa nama BPS berbeda dari daftar form Lewotobi (mis. `Ilebura` = Ile Bura, `Lewo Lema` = Lewolema, `Buyasari` = Buyasuri). Pencocokan memakai `normalizeName()` di `server/utils/geoData.js`.

Dipakai oleh: peta interaktif Info Cuaca Lewotobi (`GET /api/lewotobi/map`, `GET /api/geo/:layer`), Helper Nowcasting (`GET /api/geo/:layer`, kedua layer), dan infografis PD3 Peta Harian (`server/utils/nttMapSvg.js`, layer kab/kota).

## Membuat ulang
Dengan GDAL/OGR (mis. dari instalasi QGIS/OSGeo4W):

```powershell
ogr2ogr -f GeoJSON ntt_kabkota.geojson idn_admin_boundaries.gdb idn_admin2 -where "adm1_name = 'Nusa Tenggara Timur'" -select adm2_pcode,adm2_name -simplify 0.0004 -lco COORDINATE_PRECISION=5 -lco RFC7946=YES
ogr2ogr -f GeoJSON ntt_kecamatan.geojson idn_admin_boundaries.gdb idn_admin3 -where "adm1_name = 'Nusa Tenggara Timur'" -select adm3_pcode,adm3_name,adm2_pcode,adm2_name -simplify 0.0004 -lco COORDINATE_PRECISION=5 -lco RFC7946=YES
```

`-simplify 0.0004` (± 40 m) menjaga ukuran file kecil untuk browser.
