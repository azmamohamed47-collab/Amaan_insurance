const crypto = require('crypto');
const emailService = require('./emailService');
const whatsappService = require('./whatsappService');

const CONV_STATUSES = ['Open', 'Pending', 'Replied', 'Resolved'];
const PRIORITIES = ['Low', 'Medium', 'High'];
const CHANNELS = ['website', 'email', 'whatsapp'];

const str = (v, max = 255) => String(v ?? '').trim().slice(0, max);
const isEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim());
const stripRe = s => String(s || '').replace(/^(re|fw|fwd)\s*:\s*/i, '').trim();

function makeDedupHash(email, subject, message) {
    return crypto
        .createHash('sha256')
        .update([String(email || '').toLowerCase().trim(), String(subject || '').trim(), String(message || '').trim()].join('|'))
        .digest('hex');
}

async function migrateSupportData(q) {
    // Backfill existing messages without conversation_id into support_conversations
    const orphans = await q(
        `SELECT m.*,
                (SELECT COUNT(*)::int FROM message_replies r WHERE r.message_id = m.id) AS reply_count,
                (SELECT MAX(r.created_at) FROM message_replies r WHERE r.message_id = m.id) AS last_reply_at
         FROM messages m
         WHERE m.conversation_id IS NULL
         ORDER BY m.created_at ASC, m.id ASC`
    );

    for (const m of orphans.rows) {
        const status = m.reply_count > 0 ? 'Replied' : 'Open';
        const subj = m.subject || ('Fariin Website (' + (m.policy_type || 'Guud') + ')');
        const lastAt = m.last_reply_at || m.created_at || new Date();
        const conv = await q(
            `INSERT INTO support_conversations
             (customer_name, customer_email, customer_phone, subject, channel, policy_type, status, priority, is_read, last_message_preview, last_message_at, created_at, updated_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,'Medium',$8,$9,$10,$11,$10)
             RETURNING id`,
            [
                m.name,
                m.email || null,
                m.phone || null,
                str(subj, 240),
                m.channel || 'website',
                m.policy_type || 'Guud',
                status,
                Boolean(m.is_read),
                str(m.message, 300),
                lastAt,
                m.created_at || new Date()
            ]
        );
        const cid = conv.rows[0].id;
        await q('UPDATE messages SET conversation_id = $1, subject = COALESCE(subject, $2) WHERE id = $3', [cid, str(subj, 240), m.id]);
        await q('UPDATE message_replies SET conversation_id = $1 WHERE message_id = $2 AND conversation_id IS NULL', [cid, m.id]);
    }

    // Seed default quick replies once
    const qrCount = await q('SELECT COUNT(*)::int AS c FROM support_quick_replies');
    if ((qrCount.rows[0]?.c || 0) === 0) {
        const defaults = [
            ['Salaan & Xaqiijin', 'Salaan, mahadsanid inaad la soo xiriirtay Amaan Insurance. Codsigaaga waa la helay, kooxdayada ayaana gacanta ku haysa.', 'all'],
            ['Codsi Lambarka Polisiga', 'Fadlan noo soo dir lambarka polisigaaga ama email-ka aad ku diiwaangashan tahay si aan si degdeg ah kuugu caawino.', 'all'],
            ['Xaqiijinta Lacag-bixinta', 'Lacag-bixintaada waa la helay waana la xaqiijinayaa. Waxaad heli doontaa ogeysiin marka la dhammeeyo.', 'all'],
            ['Xallinta Kiiska', 'Waad ku mahadsan tahay dulqaadkaaga. Kiiskaaga waa la xaliyay — haddii aad su\'aal kale qabto fadlan nala soo xiriir.', 'all']
        ];
        for (const [title, body, channel] of defaults) {
            await q('INSERT INTO support_quick_replies (title, body, channel) VALUES ($1,$2,$3)', [title, body, channel]);
        }
    }
}

async function lookupCustomerPolicyMatch(q, email, phone) {
    const cleanPhone = whatsappService.waNumber(phone);
    if (email && isEmail(email)) {
        const r = await q(
            `SELECT id, name, email, phone, policy_type, status, premium_amount, coverage_amount, created_at
             FROM policies WHERE LOWER(email) = LOWER($1) ORDER BY created_at DESC LIMIT 5`,
            [email]
        );
        if (r.rows.length) return r.rows;
    }
    if (cleanPhone) {
        const tail = cleanPhone.slice(-8);
        const r = await q(
            `SELECT id, name, email, phone, policy_type, status, premium_amount, coverage_amount, created_at
             FROM policies WHERE REGEXP_REPLACE(COALESCE(phone,''), '[^0-9]', '', 'g') LIKE $1
             ORDER BY created_at DESC LIMIT 5`,
            ['%' + tail]
        );
        if (r.rows.length) return r.rows;
    }
    return [];
}

async function ingestCustomerMessage(q, payload) {
    const channel = CHANNELS.includes(payload.channel) ? payload.channel : 'website';
    const name = str(payload.name, 160) || 'Macmiil';
    const rawEmail = str(payload.email, 160);
    const email = isEmail(rawEmail) ? rawEmail : null;
    const rawPhone = str(payload.phone, 40) || null;
    let normalizedWa = whatsappService.waNumber(rawPhone);
    let phone = normalizedWa || rawPhone;
    if (!phone && email) {
        const polMatch = await q('SELECT phone FROM policies WHERE LOWER(email) = LOWER($1) AND COALESCE(phone, \'\') <> \'\' ORDER BY id DESC LIMIT 1', [email]);
        if (polMatch.rows[0]?.phone) {
            phone = polMatch.rows[0].phone;
            normalizedWa = whatsappService.waNumber(phone);
        }
    }
    const policyType = payload.policy_type || 'Guud';
    const body = str(payload.message, 4000);
    const subject = str(payload.subject, 240) || (
        channel === 'whatsapp' ? `WhatsApp: ${name}` :
        channel === 'email' ? `Email: ${name}` :
        `Fariin Website (${policyType})`
    );
    const externalId = payload.externalId ? str(payload.externalId, 200) : null;
    const idempotencyKey = payload.idempotencyKey ? str(payload.idempotencyKey, 120) : null;
    const finalExternalId = externalId || (idempotencyKey ? `idem:${idempotencyKey}` : null);
    const dedupHash = channel === 'website' ? makeDedupHash(email || phone || name, subject, body) : null;

    if (!body) throw new Error('Fariintu ma banaana.');
    if (channel === 'website' && !email) throw new Error('Email sax ah ayaa loo baahan yahay.');

    // 1) Duplicate prevention by external_id / wamid / provider_message_id
    if (finalExternalId) {
        const dupMsg = await q('SELECT id, conversation_id FROM messages WHERE external_id = $1 LIMIT 1', [finalExternalId]);
        if (dupMsg.rows[0]) {
            return { duplicate: true, message: dupMsg.rows[0], conversation_id: dupMsg.rows[0].conversation_id };
        }
        if (channel === 'whatsapp') {
            const dupWa = await q('SELECT id, conversation_id, message_id FROM whatsapp_logs WHERE wa_message_id = $1 LIMIT 1', [finalExternalId]);
            if (dupWa.rows[0]) {
                return { duplicate: true, message: { id: dupWa.rows[0].message_id }, conversation_id: dupWa.rows[0].conversation_id };
            }
        }
        if (channel === 'email') {
            const dupEm = await q("SELECT id, conversation_id, message_id FROM email_logs WHERE provider_message_id = $1 AND direction = 'inbound' LIMIT 1", [finalExternalId]);
            if (dupEm.rows[0]) {
                return { duplicate: true, message: { id: dupEm.rows[0].message_id }, conversation_id: dupEm.rows[0].conversation_id };
            }
        }
    }

    // 2) Duplicate prevention by recent identical website submission (within 2 minutes)
    if (dedupHash) {
        const recent = await q(
            `SELECT id, conversation_id FROM messages
             WHERE dedup_hash = $1 AND created_at > NOW() - INTERVAL '2 minutes'
             ORDER BY id DESC LIMIT 1`,
            [dedupHash]
        );
        if (recent.rows[0]) {
            return { duplicate: true, message: recent.rows[0], conversation_id: recent.rows[0].conversation_id };
        }
    }

    // 3) Check if this inbound WhatsApp or Email belongs to an existing active conversation
    let existingConv = null;
    if (channel === 'whatsapp' && normalizedWa) {
        const r = await q(
            `SELECT * FROM support_conversations
             WHERE channel = 'whatsapp' AND customer_phone = $1 AND status <> 'Resolved'
             ORDER BY last_message_at DESC LIMIT 1`,
            [normalizedWa]
        );
        existingConv = r.rows[0] || null;
    } else if (channel === 'email' && email) {
        if (payload.inReplyTo) {
            const ref = await q('SELECT conversation_id FROM email_logs WHERE provider_message_id = $1 LIMIT 1', [str(payload.inReplyTo, 200)]);
            if (ref.rows[0]?.conversation_id) {
                const r = await q('SELECT * FROM support_conversations WHERE id = $1', [ref.rows[0].conversation_id]);
                existingConv = r.rows[0] || null;
            }
        }
        if (!existingConv) {
            const baseSubj = stripRe(subject).toLowerCase();
            const r = await q(
                `SELECT * FROM support_conversations
                 WHERE LOWER(customer_email) = LOWER($1) AND LOWER(REGEXP_REPLACE(subject, '^(re|fw|fwd)\\s*:\\s*', '', 'i')) = $2
                   AND status <> 'Resolved'
                 ORDER BY last_message_at DESC LIMIT 1`,
                [email, baseSubj]
            );
            existingConv = r.rows[0] || null;
        }
    }

    const now = payload.timestamp ? new Date(payload.timestamp) : new Date();

    if (existingConv) {
        // Find root message id for message_replies FK compatibility
        const rootMsg = await q('SELECT id FROM messages WHERE conversation_id = $1 ORDER BY id ASC LIMIT 1', [existingConv.id]);
        let rootId = rootMsg.rows[0]?.id;
        if (!rootId) {
            const insM = await q(
                `INSERT INTO messages (name, email, phone, policy_type, message, is_read, conversation_id, subject, channel, direction, external_id, created_at)
                 VALUES ($1,$2,$3,$4,$5,FALSE,$6,$7,$8,'inbound',$9,$10) RETURNING id`,
                [name, email, phone, existingConv.policy_type || policyType, body, existingConv.id, subject, channel, finalExternalId, now]
            );
            rootId = insM.rows[0].id;
        }

        const rep = await q(
            `INSERT INTO message_replies
             (message_id, conversation_id, user_id, user_name, sender_type, reply_type, subject, body, channel, wa_phone, wa_status, wa_message_id, created_at)
             VALUES ($1,$2,NULL,$3,'customer','inbound',$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
            [
                rootId,
                existingConv.id,
                name,
                subject,
                body,
                channel === 'whatsapp' ? 'whatsapp_inbound' : 'email_inbound',
                channel === 'whatsapp' ? normalizedWa : null,
                channel === 'whatsapp' ? 'received' : null,
                channel === 'whatsapp' ? finalExternalId : null,
                now
            ]
        );

        await q(
            `UPDATE support_conversations
             SET status = 'Open', is_read = FALSE, last_message_preview = $1, last_message_at = $2, updated_at = CURRENT_TIMESTAMP,
                 customer_name = COALESCE(NULLIF(customer_name, ''), $3)
             WHERE id = $4`,
            [str(body, 300), now, name, existingConv.id]
        );
        await q('UPDATE messages SET is_read = FALSE WHERE conversation_id = $1', [existingConv.id]);

        if (channel === 'whatsapp') {
            await q(
                `INSERT INTO whatsapp_logs (conversation_id, message_id, reply_id, direction, wa_phone, customer_name, message_body, wa_message_id, status, raw_payload, created_at)
                 VALUES ($1,$2,$3,'inbound',$4,$5,$6,$7,'received',$8::jsonb,$9)
                 ON CONFLICT DO NOTHING`,
                [existingConv.id, rootId, rep.rows[0].id, normalizedWa || phone, name, body, finalExternalId, JSON.stringify(payload.rawPayload || {}), now]
            );
        } else if (channel === 'email') {
            await q(
                `INSERT INTO email_logs (conversation_id, message_id, reply_id, direction, action_type, from_email, to_email, subject, body, provider, provider_message_id, status, created_at)
                 VALUES ($1,$2,$3,'inbound','inbound',$4,$5,$6,$7,$8,$9,'Received',$10)`,
                [existingConv.id, rootId, rep.rows[0].id, email, str(payload.toEmail, 160) || emailService.getConfig().fromEmail || 'azmamohamed47@gmail.com', subject, body, payload.provider || 'webhook', finalExternalId, now]
            );
        }

        const updatedConv = (await q('SELECT * FROM support_conversations WHERE id = $1', [existingConv.id])).rows[0];
        return { duplicate: false, conversation: updatedConv, message: { id: rootId, conversation_id: existingConv.id }, reply: rep.rows[0] };
    }

    // 4) Create new conversation + root message
    const convRes = await q(
        `INSERT INTO support_conversations
         (customer_name, customer_email, customer_phone, subject, channel, policy_type, status, priority, is_read, last_message_preview, last_message_at, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,'Open','Medium',FALSE,$7,$8,$8,$8) RETURNING *`,
        [name, email, phone, subject, channel, policyType, str(body, 300), now]
    );
    const conv = convRes.rows[0];

    const msgRes = await q(
        `INSERT INTO messages (name, email, phone, policy_type, message, is_read, conversation_id, subject, channel, direction, external_id, dedup_hash, created_at)
         VALUES ($1,$2,$3,$4,$5,FALSE,$6,$7,$8,'inbound',$9,$10,$11) RETURNING *`,
        [name, email, phone, policyType, body, conv.id, subject, channel, finalExternalId, dedupHash, now]
    );
    const msg = msgRes.rows[0];

    if (channel === 'whatsapp') {
        await q(
            `INSERT INTO whatsapp_logs (conversation_id, message_id, direction, wa_phone, customer_name, message_body, wa_message_id, status, raw_payload, created_at)
             VALUES ($1,$2,'inbound',$3,$4,$5,$6,'received',$7::jsonb,$8)
             ON CONFLICT DO NOTHING`,
            [conv.id, msg.id, normalizedWa || phone, name, body, finalExternalId, JSON.stringify(payload.rawPayload || {}), now]
        );
    } else if (channel === 'email') {
        await q(
            `INSERT INTO email_logs (conversation_id, message_id, direction, action_type, from_email, to_email, subject, body, provider, provider_message_id, status, created_at)
             VALUES ($1,$2,'inbound','inbound',$3,$4,$5,$6,$7,$8,'Received',$9)`,
            [conv.id, msg.id, email, str(payload.toEmail, 160) || emailService.getConfig().fromEmail || 'azmamohamed47@gmail.com', subject, body, payload.provider || 'webhook', finalExternalId, now]
        );
    }

    // Optional non-blocking admin email alert on website contact form
    const notifyTo = emailService.getConfig().notifyEmail;
    if (channel === 'website' && notifyTo && isEmail(notifyTo) && emailService.isSmtpConfigured()) {
        emailService.sendSupportEmail({
            to: notifyTo,
            subject: `[Amaan Support #${conv.id}] ${subject}`,
            title: 'Fariin Cusub oo Website-ka ka Timid',
            text: `Macmiil: ${name}\nEmail: ${email || '—'}\nTelefoon: ${phone || '—'}\nQeybta: ${policyType}\n\nFariinta:\n${body}`,
            replyTo: email || undefined
        }).then(res => q(
            `INSERT INTO email_logs (conversation_id, message_id, direction, action_type, from_email, to_email, subject, body, provider, provider_message_id, status, error_message)
             VALUES ($1,$2,'outbound','notification',$3,$4,$5,$6,'smtp',$7,$8,$9)`,
            [conv.id, msg.id, res.fromEmail, notifyTo, `[Amaan Support #${conv.id}] ${subject}`, body, res.messageId, res.status, res.error]
        )).catch(() => { });
    }

    // Automatic System Confirmation (Auto-Reply) so the customer receives an immediate response
    const autoReplyText = `Salaan ${name}, waad ku mahadsan tahay inaad la soo xiriirtay Amaan Insurance. Fariintaada si guul ah ayaa nala soo gaartay, kooxdayada taageerada macaamiisha ayaana si degdeg ah dib kuugu soo jawaabi doonta. Haddii aad u baahan tahay caawimaad degdeg ah, waxaad toos noogala soo xiriiri kartaa WhatsApp: +252 61 429 9319.`;
    const autoRepRes = await q(
        `INSERT INTO message_replies (message_id, conversation_id, user_id, user_name, sender_type, reply_type, subject, body, channel, wa_phone, wa_status, wa_error, created_at)
         VALUES ($1,$2,NULL,'Amaan Auto-Reply (System)','system','auto_reply',$3,$4,'auto_reply',$5,'sent',NULL,NOW()) RETURNING *`,
        [msg.id, conv.id, `Re: ${subject}`, autoReplyText, normalizedWa || phone]
    );

    if (email && emailService.isSmtpConfigured()) {
        emailService.sendSupportEmail({
            to: email,
            subject: `[Amaan Insurance] Xaqiijinta Fariintaada: ${subject}`,
            title: 'Fariintaadii Waa La Helay (Auto-Reply)',
            customerName: name,
            text: autoReplyText
        }).catch(() => {});
    }

    return { duplicate: false, conversation: conv, message: msg, reply: autoRepRes.rows[0] };
}

async function sendAdminReply(q, { conversationId, user, channel, body, subject, toEmail, phone, markResolved }) {
    const conv = (await q('SELECT * FROM support_conversations WHERE id = $1', [conversationId])).rows[0];
    if (!conv) return { error: 'Wada-sheekaysiga lama helin.', statusCode: 404 };

    const cleanBody = str(body, 4000);
    if (!cleanBody) return { error: 'Qor jawaabta marka hore.', statusCode: 400 };

    const rootMsg = (await q('SELECT * FROM messages WHERE conversation_id = $1 ORDER BY id ASC LIMIT 1', [conversationId])).rows[0];
    if (!rootMsg) return { error: 'Fariinta asalka ah lama helin.', statusCode: 404 };

    const allowedChannels = ['email', 'email_link', 'whatsapp', 'whatsapp_link', 'note', 'direct'];
    const ch = allowedChannels.includes(channel) ? channel : 'direct';

    let emailStatus = null, emailError = null, emailProviderId = null;
    let waStatus = null, waError = null, waMessageId = null;
    let targetEmail = null;
    let targetPhone = null;
    const replySubject = str(subject, 240) || ('Re: ' + stripRe(conv.subject));

    if (ch === 'email') {
        targetEmail = str(toEmail || conv.customer_email, 160);
        if (!isEmail(targetEmail)) return { error: 'Macmiilku email sax ah ma laha.', statusCode: 400 };

        // Find last inbound email message_id for proper threading headers
        const lastInbound = (await q(
            `SELECT provider_message_id FROM email_logs
             WHERE conversation_id = $1 AND provider_message_id IS NOT NULL
             ORDER BY created_at DESC LIMIT 1`, [conversationId]
        )).rows[0];

        const sent = await emailService.sendSupportEmail({
            to: targetEmail,
            subject: replySubject,
            text: cleanBody,
            title: 'Jawaabta Kooxda Taageerada',
            customerName: conv.customer_name,
            inReplyTo: lastInbound?.provider_message_id || undefined,
            references: lastInbound?.provider_message_id || undefined
        });
        emailStatus = sent.status; // Sent | Failed
        emailError = sent.error;
        emailProviderId = sent.messageId;
    } else if (ch === 'email_link') {
        targetEmail = str(toEmail || conv.customer_email, 160);
        emailStatus = 'opened';
    } else if (ch === 'whatsapp') {
        targetPhone = whatsappService.waNumber(phone || conv.customer_phone);
        if (!targetPhone) return { error: 'Lambarka WhatsApp-ka ma sax aha.', statusCode: 400 };
        if (!whatsappService.isWhatsAppConfigured()) {
            return { error: 'WhatsApp Cloud API credentials lama dejin (.env). Isticmaal badhanka "Fur WhatsApp (wa.me)".', statusCode: 400 };
        }
        try {
            const res = await whatsappService.sendWhatsAppText(targetPhone, cleanBody);
            waStatus = 'sent';
            waMessageId = res.waMessageId;
        } catch (err) {
            waStatus = 'failed';
            waError = str(err.message, 300);
        }
    } else if (ch === 'whatsapp_link') {
        targetPhone = whatsappService.waNumber(phone || conv.customer_phone);
        waStatus = 'opened';
    } else if (ch === 'direct' || ch === 'note') {
        targetPhone = whatsappService.waNumber(phone || conv.customer_phone);
        targetEmail = str(toEmail || conv.customer_email, 160);
    }

    const repRes = await q(
        `INSERT INTO message_replies
         (message_id, conversation_id, user_id, user_name, sender_type, reply_type, subject, body, channel, recipient_email, email_status, email_error, wa_phone, wa_status, wa_error, wa_message_id)
         VALUES ($1,$2,$3,$4,'admin',$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
        [
            rootMsg.id,
            conversationId,
            user.id,
            user.full_name,
            ch === 'note' ? 'note' : 'reply',
            ch === 'email' ? replySubject : null,
            cleanBody,
            ch,
            targetEmail,
            emailStatus,
            emailError,
            targetPhone,
            waStatus,
            waError,
            waMessageId
        ]
    );
    const reply = repRes.rows[0];

    if (ch === 'email') {
        await q(
            `INSERT INTO email_logs (conversation_id, message_id, reply_id, user_id, direction, action_type, from_email, to_email, subject, body, provider, provider_message_id, status, error_message)
             VALUES ($1,$2,$3,$4,'outbound','reply',$5,$6,$7,$8,'smtp',$9,$10,$11)`,
            [
                conversationId,
                rootMsg.id,
                reply.id,
                user.id,
                emailService.getConfig().fromEmail || null,
                targetEmail,
                replySubject,
                cleanBody,
                emailProviderId,
                emailStatus,
                emailError
            ]
        );
    } else if (ch === 'whatsapp' || ch === 'whatsapp_link') {
        await q(
            `INSERT INTO whatsapp_logs (conversation_id, message_id, reply_id, user_id, direction, wa_phone, customer_name, message_body, wa_message_id, status, error_message)
             VALUES ($1,$2,$3,$4,'outbound',$5,$6,$7,$8,$9,$10)`,
            [
                conversationId,
                rootMsg.id,
                reply.id,
                user.id,
                targetPhone,
                conv.customer_name,
                cleanBody,
                waMessageId,
                waStatus,
                waError
            ]
        );
    }

    const deliveryOk = (ch === 'email' && emailStatus === 'Sent') || ch === 'email_link' || (ch === 'whatsapp' && waStatus === 'sent') || ch === 'whatsapp_link' || ch === 'direct' || ch === 'note';
    let nextStatus = conv.status;
    if (markResolved) nextStatus = 'Resolved';
    else if (deliveryOk && conv.status !== 'Resolved') nextStatus = 'Replied';

    await q(
        `UPDATE support_conversations
         SET status = $1::varchar,
             is_read = TRUE,
             customer_phone = COALESCE(NULLIF(customer_phone, ''), $2::varchar),
             last_message_preview = $3,
             last_message_at = CURRENT_TIMESTAMP,
             updated_at = CURRENT_TIMESTAMP,
             resolved_at = CASE WHEN $1::text = 'Resolved' THEN COALESCE(resolved_at, CURRENT_TIMESTAMP) ELSE resolved_at END,
             resolved_by = CASE WHEN $1::text = 'Resolved' THEN COALESCE(resolved_by, $4) ELSE resolved_by END
         WHERE id = $5`,
        [nextStatus, targetPhone, str(cleanBody, 300), user.id, conversationId]
    );
    await q(`UPDATE messages SET is_read = TRUE, phone = COALESCE(NULLIF(phone, ''), $2::varchar) WHERE conversation_id = $1`, [conversationId, targetPhone]);

    const updatedConv = (await q('SELECT * FROM support_conversations WHERE id = $1', [conversationId])).rows[0];
    return {
        reply,
        conversation: updatedConv,
        wa_link: targetPhone ? `https://wa.me/${targetPhone}?text=${encodeURIComponent(cleanBody)}` : null,
        mailto_link: targetEmail ? `mailto:${encodeURIComponent(targetEmail)}?subject=${encodeURIComponent(replySubject)}&body=${encodeURIComponent(cleanBody)}` : null,
        gmail_link: targetEmail ? `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(targetEmail)}&su=${encodeURIComponent(replySubject)}&body=${encodeURIComponent(cleanBody)}` : null
    };
}

async function forwardConversationEmail(q, { conversationId, user, toEmail, subject, note }) {
    const conv = (await q('SELECT * FROM support_conversations WHERE id = $1', [conversationId])).rows[0];
    if (!conv) return { error: 'Wada-sheekaysiga lama helin.', statusCode: 404 };

    const target = str(toEmail, 160);
    if (!isEmail(target)) return { error: 'Geli email sax ah oo loo gudbinayo (Forward To).', statusCode: 400 };

    const rootMsg = (await q('SELECT * FROM messages WHERE conversation_id = $1 ORDER BY id ASC LIMIT 1', [conversationId])).rows[0];
    if (!rootMsg) return { error: 'Fariinta lama helin.', statusCode: 404 };

    const replies = (await q('SELECT * FROM message_replies WHERE conversation_id = $1 ORDER BY created_at ASC, id ASC', [conversationId])).rows;
    const fwdSubject = str(subject, 240) || (`Fwd: ${conv.subject}`);
    const cleanNote = str(note, 1500);

    const historyLines = [
        cleanNote ? `Qoraalka Gudbinta:\n${cleanNote}\n\n--- Faahfaahinta Macmiilka ---` : '--- Faahfaahinta Macmiilka ---',
        `Magaca: ${conv.customer_name}`,
        `Email: ${conv.customer_email || '—'}`,
        `Telefoon: ${conv.customer_phone || '—'}`,
        `Kanaalka: ${conv.channel}`,
        `Qeybta: ${conv.policy_type || 'Guud'}`,
        `\nFariinta Asalka ah (${new Date(rootMsg.created_at).toISOString()}):\n${rootMsg.message}`
    ];
    if (replies.length) {
        historyLines.push('\n--- Diiwaanka Wada-sheekaysiga ---');
        for (const r of replies) {
            historyLines.push(`[${new Date(r.created_at).toISOString()}] ${r.user_name || 'Kooxda'} (${r.channel}): ${r.body}`);
        }
    }
    const fullBody = historyLines.join('\n');

    const sent = await emailService.sendSupportEmail({
        to: target,
        subject: fwdSubject,
        text: fullBody,
        title: 'Fariin La Soo Gudbiyay (Forwarded)',
        replyTo: conv.customer_email || undefined
    });

    const repRes = await q(
        `INSERT INTO message_replies
         (message_id, conversation_id, user_id, user_name, sender_type, reply_type, subject, body, channel, recipient_email, email_status, email_error)
         VALUES ($1,$2,$3,$4,'admin','forward',$5,$6,'email_forward',$7,$8,$9) RETURNING *`,
        [rootMsg.id, conversationId, user.id, user.full_name, fwdSubject, cleanNote || `Waxaa loo gudbiyay ${target}`, target, sent.status, sent.error]
    );
    const reply = repRes.rows[0];

    await q(
        `INSERT INTO email_logs (conversation_id, message_id, reply_id, user_id, direction, action_type, from_email, to_email, subject, body, provider, provider_message_id, status, error_message)
         VALUES ($1,$2,$3,$4,'outbound','forward',$5,$6,$7,$8,'smtp',$9,$10,$11)`,
        [conversationId, rootMsg.id, reply.id, user.id, sent.fromEmail, target, fwdSubject, fullBody, sent.messageId, sent.status, sent.error]
    );

    return { reply, emailStatus: sent.status, emailError: sent.error };
}

module.exports = {
    CONV_STATUSES,
    PRIORITIES,
    CHANNELS,
    migrateSupportData,
    lookupCustomerPolicyMatch,
    ingestCustomerMessage,
    sendAdminReply,
    forwardConversationEmail
};
