const crypto = require('crypto');

const METHOD_MAP = {
    'EVC Plus': 'EVC',
    'EVC': 'EVC',
    'Zaad': 'ZAAD',
    'ZAAD': 'ZAAD',
    'Sahal': 'SAHAL',
    'SAHAL': 'SAHAL',
    'eDahab': 'EDAHAB',
    'EDAHAB': 'EDAHAB',
    'Premier Wallet': 'PREMIER',
    'PREMIER': 'PREMIER',
    'Visa': 'VISA',
    'VISA': 'VISA',
    'Mastercard': 'MASTERCARD',
    'MASTERCARD': 'MASTERCARD',
    'Card': 'CARD',
    'CARD': 'CARD'
};

const SUPPORTED_METHODS = [
    'EVC Plus',
    'Sahal',
    'Zaad',
    'eDahab',
    'Premier Wallet',
    'Visa',
    'Mastercard'
];

const UNAVAILABLE_METHODS = ['Jeeb'];
const CARD_METHODS = new Set(['CARD', 'VISA', 'MASTERCARD']);

function getConfig() {
    const apiKey = (process.env.SOOMARPAY_API_KEY || '').trim();
    const isLiveKey = apiKey.startsWith('sk_live_');
    const isTestKey = apiKey.startsWith('sk_test_');
    const modeEnv = (process.env.SOOMARPAY_MODE || '').trim().toLowerCase();
    const isSandbox = isTestKey ? true : isLiveKey ? false : (modeEnv !== 'live');

    const railwayUrl = process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : '';
    return {
        mode: isSandbox ? 'sandbox' : 'live',
        isSandbox,
        apiBaseUrl: (process.env.SOOMARPAY_API_BASE_URL || 'https://soomarpay.com/api').trim().replace(/\/+$/, ''),
        apiKey,
        webhookSecret: (process.env.SOOMARPAY_WEBHOOK_SECRET || '').trim(),
        appBaseUrl: (process.env.APP_BASE_URL || railwayUrl || 'http://localhost:5000').trim().replace(/\/+$/, '')
    };
}

function isPlaceholderKey(key) {
    if (!key) return true;
    return /x{4,}|change_this|your_|example/i.test(key) || key.length < 16;
}

function isConfigured() {
    const c = getConfig();
    return Boolean(c.apiBaseUrl && c.apiKey && !isPlaceholderKey(c.apiKey));
}

function getGatewayStatus() {
    const c = getConfig();
    const missing = [];
    if (!c.apiKey || isPlaceholderKey(c.apiKey)) {
        missing.push('SOOMARPAY_API_KEY (sk_test_... ama sk_live_...)');
    }
    if (!c.webhookSecret) {
        missing.push('SOOMARPAY_WEBHOOK_SECRET (ikhtiyaari webhook-ka)');
    }
    return {
        provider: 'SoomarPay',
        configured: isConfigured(),
        mode: c.mode,
        isSandbox: c.isSandbox,
        apiBaseUrl: c.apiBaseUrl,
        supportedMethods: SUPPORTED_METHODS,
        unavailableMethods: UNAVAILABLE_METHODS,
        webhookPath: '/api/webhooks/soomarpay',
        missingVars: missing
    };
}

function generateInvoiceNumber(policyId) {
    const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `INV-${policyId || 'GEN'}-${Date.now().toString().slice(-6)}-${rand}`;
}

function generateReceiptNumber() {
    const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `RCPT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${rand}`;
}

function formatSomaliPhone(raw) {
    let d = String(raw || '').trim().replace(/[^\d+]/g, '');
    if (d.startsWith('+')) d = d.slice(1);
    else if (d.startsWith('00')) d = d.slice(2);
    if (d.startsWith('252')) {
        // already includes 252
    } else if (d.startsWith('0')) {
        d = '252' + d.slice(1);
    } else if (d.length > 0 && d.length <= 9) {
        d = '252' + d;
    }
    return d.replace(/\D/g, '');
}

function mapSoomarStatus(rawStatus) {
    const s = String(rawStatus || '').toUpperCase();
    if (s === 'COMPLETED' || s === 'SUCCESS' || s === 'PAID') return 'Completed';
    if (s === 'PROCESSING') return 'Processing';
    if (s === 'CANCELLED' || s === 'CANCELED') return 'Cancelled';
    if (s === 'EXPIRED') return 'Expired';
    if (s === 'FAILED') return 'Failed';
    return 'Pending';
}

/**
 * Create a payment via official SoomarPay API: POST https://soomarpay.com/api/payments
 */
async function initializePayment(q, { policyId, senderName, email, phoneOrCard, paymentMethod, policyType, amount, currency = 'USD', returnUrl, failUrl }) {
    const cfg = getConfig();

    if (UNAVAILABLE_METHODS.includes(paymentMethod)) {
        return { error: `${paymentMethod} hadda kuma xirna SoomarPay Online API. Fadlan dooro EVC Plus, Sahal, Zaad, eDahab, Premier Wallet, Visa, ama Mastercard.`, statusCode: 400 };
    }

    const mappedMethod = METHOD_MAP[paymentMethod];
    if (!mappedMethod) {
        return { error: 'Habka lacag-bixinta SoomarPay ma taageero.', statusCode: 400 };
    }

    let linkedPolicy = null;
    let authoritativeAmount = Math.round(Number(amount || 0) * 100) / 100;
    let authoritativeType = policyType;

    if (policyId) {
        linkedPolicy = (await q('SELECT * FROM policies WHERE id = $1', [policyId])).rows[0] || null;
        if (!linkedPolicy) return { error: 'Polisiga la doortay lama helin.', statusCode: 404 };
        if (linkedPolicy.status === 'Rejected') {
            return { error: 'Polisigan waa la diiday, lacag lagama bixin karo.', statusCode: 400 };
        }
        const paidCheck = (await q(
            `SELECT id, receipt_number FROM payments WHERE policy_id = $1 AND status = 'Completed' LIMIT 1`,
            [linkedPolicy.id]
        )).rows[0];
        if (paidCheck) {
            return {
                error: `Polisigan (POL-${String(linkedPolicy.id).padStart(5, '0')}) horey ayaa loo bixiyay (Rasiidh: ${paidCheck.receipt_number || paidCheck.id}).`,
                statusCode: 409
            };
        }
        // Always enforce premium amount and policy type from database
        const dbAmount = Math.round(Number(linkedPolicy.premium_amount || 0) * 100) / 100;
        if (dbAmount > 0) authoritativeAmount = dbAmount;
        authoritativeType = linkedPolicy.policy_type || authoritativeType;
    }

    if (!Number.isFinite(authoritativeAmount) || authoritativeAmount <= 0) {
        return { error: 'Qiimaha lacagta waa inuu ka weyn yahay 0.', statusCode: 400 };
    }

    const isCard = CARD_METHODS.has(mappedMethod);
    const formattedPhone = formatSomaliPhone(phoneOrCard);
    if (!isCard && (!formattedPhone || formattedPhone.length < 8)) {
        return { error: 'Lambarka telefoonka wallet-ka (EVC/ZAAD/SAHAL/eDahab/Premier) waa qasab.', statusCode: 400 };
    }
    if (isCard && !email && (!formattedPhone || formattedPhone.length < 8)) {
        return { error: 'Email ama lambar telefoon ayaa loo baahan yahay kaarka (Visa/Mastercard).', statusCode: 400 };
    }

    const invoiceNumber = generateInvoiceNumber(linkedPolicy?.id || policyId);
    const localTxRef = `SP-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const cleanCurrency = String(currency || 'USD').toUpperCase().slice(0, 10);

    const ins = await q(
        `INSERT INTO payments
         (policy_id, invoice_number, sender_name, email, phone_or_card, payment_method, policy_type, amount, currency, transaction_ref, gateway_provider, gateway_status, is_sandbox, status, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'soomarpay','initialized',$11,'Pending',CURRENT_TIMESTAMP)
         RETURNING *`,
        [
            linkedPolicy ? linkedPolicy.id : null,
            invoiceNumber,
            senderName,
            email,
            isCard ? (email || phoneOrCard || 'Hosted Card Checkout') : formattedPhone,
            paymentMethod,
            authoritativeType,
            authoritativeAmount,
            cleanCurrency,
            localTxRef,
            cfg.isSandbox
        ]
    );
    const paymentRow = ins.rows[0];

    if (!isConfigured()) {
        return {
            configured: false,
            mode: cfg.mode,
            payment: paymentRow,
            reference: localTxRef,
            message: 'Invoice (Pending) waa la kaydiyay, laakiin SOOMARPAY_API_KEY sax ah (sk_test_... ama sk_live_...) wali laguma darin .env.'
        };
    }

    const bodyPayload = {
        amount: authoritativeAmount,
        currency: paymentRow.currency || 'USD',
        paymentMethod: mappedMethod,
        customerName: senderName,
        description: `Amaan Insurance - ${invoiceNumber} (${paymentRow.policy_type || 'Policy'})`
    };
    if (!isCard) {
        bodyPayload.customerPhone = formattedPhone;
    } else {
        if (email) bodyPayload.customerEmail = email;
        if (formattedPhone && formattedPhone.length >= 8) bodyPayload.customerPhone = formattedPhone;
        bodyPayload.returnUrl = returnUrl || `${cfg.appBaseUrl}/?payment_status=return&invoice=${encodeURIComponent(invoiceNumber)}&reference=${encodeURIComponent(localTxRef)}#contact-payment`;
        bodyPayload.failUrl = failUrl || `${cfg.appBaseUrl}/?payment_status=failed&invoice=${encodeURIComponent(invoiceNumber)}&reference=${encodeURIComponent(localTxRef)}#contact-payment`;
    }

    try {
        const res = await fetch(`${cfg.apiBaseUrl}/payments`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${cfg.apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(bodyPayload)
        });
        const data = await res.json().catch(() => ({}));
        const gwPayment = data.payment || data;
        const gwRef = gwPayment.reference || null;
        const gwStatusRaw = gwPayment.status || (res.ok ? 'PENDING' : 'FAILED');
        const mappedStatus = res.ok ? mapSoomarStatus(gwStatusRaw) : 'Failed';
        const errMsg = !res.ok ? (data?.error?.message || data?.message || data?.error || `SoomarPay API error (${res.status})`) : null;

        const updated = await applyGatewayStatusUpdate(q, {
            payment: paymentRow,
            nextStatus: mappedStatus,
            gatewayTxId: gwRef,
            gatewayStatus: gwStatusRaw,
            rawPayload: data,
            failureReason: errMsg
        });

        if (!res.ok) {
            return { error: errMsg, statusCode: res.status >= 400 && res.status < 500 ? res.status : 502, payment: updated };
        }

        return {
            configured: true,
            mode: cfg.mode,
            payment: updated,
            reference: gwRef || updated.transaction_ref,
            gateway_status: gwStatusRaw,
            redirectRequired: Boolean(gwPayment.redirectRequired),
            checkout_url: gwPayment.formUrl || null
        };
    } catch (err) {
        await q(
            `UPDATE payments SET status = 'Failed', gateway_status = 'network_error', failure_reason = $1, gateway_raw_response = $2::jsonb, updated_at = CURRENT_TIMESTAMP WHERE id = $3`,
            [err.message, JSON.stringify({ error: err.message }), paymentRow.id]
        );
        return { error: 'SoomarPay API lama xiriiri karo: ' + err.message, statusCode: 502, payment: paymentRow };
    }
}

/**
 * Server-side payment verification: GET https://soomarpay.com/api/payments/verify/{reference}
 */
async function verifyPayment(q, reference) {
    const cfg = getConfig();
    const payment = (await q(
        `SELECT * FROM payments WHERE gateway_transaction_id = $1 OR transaction_ref = $1 OR invoice_number = $1 OR receipt_number = $1 LIMIT 1`,
        [reference]
    )).rows[0];
    if (!payment) return { error: 'Diiwaanka lacag-bixinta lama helin.', statusCode: 404 };
    if (payment.status === 'Completed') {
        return { verified: true, duplicate: true, mode: cfg.mode, payment };
    }
    if (!isConfigured()) {
        return {
            verified: false,
            configured: false,
            mode: cfg.mode,
            payment,
            message: 'SOOMARPAY_API_KEY sax ah lama dejin (.env).'
        };
    }

    const verifyRef = payment.gateway_transaction_id || reference;
    try {
        const res = await fetch(`${cfg.apiBaseUrl}/payments/verify/${encodeURIComponent(verifyRef)}`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${cfg.apiKey}`,
                'Content-Type': 'application/json'
            }
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            return { error: data?.error?.message || data?.message || `SoomarPay verify error (${res.status})`, statusCode: 502, payment };
        }

        const gwPayment = data.payment || data;
        const gwStatusRaw = gwPayment.status || 'PENDING';
        let nextStatus = mapSoomarStatus(gwStatusRaw);
        let failureReason = null;

        // Validate amount & currency if returned by SoomarPay
        if (nextStatus === 'Completed') {
            if (gwPayment.amount !== undefined && Math.abs(Number(gwPayment.amount) - Number(payment.amount)) > 0.01) {
                nextStatus = 'Failed';
                failureReason = `Amount mismatch: expected ${payment.amount}, got ${gwPayment.amount}`;
            } else if (gwPayment.currency && String(gwPayment.currency).toUpperCase() !== String(payment.currency || 'USD').toUpperCase()) {
                nextStatus = 'Failed';
                failureReason = `Currency mismatch: expected ${payment.currency}, got ${gwPayment.currency}`;
            }
        }

        const updated = await applyGatewayStatusUpdate(q, {
            payment,
            nextStatus,
            gatewayTxId: gwPayment.reference || payment.gateway_transaction_id,
            gatewayStatus: gwStatusRaw,
            rawPayload: data,
            failureReason
        });

        if (failureReason) {
            return { error: failureReason, statusCode: 422, verified: false, payment: updated };
        }

        return {
            verified: updated.status === 'Completed',
            gateway_status: gwStatusRaw,
            mode: cfg.mode,
            payment: updated
        };
    } catch (err) {
        return { error: 'SoomarPay verify lama xiriiri karo: ' + err.message, statusCode: 502, payment };
    }
}

/**
 * Official SoomarPay Webhook Signature Verification (HMAC-SHA256 of timestamp + '.' + rawBody)
 */
function verifyWebhookSignature(rawBody, signatureHeader, timestampHeader) {
    const { webhookSecret } = getConfig();
    if (!webhookSecret) return { verified: false, reason: 'SOOMARPAY_WEBHOOK_SECRET lama dejin' };
    if (!rawBody || !signatureHeader) return { verified: false, reason: 'SoomarPay-Signature header waa maqan yahay' };

    const rawStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody);
    const sig = String(signatureHeader).replace(/^sha256=/i, '').trim();
    const ts = String(timestampHeader || '').trim();

    const payloadToSign = ts ? `${ts}.${rawStr}` : rawStr;
    const expected = crypto.createHmac('sha256', webhookSecret).update(payloadToSign).digest('hex');

    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return { verified: false, reason: 'Signature mismatch' };
    return { verified: crypto.timingSafeEqual(a, b) };
}

async function applyGatewayStatusUpdate(q, { payment, nextStatus, gatewayTxId, gatewayStatus, rawPayload, failureReason }) {
    if (payment.status === 'Completed') return payment; // Idempotency: never double-process completed payments

    const isCompleted = nextStatus === 'Completed';
    const receiptNo = isCompleted ? (payment.receipt_number || generateReceiptNumber()) : payment.receipt_number;
    const paidAt = isCompleted ? (payment.paid_at || new Date()) : payment.paid_at;
    const verifiedAt = isCompleted ? (payment.verified_at || new Date()) : payment.verified_at;

    await q('BEGIN');
    try {
        const up = (await q(
            `UPDATE payments
             SET status = $1,
                 gateway_transaction_id = COALESCE($2, gateway_transaction_id),
                 gateway_status = $3,
                 gateway_raw_response = $4::jsonb,
                 receipt_number = $5,
                 paid_at = $6,
                 verified_at = $7,
                 failure_reason = COALESCE($8, failure_reason),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $9
             RETURNING *`,
            [
                nextStatus,
                gatewayTxId || null,
                gatewayStatus || nextStatus.toUpperCase(),
                JSON.stringify(rawPayload || {}),
                receiptNo,
                paidAt,
                verifiedAt,
                failureReason || null,
                payment.id
            ]
        )).rows[0];

        if (isCompleted && up.policy_id) {
            await q(
                `UPDATE policies SET status = 'Active' WHERE id = $1 AND status = 'Pending'`,
                [up.policy_id]
            );
            await q(
                `INSERT INTO activity_log (user_name, policy_type, action, details)
                 VALUES ($1, $2, 'payment_verified', $3)`,
                [
                    up.sender_name,
                    up.policy_type,
                    `SoomarPay ${up.invoice_number} ($${up.amount} ${up.currency || 'USD'}) → Completed (${receiptNo})`
                ]
            );
        }

        await q('COMMIT');
        return up;
    } catch (err) {
        await q('ROLLBACK');
        throw err;
    }
}

module.exports = {
    SUPPORTED_METHODS,
    UNAVAILABLE_METHODS,
    METHOD_MAP,
    getConfig,
    isConfigured,
    getGatewayStatus,
    initializePayment,
    verifyPayment,
    verifyWebhookSignature,
    applyGatewayStatusUpdate
};
