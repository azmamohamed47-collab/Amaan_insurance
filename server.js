require('dotenv').config();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const whatsappService = require('./services/whatsappService');
const emailService = require('./services/emailService');
const supportService = require('./services/supportService');
const testDataService = require('./services/testDataService');
const createSupportRouter = require('./routes/support');
const createPaymentsGatewayRouter = require('./routes/paymentsGateway');
const createCustomersRouter = require('./routes/customers');
const { seedRbac, getUserRbac, createRbacRouter } = require('./routes/rbac');
const createDashboardRouter = require('./routes/dashboard');
const createPaymentsAdminRouter = require('./routes/paymentsAdmin');

const app = express();
const IS_PROD = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 5000;
let JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
    if (IS_PROD) {
        console.error('❌ FATAL: JWT_SECRET waa qasab in lagu daro environment variables marka NODE_ENV=production yahay.');
        process.exit(1);
    }
    JWT_SECRET = crypto.randomBytes(32).toString('hex');
    console.warn('⚠️  JWT_SECRET ma jiro .env. Secret ku-meel-gaar ah ayaa la sameeyay (development keliya).');
}

app.set('trust proxy', 1);

const allowedOrigins = (process.env.CORS_ORIGIN || '').split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean);
app.use(cors(allowedOrigins.length ? {
    origin: (origin, cb) => (!origin || allowedOrigins.includes(origin)) ? cb(null, true) : cb(new Error('Not allowed by CORS')),
    credentials: true
} : undefined));

app.use(express.json({
    limit: '512kb',
    verify: (req, res, buf) => { req.rawBody = buf; }
}));
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
});
app.use((req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    if (/^\/(routes|services|migrations|backups|node_modules)(\/|$)/i.test(req.path)
        || /^\/server\.js$/i.test(req.path)
        || /\.(sql|md|json)$/i.test(req.path)
        || /\/\./.test(req.path)) {
        return res.status(404).end();
    }
    next();
});
app.use(express.static(path.join(__dirname)));

const dbUrl = (process.env.DATABASE_URL || '').trim();
const isInternalDbUrl = /:\/\/[^/]*\.(railway\.internal|internal)(:|\/|$)|:\/\/[^/]*(localhost|127\.0\.0\.1)(:|\/|$)/i.test(dbUrl);
const useSsl = process.env.DB_SSL === 'true'
    || (Boolean(dbUrl) && process.env.DB_SSL !== 'false' && (!isInternalDbUrl || /sslmode=require/i.test(dbUrl)));
const pool = new Pool(
    dbUrl
        ? { connectionString: dbUrl, ssl: useSsl ? { rejectUnauthorized: false } : false }
        : {
            host: process.env.DB_HOST || process.env.PGHOST || 'localhost',
            port: Number(process.env.DB_PORT || process.env.PGPORT || 5432),
            user: process.env.DB_USER || process.env.PGUSER || 'postgres',
            password: process.env.DB_PASSWORD || process.env.PGPASSWORD || 'postgres',
            database: process.env.DB_NAME || process.env.PGDATABASE || 'amaan_insurance',
            ssl: useSsl ? { rejectUnauthorized: false } : false
        }
);
const q = (text, params) => pool.query(text, params);

// ===== Constants =====
const TYPES = ['Caafimaad', 'Business', 'Gawaarida', 'Bajaajta', 'Gaas'];
const CODE_MAP = {
    ADMIN: '', ALL: '',
    CAAFIMAAD: 'Caafimaad', MED: 'Caafimaad',
    BUSINESS: 'Business', BIZ: 'Business',
    GAWAARIDA: 'Gawaarida', CAR: 'Gawaarida',
    BAJAAJTA: 'Bajaajta', BAJAAJ: 'Bajaajta',
    GAAS: 'Gaas', GAS: 'Gaas'
};
const POLICY_STATUS = ['Pending', 'Active', 'Rejected', 'Cancelled'];
const PAY_STATUS = ['Pending', 'Processing', 'Completed', 'Failed', 'Cancelled', 'Expired'];
const CLAIM_STATUS = ['Submitted', 'Review', 'Approved', 'Rejected', 'Paid'];
const PAY_METHODS = ['EVC Plus', 'Sahal', 'Zaad', 'eDahab', 'Premier Wallet', 'Jeeb', 'Visa', 'Mastercard'];
const SITE_KEYS = [
    'hero_badge', 'hero_title', 'hero_highlight', 'hero_description',
    'contact_phone', 'contact_email', 'contact_address', 'whatsapp_number',
    'evc_merchant', 'sahal_merchant', 'zaad_merchant', 'edahab_merchant', 'premier_merchant',
    'plan1_price', 'plan2_price', 'plan3_price', 'stat_customers', 'stat_satisfaction'
];

// ===== Khaanado gaar ah nooc kasta (waxay ku kaydsan yihiin policies.details) =====
const COMMON_FIELDS = [
    { key: 'id_number', label: 'Lambarka Aqoonsiga' },
    { key: 'address', label: 'Cinwaanka' }
];
const TYPE_FIELDS = {
    Caafimaad: [
        { key: 'dob', label: 'Taariikhda Dhalashada', type: 'date' },
        { key: 'gender', label: 'Jinsiga', type: 'select', options: ['Lab', 'Dheddig'] },
        { key: 'blood_type', label: 'Nooca Dhiigga', type: 'select', options: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] },
        { key: 'dependents', label: 'Tirada Qoyska ku jira', type: 'number' },
        { key: 'hospital', label: 'Isbitaalka la doortay' },
        { key: 'chronic', label: 'Xaalado Caafimaad oo Joogto ah' },
        { key: 'members', label: 'Xubnaha Qoyska (mid sadar kasta)', type: 'textarea' }
    ],
    Business: [
        { key: 'business_name', label: 'Magaca Ganacsiga' },
        { key: 'business_type', label: 'Nooca Ganacsiga' },
        { key: 'license_no', label: 'Lambarka Shatiga' },
        { key: 'employees', label: 'Tirada Shaqaalaha', type: 'number' },
        { key: 'assets_value', label: 'Qiimaha Hantida ($)', type: 'number' }
    ],
    Gawaarida: [
        { key: 'plate_number', label: 'Taarikada Gaariga (Plate)' },
        { key: 'make_model', label: 'Nooca / Model-ka' },
        { key: 'year', label: 'Sanadka Soosaarka', type: 'number' },
        { key: 'color', label: 'Midabka' },
        { key: 'chassis_no', label: 'Lambarka Chassis-ka' },
        { key: 'driver_license', label: 'Shatiga Darawalnimada' },
        { key: 'history', label: 'Taariikhda Gaariga (shaqo/shilal hore)', type: 'textarea' }
    ],
    Bajaajta: [
        { key: 'plate_number', label: 'Taarikada Bajaajta (Plate)' },
        { key: 'make_model', label: 'Nooca / Model-ka' },
        { key: 'year', label: 'Sanadka Soosaarka', type: 'number' },
        { key: 'driver_name', label: 'Magaca Darawalka' },
        { key: 'driver_license', label: 'Shatiga Darawalnimada' },
        { key: 'route_area', label: 'Aagga Shaqada' }
    ],
    Gaas: [
        { key: 'location', label: 'Goobta / Xafiiska' },
        { key: 'cylinders', label: 'Tirada Silinderrada', type: 'number' },
        { key: 'tank_size', label: 'Cabbirka Taangiga (L)' },
        { key: 'supplier', label: 'Alaab-qeybiyaha' },
        { key: 'install_date', label: 'Taariikhda Rakibidda', type: 'date' }
    ]
};
const NOTES_FIELD = { key: 'notes', label: 'Qoraallo Dheeraad ah', type: 'textarea' };
function fieldsFor(type) { return [...COMMON_FIELDS, ...(TYPE_FIELDS[type] || []), NOTES_FIELD]; }
function cleanDetails(type, d) {
    const out = {};
    if (!d || typeof d !== 'object') return out;
    for (const f of fieldsFor(type)) {
        const v = d[f.key];
        if (v !== undefined && v !== null && String(v).trim() !== '') out[f.key] = str(v, f.type === 'textarea' ? 1000 : 200);
    }
    return out;
}

// ===== WhatsApp =====
const waNumber = whatsappService.waNumber;

// ===== Helpers =====
const str = (v, max = 255) => String(v ?? '').trim().slice(0, max);
const money = v => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : 0; };
const isEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const typeOf = v => TYPES.find(t => t.toLowerCase() === String(v || '').toLowerCase()) || null;
const slugOf = t => (t ? t.toLowerCase() : '');
const homeOf = t => (t ? `dashboard-${slugOf(t)}.html` : 'admin.html');
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const idParam = req => { const n = parseInt(req.params.id, 10); return Number.isInteger(n) ? n : null; };

function limiter(max, windowMs) {
    const hits = new Map();
    setInterval(() => hits.clear(), windowMs).unref();
    return (req, res, next) => {
        const n = (hits.get(req.ip) || 0) + 1;
        hits.set(req.ip, n);
        if (n > max) return bad(res, 'Codsiyo aad u badan. Fadlan ku day mar dambe.', 429);
        next();
    };
}
const publicLimit = limiter(30, 10 * 60 * 1000);

const fails = new Map(); // login brute-force protection
const lockKey = (req, u) => req.ip + '|' + String(u || '').toLowerCase();
const isLocked = k => { const r = fails.get(k); return !!r && r.n >= 8 && Date.now() - r.t < 15 * 60 * 1000; };
const addFail = k => { const r = fails.get(k); (r && Date.now() - r.t < 15 * 60 * 1000) ? r.n++ : fails.set(k, { n: 1, t: Date.now() }); };

// ===== Auth middleware =====
async function loadUser(req) {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return null;
    try {
        const p = jwt.verify(token, JWT_SECRET);
        const r = await q('SELECT id, full_name, email, role, policy_type, is_active, role_id FROM users WHERE id = $1', [p.id]);
        const u = r.rows[0];
        if (!u || !u.is_active) return null;
        const rbac = await getUserRbac(q, u);
        return { ...u, ...rbac };
    } catch { return null; }
}
async function auth(req, res, next) {
    const u = await loadUser(req);
    if (!u) return bad(res, 'Fadlan dib u gal.', 401);
    req.user = u;
    next();
}
async function optAuth(req, res, next) { req.user = await loadUser(req); next(); }
const superOnly = (req, res, next) => (req.user.role === 'super_admin' ? next() : bad(res, 'Ogolaansho ma lihid.', 403));
const requirePerm = perm => (req, res, next) => {
    if (!req.user) return bad(res, 'Fadlan dib u gal.', 401);
    if (req.user.role === 'super_admin' || (Array.isArray(req.user.permissions) && req.user.permissions.includes(perm))) return next();
    return bad(res, 'Ogolaansho ma lihid hawlkan.', 403);
};
// null = arag dhammaan (Maamule Guud); '__none__' = staff aan nooc loo xirin
const scopeOf = req => (req.user && req.user.role !== 'super_admin' ? (req.user.policy_type || '__none__') : null);

async function log(req, action, details, type) {
    try {
        await q('INSERT INTO activity_log (user_id, user_name, policy_type, action, details) VALUES ($1,$2,$3,$4,$5)',
            [req.user?.id || null, req.user?.full_name || 'Macmiil', type || req.user?.policy_type || null, action, str(details, 500)]);
    } catch (e) { console.error('log:', e.message); }
}

// ===== Health & API Info =====
app.get('/api', (req, res) => res.json({ ok: true, service: 'Amaan Insurance API' }));
app.get('/api/health', (req, res) => res.json({ ok: true, service: 'Amaan Insurance API' }));

// ===== AUTH =====
function tokenFor(u) {
    return jwt.sign({ id: u.id, role: u.role, policy_type: u.policy_type }, JWT_SECRET, { expiresIn: '12h' });
}
const publicUser = u => ({
    id: u.id,
    full_name: u.full_name,
    email: u.email,
    role: u.role,
    policy_type: u.policy_type || '',
    rbac_role: u.rbac_role || (u.role === 'super_admin' ? 'super_admin' : 'staff'),
    rbac_role_name: u.rbac_role_name || (u.role === 'super_admin' ? 'Maamule Guud (Super Admin)' : 'Masuul Qayb Caymis'),
    permissions: Array.isArray(u.permissions) ? u.permissions : []
});

async function findUser(identity) {
    const r = await q(
        `SELECT * FROM users WHERE LOWER(email) = LOWER($1) OR LOWER(full_name) = LOWER($1)
         ORDER BY (LOWER(email) = LOWER($1)) DESC LIMIT 1`, [identity]);
    return r.rows[0];
}

app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body || {};
    const key = lockKey(req, email);
    if (isLocked(key)) return bad(res, 'Isku-day badan. Fadlan 15 daqiiqo sug.', 429);
    const user = await findUser(str(email, 160));
    if (!user || !user.is_active || !(await bcrypt.compare(String(password || ''), user.password_hash))) {
        addFail(key);
        return bad(res, 'Email ama password waa khalad.', 401);
    }
    fails.delete(key);
    res.json({ token: tokenFor(user), user: publicUser(user) });
});

// Portal login: Code + Username + Password (login gaar ah qeyb kasta)
app.post('/api/admin-login', async (req, res) => {
    const { code, username, password } = req.body || {};
    const cleanCode = str(code, 30).toUpperCase();
    const cleanUser = str(username, 160);
    const fail = (status, error) => res.status(status).json({ success: false, error });

    if (!cleanCode || !cleanUser || !password) return fail(400, 'Fadlan geli Code-ka, Username-ka iyo Password-ka.');
    if (!(cleanCode in CODE_MAP)) return fail(401, 'Code-ka caymiska waa khalad.');

    const key = lockKey(req, cleanUser);
    if (isLocked(key)) return fail(429, 'Isku-day badan. Fadlan 15 daqiiqo sug.');

    const user = await findUser(cleanUser);
    if (!user || !user.is_active || !(await bcrypt.compare(String(password), user.password_hash))) {
        addFail(key);
        return fail(401, 'Username ama Password waa khalad.');
    }

    const codeType = CODE_MAP[cleanCode]; // '' = portal guud
    let policyType;
    if (user.role === 'super_admin') {
        policyType = codeType;
    } else if (!codeType) {
        policyType = user.policy_type || '';
    } else if (user.policy_type === codeType) {
        policyType = codeType;
    } else {
        addFail(key);
        return fail(403, 'Koontadani ma gali karto qeybtan. Isticmaal code-ka qeybtaada.');
    }
    if (user.role !== 'super_admin' && !policyType) return fail(403, 'Koontadaada qeyb caymis looma xirin. La xiriir Maamulaha.');

    fails.delete(key);
    req.user = user;
    await log(req, 'login', 'Soo gelid guul leh', policyType || null);
    res.json({
        success: true,
        token: tokenFor(user),
        username: user.full_name,
        role: user.role,
        policyType: policyType || '',
        redirect: homeOf(policyType),
        user: publicUser(user)
    });
});

app.get('/api/me', auth, (req, res) => res.json(publicUser(req.user)));

function cleanCmsValue(val, depth = 0) {
    if (depth > 4) return undefined;
    if (typeof val === 'string') return val.trim().slice(0, 2000);
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'boolean') return val;
    if (Array.isArray(val)) return val.slice(0, 30).map(v => cleanCmsValue(v, depth + 1)).filter(v => v !== undefined);
    if (val && typeof val === 'object') {
        const out = {};
        for (const [k, v] of Object.entries(val).slice(0, 60)) {
            const ck = str(k, 60);
            const cv = cleanCmsValue(v, depth + 1);
            if (ck && cv !== undefined) out[ck] = cv;
        }
        return out;
    }
    return undefined;
}

// ===== SITE SETTINGS (CMS) =====
app.get('/api/site-settings', async (req, res) => {
    const r = await q('SELECT * FROM site_settings WHERE id = 1');
    res.json(r.rows[0] || {});
});

app.put('/api/site-settings', auth, superOnly, async (req, res) => {
    const b = req.body || {};
    const keys = SITE_KEYS.filter(k => typeof b[k] === 'string');
    const sets = keys.map((k, i) => `${k} = $${i + 1}`);
    const vals = keys.map(k => str(b[k], 600));
    if (b.cms_data && typeof b.cms_data === 'object' && !Array.isArray(b.cms_data)) {
        const cleaned = cleanCmsValue(b.cms_data) || {};
        vals.push(JSON.stringify(cleaned));
        sets.push(`cms_data = COALESCE(cms_data, '{}'::jsonb) || $${vals.length}::jsonb`);
    }
    if (!sets.length) return bad(res, 'Wax la keydiyo ma jiraan.');
    const r = await q(`UPDATE site_settings SET ${sets.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = 1 RETURNING *`, vals);
    await log(req, 'cms_update', 'Website-ka waa la beddelay: ' + [...keys, ...(b.cms_data ? ['cms_data'] : [])].join(', '), null);
    res.json(r.rows[0]);
});

// ===== POLICIES =====
app.get('/api/policies', auth, async (req, res) => {
    const r = await q(
        `SELECT * FROM policies WHERE ($1::text IS NULL OR LOWER(policy_type) = LOWER($1))
         ORDER BY created_at DESC, id DESC LIMIT 2000`, [scopeOf(req)]);
    res.json(r.rows);
});

// Public: macmiilka foomka ka dalbado. Staff (token): wuxuu si toos ah u diiwaangelin karaa (status la dooran karo)
app.post('/api/policies', publicLimit, optAuth, async (req, res) => {
    const b = req.body || {};
    const name = str(b.name, 160), email = str(b.email, 160);
    const type = typeOf(b.policy_type);
    if (!name || !isEmail(email)) return bad(res, 'Magaca iyo email sax ah ayaa loo baahan yahay.');
    if (!type) return bad(res, 'Nooca caymiska waa khalad.');
    const scope = req.user ? scopeOf(req) : null;
    if (scope && scope.toLowerCase() !== type.toLowerCase()) return bad(res, 'Ogolaansho ma lihid qeybtan.', 403);
    const status = req.user && POLICY_STATUS.includes(b.status) ? b.status : 'Pending';
    // Auto-link or create customer
    let customerId = null;
    try {
        const cust = await customersRouter.getOrCreateCustomer(name, email, str(b.phone, 40), req.user?.id);
        customerId = cust?.id || null;
    } catch (e) { /* customer linking is best-effort; don't fail the policy */ }
    const r = await q(
        `INSERT INTO policies (name, email, phone, policy_type, premium_amount, coverage_amount, status, details, customer_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9) RETURNING *`,
        [name, email, str(b.phone, 40) || null, type, money(b.premium_amount), money(b.coverage_amount), status,
         JSON.stringify(cleanDetails(type, b.details)), customerId]);
    if (req.user) await log(req, 'policy_create', `${name} • ${type} • ${status}`, type);
    res.status(201).json(r.rows[0]);
});

app.put('/api/policies/:id', auth, async (req, res) => {
    const id = idParam(req), status = req.body?.status;
    const reason = str(req.body?.reason, 300);
    if (id === null || !POLICY_STATUS.includes(status)) return bad(res, 'Xogta lama aqbali karo.');
    const cur = (await q(
        `SELECT * FROM policies WHERE id = $1 AND ($2::text IS NULL OR LOWER(policy_type) = LOWER($2))`,
        [id, scopeOf(req)]
    )).rows[0];
    if (!cur) return bad(res, 'Codsiga lama helin.', 404);

    let r;
    if (status === 'Cancelled') {
        const prev = cur.status === 'Cancelled' ? (cur.previous_status || 'Pending') : cur.status;
        r = await q(
            `UPDATE policies
             SET status = 'Cancelled',
                 previous_status = $1,
                 cancel_reason = $2,
                 cancelled_at = COALESCE(cancelled_at, CURRENT_TIMESTAMP),
                 cancelled_by = $3
             WHERE id = $4 RETURNING *`,
            [prev, reason || 'Admin ayaa joojiyay', req.user.id, id]
        );
        await log(req, 'policy_cancel', `#${id} ${r.rows[0].name} (${prev} → Cancelled)${reason ? ': ' + reason : ''}`, r.rows[0].policy_type);
    } else {
        r = await q(
            `UPDATE policies
             SET status = $1,
                 cancelled_at = CASE WHEN status = 'Cancelled' THEN NULL ELSE cancelled_at END
             WHERE id = $2 RETURNING *`,
            [status, id]
        );
        await log(req, cur.status === 'Cancelled' ? 'policy_restore' : 'policy_status', `#${id} ${r.rows[0].name} → ${status}`, r.rows[0].policy_type);
    }
    res.json(r.rows[0]);
});

app.delete('/api/policies/:id', auth, requirePerm('policies.manage'), async (req, res) => {
    const id = idParam(req);
    if (id === null) return bad(res, 'Xogta lama aqbali karo.');
    const cur = (await q(
        `SELECT * FROM policies WHERE id = $1 AND ($2::text IS NULL OR LOWER(policy_type) = LOWER($2))`,
        [id, scopeOf(req)]
    )).rows[0];
    if (!cur) return bad(res, 'Codsiga lama helin.', 404);
    if (cur.status !== 'Cancelled') return bad(res, 'Waxaa la tirtiri karaa caymis ku jira Cancelled Insurance oo keliya.');
    await q('UPDATE claims SET policy_id = NULL WHERE policy_id = $1', [id]);
    await q('DELETE FROM policies WHERE id = $1', [id]);
    await log(req, 'policy_delete', `#${id} ${cur.name} (${cur.policy_type}) — Cancelled policy deleted`, cur.policy_type);
    res.json({ ok: true, id });
});

// Khaanadaha nooc kasta (public: foomamka iyo dashboard-ku waa isticmaalaan)
app.get('/api/type-fields', (req, res) => {
    res.json({ common: COMMON_FIELDS, notes: NOTES_FIELD, types: TYPE_FIELDS });
});

// Cusboonaysii xogta macmiilka (magac, telefoon, khaanadaha gaarka ah)
app.put('/api/policies/:id/details', auth, async (req, res) => {
    const id = idParam(req), b = req.body || {};
    if (id === null) return bad(res, 'Xogta lama aqbali karo.');
    const cur = (await q(
        `SELECT * FROM policies WHERE id = $1 AND ($2::text IS NULL OR LOWER(policy_type) = LOWER($2))`, [id, scopeOf(req)])).rows[0];
    if (!cur) return bad(res, 'Macmiilka lama helin.', 404);
    const name = typeof b.name === 'string' && str(b.name, 160) ? str(b.name, 160) : cur.name;
    const phone = typeof b.phone === 'string' ? (str(b.phone, 40) || null) : cur.phone;
    const details = cleanDetails(cur.policy_type, b.details);
    const r = await q(`UPDATE policies SET name = $1, phone = $2, details = $3::jsonb WHERE id = $4 RETURNING *`,
        [name, phone, JSON.stringify(details), id]);
    await log(req, 'customer_update', `#${id} ${name}`, cur.policy_type);
    res.json(r.rows[0]);
});

// Profile-ka macmiilka: polisiyada kale, lacagaha, magdhowga iyo fariimaha
app.get('/api/policies/:id/profile', auth, async (req, res) => {
    const id = idParam(req);
    if (id === null) return bad(res, 'Xogta lama aqbali karo.');
    const p = (await q(
        `SELECT * FROM policies WHERE id = $1 AND ($2::text IS NULL OR LOWER(policy_type) = LOWER($2))`, [id, scopeOf(req)])).rows[0];
    if (!p) return bad(res, 'Macmiilka lama helin.', 404);
    const [claims, payments, messages, others] = await Promise.all([
        q('SELECT * FROM claims WHERE policy_id = $1 ORDER BY created_at DESC', [id]),
        q('SELECT * FROM payments WHERE LOWER(email) = LOWER($1) AND LOWER(policy_type) = LOWER($2) ORDER BY created_at DESC LIMIT 100', [p.email, p.policy_type]),
        q(`SELECT * FROM messages WHERE LOWER(email) = LOWER($1)
           AND (LOWER(policy_type) = LOWER($2) OR LOWER(COALESCE(policy_type,'guud')) = 'guud') ORDER BY created_at DESC LIMIT 50`, [p.email, p.policy_type]),
        q('SELECT * FROM policies WHERE LOWER(email) = LOWER($1) AND id <> $2 ORDER BY created_at DESC', [p.email, id])
    ]);
    res.json({ policy: p, claims: claims.rows, payments: payments.rows, messages: messages.rows,
        other_policies: others.rows.filter(o => !scopeOf(req) || o.policy_type.toLowerCase() === scopeOf(req).toLowerCase()) });
});

// ===== PAYMENTS (EVC Plus, Sahal, Zaad, eDahab, Premier Wallet, Mastercard, Manual) =====
app.get('/api/payments', auth, async (req, res) => {
    const r = await q(
        `SELECT p.*,
                c.customer_number,
                u_arc.full_name AS archived_by_name,
                u_can.full_name AS cancelled_by_name,
                u_cre.full_name AS created_by_name
         FROM payments p
         LEFT JOIN customers c ON c.id = p.customer_id
         LEFT JOIN users u_arc ON u_arc.id = p.archived_by
         LEFT JOIN users u_can ON u_can.id = p.cancelled_by
         LEFT JOIN users u_cre ON u_cre.id = p.created_by
         WHERE NOT COALESCE(p.is_deleted, FALSE)
           AND ($1::text IS NULL OR LOWER(p.policy_type) = LOWER($1))
         ORDER BY p.created_at DESC, p.id DESC LIMIT 2000`, [scopeOf(req)]);
    res.json(r.rows);
});

app.post('/api/payments', publicLimit, async (req, res) => {
    const b = req.body || {};
    const name = str(b.sender_name, 160), email = str(b.email, 160);
    const method = PAY_METHODS.find(m => m === b.payment_method);
    const type = typeOf(b.policy_type);
    const amount = money(b.amount);
    if (!name || !isEmail(email) || !method || !type || amount <= 0 || !str(b.phone_or_card, 80)) {
        return bad(res, 'Xogta lacag-bixinta waa dhammaystiran tahay.');
    }
    // Lacagta macmiilku sheegay waxay noqonaysaa "Pending" ilaa kooxdu xaqiijiso
    const r = await q(
        `INSERT INTO payments (sender_name, email, phone_or_card, payment_method, policy_type, amount, transaction_ref, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'Pending') RETURNING *`,
        [name, email, str(b.phone_or_card, 80), method, type, amount, str(b.transaction_ref, 80) || ('TXN-' + Date.now())]);
    res.status(201).json(r.rows[0]);
});

app.put('/api/payments/:id', auth, async (req, res) => {
    const id = idParam(req), status = req.body?.status;
    const reason = str(req.body?.override_reason, 300);
    if (id === null || !PAY_STATUS.includes(status)) return bad(res, 'Xogta lama aqbali karo.');
    const existing = (await q(
        `SELECT * FROM payments WHERE id = $1 AND ($2::text IS NULL OR LOWER(policy_type) = LOWER($2))`,
        [id, scopeOf(req)]
    )).rows[0];
    if (!existing) return bad(res, 'Lacag-bixinta lama helin.', 404);
    if (existing.status === 'Completed' && status !== 'Completed') {
        return bad(res, 'Lacag-bixin horey u dhammaystiran lama beddeli karo.', 409);
    }
    if (status === 'Completed' && reason.length < 5) {
        return bad(res, 'Si gacanta loogu ansixiyo lacag-bixin (Completed), fadlan ku qor sababta rasmiga ah (override_reason) ama isticmaal badhanka Hubi (Verify).', 400);
    }
    const receiptNo = status === 'Completed' ? (existing.receipt_number || `RCPT-ADM-${Date.now().toString().slice(-6)}`) : existing.receipt_number;
    const paidAt = status === 'Completed' ? (existing.paid_at || new Date()) : existing.paid_at;
    const verifiedAt = status === 'Completed' ? (existing.verified_at || new Date()) : existing.verified_at;
    const r = await q(
        `UPDATE payments
         SET status = $1,
             receipt_number = $2,
             paid_at = $3,
             verified_at = $4,
             verified_by = COALESCE($5, verified_by),
             override_reason = COALESCE(NULLIF($6, ''), override_reason),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $7
         RETURNING *`,
        [status, receiptNo, paidAt, verifiedAt, status === 'Completed' ? req.user.id : null, reason, id]
    );
    if (status === 'Completed' && existing.policy_id) {
        await q(`UPDATE policies SET status = 'Active' WHERE id = $1 AND status = 'Pending'`, [existing.policy_id]);
    }
    await log(req, 'payment_status', `#${id} ${r.rows[0].sender_name} $${r.rows[0].amount} → ${status}${reason ? ' (' + reason + ')' : ''}`, r.rows[0].policy_type);
    res.json(r.rows[0]);
});

// ===== MESSAGES =====
app.get('/api/messages', auth, async (req, res) => {
    const r = await q(
        `SELECT m.*,
                COALESCE(NULLIF(m.phone,''), (SELECT p.phone FROM policies p WHERE LOWER(p.email) = LOWER(m.email)
                         AND COALESCE(p.phone,'') <> '' ORDER BY p.id DESC LIMIT 1)) AS wa_phone,
                (SELECT COUNT(*)::int FROM message_replies r WHERE r.message_id = m.id) AS reply_count,
                (SELECT sc.status FROM support_conversations sc WHERE sc.id = m.conversation_id) AS conversation_status
         FROM messages m
         WHERE ($1::text IS NULL OR LOWER(m.policy_type) = LOWER($1) OR LOWER(COALESCE(m.policy_type,'guud')) = 'guud')
         ORDER BY m.created_at DESC, m.id DESC LIMIT 2000`, [scopeOf(req)]);
    res.json(r.rows);
});

app.post('/api/messages', publicLimit, async (req, res) => {
    const b = req.body || {};
    const name = str(b.name, 160), email = str(b.email, 160), message = str(b.message, 3000);
    if (!name || !isEmail(email) || !message) return bad(res, 'Magaca, email iyo fariinta waa loo baahan yahay.');
    const type = typeOf(b.policy_type) || 'Guud';
    const out = await supportService.ingestCustomerMessage(q, {
        channel: 'website',
        name,
        email,
        phone: str(b.phone, 40) || null,
        subject: str(b.subject, 240) || `Fariin Website (${type})`,
        policy_type: type,
        message,
        idempotencyKey: b.idempotency_key
    });
    res.status(out.duplicate ? 200 : 201).json(out.message);
});

app.put('/api/messages/:id', auth, async (req, res) => {
    const id = idParam(req);
    if (id === null) return bad(res, 'Xogta lama aqbali karo.');
    const b = req.body || {};
    const scope = scopeOf(req);
    if (typeof b.archived === 'boolean') {
        const r = await q(
            `UPDATE messages
             SET is_archived = $1,
                 archived_at = CASE WHEN $1 THEN CURRENT_TIMESTAMP ELSE NULL END,
                 archived_by = CASE WHEN $1 THEN $2::int ELSE NULL END
             WHERE id = $3
               AND ($4::text IS NULL OR LOWER(policy_type) = LOWER($4) OR LOWER(COALESCE(policy_type,'guud')) = 'guud')
             RETURNING *`,
            [b.archived, req.user.id, id, scope]
        );
        if (!r.rows[0]) return bad(res, 'Fariinta lama helin.', 404);
        await log(req, b.archived ? 'message_archive' : 'message_restore', `#${id} ${r.rows[0].name}`, r.rows[0].policy_type);
        return res.json(r.rows[0]);
    }
    const isRead = Boolean(b.read);
    const r = await q(
        `UPDATE messages SET is_read = $1 WHERE id = $2
         AND ($3::text IS NULL OR LOWER(policy_type) = LOWER($3) OR LOWER(COALESCE(policy_type,'guud')) = 'guud') RETURNING *`,
        [isRead, id, scope]);
    if (!r.rows[0]) return bad(res, 'Fariinta lama helin.', 404);
    if (r.rows[0].conversation_id) {
        await q('UPDATE support_conversations SET is_read = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [isRead, r.rows[0].conversation_id]);
    }
    res.json(r.rows[0]);
});

app.delete('/api/messages/:id', auth, async (req, res) => {
    const id = idParam(req);
    if (id === null) return bad(res, 'Xogta lama aqbali karo.');
    const r = await q(
        `DELETE FROM messages WHERE id = $1
         AND ($2::text IS NULL OR LOWER(policy_type) = LOWER($2) OR LOWER(COALESCE(policy_type,'guud')) = 'guud')
         RETURNING id, name, policy_type`,
        [id, scopeOf(req)]
    );
    if (!r.rows[0]) return bad(res, 'Fariinta lama helin.', 404);
    await log(req, 'message_delete', `#${id} ${r.rows[0].name}`, r.rows[0].policy_type);
    res.json({ ok: true, id });
});

// ===== CUSTOMER PRIVACY PORTAL (Own Policies, Statuses & Message Replies Only) =====
app.post('/api/customer/portal', publicLimit, async (req, res) => {
    const b = req.body || {};
    const email = str(b.email, 160).toLowerCase();
    const phone = str(b.phone, 40).replace(/\s+/g, '');
    if (!isEmail(email) || phone.length < 6) {
        return bad(res, 'Fadlan geli Email-kaaga saxda ah iyo Lambarka Telefoonkaaga si loo xaqiijiyo xogtaada.');
    }
    const waPhone = waNumber(phone);
    const policies = (await q(
        `SELECT id, name, policy_type, premium_amount, coverage_amount, status,
                previous_status, cancel_reason, cancelled_at, created_at
         FROM policies
         WHERE LOWER(email) = $1
           AND (REPLACE(COALESCE(phone,''), ' ', '') = $2 OR ($3::text IS NOT NULL AND REGEXP_REPLACE(COALESCE(phone,''), '[^0-9]', '', 'g') = $3))
         ORDER BY created_at DESC, id DESC LIMIT 20`,
        [email, phone, waPhone]
    )).rows;

    const messages = (await q(
        `SELECT m.id, m.name, m.policy_type, m.message, m.created_at,
                COALESCE(
                    (SELECT json_agg(json_build_object('reply_text', mr.body, 'channel', mr.channel, 'created_at', mr.created_at) ORDER BY mr.created_at ASC)
                     FROM message_replies mr
                     WHERE mr.message_id = m.id AND COALESCE(mr.channel,'') <> 'note'),
                    '[]'::json
                ) AS replies
         FROM messages m
         WHERE LOWER(m.email) = $1
           AND (REPLACE(COALESCE(m.phone,''), ' ', '') = $2 OR ($3::text IS NOT NULL AND REGEXP_REPLACE(COALESCE(m.phone,''), '[^0-9]', '', 'g') = $3))
           AND COALESCE(m.is_archived, FALSE) = FALSE
         ORDER BY m.created_at DESC, m.id DESC LIMIT 20`,
        [email, phone, waPhone]
    )).rows;

    if (!policies.length && !messages.length) {
        return bad(res, 'Xog u dhiganta Email-ka iyo Telefoonkaas lama helin.', 404);
    }
    res.json({ policies, messages });
});

// ----- Jawaabaha fariimaha + WhatsApp -----
app.get('/api/whatsapp/status', auth, (req, res) => res.json({ auto: whatsappService.isWhatsAppConfigured() }));

async function scopedMessage(req, id) {
    return (await q(
        `SELECT m.*,
                COALESCE(NULLIF(m.phone,''), (SELECT p.phone FROM policies p WHERE LOWER(p.email) = LOWER(m.email)
                         AND COALESCE(p.phone,'') <> '' ORDER BY p.id DESC LIMIT 1)) AS wa_phone
         FROM messages m WHERE m.id = $1
         AND ($2::text IS NULL OR LOWER(m.policy_type) = LOWER($2) OR LOWER(COALESCE(m.policy_type,'guud')) = 'guud')`,
        [id, scopeOf(req)])).rows[0];
}

app.get('/api/messages/:id/replies', auth, async (req, res) => {
    const id = idParam(req);
    if (id === null || !(await scopedMessage(req, id))) return bad(res, 'Fariinta lama helin.', 404);
    res.json((await q('SELECT * FROM message_replies WHERE message_id = $1 ORDER BY created_at, id', [id])).rows);
});

app.post('/api/messages/:id/reply', auth, async (req, res) => {
    const id = idParam(req), b = req.body || {};
    const m = id === null ? null : await scopedMessage(req, id);
    if (!m) return bad(res, 'Fariinta lama helin.', 404);
    const body = str(b.body, 3000);
    if (!body) return bad(res, 'Qor jawaabta marka hore.');
    const channel = ['whatsapp', 'whatsapp_link', 'email', 'email_link', 'note', 'direct'].includes(b.channel) ? b.channel : 'direct';
    let phone = waNumber(b.phone || m.wa_phone);
    if (!phone && m.email) {
        const pRow = (await q('SELECT phone FROM policies WHERE LOWER(email) = LOWER($1) AND COALESCE(phone,\'\') <> \'\' ORDER BY id DESC LIMIT 1', [m.email])).rows[0];
        if (pRow) phone = waNumber(pRow.phone);
    }

    if (m.conversation_id) {
        const result = await supportService.sendAdminReply(q, {
            conversationId: m.conversation_id,
            user: req.user,
            channel,
            body,
            phone: b.phone || m.wa_phone,
            subject: b.subject,
            toEmail: b.to_email
        });
        if (result.error) return bad(res, result.error, result.statusCode || 400);
        await log(req, 'message_reply', `${m.name} • ${channel}`, m.policy_type === 'Guud' ? null : m.policy_type);
        return res.status(201).json({
            reply: result.reply,
            wa_link: result.wa_link,
            mailto_link: result.mailto_link,
            gmail_link: result.gmail_link
        });
    }

    let wa_status = null, wa_error = null, wa_message_id = null;
    let email_status = null, email_error = null, recipient_email = null, reply_subject = null;
    if (channel === 'whatsapp') {
        if (!whatsappService.isWhatsAppConfigured()) return bad(res, 'WhatsApp API lama dejin (.env). Isticmaal badhanka "Fur WhatsApp".');
        if (!phone) return bad(res, 'Lambarka WhatsApp-ka ma sax aha.');
        try { const sent = await whatsappService.sendWhatsAppText(phone, body); wa_status = 'sent'; wa_message_id = sent.waMessageId; }
        catch (e) { wa_status = 'failed'; wa_error = String(e.message).slice(0, 300); }
    } else if (channel === 'whatsapp_link') {
        if (!phone) return bad(res, 'Lambarka WhatsApp-ka ma sax aha.');
        wa_status = 'opened';
    } else if (channel === 'email_link') {
        recipient_email = str(b.to_email || m.email, 160);
        email_status = 'opened';
        reply_subject = str(b.subject, 240) || ('Re: ' + (m.subject || 'Fariin Website'));
    } else if (channel === 'email') {
        recipient_email = str(b.to_email || m.email, 160);
        if (!isEmail(recipient_email)) return bad(res, 'Email-ka macmiilka ma sax aha.');
        reply_subject = str(b.subject, 240) || ('Re: ' + (m.subject || 'Fariin Website'));
        const mailRes = await emailService.sendSupportEmail({
            to: recipient_email,
            subject: reply_subject,
            text: body,
            title: 'Jawaabta Taageerada Macaamiisha',
            customerName: m.name
        });
        email_status = mailRes.status;
        email_error = mailRes.error;
    }

    const r = await q(
        `INSERT INTO message_replies (message_id, user_id, user_name, body, channel, wa_phone, wa_status, wa_error, wa_message_id, subject, recipient_email, email_status, email_error)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
        [id, req.user.id, req.user.full_name, body, channel, phone, wa_status, wa_error, wa_message_id, reply_subject, recipient_email, email_status, email_error]);
    await q(`UPDATE messages SET is_read = TRUE, phone = COALESCE(NULLIF(phone,''), $2) WHERE id = $1`, [id, phone]);
    await log(req, 'message_reply', `${m.name} • ${channel}${wa_status ? ' • ' + wa_status : ''}${email_status ? ' • ' + email_status : ''}`, m.policy_type === 'Guud' ? null : m.policy_type);
    res.status(201).json({
        reply: r.rows[0],
        wa_link: phone ? `https://wa.me/${phone}?text=${encodeURIComponent(body)}` : null,
        mailto_link: recipient_email ? `mailto:${encodeURIComponent(recipient_email)}?subject=${encodeURIComponent(reply_subject || 'Re: ' + (m.subject || 'Amaan Insurance'))}&body=${encodeURIComponent(body)}` : null,
        gmail_link: recipient_email ? `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(recipient_email)}&su=${encodeURIComponent(reply_subject || 'Re: ' + (m.subject || 'Amaan Insurance'))}&body=${encodeURIComponent(body)}` : null
    });
});

// ===== CLAIMS (Magdhowga) =====
app.get('/api/claims', auth, async (req, res) => {
    const r = await q(
        `SELECT * FROM claims WHERE ($1::text IS NULL OR LOWER(policy_type) = LOWER($1))
         ORDER BY created_at DESC, id DESC LIMIT 2000`, [scopeOf(req)]);
    res.json(r.rows);
});

app.post('/api/claims', auth, async (req, res) => {
    const b = req.body || {};
    const pid = parseInt(b.policy_id, 10);
    const description = str(b.description, 2000);
    if (!Number.isInteger(pid) || !description) return bad(res, 'Polisiga iyo sharaxaadda waa loo baahan yahay.');
    const p = await q(
        `SELECT * FROM policies WHERE id = $1 AND ($2::text IS NULL OR LOWER(policy_type) = LOWER($2))`, [pid, scopeOf(req)]);
    const pol = p.rows[0];
    if (!pol) return bad(res, 'Polisiga lama helin.', 404);
    if (pol.status !== 'Active') return bad(res, 'Magdhow waxaa loo diiwaangelin karaa polis Active ah oo keliya.');
    const date = /^\d{4}-\d{2}-\d{2}$/.test(b.incident_date || '') ? b.incident_date : null;
    const r = await q(
        `INSERT INTO claims (policy_id, claimant_name, email, phone, policy_type, claim_amount, incident_date, description, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'Submitted') RETURNING *`,
        [pid, pol.name, pol.email, pol.phone, pol.policy_type, money(b.claim_amount), date, description]);
    await log(req, 'claim_create', `Magdhow #${r.rows[0].id} • ${pol.name} • $${money(b.claim_amount)}`, pol.policy_type);
    res.status(201).json(r.rows[0]);
});

app.put('/api/claims/:id', auth, async (req, res) => {
    const id = idParam(req), b = req.body || {};
    if (id === null || !CLAIM_STATUS.includes(b.status)) return bad(res, 'Xogta lama aqbali karo.');
    const approved = b.status === 'Approved' ? money(b.approved_amount) : null;
    const r = await q(
        `UPDATE claims SET status = $1, approved_amount = COALESCE($2, approved_amount), updated_at = CURRENT_TIMESTAMP
         WHERE id = $3 AND ($4::text IS NULL OR LOWER(policy_type) = LOWER($4)) RETURNING *`,
        [b.status, approved, id, scopeOf(req)]);
    if (!r.rows[0]) return bad(res, 'Magdhowga lama helin.', 404);
    await log(req, 'claim_status', `Magdhow #${id} → ${b.status}`, r.rows[0].policy_type);
    res.json(r.rows[0]);
});

// ===== ACTIVITY LOG =====
app.get('/api/activity', auth, async (req, res) => {
    const r = await q(
        `SELECT * FROM activity_log WHERE ($1::text IS NULL OR LOWER(policy_type) = LOWER($1))
         ORDER BY created_at DESC, id DESC LIMIT 200`, [scopeOf(req)]);
    res.json(r.rows);
});

// ===== SUPER ADMIN: DATABASE BACKUP & TEST DATA CLEANUP =====
app.get('/api/admin/test-data/preview', auth, superOnly, async (req, res) => {
    res.json(await testDataService.previewTestData(q));
});

app.get('/api/admin/backup', auth, superOnly, async (req, res) => {
    const snapshot = await testDataService.exportBackupSnapshot(q);
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    res.setHeader('Content-Disposition', `attachment; filename="amaan-backup-${stamp}.json"`);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.send(JSON.stringify(snapshot, null, 2));
});

app.post('/api/admin/test-data/cleanup', auth, superOnly, async (req, res) => {
    const out = await testDataService.cleanupTestData(q, req.user);
    res.json(out);
});

// ===== USERS (Maamule Guud keliya) =====
const userCols = 'id, full_name, email, role, policy_type, is_active, created_at';
const strongEnough = p => typeof p === 'string' && p.length >= 8;

app.get('/api/users', auth, superOnly, async (req, res) => {
    res.json((await q(`SELECT ${userCols} FROM users ORDER BY role, policy_type, id`)).rows);
});

app.post('/api/users', auth, superOnly, async (req, res) => {
    const b = req.body || {};
    const full_name = str(b.full_name, 120), email = str(b.email, 160).toLowerCase();
    const role = b.role === 'super_admin' ? 'super_admin' : 'staff';
    const type = role === 'staff' ? typeOf(b.policy_type) : null;
    if (!full_name || !isEmail(email)) return bad(res, 'Magac iyo email sax ah ayaa loo baahan yahay.');
    if (role === 'staff' && !type) return bad(res, 'Dooro nooca caymiska ee xubintan.');
    if (!strongEnough(b.password)) return bad(res, 'Password-ku waa inuu ahaadaa ugu yaraan 8 xaraf.');
    if ((await q('SELECT 1 FROM users WHERE LOWER(email) = $1', [email])).rowCount) return bad(res, 'Email-kan hore ayaa loo isticmaalay.', 409);
    const hash = await bcrypt.hash(b.password, 10);
    const r = await q(
        `INSERT INTO users (full_name, email, password_hash, role, policy_type) VALUES ($1,$2,$3,$4,$5) RETURNING ${userCols}`,
        [full_name, email, hash, role, type]);
    await log(req, 'user_create', `${full_name} • ${role}${type ? ' • ' + type : ''}`, null);
    res.status(201).json(r.rows[0]);
});

app.put('/api/users/:id', auth, superOnly, async (req, res) => {
    const id = idParam(req), b = req.body || {};
    if (id === null) return bad(res, 'Xogta lama aqbali karo.');
    if (id === req.user.id && b.is_active === false) return bad(res, 'Koontadaada laftaada ma xidhi kartid.');
    let r;
    if (typeof b.password === 'string') {
        if (!strongEnough(b.password)) return bad(res, 'Password-ku waa inuu ahaadaa ugu yaraan 8 xaraf.');
        r = await q(`UPDATE users SET password_hash = $1 WHERE id = $2 RETURNING ${userCols}`, [await bcrypt.hash(b.password, 10), id]);
        if (r.rows[0]) await log(req, 'user_password', `Password: ${r.rows[0].full_name}`, null);
    } else if (typeof b.is_active === 'boolean') {
        r = await q(`UPDATE users SET is_active = $1 WHERE id = $2 RETURNING ${userCols}`, [b.is_active, id]);
        if (r.rows[0]) await log(req, 'user_active', `${r.rows[0].full_name} → ${b.is_active ? 'furan' : 'xiran'}`, null);
    } else return bad(res, 'Wax la beddelo ma jiraan.');
    if (!r.rows[0]) return bad(res, 'Isticmaalaha lama helin.', 404);
    res.json(r.rows[0]);
});

// ===== DASHBOARD & RBAC =====
app.use('/api', createDashboardRouter({ q, auth, scopeOf, bad }));
app.use('/api', createRbacRouter({ q, auth, superOnly, bad, idParam, log }));

// ===== CUSTOMER MANAGEMENT =====
const customersRouter = createCustomersRouter({ q, auth, bad, str, isEmail, idParam, log });
app.use('/api', customersRouter);

// ===== CUSTOMER SUPPORT CENTER (Conversations, Email SMTP, WhatsApp Webhook) =====
app.use('/api', createSupportRouter({
    q, auth, superOnly, scopeOf, publicLimit, log, str, isEmail, typeOf, bad, idParam
}));

// ===== ONLINE PAYMENT GATEWAY & ADMIN PAYMENTS MANAGEMENT =====
app.use('/api', createPaymentsAdminRouter({
    q, auth, requirePerm, scopeOf, bad, str, money, typeOf, idParam, log,
    getOrCreateCustomer: (...args) => customersRouter.getOrCreateCustomer(...args)
}));
app.use('/api', createPaymentsGatewayRouter({
    q, str, isEmail, typeOf, money, publicLimit, bad
}));

// ===== Error handler =====
app.use((err, req, res, next) => {
    console.error('❌', req.method, req.path, err.message);
    res.status(500).json({ error: 'Khalad server ah ayaa dhacay.' });
});

// ===== Startup: schema + seed =====
async function seedUsers() {
    if (process.env.NODE_ENV === 'production' && !process.env.SEED_DEFAULTS) return;
    const adminPass = await bcrypt.hash('Admin@123', 10);
    const staffPass = await bcrypt.hash('Staff@123', 10);
    const defaults = [
        ['Maamulaha Guud', 'admin@amaan.so', adminPass, 'super_admin', null],
        ['Masuulka Caafimaadka', 'caafimaad@amaan.so', staffPass, 'staff', 'Caafimaad'],
        ['Masuulka Business-ka', 'business@amaan.so', staffPass, 'staff', 'Business'],
        ['Masuulka Gawaarida', 'gawaarida@amaan.so', staffPass, 'staff', 'Gawaarida'],
        ['Masuulka Bajaajta', 'bajaajta@amaan.so', staffPass, 'staff', 'Bajaajta'],
        ['Masuulka Gaaska', 'gaas@amaan.so', staffPass, 'staff', 'Gaas'],
        ['Maamulaha Guud (Legacy)', 'admin@amaanah.so', adminPass, 'super_admin', null]
    ];
    let added = 0;
    for (const [n, e, h, r, t] of defaults) {
        const x = await q(
            `INSERT INTO users (full_name, email, password_hash, role, policy_type)
             SELECT $1::text,$2::text,$3::text,$4::text,$5::text WHERE NOT EXISTS (SELECT 1 FROM users WHERE LOWER(email) = LOWER($2::text))`, [n, e, h, r, t]);
        added += x.rowCount;
    }
    if (added) console.log(`✅ ${added} isticmaale oo default ah ayaa la sameeyay (admin@amaan.so / Admin@123, staff: Staff@123). BEDDEL passwords-ka!`);
}

(async () => {
    try {
        await q('SELECT 1');
        console.log('✅ Waxaa si guul ah loogu xirmay PostgreSQL');
        await q(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
        await createPaymentsAdminRouter.migratePaymentsSchema(q);
        await supportService.migrateSupportData(q);
        await seedUsers();
        await seedRbac(q);
    } catch (err) {
        console.error('❌ Khalad database:', err.message);
        console.error('   Hubi in database-ka "' + (process.env.DB_NAME || 'insurance_db') + '" ay ku jirto pgAdmin, iyo in .env sax yahay.');
        process.exit(1);
    }
    app.listen(PORT, '0.0.0.0', () => console.log(`🚀 Amaan Insurance Backend wuxuu ka shaqaynayaa http://0.0.0.0:${PORT}`));
})();
