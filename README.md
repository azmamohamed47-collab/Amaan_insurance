# 🛡️ Amaan Insurance Management System

Nidaamka Maamulka Caymiska ee **Amaan Insurance** — Node.js + Express + PostgreSQL + Vanilla JS.

---

## 📋 Dulmar (Overview)

Nidaamkan wuxuu leeyahay:
- **Website-ka Guud** — Polisiyada, Lacag-bixinta, Xiriirka macaamiisha
- **Admin Dashboard** — Maamulka polisiyada, fariimaha, bixinta, sheegashooyinka
- **SoomarPay Gateway** — Online lacag-bixinta (EVC Plus, Sahal, Zaad, eDahab, Visa, Mastercard)
- **Customer Support** — WhatsApp toos ah + fariimo admin
- **Staff Dashboards** — Qaybta kasta (Caafimaad, Business, Gawaarida, Bajaajta, Gaas)

---

## ⚙️ 1. Software-ka Loo Baahan Yahay

| Software | Version | Link |
|----------|---------|------|
| **Node.js** | v18+ | https://nodejs.org/ |
| **PostgreSQL** | v14+ | https://www.postgresql.org/ |
| **pgAdmin 4** *(ikhtiyaari)* | Latest | https://www.pgadmin.org/ |

> **Windows:** Markii aad rakibayso PostgreSQL, xusuuso password-ka aad ka abuuraysid `postgres` user-ka — waxaad u baahan doontaa `.env` file-ka.

---

## 📂 2. Sida ZIP-ka Loo Extract-gareeyo

```
1. Guji midig (Right-click) faylka amaan-insurance-localhost.zip
2. Dooro → "Extract All..." ama "Extract Here"
3. Kuna shub folder nadiif ah, tusaale:
      C:\Projects\amaan-insurance\
4. Fur Terminal (PowerShell) ama Command Prompt
5. Tag folder-ka:
      cd "C:\Projects\amaan-insurance"
```

---

## 🗄️ 3. Database Abuuritaan & Import

### Tallaabo A — Abuur Database cusub

**pgAdmin (GUI):**
```
1. Fur pgAdmin → Servers → PostgreSQL
2. Guji midig "Databases" → Create → Database
3. Magac: amaan_insurance → Save
```

**psql CLI:**
```bash
psql -U postgres
CREATE DATABASE amaan_insurance;
\q
```

### Tallaabo B — Import schema.sql

```bash
psql -U postgres -d amaan_insurance -f schema.sql
```

> ✅ **Fiiro:** Haddii aad ka tagto tallaabadan, server-ku wuxuu si toos ah u sameeyaa dhammaan tables-ka marka uu bilaabiyo (Auto-migrate).

---

## 🔧 4. .env Diyaarinta

```bash
# Windows PowerShell:
Copy-Item .env.example .env

# Mac / Linux:
cp .env.example .env
```

Fur `.env` oo ku buuxi xogta PostgreSQL-kaaga:

```env
PORT=5000
NODE_ENV=development

# PostgreSQL
DB_HOST=localhost
DB_PORT=5432
DB_NAME=amaan_insurance
DB_USER=postgres
DB_PASSWORD=PASSWORD_KAAGA_POSTGRES_KA

# JWT
JWT_SECRET=qor_furahaaga_sirta_ah_ee_dheer_ugu_yaraan_32_xaraf

# SoomarPay (ikhtiyaari - haddii aad leedahay)
SOOMARPAY_API_KEY=sk_test_XXXXXXXXX
APP_BASE_URL=http://localhost:5000
```

> ⚠️ **Muhiim:** Xarig kasta oo bilaabma `#` waa faallo — ha ka saarin.

---

## 🚀 5. Server Bilaabis

```bash
# 1. Ku rakib dependencies-ka (hal mar oo keliya)
npm install

# 2. Bilaab server-ka
npm start

# Ama horumarinta (auto-restart):
npm run dev
```

**Natiijo la filayo:**
```
◇ injected env (22) from .env
✅ Waxaa si guul ah loogu xirmay PostgreSQL
🚀 Amaan Insurance Backend wuxuu ka shaqaynayaa http://localhost:5000
```

---

## 🌐 6. URL-yada Localhost

| Bogga | URL |
|-------|-----|
| **Website-ka Guud** | http://localhost:5000/ |
| **Admin Login** | http://localhost:5000/admin-login.html |
| **Admin Dashboard** | http://localhost:5000/admin.html |
| **Caafimaad Login** | http://localhost:5000/login-caafimaad.html |
| **Business Login** | http://localhost:5000/login-business.html |
| **Gawaarida Login** | http://localhost:5000/login-gawaarida.html |
| **Bajaajta Login** | http://localhost:5000/login-bajaajta.html |
| **Gaas Login** | http://localhost:5000/login-gaas.html |

---

## 🔑 7. Login Credentials-ka Tijaabada

Marka server-ku markii ugu horreysay bilaabmo, wuxuu **si otomaatig ah** u abuuraa accounts-kan:

| Qaybta | Email | Password | Dashboard |
|--------|-------|----------|-----------|
| **Maamule Guud** | admin@amaan.so | Admin@123 | admin.html |
| **Caafimaad** | caafimaad@amaan.so | Staff@123 | dashboard-caafimaad.html |
| **Business** | business@amaan.so | Staff@123 | dashboard-business.html |
| **Gawaarida** | gawaarida@amaan.so | Staff@123 | dashboard-gawaarida.html |
| **Bajaajta** | bajaajta@amaan.so | Staff@123 | dashboard-bajaajta.html |
| **Gaas** | gaas@amaan.so | Staff@123 | dashboard-gaas.html |

> 🔐 **Amniga:** Beddel passwords-ka marka hore markaad Admin Dashboard → Xubnaha Kooxda gasho.

---

## 📱 8. Features-ka Muhiimka ah

### WhatsApp Customer Support
Admin wuxuu si toos ah u jawaabi karaa macaamiisha WhatsApp:
- Fur Admin Dashboard → Customer Support
- Guji badhanka **WhatsApp** ee fariinta
- WhatsApp ayaa si toos ah u furmi doona oo lambar macmiilka la galeysa

### Online Payment (SoomarPay)
- Macaamiishu waxay ka bixi karaan website-ka iyagoo isticmaalaya EVC Plus, Sahal, Zaad, eDahab, Visa, Mastercard
- Haddii aadan lahayn API key, lacag-bixintu waxay u kaydataa "Pending" (tijaabo)
- Haddii aad leedahay `sk_test_...`, lacag-bixintu si toos ah ugu xirnaanaysaa SoomarPay Sandbox

### Admin Features
- Maamulidda Polisiyada (approve/reject)
- Maamulidda Bixinta lacagta
- Maamulidda Sheegashooyinka
- Customer Support (WhatsApp-only)
- Site Settings (CMS)
- Xubnaha Kooxda (staff management)
- Activity Log

---

## 🗂️ 9. Qaab-dhismeedka Project-ka

```
amaan-insurance/
├── server.js                    # Backend (Express API)
├── schema.sql                   # Database schema + sample data
├── package.json                 # Dependencies
├── .env.example                 # Environment template
├── README.md                    # Tilmaamahan
│
├── index.html                   # Website-ka guud (public)
├── admin-login.html             # Admin login page
├── admin.html                   # Admin Dashboard
├── login-[type].html            # Staff login pages (5)
├── dashboard-[type].html        # Staff dashboards (5)
│
├── assets/
│   ├── portal.js                # Admin Dashboard JavaScript
│   └── login.js                 # Staff login JavaScript
│
├── routes/
│   ├── paymentsGateway.js       # SoomarPay payment routes
│   └── support.js               # Customer support routes
│
└── services/
    ├── soomarpayService.js      # SoomarPay API integration
    ├── emailService.js          # Email (SMTP) service
    ├── whatsappService.js       # WhatsApp Cloud API service
    └── supportService.js        # Support conversation service
```

---

## 🔌 10. API Endpoints (Backend)

| Endpoint | Method | Shaqada |
|----------|--------|---------|
| `/api/payments/gateway/status` | GET | SoomarPay xaaladda |
| `/api/payments/lookup` | GET | Raadi polis by ID/email/phone |
| `/api/payments/gateway/init` | POST | Bilow lacag-bixinta |
| `/api/payments/gateway/verify` | POST | Xaqiiji lacag-bixinta |
| `/api/payments/receipt/:ref` | GET | Rasiidh rasmiga ah |
| `/api/webhooks/soomarpay` | POST | SoomarPay webhook |
| `/api/policies` | GET/POST | Polisiyada maamulidda |
| `/api/payments` | GET/POST | Bixinta lacagta |
| `/api/messages` | GET/POST | Fariimaha macaamiisha |
| `/api/claims` | GET/POST | Sheegashooyinka |
| `/api/auth/login` | POST | Admin/staff login |
| `/api/settings` | GET/PUT | CMS settings |

---

## ❓ 11. Dhibaatooyinka Caadiga ah

| Dhibaatada | Xalka |
|-----------|-------|
| `ECONNREFUSED 5432` | PostgreSQL ma shaqayso — bilaab service-ka |
| `password authentication failed` | `DB_PASSWORD` si sax ah u buuxi `.env` |
| `Cannot find module` | `npm install` ku shid |
| Port 5000 waa la isticmaalaa | `PORT=5001` ku beddel `.env` |
| Login ma shaqayno | Server-ka dib u bilaab, hubi `.env` |

---

## 📞 Support

**Amaan Insurance**  
📞 +252 61 429 9319  
📧 azmamohamed47@gmail.com  
🌐 http://localhost:5000
