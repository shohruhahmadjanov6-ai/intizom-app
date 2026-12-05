#!/usr/bin/env bash
# Admin kodini almashtirish. Yangi kod ekranda ko'rinmaydi va faqat serverda saqlanadi.
# Ishlatish: sudo bash deploy/kod_ozgartirish.sh
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "sudo bilan ishga tushiring"; exit 1; }
F=/etc/intizom/intizom.env; [[ -f $F ]] || { echo "$F topilmadi"; exit 1; }
while true; do
  read -r -s -p "Yangi admin kodi (kamida 12 belgi, ekranda ko'rinmaydi): " KOD; echo
  read -r -s -p "Yana bir marta: " KOD2; echo
  [[ "$KOD" == "$KOD2" && ${#KOD} -ge 12 && "$KOD" =~ ^[A-Za-z0-9._@!%+=*-]+$ ]] && break
  echo "Mos kelmadi, 12 belgidan qisqa yoki ruxsat etilmagan belgi bor (faqat harf, raqam va . _ @ ! % + = * -)."
done
grep -v '^ADMIN_CODE=' "$F" > "$F.new"; echo "ADMIN_CODE=$KOD" >> "$F.new"; unset KOD KOD2
chmod 600 "$F.new"; mv "$F.new" "$F"
systemctl restart intizom && echo "Admin kodi almashtirildi."
