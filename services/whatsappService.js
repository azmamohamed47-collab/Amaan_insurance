const crypto = require('crypto');

function getConfig() {
    return {
        token: (process.env.WHATSAPP_TOKEN || '').trim(),
        phoneId: (process.env.WHATSAPP_PHONE_ID || '').trim(),
        verifyToken: (process.env.WHATSAPP_VERIFY_TOKEN || '').trim(),
        appSecret: (process.env.WHATSAPP_APP_SECRET || '').trim(),
        businessNumber: (process.env.WHATSAPP_BUSINESS_NUMBER || '').trim(),
        defaultCountry: (process.env.WHATSAPP_DEFAULT_COUNTRY || '252').replace(/\D/g, '') || '252'
    };
}

function waNumber(raw) {
    const { defaultCountry } = getConfig();
    let d = String(raw || '').trim().replace(/[^\d+]/g, '');
    if (d.startsWith('+')) d = d.slice(1);
    else if (d.startsWith('00')) d = d.slice(2);

    if (d.startsWith(defaultCountry)) {
        // already starts with country code (e.g. 252)
    } else if (d.startsWith('0')) {
        d = defaultCountry + d.slice(1);
    } else if (d.length > 0 && d.length <= 9) {
        d = defaultCountry + d;
    }
    d = d.replace(/\D/g, '');
    return d.length >= 8 && d.length <= 15 ? d : null;
}

function isWhatsAppConfigured() {
    const c = getConfig();
    return Boolean(c.token && c.phoneId);
}

function verifyWebhookSignature(rawBody, signatureHeader) {
    const { appSecret } = getConfig();
    if (!appSecret) return { verified: true, skipped: true };
    if (!rawBody || !signatureHeader || !String(signatureHeader).startsWith('sha256=')) {
        return { verified: false, skipped: false };
    }
    const expected = 'sha256=' + crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(String(signatureHeader), 'utf8');
    if (a.length !== b.length) return { verified: false, skipped: false };
    return { verified: crypto.timingSafeEqual(a, b), skipped: false };
}

async function sendWhatsAppText(to, text) {
    const { token, phoneId } = getConfig();
    if (!token || !phoneId) {
        throw new Error('WhatsApp Cloud API credentials lama dejin (.env: WHATSAPP_TOKEN, WHATSAPP_PHONE_ID).');
    }
    const normalized = waNumber(to);
    if (!normalized) throw new Error('Lambarka WhatsApp-ka ma sax aha.');

    const res = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: normalized,
            type: 'text',
            text: { body: String(text || ''), preview_url: false }
        })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(data?.error?.message || ('HTTP ' + res.status));
    }
    const wamid = data?.messages?.[0]?.id || null;
    return { ok: true, waMessageId: wamid, phone: normalized, raw: data };
}

function extractInboundEvents(payload) {
    const incomingMessages = [];
    const statusUpdates = [];
    const entries = Array.isArray(payload?.entry) ? payload.entry : [];

    for (const entry of entries) {
        const changes = Array.isArray(entry?.changes) ? entry.changes : [];
        for (const change of changes) {
            const val = change?.value || {};
            const contacts = Array.isArray(val.contacts) ? val.contacts : [];
            const nameByWaId = new Map();
            for (const c of contacts) {
                if (c?.wa_id) nameByWaId.set(String(c.wa_id), c?.profile?.name || '');
            }

            const msgs = Array.isArray(val.messages) ? val.messages : [];
            for (const m of msgs) {
                const phone = waNumber(m.from);
                if (!phone || !m.id) continue;
                let text = '';
                if (m.type === 'text') text = m.text?.body || '';
                else if (m.type === 'button') text = m.button?.text || m.button?.payload || '[Button]';
                else if (m.type === 'interactive') {
                    text = m.interactive?.button_reply?.title || m.interactive?.list_reply?.title || '[Interactive]';
                } else if (m[m.type]?.caption) {
                    text = `[${m.type}] ${m[m.type].caption}`;
                } else {
                    text = `[Fariin ${m.type || 'media'} ah]`;
                }
                incomingMessages.push({
                    waMessageId: String(m.id),
                    phone,
                    customerName: nameByWaId.get(String(m.from)) || ('WhatsApp +' + phone),
                    text: text.trim() || '[Fariin madhan]',
                    timestamp: m.timestamp ? new Date(Number(m.timestamp) * 1000) : new Date(),
                    raw: m
                });
            }

            const statuses = Array.isArray(val.statuses) ? val.statuses : [];
            for (const st of statuses) {
                if (!st?.id || !st?.status) continue;
                const err = Array.isArray(st.errors) && st.errors[0]
                    ? `${st.errors[0].code || ''} ${st.errors[0].title || st.errors[0].message || ''}`.trim()
                    : null;
                statusUpdates.push({
                    waMessageId: String(st.id),
                    status: String(st.status).toLowerCase(), // sent | delivered | read | failed
                    errorMessage: err,
                    recipientId: st.recipient_id ? waNumber(st.recipient_id) : null
                });
            }
        }
    }
    return { incomingMessages, statusUpdates };
}

function getWhatsAppIntegrationStatus() {
    const c = getConfig();
    const missing = [];
    if (!c.token) missing.push('WHATSAPP_TOKEN');
    if (!c.phoneId) missing.push('WHATSAPP_PHONE_ID');
    if (!c.verifyToken) missing.push('WHATSAPP_VERIFY_TOKEN');
    if (!c.appSecret) missing.push('WHATSAPP_APP_SECRET (lagula taliyay webhook signature)');
    return {
        configured: isWhatsAppConfigured(),
        tokenSet: Boolean(c.token),
        phoneIdSet: Boolean(c.phoneId),
        verifyTokenSet: Boolean(c.verifyToken),
        appSecretSet: Boolean(c.appSecret),
        businessNumber: c.businessNumber || null,
        webhookPath: '/api/webhooks/whatsapp',
        missingVars: missing
    };
}

module.exports = {
    getConfig,
    waNumber,
    isWhatsAppConfigured,
    verifyWebhookSignature,
    sendWhatsAppText,
    extractInboundEvents,
    getWhatsAppIntegrationStatus
};
