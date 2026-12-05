# 🚀 Amaan Insurance – Deployment Guide (Production)

> **Node.js v18+ · Express 5 · PostgreSQL 14+ · Vanilla JS + Tailwind CSS CDN**

---

## 📌 Muhiim – Ka Hor Intaadan Bilaaban

> [!CAUTION]
> Waxa soo socda **WELIGIIS** ha samayn:
> - Ha gelin `.env` file-ka GitHub ama source code
> - Ha gelin passwords, API keys, ama JWT secrets code-ka
> - Ha isticmaalin passwords-ka default (`Admin@123`) production-ka

---

## 🗂️ 1. Technology Stack

| Qaybta | Technology |
|--------|-----------|
| **Frontend** | HTML5 + Tailwind CSS (CDN) + Vanilla JavaScript |
| **Backend** | Node.js v18+ · Express 5 |
| **Database** | PostgreSQL 14+ |
| **Auth** | JWT (jsonwebtoken) + bcryptjs |
| **Email** | Nodemailer (SMTP) |
| **Payments** | SoomarPay API (EVC, Sahal, Zaad, eDahab, Visa, MC) |
| **WhatsApp** | wa.me direct links + WhatsApp Cloud API (optional) |
| **Static** | Express serves HTML files directly (no bundler) |

---

## 🏠 2. Hosting Options (Recommended)

### ✅ Ikhtiyaarka 1: Render.com (FUDUD – Bilaash ah)

**Maxaa loo doortay?** Auto-deploy GitHub, managed PostgreSQL, free tier leh.

| Qaybta | Render Service |
|--------|----------------|
| Backend + Frontend | **Web Service** (Node.js) |
| Database | **PostgreSQL** (Managed) |
| SSL | Otomaatig (free) |

**Deployment URL:** `https://amaan-insurance.onrender.com`

---

### ✅ Ikhtiyaarka 2: Railway.app

Auto-deploy, PostgreSQL managed, $5/bil.

---

### ✅ Ikhtiyaarka 3: VPS (DigitalOcean / Hetzner / Linode)

Dhameystirka gacanta, PM2 + Nginx + Certbot.

**Cost:** ~$6/bil (1GB RAM VPS)

---

## ☁️ 3. Deployment: Render.com (Tallaabo-tallaabo)

### Tallaabo 1: Render Account + GitHub

```
1. Fur https://render.com → iska diiwaangeli
2. Fur https://github.com → abuur repository cusub: amaan-insurance
3. Upload project-ka (excluding .env, node_modules)
```

### Tallaabo 2: PostgreSQL Database Abuuris

```
Render Dashboard → New → PostgreSQL
  Name: amaan-insurance-db
  Region: Frankfurt (EU) ama Singapore (ugu dhow Soomaaliya)
  Plan: Free (90-day) ama Starter ($7/bil)

→ Ka kobi: "Internal Database URL" (waxaad u isticmaashaa DATABASE_URL)
```

### Tallaabo 3: Web Service Abuuris

```
Render Dashboard → New → Web Service
  → Connect GitHub repo: amaan-insurance

Settings:
  Name         : amaan-insurance
  Region       : Frankfurt
  Branch       : main
  Runtime      : Node
  Build Command: npm install
  Start Command: npm start
  Plan         : Free (ama Starter $7/bil)
```

### Tallaabo 4: Environment Variables ku dar

Render Dashboard → Web Service → **Environment** → ku dar:

```env
NODE_ENV=production
PORT=10000

# Database (ka kobi Render PostgreSQL)
DATABASE_URL=postgresql://user:pass@host/dbname
DB_SSL=true

# JWT – samee string cusub oo random ah!
JWT_SECRET=ku_qor_string_dheer_random_ah_32_plus_chars

# CORS – domain-kaaga
CORS_ORIGIN=https://amaan-insurance.onrender.com,https://www.amaaninsurance.so

# App URL (webhook-yadda SoomarPay)
APP_BASE_URL=https://amaan-insurance.onrender.com

# SoomarPay (ku beddel sk_live_ marka aad diyaar tahay)
SOOMARPAY_API_KEY=sk_live_XXXXXXXXXX
SOOMARPAY_API_BASE_URL=https://soomarpay.com/api
SOOMARPAY_WEBHOOK_SECRET=WEBHOOK_SECRET_KAAGA
SOOMARPAY_MODE=live

# Email SMTP (ikhtiyaari)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=email@gmail.com
SMTP_PASS=app_password_kaaga
SMTP_FROM_NAME=Amaan Insurance
SMTP_FROM_EMAIL=email@gmail.com

# WhatsApp Cloud API (ikhtiyaari)
WHATSAPP_TOKEN=
WHATSAPP_PHONE_ID=
WHATSAPP_VERIFY_TOKEN=
WHATSAPP_APP_SECRET=
```

> [!IMPORTANT]
> **JWT_SECRET** – Ku samee PowerShell-ka:
> ```powershell
> node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
> ```

### Tallaabo 5: Deploy

```
Render → Manual Deploy → Deploy Latest Commit
```

**Marka deploy-ku dhammaado:**
- Fur URL: `https://amaan-insurance.onrender.com`
- Admin login: `https://amaan-insurance.onrender.com/admin-login.html`

---

## 💻 4. Deployment: VPS (Nginx + PM2)

### Tallaabo 1: Server diyaari

```bash
# Ubuntu 22.04 VPS
sudo apt update && sudo apt upgrade -y
sudo apt install -y nginx certbot python3-certbot-nginx postgresql postgresql-contrib

# Node.js v20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g pm2
```

### Tallaabo 2: PostgreSQL diyaari

```bash
sudo -u postgres psql
CREATE USER amaan_user WITH PASSWORD 'STRONG_PASSWORD_HERE';
CREATE DATABASE amaan_insurance OWNER amaan_user;
GRANT ALL PRIVILEGES ON DATABASE amaan_insurance TO amaan_user;
\q
```

### Tallaabo 3: Project deploy

```bash
# Project folder
sudo mkdir -p /var/www/amaan-insurance
sudo chown $USER:$USER /var/www/amaan-insurance

# Upload files (from Windows)
scp -r "C:\Users\kamaaludiin\Documents\dalmar insurance\*" user@YOUR_VPS_IP:/var/www/amaan-insurance/
# (Exclude: node_modules, .env, .git, *.zip)

# Install dependencies
cd /var/www/amaan-insurance
npm install --production

# Create .env
nano .env
# (Ku qor dhammaan environment variables-ka – tallaabada 4-aad ee kor)

# Import schema
psql -U amaan_user -d amaan_insurance -f schema.sql
```

### Tallaabo 4: PM2 (auto-restart)

```bash
cd /var/www/amaan-insurance
pm2 start server.js --name amaan-insurance --env production
pm2 save
pm2 startup
```

### Tallaabo 5: Nginx configuration

```bash
sudo nano /etc/nginx/sites-available/amaan-insurance
```

Ku geli:
```nginx
server {
    listen 80;
    server_name amaaninsurance.so www.amaaninsurance.so;

    location / {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        client_max_body_size 10M;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/amaan-insurance /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

### Tallaabo 6: SSL/HTTPS (Certbot)

```bash
sudo certbot --nginx -d amaaninsurance.so -d www.amaaninsurance.so
# Raac tilmaamaha → si otomaatig ah u dib u cusbooneysiin doonaa
```

---

## 🌐 5. Domain Configuration (DNS)

Domain-kaaga (Namecheap, GoDaddy, iwm.) DNS settings-ka ku dar:

| Record Type | Name | Value | TTL |
|-------------|------|-------|-----|
| **A** | `@` | `YOUR_VPS_IP` | 300 |
| **A** | `www` | `YOUR_VPS_IP` | 300 |
| **CNAME** | `www` | `amaan-insurance.onrender.com` | 300 *(Render keliya)* |

---

## 🔐 6. Production Security Checklist

| Qodobbka | Xaaladda | Ficilka |
|---------|----------|---------|
| `JWT_SECRET` waa string random ah (32+ chars) | ⬜ | `crypto.randomBytes(48).toString('hex')` |
| `NODE_ENV=production` | ⬜ | Render/VPS env vars |
| `.env` lama gelin GitHub | ⬜ | `.gitignore` ✅ diyaar |
| `CORS_ORIGIN` domain saxda ah | ⬜ | Ku dar domain-kaaga |
| Default passwords la bedelay | ⬜ | Admin Dashboard → Xubnaha Kooxda |
| SSL/HTTPS shaqeynayo | ⬜ | Render: auto · VPS: Certbot |
| `SEED_DEFAULTS` la saaray production | ⬜ | Ha gelin `SEED_DEFAULTS=true` live |
| Database backup jadwal | ⬜ | Render: auto · VPS: pg_dump cron |
| SoomarPay `sk_live_` key | ⬜ | Ka beddel sandbox key-ga |
| `DB_SSL=true` cloud database | ⬜ | Render/Railway: required |

---

## 📧 7. Email (SMTP) Setup

**Gmail App Password:**
```
1. Fur: myaccount.google.com/security
2. 2-Step Verification: Enable
3. App passwords → Generate → "Mail" / "Windows Computer"
4. Ka kobi 16-character password-ka
5. .env: SMTP_PASS=xxxx xxxx xxxx xxxx
```

**Nodemailer config (hadda ku jirta server.js):** ✅

---

## 💳 8. SoomarPay Production

```
1. Login: https://www.soomarpay.com/
2. Dashboard → API Keys → Live Keys
3. Ka kobi: sk_live_XXXXXXXXX
4. Webhook URL ku diiwaangeli:
   https://amaaninsurance.so/api/webhooks/soomarpay
5. Ka kobi Webhook Secret
6. .env ku dar:
   SOOMARPAY_API_KEY=sk_live_XXXXXXXXX
   SOOMARPAY_WEBHOOK_SECRET=WEBHOOK_SECRET
   SOOMARPAY_MODE=live
   APP_BASE_URL=https://amaaninsurance.so
```

---

## 📊 9. Database Backup

**Render:** Automatic backups (paid plans)

**VPS (cron job):**
```bash
# Ku dar crontab: backup maalin kasta 2:00 AM
crontab -e

0 2 * * * pg_dump -U amaan_user amaan_insurance | gzip > /backups/amaan_$(date +\%Y\%m\%d).sql.gz
```

---

## ✅ 10. Pre-Launch Checklist

### Laakin Ka Hor Go-Live

- [ ] Render/VPS server shaqeynayo
- [ ] PostgreSQL xidmay (logs: `✅ Waxaa si guul ah loogu xirmay PostgreSQL`)
- [ ] `https://` SSL waa shaqeynayo
- [ ] Admin login shaqeynaya (email/password cusub)
- [ ] Default passwords la bedelay
- [ ] Public website sax u muuqanaya
- [ ] Payment form tijaabaya (SoomarPay sandbox)
- [ ] WhatsApp links si sax ah u furaya
- [ ] CORS domain sax yahay
- [ ] `amaan-insurance-localhost.zip` oo cusub loo dhisay deployment-ka ka dib

---

## 🚨 Troubleshooting

| Khaladka | Sabab | Xalka |
|---------|-------|-------|
| `❌ FATAL: JWT_SECRET` | NODE_ENV=production laakiin JWT_SECRET maqan | Ku dar Render env vars |
| `❌ Khalad database` | DATABASE_URL khalad | Hubi connection string |
| 502 Bad Gateway | Server ma shaqayso | `pm2 logs amaan-insurance` |
| CORS error browser-ka | CORS_ORIGIN domain-ka lama darin | Ku dar domain + www |
| `sk_live_` payment fail | SoomarPay credentials khalad | Hubi API key iyo webhook |

---

> **Server:** `task-870` wuxuu hadda ka shaqaynayaa `http://localhost:5000` ✅
