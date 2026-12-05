// routes/customers.js  — Customer Management API
// Requires: { q, auth, superOnly, scopeOf, bad, str, isEmail, idParam, log }

'use strict';

module.exports = function createCustomersRouter({ q, auth, bad, str, isEmail, idParam, log }) {

    const express = require('express');
    const router = express.Router();

    // --- helpers ---
    const cusStr = (v, max = 160) => String(v ?? '').trim().slice(0, max);
    const normPhone = v => {
        const raw = String(v ?? '').trim();
        if (!raw || raw.includes('*')) return '';
        let d = raw.replace(/\D/g, '');
        if (d.startsWith('252') && d.length >= 11) d = d.slice(3);
        if (d.startsWith('0') && d.length >= 10) d = d.slice(1);
        return (d.length >= 7 && d.length <= 15) ? d : '';
    };
    const CUST_STATUS = ['Active', 'Inactive', 'Suspended'];
    const CUST_CATEGORY = ['Individual', 'Business', 'VIP', 'Government', 'NGO', 'Kale'];
    const ID_TYPES = ['Aqoonsi', 'Passport', 'Warqad Socodsiinta', 'Shatiga Darawalnimada', 'Kale'];
    const GENDERS = ['Lab', 'Dheddig', 'Kale'];

    // Auto-generate customer number: CUS-00001
    async function nextCustomerNumber() {
        const r = await q("SELECT COALESCE(MAX(CAST(NULLIF(REGEXP_REPLACE(customer_number, '[^0-9]', '', 'g'), '') AS INTEGER)), 0) + 1 AS nxt FROM customers");
        const n = r.rows[0]?.nxt || 1;
        return 'CUS-' + String(n).padStart(5, '0');
    }

    // Find existing customer by email or normalized phone (dedup check)
    async function findCustomerMatch(email, phone) {
        const cleanEmail = cusStr(email, 160).toLowerCase();
        const cleanPhone = cusStr(phone, 40);
        const np = normPhone(cleanPhone);
        if (!cleanEmail && !cleanPhone) return null;
        const conds = [], vals = [];
        if (cleanEmail) { conds.push(`LOWER(email) = $${vals.length + 1}`); vals.push(cleanEmail); }
        if (cleanPhone && !cleanPhone.includes('*')) { conds.push(`primary_phone = $${vals.length + 1}`); vals.push(cleanPhone); }
        if (np) {
            conds.push(`RIGHT(REGEXP_REPLACE(COALESCE(primary_phone,''), '[^0-9]', '', 'g'), ${np.length}) = $${vals.length + 1}`);
            vals.push(np);
        }
        if (!conds.length) return null;
        const r = await q(`SELECT * FROM customers WHERE ${conds.join(' OR ')} ORDER BY id ASC LIMIT 1`, vals);
        return r.rows[0] || null;
    }

    // Get or create customer from policy data (auto-link on insurance application)
    async function getOrCreateCustomer(name, email, phone, createdBy) {
        let cust = await findCustomerMatch(email, phone);
        if (!cust) {
            const num = await nextCustomerNumber();
            const r = await q(
                `INSERT INTO customers (customer_number, full_name, email, primary_phone, whatsapp_number, created_by)
                 VALUES ($1,$2,$3,$4,$4,$5) RETURNING *`,
                [num, cusStr(name, 160), cusStr(email, 160).toLowerCase() || null, cusStr(phone, 40) || null, createdBy || null]
            );
            cust = r.rows[0];
        }
        return cust;
    }

    // ===== LIST customers =====
    router.get('/customers', auth, async (req, res) => {
        try {
            const { q: sq, status, category, page = 1, limit = 50 } = req.query;
            const offset = (Math.max(1, parseInt(page)) - 1) * Math.min(100, parseInt(limit) || 50);
            const conds = [], vals = [];
            if (sq) {
                vals.push('%' + cusStr(sq, 100).toLowerCase() + '%');
                conds.push(`(LOWER(c.full_name) LIKE $${vals.length} OR LOWER(c.email) LIKE $${vals.length} OR c.primary_phone LIKE $${vals.length} OR c.customer_number LIKE $${vals.length})`);
            }
            if (status && CUST_STATUS.includes(status)) { vals.push(status); conds.push(`c.status = $${vals.length}`); }
            if (category) { vals.push(cusStr(category)); conds.push(`c.category = $${vals.length}`); }
            const where = conds.length ? 'WHERE ' + conds.join(' AND ') : '';
            const rows = await q(
                `SELECT c.*,
                    COUNT(DISTINCT p.id)  FILTER (WHERE p.id IS NOT NULL)                   AS policy_count,
                    COUNT(DISTINCT p.id)  FILTER (WHERE p.status = 'Active')                AS active_policies,
                    COUNT(DISTINCT pay.id) FILTER (WHERE pay.status = 'Completed')          AS completed_payments,
                    COALESCE(SUM(pay.amount) FILTER (WHERE pay.status = 'Completed'), 0)    AS total_paid
                 FROM customers c
                 LEFT JOIN policies p   ON p.customer_id = c.id
                 LEFT JOIN payments pay ON pay.customer_id = c.id
                 ${where}
                 GROUP BY c.id
                 ORDER BY c.created_at DESC
                 LIMIT $${vals.length + 1} OFFSET $${vals.length + 2}`,
                [...vals, Math.min(100, parseInt(limit) || 50), offset]
            );
            const total = await q(`SELECT COUNT(*) FROM customers c ${where}`, vals);
            res.json({ customers: rows.rows, total: parseInt(total.rows[0].count) });
        } catch (e) { bad(res, e.message, 500); }
    });

    // ===== GET single customer =====
    router.get('/customers/:id', auth, async (req, res) => {
        const id = idParam(req);
        if (!id) return bad(res, 'ID khalad ah.');
        try {
            const cust = await q('SELECT * FROM customers WHERE id = $1', [id]);
            if (!cust.rows[0]) return bad(res, 'Macmiilka lama helin.', 404);
            const [docs, fields, policies, payments, messages] = await Promise.all([
                q('SELECT * FROM customer_documents WHERE customer_id = $1 ORDER BY created_at DESC', [id]),
                q('SELECT * FROM customer_custom_fields WHERE customer_id = $1 ORDER BY created_at', [id]),
                q(`SELECT p.*, u.full_name AS approved_by_name
                   FROM policies p LEFT JOIN users u ON u.id = p.cancelled_by
                   WHERE p.customer_id = $1 ORDER BY p.created_at DESC`, [id]),
                q('SELECT * FROM payments WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 20', [id]),
                q(`SELECT m.*, COALESCE(json_agg(mr ORDER BY mr.created_at) FILTER (WHERE mr.id IS NOT NULL), '[]') AS replies
                   FROM messages m LEFT JOIN message_replies mr ON mr.message_id = m.id
                   WHERE m.customer_id = $1 GROUP BY m.id ORDER BY m.created_at DESC LIMIT 20`, [id])
            ]);
            res.json({
                customer: cust.rows[0],
                documents: docs.rows,
                custom_fields: fields.rows,
                policies: policies.rows,
                payments: payments.rows,
                messages: messages.rows
            });
        } catch (e) { bad(res, e.message, 500); }
    });

    // ===== CREATE customer (manual registration) =====
    router.post('/customers', auth, async (req, res) => {
        const b = req.body || {};
        const full_name = cusStr(b.full_name, 160);
        if (!full_name) return bad(res, 'Magaca buuxa ayaa loo baahan yahay.');
        const email = cusStr(b.email, 160).toLowerCase() || null;
        if (email && !isEmail(email)) return bad(res, 'Email-ka waa khalad.');
        const phone = cusStr(b.primary_phone, 40) || null;
        // Dedup check
        const existing = await findCustomerMatch(email, phone);
        if (existing) return res.status(409).json({ error: 'Macmiilkan hore ayaa jira.', customer: existing });
        try {
            const num = await nextCustomerNumber();
            const r = await q(
                `INSERT INTO customers (customer_number, full_name, gender, date_of_birth, nationality,
                    primary_phone, whatsapp_number, email, alt_phone, address, city,
                    id_type, id_number, passport_number, status, category, admin_notes, created_by)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
                 RETURNING *`,
                [
                    num, full_name,
                    GENDERS.includes(b.gender) ? b.gender : null,
                    b.date_of_birth || null,
                    cusStr(b.nationality, 80) || null,
                    phone,
                    cusStr(b.whatsapp_number, 40) || null,
                    email,
                    cusStr(b.alt_phone, 40) || null,
                    cusStr(b.address, 500) || null,
                    cusStr(b.city, 80) || null,
                    ID_TYPES.includes(b.id_type) ? b.id_type : null,
                    cusStr(b.id_number, 80) || null,
                    cusStr(b.passport_number, 80) || null,
                    CUST_STATUS.includes(b.status) ? b.status : 'Active',
                    CUST_CATEGORY.includes(b.category) ? b.category : 'Individual',
                    cusStr(b.admin_notes, 2000) || null,
                    req.user.id
                ]
            );
            await log(req, 'customer_create', `${full_name} • ${num}`, null);
            res.status(201).json(r.rows[0]);
        } catch (e) { bad(res, e.message, 500); }
    });

    // ===== UPDATE customer =====
    router.put('/customers/:id', auth, async (req, res) => {
        const id = idParam(req);
        if (!id) return bad(res, 'ID khalad ah.');
        const b = req.body || {};
        try {
            const existing = await q('SELECT id FROM customers WHERE id = $1', [id]);
            if (!existing.rows[0]) return bad(res, 'Macmiilka lama helin.', 404);
            const email = b.email ? cusStr(b.email, 160).toLowerCase() : undefined;
            if (email && !isEmail(email)) return bad(res, 'Email-ka waa khalad.');
            const r = await q(
                `UPDATE customers SET
                    full_name         = COALESCE($1, full_name),
                    gender            = COALESCE($2, gender),
                    date_of_birth     = COALESCE($3, date_of_birth),
                    nationality       = COALESCE($4, nationality),
                    primary_phone     = COALESCE($5, primary_phone),
                    whatsapp_number   = COALESCE($6, whatsapp_number),
                    email             = COALESCE($7, email),
                    alt_phone         = COALESCE($8, alt_phone),
                    address           = COALESCE($9, address),
                    city              = COALESCE($10, city),
                    id_type           = COALESCE($11, id_type),
                    id_number         = COALESCE($12, id_number),
                    passport_number   = COALESCE($13, passport_number),
                    status            = COALESCE($14, status),
                    category          = COALESCE($15, category),
                    admin_notes       = COALESCE($16, admin_notes),
                    updated_at        = CURRENT_TIMESTAMP
                 WHERE id = $17 RETURNING *`,
                [
                    b.full_name ? cusStr(b.full_name, 160) : null,
                    b.gender && GENDERS.includes(b.gender) ? b.gender : null,
                    b.date_of_birth || null,
                    b.nationality ? cusStr(b.nationality, 80) : null,
                    b.primary_phone ? cusStr(b.primary_phone, 40) : null,
                    b.whatsapp_number !== undefined ? (cusStr(b.whatsapp_number, 40) || null) : null,
                    email || null,
                    b.alt_phone !== undefined ? (cusStr(b.alt_phone, 40) || null) : null,
                    b.address !== undefined ? (cusStr(b.address, 500) || null) : null,
                    b.city !== undefined ? (cusStr(b.city, 80) || null) : null,
                    b.id_type && ID_TYPES.includes(b.id_type) ? b.id_type : null,
                    b.id_number !== undefined ? (cusStr(b.id_number, 80) || null) : null,
                    b.passport_number !== undefined ? (cusStr(b.passport_number, 80) || null) : null,
                    b.status && CUST_STATUS.includes(b.status) ? b.status : null,
                    b.category && CUST_CATEGORY.includes(b.category) ? b.category : null,
                    b.admin_notes !== undefined ? (cusStr(b.admin_notes, 2000) || null) : null,
                    id
                ]
            );
            await log(req, 'customer_update', `ID:${id} ${r.rows[0]?.full_name}`, null);
            res.json(r.rows[0]);
        } catch (e) { bad(res, e.message, 500); }
    });

    // ===== ADD custom field =====
    router.post('/customers/:id/fields', auth, async (req, res) => {
        const id = idParam(req);
        if (!id) return bad(res, 'ID khalad ah.');
        const { field_name, field_type, field_value } = req.body || {};
        const name = cusStr(field_name, 100);
        if (!name) return bad(res, 'Magaca field-ka ayaa loo baahan yahay.');
        const ftype = ['text', 'number', 'date', 'boolean', 'textarea'].includes(field_type) ? field_type : 'text';
        try {
            const r = await q(
                `INSERT INTO customer_custom_fields (customer_id, field_name, field_type, field_value, created_by)
                 VALUES ($1,$2,$3,$4,$5) RETURNING *`,
                [id, name, ftype, cusStr(field_value, 2000) || null, req.user.id]
            );
            res.status(201).json(r.rows[0]);
        } catch (e) { bad(res, e.message, 500); }
    });

    // ===== UPDATE custom field =====
    router.put('/customers/:id/fields/:fid', auth, async (req, res) => {
        const id = idParam(req), fid = parseInt(req.params.fid);
        if (!id || !fid) return bad(res, 'ID khalad ah.');
        const { field_value } = req.body || {};
        try {
            const r = await q(
                `UPDATE customer_custom_fields SET field_value = $1, updated_at = CURRENT_TIMESTAMP
                 WHERE id = $2 AND customer_id = $3 RETURNING *`,
                [cusStr(field_value, 2000) || null, fid, id]
            );
            if (!r.rows[0]) return bad(res, 'Field-ka lama helin.', 404);
            res.json(r.rows[0]);
        } catch (e) { bad(res, e.message, 500); }
    });

    // ===== DELETE custom field =====
    router.delete('/customers/:id/fields/:fid', auth, async (req, res) => {
        const id = idParam(req), fid = parseInt(req.params.fid);
        if (!id || !fid) return bad(res, 'ID khalad ah.');
        try {
            await q('DELETE FROM customer_custom_fields WHERE id = $1 AND customer_id = $2', [fid, id]);
            res.json({ ok: true });
        } catch (e) { bad(res, e.message, 500); }
    });

    // ===== ADD document =====
    router.post('/customers/:id/documents', auth, async (req, res) => {
        const id = idParam(req);
        if (!id) return bad(res, 'ID khalad ah.');
        const { doc_name, doc_type, file_url } = req.body || {};
        const name = cusStr(doc_name, 200);
        if (!name) return bad(res, 'Magaca dukumiintiga ayaa loo baahan yahay.');
        try {
            const r = await q(
                `INSERT INTO customer_documents (customer_id, doc_name, doc_type, file_url, uploaded_by)
                 VALUES ($1,$2,$3,$4,$5) RETURNING *`,
                [id, name, cusStr(doc_type, 60) || 'Other', cusStr(file_url, 500) || null, req.user.id]
            );
            res.status(201).json(r.rows[0]);
        } catch (e) { bad(res, e.message, 500); }
    });

    // ===== DELETE document =====
    router.delete('/customers/:id/documents/:did', auth, async (req, res) => {
        const id = idParam(req), did = parseInt(req.params.did);
        if (!id || !did) return bad(res, 'ID khalad ah.');
        try {
            await q('DELETE FROM customer_documents WHERE id = $1 AND customer_id = $2', [did, id]);
            res.json({ ok: true });
        } catch (e) { bad(res, e.message, 500); }
    });

    // ===== DEDUP check =====
    router.post('/customers/check-dedup', auth, async (req, res) => {
        const { email, phone } = req.body || {};
        const match = await findCustomerMatch(email, phone);
        res.json({ exists: !!match, customer: match || null });
    });

    // ===== Link policy to customer (or auto-create customer) =====
    router.post('/customers/link-policy', auth, async (req, res) => {
        const { policy_id, customer_id } = req.body || {};
        const pid = parseInt(policy_id), cid = parseInt(customer_id);
        if (!pid) return bad(res, 'policy_id ayaa loo baahan yahay.');
        try {
            if (cid) {
                await q('UPDATE policies SET customer_id = $1 WHERE id = $2', [cid, pid]);
                res.json({ ok: true, customer_id: cid });
            } else {
                // Auto-create from policy data
                const pol = await q('SELECT * FROM policies WHERE id = $1', [pid]);
                if (!pol.rows[0]) return bad(res, 'Policy lama helin.', 404);
                const p = pol.rows[0];
                const cust = await getOrCreateCustomer(p.name, p.email, p.phone, req.user?.id);
                await q('UPDATE policies SET customer_id = $1 WHERE id = $2', [cust.id, pid]);
                res.json({ ok: true, customer_id: cust.id, customer: cust });
            }
        } catch (e) { bad(res, e.message, 500); }
    });

    // Export helper for auto-linking from policy creation
    router.getOrCreateCustomer = getOrCreateCustomer;

    return router;
};
