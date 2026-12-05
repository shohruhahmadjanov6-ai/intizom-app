#!/usr/bin/env bash
# INTIZOM (Next.js): Ubuntu 22.04/24.04 VPS ga bir buyruq bilan o'rnatish.
# Ishlatish (paket papkasi ichida):  sudo bash deploy/ornatish.sh sizning-domeningiz.uz
# Zip paketida sayt/ tayyor; GitHub'dan olingan kodda sayt serverning o'zida yig'iladi (npm ci && npm run build).
# Admin kodi kodda saqlanmaydi: skript uni so'raydi (ekranda ko'rinmaydi) yoki ADMIN_CODE muhit o'zgaruvchisidan oladi:
#   sudo ADMIN_CODE='...' bash deploy/ornatish.sh domen.uz
# Kod faqat serverdagi /etc/intizom/intizom.env ga yoziladi. Almashtirish: sudo bash deploy/kod_ozgartirish.sh
set -euo pipefail

DOMEN="${1:-}"
if [[ -z "$DOMEN" || ! "$DOMEN" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]]; then
  echo "Ishlatish: sudo bash deploy/ornatish.sh sizning-domeningiz.uz"; exit 1
fi
[[ $EUID -eq 0 ]] || { echo "sudo bilan ishga tushiring"; exit 1; }
PKG="$(cd "$(dirname "$0")/.." && pwd)"
source "$PKG/deploy/sayt_tayyorla.sh"

echo "== 1/7 Paketlar: Node.js 22, nginx, certbot, PostgreSQL, ufw"
apt-get update -y
if ! command -v node >/dev/null || ! node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
apt-get install -y nginx certbot python3-certbot-nginx postgresql ufw rsync curl
node -v
sayt_tayyorla

echo "== 2/7 Foydalanuvchi va papkalar"
id intizom >/dev/null 2>&1 || useradd --system --home /opt/intizom-next --shell /usr/sbin/nologin intizom
mkdir -p /opt/intizom-next /var/lib/intizom /etc/intizom /var/backups/intizom
rsync -a --delete --exclude data "$SRC"/ /opt/intizom-next/
cp -r "$PKG/deploy" /opt/intizom-next/deploy
chown -R root:root /opt/intizom-next
mkdir -p /opt/intizom-next/.next/cache && chown -R intizom:intizom /opt/intizom-next/.next/cache
chown -R intizom:intizom /var/lib/intizom
chmod 700 /var/lib/intizom /var/backups/intizom

echo "== 3/7 Sozlamalar (/etc/intizom/intizom.env)"
if [[ ! -f /etc/intizom/intizom.env ]]; then
  # Admin kodi: ADMIN_CODE muhit o'zgaruvchisidan yoki so'rab olinadi (kodda saqlanmaydi)
  KOD="${ADMIN_CODE:-}"
  until [[ ${#KOD} -ge 12 && "$KOD" =~ ^[A-Za-z0-9._@!%+=*-]+$ ]]; do
    [[ -n "$KOD" ]] && echo "Kod kamida 12 belgi bo'lsin (faqat harf, raqam va . _ @ ! % + = * -)."
    read -r -s -p "Admin kodi (kamida 12 belgi, ekranda ko'rinmaydi): " KOD; echo
  done
  # Mahalliy PostgreSQL baza (DATABASE_URL tashqi berilsa, masalan Neon, o'shani ishlatadi)
  if [[ -z "${DATABASE_URL:-}" ]]; then
    DBP="$(head -c 18 /dev/urandom | od -An -tx1 | tr -d ' \n')"
    sudo -u postgres psql -qc "CREATE ROLE intizom LOGIN PASSWORD '$DBP'" 2>/dev/null || sudo -u postgres psql -qc "ALTER ROLE intizom PASSWORD '$DBP'"
    sudo -u postgres psql -qc "CREATE DATABASE intizom OWNER intizom" 2>/dev/null || true
    DATABASE_URL="postgres://intizom:$DBP@127.0.0.1:5432/intizom"
  fi
  YOL="/panel-$(head -c 6 /dev/urandom | od -An -tx1 | tr -d ' \n')"
  read -r -p "Ustozlar yozadigan Telegram username (@siz, masalan intizom_admin): " TG
  umask 077
  cat > /etc/intizom/intizom.env <<EOF
PORT=8080
HOSTNAME=127.0.0.1
DATA_DIR=/var/lib/intizom
DATABASE_URL=$DATABASE_URL
ADMIN_CODE=$KOD
ADMIN_PATH=$YOL
ADMIN_TELEGRAM=${TG#@}
COOKIE_SECURE=1
TZ_OFFSET_MIN=300
EOF
  unset KOD
  chmod 600 /etc/intizom/intizom.env
  echo "Admin panel manzili: https://$DOMEN$YOL  (yozib oling, hech kimga bermang)"
  echo "Admin kodi saqlandi. Almashtirish: sudo bash deploy/kod_ozgartirish.sh"
else
  # Eski (pilot) sozlamalar bo'lsa: Next.js HOSTNAME o'zgaruvchisini o'qiydi
  grep -q '^HOSTNAME=' /etc/intizom/intizom.env || echo 'HOSTNAME=127.0.0.1' >> /etc/intizom/intizom.env
  echo "Sozlamalar fayli bor, saqlab qolindi (ma'lumotlar ham o'sha: /var/lib/intizom)."
  echo "Admin panel manzili: https://$DOMEN$(grep '^ADMIN_PATH=' /etc/intizom/intizom.env | cut -d= -f2)"
fi

echo "== 4/7 Xizmat (systemd)"
cp /opt/intizom-next/deploy/intizom.service /etc/systemd/system/intizom.service
systemctl daemon-reload
systemctl enable intizom >/dev/null
systemctl restart intizom
for i in 1 2 3 4 5 6 7 8 9 10; do curl -fsS http://127.0.0.1:8080/healthz >/dev/null 2>&1 && break; sleep 1; done
curl -fsS http://127.0.0.1:8080/healthz >/dev/null && echo "Sayt ishlayapti (healthz ok)" || { echo "Sayt ishga tushmadi:"; journalctl -u intizom -n 30 --no-pager; exit 1; }

echo "== 5/7 nginx"
sed "s/DOMEN.uz/$DOMEN/" /opt/intizom-next/deploy/nginx-intizom.conf > /etc/nginx/sites-available/intizom
ln -sf /etc/nginx/sites-available/intizom /etc/nginx/sites-enabled/intizom
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

echo "== 6/7 Xavfsizlik devori"
SSHP=$(ss -tlnpH 2>/dev/null | awk '/sshd/ {n=split($4,a,":"); print a[n]; exit}'); ufw allow "${SSHP:-22}/tcp" >/dev/null; echo "SSH porti ochiq qoldirildi: ${SSHP:-22}"; ufw allow 'Nginx Full' >/dev/null; ufw --force enable >/dev/null; ufw status | head -5

echo "== 7/7 Kundalik zaxira nusxa (03:30, 14 kun saqlanadi)"
cat > /etc/cron.d/intizom-backup <<'EOF'
30 3 * * * root d=/var/backups/intizom/$(date +\%F); mkdir -p $d && sudo -u postgres pg_dump -Fc intizom > $d/intizom.dump && tar -C /var/lib/intizom -czf $d/uploads.tgz uploads && find /var/backups/intizom -mindepth 1 -maxdepth 1 -mtime +14 -exec rm -rf {} +
EOF
chmod 644 /etc/cron.d/intizom-backup

echo
echo "Tayyor. Oxirgi qadam, HTTPS (domen shu serverga ulangan bo'lishi kerak):"
echo "  sudo certbot --nginx -d $DOMEN --redirect"
echo "Keyin tekshiring: https://$DOMEN"
