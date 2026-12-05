#!/usr/bin/env bash
# ornatish.sh va yangilash.sh ichidan chaqiriladi: tayyor yig'ilgan sayt papkasini topadi.
# 1) Paketda sayt/ bo'lsa (zip paketi) uni ishlatadi.
# 2) Aks holda (GitHub'dan olingan kod) loyihani shu yerning o'zida yig'adi: npm ci && npm run build.
# Natija: SRC o'zgaruvchisi server.js turgan papkani ko'rsatadi.
sayt_tayyorla() {
  if [[ -f "$PKG/sayt/server.js" ]]; then SRC="$PKG/sayt"; return; fi
  [[ -f "$PKG/package.json" ]] || { echo "sayt/server.js ham, package.json ham topilmadi: paket yoki repo papkasi ichida ishga tushiring"; exit 1; }
  command -v npm >/dev/null || { echo "npm topilmadi (Node.js 22 kerak)"; exit 1; }
  echo "Sayt manba koddan yig'ilmoqda (npm ci && npm run build)..."
  (cd "$PKG" && npm ci --no-audit --no-fund && npm run build)
  SRC="$PKG/.next/standalone"
  [[ -f "$SRC/server.js" ]] || { echo "Yig'ish muvaffaqiyatsiz: .next/standalone/server.js yo'q"; exit 1; }
}
