const express = require('express');
const soomarpay = require('../services/soomarpayService');

module.exports = function createPaymentsGatewayRouter({ q, str, isEmail, typeOf, money, publicLimit, bad }) {
    const router = express.Router();

    // 1. Public Gateway Status & Supported Methods (no secrets exposed)
    router.get('/payments/gateway/status', (req, res) => {
        res.json(soomarpay.getGatewayStatus());
    });

    // 2. Policy & Invoice Lookup for Customer Payment
    router.get('/payments/lookup', publicLimit, async (req, res) => {
        const raw = str(req.query.q, 120);
        if (!raw) return bad(res, 'Geli lambarka polisiga, email-ka, ama telefoonka.');
        const numericId = /^\d+$/.test(raw.replace(/^POL-/i, '')) ? Number(raw.replace(/^POL-/i, '')) : null;
        const rows = (await q(
            `SELECT p.id, p.name, p.email, p.phone, p.policy_type, p.premium_amount, p.status, p.created_at,
                    (SELECT pay.receipt_number FROM payments pay WHERE pay.policy_id = p.id AND pay.status = 'Completed' ORDER BY pay.id DESC LIMIT 1) AS paid_receipt
             FROM policies p
             WHERE ($1::int IS NOT NULL AND p.id = $1)
                OR LOWER(p.email) = LOWER($2)
                OR REPLACE(COALESCE(p.phone,''), ' ', '') = REPLACE($2, ' ', '')
             ORDER BY p.id DESC LIMIT 5`,
            [numericId, raw]
        )).rows;

        if (!rows.length) return bad(res, 'Polis u dhigma xogtaas lama helin.', 404);
        res.json(rows.map(p => ({
            policy_id: p.id,
            policy_number: `POL-${String(p.id).padStart(5, '0')}`,
            invoice_number: `INV-${p.id}-DUE`,
            customer_name: p.name,
            customer_email: p.email,
            customer_phone: p.phone,
            policy_type: p.policy_type,
            amount: Number(p.premium_amount || 0),
            currency: 'USD',
            status: p.status,
            already_paid: Boolean(p.paid_receipt),
            receipt_number: p.paid_receipt || null
        })));
    });

    // 3. Initialize Payment via SoomarPay API (POST https://soomarpay.com/api/payments)
    router.post('/payments/gateway/init', publicLimit, async (req, res) => {
        const b = req.body || {};
        const senderName = str(b.sender_name, 160);
        const email = str(b.email, 160);
        const phoneOrCard = str(b.phone_or_card, 80);
        const paymentMethod = str(b.payment_method, 40);
        const policyType = typeOf(b.policy_type) || 'Caafimaad';
        const amount = money(b.amount);
        const policyId = b.policy_id && /^\d+$/.test(String(b.policy_id)) ? Number(b.policy_id) : null;
        const isCard = ['Visa', 'Mastercard', 'Card'].includes(paymentMethod);

        if (!senderName || !isEmail(email) || !paymentMethod || (!isCard && !phoneOrCard)) {
            return bad(res, 'Xogta lacag-bixinta waa inay dhammaystiran tahay.');
        }
        if (!policyId && amount <= 0) {
            return bad(res, 'Qiimaha lacagta waa inuu ka weyn yahay 0.');
        }

        const out = await soomarpay.initializePayment(q, {
            policyId,
            senderName,
            email,
            phoneOrCard,
            paymentMethod,
            policyType,
            amount,
            currency: b.currency || 'USD',
            returnUrl: str(b.return_url, 300),
            failUrl: str(b.fail_url, 300)
        });

        if (out.error) return res.status(out.statusCode || 400).json({ error: out.error, payment: out.payment });
        res.status(201).json(out);
    });

    // 4. Server-Side Payment Verification (POST & GET)
    router.post('/payments/gateway/verify', publicLimit, async (req, res) => {
        const ref = str(req.body?.reference || req.query.reference, 120);
        if (!ref) return bad(res, 'Transaction reference waa loo baahan yahay.');
        const out = await soomarpay.verifyPayment(q, ref);
        if (out.error) return bad(res, out.error, out.statusCode || 400);
        res.json(out);
    });

    router.get('/payments/gateway/verify/:reference', publicLimit, async (req, res) => {
        const ref = str(req.params.reference, 120);
        if (!ref) return bad(res, 'Transaction reference waa loo baahan yahay.');
        const out = await soomarpay.verifyPayment(q, ref);
        if (out.error) return bad(res, out.error, out.statusCode || 400);
        res.json(out);
    });

    // 5. Customer Payment History Lookup (by email, phone, policy number, or reference)
    router.get('/payments/history', publicLimit, async (req, res) => {
        const raw = str(req.query.q, 120);
        if (!raw) return bad(res, 'Geli email, telefoon, lambar polis, ama reference.');
        const numericId = /^\d+$/.test(raw.replace(/^POL-/i, '')) ? Number(raw.replace(/^POL-/i, '')) : null;
        const rows = (await q(
            `SELECT id, policy_id, invoice_number, transaction_ref, gateway_transaction_id, receipt_number,
                    sender_name, payment_method, policy_type, amount, currency, status, is_sandbox, paid_at, created_at
             FROM payments
             WHERE ($1::int IS NOT NULL AND policy_id = $1)
                OR LOWER(email) = LOWER($2)
                OR REPLACE(COALESCE(phone_or_card,''), ' ', '') = REPLACE($2, ' ', '')
                OR gateway_transaction_id = $2
                OR transaction_ref = $2
                OR invoice_number = $2
                OR receipt_number = $2
             ORDER BY created_at DESC, id DESC LIMIT 20`,
            [numericId, raw]
        )).rows;

        res.json(rows.map(p => ({
            id: p.id,
            policy_number: p.policy_id ? `POL-${String(p.policy_id).padStart(5, '0')}` : null,
            invoice_number: p.invoice_number,
            payment_reference: p.gateway_transaction_id || p.transaction_ref,
            receipt_number: p.receipt_number,
            customer_name: p.sender_name,
            policy_type: p.policy_type,
            payment_method: p.payment_method,
            amount: Number(p.amount),
            currency: p.currency || 'USD',
            status: p.status,
            is_sandbox: p.is_sandbox,
            paid_at: p.paid_at,
            created_at: p.created_at
        })));
    });

    // 6. Official Payment Receipt (only for verified Completed payments)
    router.get('/payments/receipt/:ref', publicLimit, async (req, res) => {
        const ref = str(req.params.ref, 120);
        if (!ref) return bad(res, 'Reference lama helin.');
        const p = (await q(
            `SELECT id, policy_id, invoice_number, transaction_ref, gateway_transaction_id, receipt_number,
                    sender_name, email, payment_method, policy_type, amount, currency, status, is_sandbox, paid_at, created_at
             FROM payments
             WHERE gateway_transaction_id = $1 OR transaction_ref = $1 OR invoice_number = $1 OR receipt_number = $1
             LIMIT 1`,
            [ref]
        )).rows[0];
        if (!p) return bad(res, 'Rasiidhka lama helin.', 404);
        if (p.status !== 'Completed') {
            return res.status(409).json({ error: 'Rasiidhku wuxuu diyaar noqonayaa marka lacag-bixinta la xaqiijiyo (COMPLETED).', status: p.status });
        }
        res.json({
            company: 'AMAAN INSURANCE',
            receipt_number: p.receipt_number,
            invoice_number: p.invoice_number,
            reference: p.gateway_transaction_id || p.transaction_ref,
            policy_number: p.policy_id ? `POL-${String(p.policy_id).padStart(5, '0')}` : null,
            customer_name: p.sender_name,
            customer_email: p.email,
            policy_type: p.policy_type,
            payment_method: p.payment_method,
            amount: Number(p.amount),
            currency: p.currency || 'USD',
            status: p.status,
            is_sandbox: p.is_sandbox,
            paid_at: p.paid_at || p.created_at
        });
    });

    // 7. Official SoomarPay Webhook (payment.completed, payment.failed, payment.cancelled, payment.expired, payment.pending)
    router.post('/webhooks/soomarpay', async (req, res) => {
        const sig = req.headers['soomarpay-signature'] || req.headers['x-soomarpay-signature'];
        const ts = req.headers['soomarpay-timestamp'] || req.headers['x-soomarpay-timestamp'] || req.body?.timestamp || '';
        const sigCheck = soomarpay.verifyWebhookSignature(req.rawBody, sig, ts);
        if (!sigCheck.verified) {
            return res.status(401).json({ error: 'Invalid SoomarPay-Signature', reason: sigCheck.reason });
        }

        const payload = req.body || {};
        const gwPayment = payload.payment || payload.data || payload;
        const gwRef = str(gwPayment.reference || payload.reference, 160);
        if (!gwRef) return bad(res, 'Missing payment reference.');

        const payment = (await q(
            `SELECT * FROM payments WHERE gateway_transaction_id = $1 OR transaction_ref = $1 OR invoice_number = $1 LIMIT 1`,
            [gwRef]
        )).rows[0];

        if (!payment) return res.status(404).json({ error: 'Payment record not found.' });
        if (payment.status === 'Completed') {
            return res.json({ ok: true, duplicate: true, status: 'Completed', receipt_number: payment.receipt_number });
        }

        const evt = String(payload.event || '').toLowerCase();
        const rawStatus = String(gwPayment.status || '').toUpperCase();
        let nextStatus = 'Pending';
        let failureReason = null;

        if (evt === 'payment.completed' || rawStatus === 'COMPLETED' || rawStatus === 'SUCCESS') nextStatus = 'Completed';
        else if (evt === 'payment.failed' || rawStatus === 'FAILED') nextStatus = 'Failed';
        else if (evt === 'payment.cancelled' || rawStatus === 'CANCELLED' || rawStatus === 'CANCELED') nextStatus = 'Cancelled';
        else if (evt === 'payment.expired' || rawStatus === 'EXPIRED') nextStatus = 'Expired';
        else if (evt === 'payment.processing' || rawStatus === 'PROCESSING') nextStatus = 'Processing';

        if (nextStatus === 'Completed') {
            if (gwPayment.amount !== undefined && Math.abs(Number(gwPayment.amount) - Number(payment.amount)) > 0.01) {
                nextStatus = 'Failed';
                failureReason = `Webhook amount mismatch: expected ${payment.amount}, got ${gwPayment.amount}`;
            } else if (gwPayment.currency && String(gwPayment.currency).toUpperCase() !== String(payment.currency || 'USD').toUpperCase()) {
                nextStatus = 'Failed';
                failureReason = `Webhook currency mismatch: expected ${payment.currency}, got ${gwPayment.currency}`;
            }
        }

        const updated = await soomarpay.applyGatewayStatusUpdate(q, {
            payment,
            nextStatus,
            gatewayTxId: gwRef,
            gatewayStatus: rawStatus || evt || 'webhook',
            rawPayload: payload,
            failureReason
        });

        res.json({
            ok: true,
            payment_id: updated.id,
            status: updated.status,
            receipt_number: updated.receipt_number
        });
    });

    return router;
};
