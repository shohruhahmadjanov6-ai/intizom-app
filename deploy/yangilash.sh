#!/usr/bin/env bash
# INTIZOM (Next.js): yangi versiyani o'rnatish. Ma'lumotlar (/var/lib/intizom) va sozlamalar saqlanib qoladi.
# Ishlatish (yangi paket yoki repo papkasi ichida, masalan git pull dan keyin):  sudo bash deploy/yangilash.sh
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "sudo bilan ishga tushiring"; exit 1; }
PKG="$(cd "$(dirname "$0")/.." && pwd)"
source "$PKG/deploy/sayt_tayyorla.sh"; sayt_tayyorla
d=/var/backups/intizom/oldin-$(date +%F-%H%M); mkdir -p "$d"
if sudo -u postgres psql -lqt 2>/dev/null | cut -d'|' -f1 | grep -qw intizom; then sudo -u postgres pg_dump -Fc intizom > "$d/intizom.dump" && echo "Zaxira: $d/intizom.dump"; fi
rm -rf /opt/intizom-next.old; [[ -d /opt/intizom-next ]] && cp -a /opt/intizom-next /opt/intizom-next.old
rsync -a --delete --exclude data "$SRC"/ /opt/intizom-next/
rm -rf /opt/intizom-next/deploy; cp -r "$PKG/deploy" /opt/intizom-next/deploy
chown -R root:root /opt/intizom-next
mkdir -p /opt/intizom-next/.next/cache && chown -R intizom:intizom /opt/intizom-next/.next/cache
grep -q '^HOSTNAME=' /etc/intizom/intizom.env || echo 'HOSTNAME=127.0.0.1' >> /etc/intizom/intizom.env
cp /opt/intizom-next/deploy/intizom.service /etc/systemd/system/intizom.service; systemctl daemon-reload
systemctl restart intizom
for i in 1 2 3 4 5 6 7 8 9 10; do curl -fsS http://127.0.0.1:8080/healthz >/dev/null 2>&1 && break; sleep 1; done
if curl -fsS http://127.0.0.1:8080/healthz >/dev/null; then echo "Yangilandi, sayt ishlayapti."
else
  echo "Yangi versiya ishga tushmadi, eskisiga qaytarilmoqda"; journalctl -u intizom -n 20 --no-pager
  if [[ -d /opt/intizom-next.old ]]; then rm -rf /opt/intizom-next; mv /opt/intizom-next.old /opt/intizom-next; systemctl restart intizom; fi; exit 1
fi
