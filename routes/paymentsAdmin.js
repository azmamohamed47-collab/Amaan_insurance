// routes/paymentsAdmin.js — Manual Payment Registration, Cancel, Archive, Restore & Soft Delete
'use strict';

const MANUAL_METHODS = ['EVC Plus', 'Zaad', 'Sahal', 'Visa', 'MasterCard', 'Mastercard', 'Bank Transfer', 'Cash', 'Jeeb', 'Premier Wallet'];
const CURRENCIES = ['USD', 'SOS', 'EUR'];

async function migratePaymentsSchema(q) {
    await q(`
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_source VARCHAR(20) NOT NULL DEFAULT 'gateway';
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS notes          TEXT;
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS created_by     INTEGER REFERENCES users(id) ON DELETE SET NULL;
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS cancel_reason  TEXT;
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS cancelled_at   TIMESTAMP;
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS cancelled_by   INTEGER REFERENCES users(id) ON DELETE SET NULL;
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS is_archived    BOOLEAN NOT NULL DEFAULT FALSE;
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS archived_at    TIMESTAMP;
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS archived_by    INTEGER REFERENCES users(id) ON DELETE SET NULL;
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS is_deleted     BOOLEAN NOT NULL DEFAULT FALSE;
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS deleted_at     TIMESTAMP;
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS deleted_by     INTEGER REFERENCES users(id) ON DELETE SET NULL;
        ALTER TABLE payments ADD COLUMN IF NOT EXISTS delete_reason  TEXT;
        CREATE INDEX IF NOT EXISTS idx_payments_arch_del ON payments (is_archived, is_deleted, status);
    `);
}

module.exports = function createPaymentsAdminRouter({ q, auth, requirePerm, scopeOf, bad, str, money, typeOf, idParam, log, getOrCreateCustomer }) {
    const express = require('express');
    const router = express.Router();

    // 1. + Diiwaangeli Lacag-bixin (Manual Payment Registration)
    router.post('/payments/manual', auth, requirePerm('payments.manage'), async (req, res) => {
        try {
            const b = req.body || {};
            const customerIdInput = b.customer_id ? parseInt(b.customer_id, 10) : null;
            let senderName = str(b.sender_name, 160);
            let email = str(b.email, 160);
            let phoneOrCard = str(b.phone_or_card, 80);

            // Resolve customer if customer_id provided
            let customerId = null;
            if (Number.isInteger(customerIdInput) && customerIdInput > 0) {
                const cRes = await q('SELECT id, full_name, email, primary_phone FROM customers WHERE id = $1', [customerIdInput]);
                if (!cRes.rows[0]) return bad(res, 'Macmiilka la doortay lama helin.', 404);
                customerId = cRes.rows[0].id;
                if (!senderName) senderName = cRes.rows[0].full_name;
                if (!email) email = cRes.rows[0].email || '';
                if (!phoneOrCard) phoneOrCard = cRes.rows[0].primary_phone || '';
            }

            const policyType = typeOf(b.policy_type);
            const scope = scopeOf(req);
            if (scope && policyType && scope.toLowerCase() !== policyType.toLowerCase()) {
                return bad(res, 'Ogolaansho ma lihid qeybtan caymiska.', 403);
            }

            const method = MANUAL_METHODS.find(m => m.toLowerCase() === String(b.payment_method || '').trim().toLowerCase());
            const amount = money(b.amount);
            const currency = CURRENCIES.includes(String(b.currency || 'USD').toUpperCase()) ? String(b.currency || 'USD').toUpperCase() : 'USD';
            const txRef = str(b.transaction_ref, 80);
            const invoiceNo = str(b.invoice_number, 60) || `INV-MAN-${Date.now().toString().slice(-6)}`;
            const notes = str(b.notes, 1000);
            const status = b.status === 'Pending' ? 'Pending' : 'Completed'; // Verified = Completed in DB
            const paidAt = b.paid_at ? new Date(b.paid_at) : (status === 'Completed' ? new Date() : null);

            if (!senderName) return bad(res, 'Magaca macmiilka waa qasab.');
            if (!policyType) return bad(res, 'Dooro nooca caymiska oo sax ah.');
            if (!method) return bad(res, 'Dooro habka lacag-bixinta oo sax ah.');
            if (amount <= 0) return bad(res, 'Lacagta la bixiyey waa inay ka badnaataa 0.');
            if (!txRef) return bad(res, 'Transaction Reference waa qasab.');

            // Prevent duplicate transaction reference
            const dup = await q(
                'SELECT id FROM payments WHERE LOWER(transaction_ref) = LOWER($1) AND is_deleted = FALSE LIMIT 1',
                [txRef]
            );
            if (dup.rows[0]) {
                return bad(res, `Transaction Reference "${txRef}" hore ayaa loo diiwaangeliyay (#${dup.rows[0].id}).`, 409);
            }

            // Resolve policy_id (supports numeric or POL-00001)
            let policyId = null;
            if (b.policy_id !== undefined && b.policy_id !== null && String(b.policy_id).trim() !== '') {
                const rawPol = String(b.policy_id).trim().replace(/^POL-0*/i, '');
                const pid = parseInt(rawPol, 10);
                if (!Number.isInteger(pid) || pid <= 0) return bad(res, 'Policy Number waa khalad.');
                const pRes = await q('SELECT id, customer_id, policy_type FROM policies WHERE id = $1', [pid]);
                if (!pRes.rows[0]) return bad(res, `Policy #${pid} lama helin.`, 404);
                policyId = pRes.rows[0].id;
                if (!customerId && pRes.rows[0].customer_id) customerId = pRes.rows[0].customer_id;
            }

            // Auto-link/create customer if still null
            if (!customerId && typeof getOrCreateCustomer === 'function') {
                try {
                    const cust = await getOrCreateCustomer(senderName, email, phoneOrCard, req.user.id);
                    customerId = cust?.id || null;
                } catch { /* best-effort */ }
            }

            const receiptNo = status === 'Completed' ? `RCPT-MAN-${Date.now().toString().slice(-6)}` : null;
            const verifiedAt = status === 'Completed' ? new Date() : null;
            const verifiedBy = status === 'Completed' ? req.user.id : null;

            const r = await q(
                `INSERT INTO payments (
                    sender_name, email, phone_or_card, payment_method, policy_type,
                    amount, currency, transaction_ref, invoice_number, receipt_number,
                    status, policy_id, customer_id, payment_source, gateway_provider,
                    is_sandbox, paid_at, verified_at, verified_by, notes, created_by
                 ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'manual','manual',FALSE,$14,$15,$16,$17,$18)
                 RETURNING *`,
                [
                    senderName, email || null, phoneOrCard || 'Manual Entry', method, policyType,
                    amount, currency, txRef, invoiceNo, receiptNo,
                    status, policyId, customerId,
                    paidAt && !isNaN(paidAt.getTime()) ? paidAt : null,
                    verifiedAt, verifiedBy, notes || null, req.user.id
                ]
            );

            if (status === 'Completed' && policyId) {
                await q(`UPDATE policies SET status = 'Active' WHERE id = $1 AND status = 'Pending'`, [policyId]);
            }

            await log(req, 'payment_manual_create', `Manual #${r.rows[0].id} • ${senderName} • ${amount} ${currency} • ${txRef}`, policyType);
            res.status(201).json(r.rows[0]);
        } catch (e) {
            bad(res, e.message, 500);
        }
    });

    // 2. Cancel Payment — Jooji Lacag-bixinta (never deletes from DB)
    router.post('/payments/:id/cancel', auth, requirePerm('payments.manage'), async (req, res) => {
        const id = idParam(req);
        const reason = str(req.body?.reason, 500);
        if (id === null) return bad(res, 'Payment ID waa khalad.');
        if (reason.length < 5) return bad(res, 'Fadlan geli sababta joojinta (ugu yaraan 5 xaraf).');
        try {
            const cur = (await q(
                `SELECT * FROM payments WHERE id = $1 AND is_deleted = FALSE AND ($2::text IS NULL OR LOWER(policy_type) = LOWER($2))`,
                [id, scopeOf(req)]
            )).rows[0];
            if (!cur) return bad(res, 'Lacag-bixinta lama helin.', 404);
            if (cur.status === 'Cancelled') return bad(res, 'Lacag-bixintan horey ayaa loo joojiyay.', 409);

            // Financial rule: already-verified payment can only be cancelled by super_admin
            if (cur.status === 'Completed' && req.user.role !== 'super_admin') {
                return bad(res, 'Lacag hore loo xaqiijiyey waxaa joojin kara oo keliya Maamulaha Guud (Super Admin).', 403);
            }

            const r = await q(
                `UPDATE payments
                 SET status = 'Cancelled',
                     cancel_reason = $1,
                     cancelled_at = CURRENT_TIMESTAMP,
                     cancelled_by = $2,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = $3
                 RETURNING *`,
                [reason, req.user.id, id]
            );
            await log(req, 'payment_cancel', `#${id} ${cur.sender_name} (${cur.amount} ${cur.currency || 'USD'}) — Sabab: ${reason}`, cur.policy_type);
            res.json(r.rows[0]);
        } catch (e) { bad(res, e.message, 500); }
    });

    // 3. Archive Payment
    router.post('/payments/:id/archive', auth, requirePerm('payments.manage'), async (req, res) => {
        const id = idParam(req);
        if (id === null) return bad(res, 'Payment ID waa khalad.');
        try {
            const cur = (await q(
                `SELECT * FROM payments WHERE id = $1 AND is_deleted = FALSE AND ($2::text IS NULL OR LOWER(policy_type) = LOWER($2))`,
                [id, scopeOf(req)]
            )).rows[0];
            if (!cur) return bad(res, 'Lacag-bixinta lama helin.', 404);
            if (cur.is_archived) return bad(res, 'Lacag-bixintan horey ayay u kaydsanayd (Archived).', 409);

            const r = await q(
                `UPDATE payments
                 SET is_archived = TRUE,
                     archived_at = CURRENT_TIMESTAMP,
                     archived_by = $1,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = $2
                 RETURNING *`,
                [req.user.id, id]
            );
            await log(req, 'payment_archive', `#${id} ${cur.sender_name} • ${cur.transaction_ref || ''}`, cur.policy_type);
            res.json(r.rows[0]);
        } catch (e) { bad(res, e.message, 500); }
    });

    // 4. Restore Archived Payment
    router.post('/payments/:id/restore', auth, requirePerm('payments.manage'), async (req, res) => {
        const id = idParam(req);
        if (id === null) return bad(res, 'Payment ID waa khalad.');
        try {
            const cur = (await q(
                `SELECT * FROM payments WHERE id = $1 AND is_deleted = FALSE AND ($2::text IS NULL OR LOWER(policy_type) = LOWER($2))`,
                [id, scopeOf(req)]
            )).rows[0];
            if (!cur) return bad(res, 'Lacag-bixinta lama helin.', 404);
            if (!cur.is_archived) return bad(res, 'Lacag-bixintan kuma jirto Archived Payments.', 409);

            const r = await q(
                `UPDATE payments
                 SET is_archived = FALSE,
                     archived_at = NULL,
                     archived_by = NULL,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = $1
                 RETURNING *`,
                [id]
            );
            await log(req, 'payment_restore', `#${id} ${cur.sender_name} dib loo soo celiyay`, cur.policy_type);
            res.json(r.rows[0]);
        } catch (e) { bad(res, e.message, 500); }
    });

    // 5. Soft Delete Payment (Audit-safe, never permanently deletes financial records)
    router.delete('/payments/:id', auth, requirePerm('payments.manage'), async (req, res) => {
        const id = idParam(req);
        const reason = str(req.body?.reason || req.query?.reason, 500);
        if (id === null) return bad(res, 'Payment ID waa khalad.');
        if (req.user.role !== 'super_admin' && !(req.user.permissions || []).includes('users.manage')) {
            return bad(res, 'Tirtiridda lacag-bixinta waxaa awood u leh Maamulaha Guud oo keliya.', 403);
        }
        if (reason.length < 5) return bad(res, 'Fadlan geli sababta tirtiridda (ugu yaraan 5 xaraf).');
        try {
            const cur = (await q(
                `SELECT * FROM payments WHERE id = $1 AND is_deleted = FALSE AND ($2::text IS NULL OR LOWER(policy_type) = LOWER($2))`,
                [id, scopeOf(req)]
            )).rows[0];
            if (!cur) return bad(res, 'Lacag-bixinta lama helin.', 404);

            // Never hard-delete; use soft delete with audit trail
            const r = await q(
                `UPDATE payments
                 SET is_deleted = TRUE,
                     deleted_at = CURRENT_TIMESTAMP,
                     deleted_by = $1,
                     delete_reason = $2,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = $3
                 RETURNING id, sender_name, amount, currency, transaction_ref, is_deleted, deleted_at`,
                [req.user.id, reason, id]
            );
            await log(req, 'payment_soft_delete', `#${id} ${cur.sender_name} (${cur.amount} ${cur.currency || 'USD'}) — Sabab: ${reason}`, cur.policy_type);
            res.json({ ok: true, deleted: r.rows[0] });
        } catch (e) { bad(res, e.message, 500); }
    });

    return router;
};

module.exports.migratePaymentsSchema = migratePaymentsSchema;
