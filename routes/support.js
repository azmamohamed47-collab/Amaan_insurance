const express = require('express');
const crypto = require('crypto');
const emailService = require('../services/emailService');
const whatsappService = require('../services/whatsappService');
const supportService = require('../services/supportService');

function safeEqual(a, b) {
    const ba = Buffer.from(String(a || ''), 'utf8');
    const bb = Buffer.from(String(b || ''), 'utf8');
    if (!ba.length || ba.length !== bb.length) return false;
    return crypto.timingSafeEqual(ba, bb);
}

function parseEmailAddress(raw) {
    const s = String(raw || '').trim();
    const m = s.match(/^(?:"?([^"<]*)"?\s*)?<([^>]+@[^>]+)>$/);
    if (m) return { name: (m[1] || '').trim(), email: m[2].trim() };
    return { name: '', email: s };
}

function verifyEmailWebhookSecret(req, res) {
    const secret = emailService.getConfig().webhookSecret;
    if (!secret) {
        return res.status(503).json({ error: 'EMAIL_WEBHOOK_SECRET lama dejin (.env).' });
    }
    const provided = req.headers['x-webhook-secret']
        || (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
        || req.query.secret
        || '';
    if (!safeEqual(provided, secret)) {
        return res.status(401).json({ error: 'Webhook secret ma sax aha.' });
    }
    return null;
}

module.exports = function createSupportRouter({ q, auth, superOnly, scopeOf, publicLimit, log, str, isEmail, typeOf, bad, idParam }) {
    const router = express.Router();

    const scopeWhere = (alias = 'c', paramIdx = 1) =>
        `($${paramIdx}::text IS NULL OR LOWER(${alias}.policy_type) = LOWER($${paramIdx}) OR LOWER(COALESCE(${alias}.policy_type,'guud')) = 'guud')`;

    async function scopedConversation(req, id) {
        const r = await q(
            `SELECT c.* FROM support_conversations c WHERE c.id = $1 AND ${scopeWhere('c', 2)}`,
            [id, scopeOf(req)]
        );
        return r.rows[0] || null;
    }

    // ===== PUBLIC CONFIG & CONTACT FORM =====
    router.get('/support/public-config', async (req, res) => {
        const row = (await q('SELECT contact_phone, contact_email, whatsapp_number FROM site_settings WHERE id = 1')).rows[0] || {};
        const phone = row.contact_phone || '+252 61 429 9319';
        const email = row.contact_email || 'azmamohamed47@gmail.com';
        const waRaw = whatsappService.getConfig().businessNumber || row.whatsapp_number || phone;
        const waNum = whatsappService.waNumber(waRaw);
        res.json({
            contact_phone: phone,
            contact_email: email,
            whatsapp_number: waRaw || null,
            whatsapp_wa_link: waNum ? `https://wa.me/${waNum}?text=${encodeURIComponent('Salaan Amaan Insurance, waxaan u baahanahay caawimaad.')}` : null
        });
    });

    router.post('/support/contact', publicLimit, async (req, res) => {
        const b = req.body || {};
        const name = str(b.name, 160);
        const email = str(b.email, 160);
        const subject = str(b.subject, 240);
        const message = str(b.message, 4000);
        const phone = str(b.phone, 40) || null;
        const policyType = typeOf(b.policy_type) || 'Guud';

        if (!name || !isEmail(email) || !message) {
            return bad(res, 'Magaca, email sax ah iyo fariinta waa loo baahan yahay.');
        }

        const out = await supportService.ingestCustomerMessage(q, {
            channel: 'website',
            name,
            email,
            phone,
            subject: subject || `Fariin Website (${policyType})`,
            policy_type: policyType,
            message,
            idempotencyKey: b.idempotency_key
        });

        res.status(out.duplicate ? 200 : 201).json({
            ok: true,
            duplicate: Boolean(out.duplicate),
            id: out.message?.id || null,
            conversation_id: out.conversation?.id || out.conversation_id || null
        });
    });

    // ===== WHATSAPP BUSINESS CLOUD API WEBHOOK =====
    router.get('/webhooks/whatsapp', (req, res) => {
        const mode = req.query['hub.mode'];
        const token = req.query['hub.verify_token'];
        const challenge = req.query['hub.challenge'];
        const verifyToken = whatsappService.getConfig().verifyToken;
        if (!verifyToken) return res.status(503).send('WHATSAPP_VERIFY_TOKEN not configured');
        if (mode === 'subscribe' && safeEqual(token, verifyToken)) {
            return res.status(200).send(String(challenge || ''));
        }
        return res.status(403).send('Verification failed');
    });

    router.post('/webhooks/whatsapp', async (req, res) => {
        const sig = whatsappService.verifyWebhookSignature(req.rawBody, req.headers['x-hub-signature-256']);
        if (!sig.verified) return bad(res, 'Invalid webhook signature.', 403);

        const { incomingMessages, statusUpdates } = whatsappService.extractInboundEvents(req.body);
        let processed = 0, duplicates = 0, statusesUpdated = 0;

        for (const ev of incomingMessages) {
            const out = await supportService.ingestCustomerMessage(q, {
                channel: 'whatsapp',
                name: ev.customerName,
                phone: ev.phone,
                subject: `WhatsApp: ${ev.customerName}`,
                policy_type: 'Guud',
                message: ev.text,
                externalId: ev.waMessageId,
                timestamp: ev.timestamp,
                rawPayload: ev.raw
            });
            if (out.duplicate) duplicates++;
            else processed++;
        }

        for (const st of statusUpdates) {
            const r1 = await q(
                `UPDATE whatsapp_logs SET status = $1, error_message = COALESCE($2, error_message), updated_at = CURRENT_TIMESTAMP
                 WHERE wa_message_id = $3`,
                [st.status, st.errorMessage, st.waMessageId]
            );
            await q(
                `UPDATE message_replies SET wa_status = $1, wa_error = COALESCE($2, wa_error)
                 WHERE wa_message_id = $3`,
                [st.status, st.errorMessage, st.waMessageId]
            );
            statusesUpdated += r1.rowCount || 0;
        }

        res.json({ ok: true, processed, duplicates, statusesUpdated });
    });

    // ===== EMAIL INBOUND & DELIVERY STATUS WEBHOOKS =====
    router.post('/webhooks/email', async (req, res) => {
        const denied = verifyEmailWebhookSecret(req, res);
        if (denied) return;

        const b = req.body || {};
        const parsedFrom = parseEmailAddress(b.from || b.sender || '');
        const fromEmail = str(b.from_email || parsedFrom.email, 160);
        const fromName = str(b.from_name || parsedFrom.name || fromEmail.split('@')[0], 160);
        const subject = str(b.subject, 240) || 'Email Support Inquiry';
        const message = str(b.text || b.plain || (b.html ? String(b.html).replace(/<[^>]+>/g, ' ') : ''), 4000);
        const messageId = str(b.message_id || b.messageId || b['Message-Id'], 200) || null;
        const inReplyTo = str(b.in_reply_to || b.inReplyTo || b['In-Reply-To'], 200) || null;

        if (!isEmail(fromEmail) || !message) {
            return bad(res, 'Email-ka soo diraha iyo nuxurka fariinta waa loo baahan yahay.');
        }

        const out = await supportService.ingestCustomerMessage(q, {
            channel: 'email',
            name: fromName || fromEmail,
            email: fromEmail,
            toEmail: str(b.to || b.recipient, 160),
            phone: str(b.phone, 40) || null,
            subject,
            policy_type: typeOf(b.policy_type) || 'Guud',
            message,
            externalId: messageId,
            inReplyTo,
            provider: str(b.provider, 40) || 'webhook'
        });

        res.status(out.duplicate ? 200 : 201).json({
            ok: true,
            duplicate: Boolean(out.duplicate),
            conversation_id: out.conversation?.id || out.conversation_id || null
        });
    });

    router.post('/webhooks/email/status', async (req, res) => {
        const denied = verifyEmailWebhookSecret(req, res);
        if (denied) return;

        const b = req.body || {};
        const providerMsgId = str(b.message_id || b.provider_message_id, 200);
        const rawStatus = String(b.status || '').toLowerCase();
        const map = { sent: 'Sent', delivered: 'Delivered', bounce: 'Failed', bounced: 'Failed', failed: 'Failed', dropped: 'Failed' };
        const status = map[rawStatus];
        if (!providerMsgId || !status) return bad(res, 'message_id iyo status sax ah ayaa loo baahan yahay.');

        const r = await q(
            `UPDATE email_logs SET status = $1, error_message = COALESCE($2, error_message), updated_at = CURRENT_TIMESTAMP
             WHERE provider_message_id = $3 RETURNING reply_id`,
            [status, b.error ? str(b.error, 300) : null, providerMsgId]
        );
        for (const row of r.rows) {
            if (row.reply_id) {
                await q('UPDATE message_replies SET email_status = $1, email_error = COALESCE($2, email_error) WHERE id = $3',
                    [status, b.error ? str(b.error, 300) : null, row.reply_id]);
            }
        }
        res.json({ ok: true, updated: r.rowCount });
    });

    // ===== ADMIN / STAFF SUPPORT CENTER =====
    router.get('/support/integrations', auth, (req, res) => {
        res.json({
            email: emailService.getEmailIntegrationStatus(),
            whatsapp: whatsappService.getWhatsAppIntegrationStatus()
        });
    });

    router.post('/support/email/test', auth, superOnly, async (req, res) => {
        try {
            const info = await emailService.verifySmtpConnection();
            res.json({ ok: true, message: `SMTP waa shaqaynayaa (${info.host}:${info.port})`, ...info });
        } catch (err) {
            res.status(400).json({ ok: false, error: err.message });
        }
    });

    router.get('/support/stats', auth, async (req, res) => {
        const scope = scopeOf(req);
        const r = await q(
            `SELECT
                COUNT(*)::int AS total_messages,
                COUNT(*) FILTER (WHERE NOT c.is_read)::int AS unread_messages,
                COUNT(*) FILTER (WHERE c.status IN ('Open', 'Pending'))::int AS pending_responses,
                COUNT(*) FILTER (WHERE c.status = 'Replied')::int AS replied_messages,
                COUNT(*) FILTER (WHERE c.status = 'Resolved')::int AS resolved_conversations,
                COUNT(*) FILTER (WHERE c.channel = 'website')::int AS website_count,
                COUNT(*) FILTER (WHERE c.channel = 'email')::int AS email_count,
                COUNT(*) FILTER (WHERE c.channel = 'whatsapp')::int AS whatsapp_count,
                COUNT(*) FILTER (WHERE c.priority = 'High' AND c.status <> 'Resolved')::int AS high_priority_open
             FROM support_conversations c
             WHERE ${scopeWhere('c', 1)}`,
            [scope]
        );
        res.json(r.rows[0]);
    });

    router.get('/support/conversations', auth, async (req, res) => {
        const scope = scopeOf(req);
        const params = [scope];
        const conds = [scopeWhere('c', 1)];

        const search = str(req.query.q, 120);
        if (search) {
            params.push('%' + search + '%');
            const idx = params.length;
            conds.push(`(
                c.customer_name ILIKE $${idx} OR
                COALESCE(c.customer_email,'') ILIKE $${idx} OR
                COALESCE(c.customer_phone,'') ILIKE $${idx} OR
                c.subject ILIKE $${idx} OR
                COALESCE(c.last_message_preview,'') ILIKE $${idx}
            )`);
        }

        const channel = str(req.query.channel, 20).toLowerCase();
        if (supportService.CHANNELS.includes(channel)) {
            params.push(channel);
            conds.push(`c.channel = $${params.length}`);
        }

        const status = str(req.query.status, 20);
        if (supportService.CONV_STATUSES.includes(status)) {
            params.push(status);
            conds.push(`c.status = $${params.length}`);
        }

        const priority = str(req.query.priority, 20);
        if (supportService.PRIORITIES.includes(priority)) {
            params.push(priority);
            conds.push(`c.priority = $${params.length}`);
        }

        if (req.query.read === 'unread') conds.push('c.is_read = FALSE');
        else if (req.query.read === 'read') conds.push('c.is_read = TRUE');

        if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.date_from || '')) {
            params.push(req.query.date_from);
            conds.push(`c.last_message_at >= $${params.length}::date`);
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(req.query.date_to || '')) {
            params.push(req.query.date_to);
            conds.push(`c.last_message_at < ($${params.length}::date + INTERVAL '1 day')`);
        }

        const r = await q(
            `SELECT c.*,
                    (SELECT COUNT(*)::int FROM message_replies mr WHERE mr.conversation_id = c.id) AS reply_count,
                    (SELECT m.id FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id ASC LIMIT 1) AS root_message_id
             FROM support_conversations c
             WHERE ${conds.join(' AND ')}
             ORDER BY c.last_message_at DESC, c.id DESC
             LIMIT 500`,
            params
        );
        res.json(r.rows);
    });

    router.get('/support/conversations/:id', auth, async (req, res) => {
        const id = idParam(req);
        if (id === null) return bad(res, 'Xogta lama aqbali karo.');
        const conv = await scopedConversation(req, id);
        if (!conv) return bad(res, 'Wada-sheekaysiga lama helin.', 404);

        const [messages, replies, emailLogs, waLogs, matchedPolicies] = await Promise.all([
            q('SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at ASC, id ASC', [id]),
            q('SELECT * FROM message_replies WHERE conversation_id = $1 ORDER BY created_at ASC, id ASC', [id]),
            q('SELECT * FROM email_logs WHERE conversation_id = $1 ORDER BY created_at DESC, id DESC LIMIT 100', [id]),
            q('SELECT * FROM whatsapp_logs WHERE conversation_id = $1 ORDER BY created_at DESC, id DESC LIMIT 100', [id]),
            supportService.lookupCustomerPolicyMatch(q, conv.customer_email, conv.customer_phone)
        ]);

        res.json({
            conversation: conv,
            messages: messages.rows,
            replies: replies.rows,
            email_logs: emailLogs.rows,
            whatsapp_logs: waLogs.rows,
            matched_policies: matchedPolicies
        });
    });

    router.patch('/support/conversations/:id', auth, async (req, res) => {
        const id = idParam(req);
        if (id === null) return bad(res, 'Xogta lama aqbali karo.');
        const conv = await scopedConversation(req, id);
        if (!conv) return bad(res, 'Wada-sheekaysiga lama helin.', 404);

        const b = req.body || {};
        const sets = ['updated_at = CURRENT_TIMESTAMP'];
        const params = [];

        if (b.status !== undefined) {
            if (!supportService.CONV_STATUSES.includes(b.status)) return bad(res, 'Status lama aqbali karo.');
            params.push(b.status);
            sets.push(`status = $${params.length}`);
            if (b.status === 'Resolved') {
                params.push(req.user.id);
                sets.push(`resolved_at = CURRENT_TIMESTAMP, resolved_by = $${params.length}`);
            } else if (conv.status === 'Resolved') {
                sets.push('resolved_at = NULL, resolved_by = NULL');
            }
        }
        if (b.priority !== undefined) {
            if (!supportService.PRIORITIES.includes(b.priority)) return bad(res, 'Priority lama aqbali karo.');
            params.push(b.priority);
            sets.push(`priority = $${params.length}`);
        }
        if (typeof b.is_read === 'boolean') {
            params.push(b.is_read);
            sets.push(`is_read = $${params.length}`);
            await q('UPDATE messages SET is_read = $1 WHERE conversation_id = $2', [b.is_read, id]);
        }

        if (sets.length === 1) return bad(res, 'Wax la beddelo ma jiraan.');
        params.push(id);
        const updated = (await q(`UPDATE support_conversations SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`, params)).rows[0];
        if (b.status || b.priority) {
            await log(req, 'support_update', `Conv #${id} (${conv.customer_name}) → ${b.status || ''} ${b.priority || ''}`.trim(), conv.policy_type === 'Guud' ? null : conv.policy_type);
        }
        res.json(updated);
    });

    router.post('/support/conversations/:id/reply', auth, async (req, res) => {
        const id = idParam(req);
        if (id === null) return bad(res, 'Xogta lama aqbali karo.');
        const conv = await scopedConversation(req, id);
        if (!conv) return bad(res, 'Wada-sheekaysiga lama helin.', 404);

        const b = req.body || {};
        const result = await supportService.sendAdminReply(q, {
            conversationId: id,
            user: req.user,
            channel: b.channel,
            body: b.body,
            subject: b.subject,
            toEmail: b.to_email,
            phone: b.phone,
            markResolved: Boolean(b.mark_resolved)
        });
        if (result.error) return bad(res, result.error, result.statusCode || 400);

        await log(req, 'support_reply', `Conv #${id} (${conv.customer_name}) • ${b.channel}`, conv.policy_type === 'Guud' ? null : conv.policy_type);
        res.status(201).json(result);
    });

    router.post('/support/conversations/:id/forward', auth, async (req, res) => {
        const id = idParam(req);
        if (id === null) return bad(res, 'Xogta lama aqbali karo.');
        const conv = await scopedConversation(req, id);
        if (!conv) return bad(res, 'Wada-sheekaysiga lama helin.', 404);

        const b = req.body || {};
        const result = await supportService.forwardConversationEmail(q, {
            conversationId: id,
            user: req.user,
            toEmail: b.to_email,
            subject: b.subject,
            note: b.note
        });
        if (result.error) return bad(res, result.error, result.statusCode || 400);

        await log(req, 'support_forward', `Conv #${id} → ${str(b.to_email, 160)} (${result.emailStatus})`, conv.policy_type === 'Guud' ? null : conv.policy_type);
        res.status(201).json(result);
    });

    router.get('/support/email-logs', auth, async (req, res) => {
        const scope = scopeOf(req);
        const r = await q(
            `SELECT e.*, c.customer_name, c.policy_type
             FROM email_logs e
             LEFT JOIN support_conversations c ON c.id = e.conversation_id
             WHERE ($1::text IS NULL OR c.id IS NULL OR LOWER(c.policy_type) = LOWER($1) OR LOWER(COALESCE(c.policy_type,'guud')) = 'guud')
             ORDER BY e.created_at DESC, e.id DESC
             LIMIT 300`,
            [scope]
        );
        res.json(r.rows);
    });

    router.get('/support/whatsapp-logs', auth, async (req, res) => {
        const scope = scopeOf(req);
        const r = await q(
            `SELECT w.*, c.policy_type
             FROM whatsapp_logs w
             LEFT JOIN support_conversations c ON c.id = w.conversation_id
             WHERE ($1::text IS NULL OR c.id IS NULL OR LOWER(c.policy_type) = LOWER($1) OR LOWER(COALESCE(c.policy_type,'guud')) = 'guud')
             ORDER BY w.created_at DESC, w.id DESC
             LIMIT 300`,
            [scope]
        );
        res.json(r.rows);
    });

    router.get('/support/quick-replies', auth, async (req, res) => {
        const r = await q('SELECT * FROM support_quick_replies ORDER BY id ASC');
        res.json(r.rows);
    });

    router.post('/support/quick-replies', auth, async (req, res) => {
        const b = req.body || {};
        const title = str(b.title, 100);
        const body = str(b.body, 2000);
        const channel = ['all', 'whatsapp', 'email'].includes(b.channel) ? b.channel : 'all';
        if (!title || !body) return bad(res, 'Cinwaanka iyo qoraalka quick reply-ga waa loo baahan yahay.');
        const r = await q('INSERT INTO support_quick_replies (title, body, channel) VALUES ($1,$2,$3) RETURNING *', [title, body, channel]);
        res.status(201).json(r.rows[0]);
    });

    router.delete('/support/quick-replies/:id', auth, async (req, res) => {
        const id = idParam(req);
        if (id === null) return bad(res, 'Xogta lama aqbali karo.');
        const r = await q('DELETE FROM support_quick_replies WHERE id = $1 RETURNING id', [id]);
        if (!r.rows[0]) return bad(res, 'Quick reply lama helin.', 404);
        res.json({ ok: true });
    });

    return router;
};
