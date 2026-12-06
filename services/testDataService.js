'use strict';

// Explicit, conservative demo/test record matching rules.
// Never matches real customer records unless they use known demo emails, "Sample" names, or demo 0614000001-05 phones.
const DEMO_PHONES = ['0614000001', '0614000002', '0614000003', '0614000004', '0614000005', '252614000001', '252614000002', '252614000003', '252614000004', '252614000005'];

function testPersonCond(nameCol, emailCol, phoneCol) {
    const parts = [];
    if (nameCol) {
        parts.push(`${nameCol} ~* '\\msample\\M'`);
        parts.push(`${nameCol} ~* '^(test|demo|e2e)\\s'`);
    }
    if (emailCol) {
        parts.push(`LOWER(COALESCE(${emailCol}, '')) LIKE '%@test.so'`);
        parts.push(`LOWER(COALESCE(${emailCol}, '')) LIKE '%@example.com'`);
        parts.push(`LOWER(COALESCE(${emailCol}, '')) LIKE '%@demo.so'`);
    }
    if (phoneCol) {
        parts.push(`REGEXP_REPLACE(COALESCE(${phoneCol}, ''), '[^0-9]', '', 'g') = ANY($1::text[])`);
    }
    return `(${parts.join(' OR ')})`;
}

async function findTestIds(q) {
    const custCond = testPersonCond('full_name', 'email', 'primary_phone');
    const polCond = testPersonCond('name', 'email', 'phone');
    const msgCond = testPersonCond('name', 'email', 'phone');
    const convCond = testPersonCond('customer_name', 'customer_email', 'customer_phone');
    const claimCond = testPersonCond('claimant_name', 'email', 'phone');
    const payCond = testPersonCond('sender_name', 'email', 'phone_or_card');

    const [customers, policies, messages, conversations] = await Promise.all([
        q(`SELECT id, customer_number, full_name, email, primary_phone FROM customers WHERE ${custCond} ORDER BY id`, [DEMO_PHONES]),
        q(`SELECT id, name, email, phone, policy_type, status, customer_id FROM policies WHERE ${polCond} ORDER BY id`, [DEMO_PHONES]),
        q(`SELECT id, name, email, phone, policy_type, is_archived, conversation_id FROM messages WHERE ${msgCond} ORDER BY id`, [DEMO_PHONES]),
        q(`SELECT id, customer_name, customer_email, customer_phone, policy_type, status FROM support_conversations WHERE ${convCond} ORDER BY id`, [DEMO_PHONES])
    ]);

    const custIds = customers.rows.map(r => r.id);
    const polIds = policies.rows.map(r => r.id);
    const msgIds = messages.rows.map(r => r.id);
    const convIds = conversations.rows.map(r => r.id);

    const [claims, payments, waLogs, emailLogs, replies] = await Promise.all([
        q(
            `SELECT id, claimant_name, email, policy_type, status, policy_id
             FROM claims
             WHERE ${claimCond}
                OR ($2::int[] <> '{}' AND policy_id = ANY($2::int[]))
             ORDER BY id`,
            [DEMO_PHONES, polIds]
        ),
        q(
            `SELECT id, sender_name, email, policy_type, amount, status, is_archived, is_deleted, policy_id, customer_id
             FROM payments
             WHERE ${payCond}
                OR ($2::int[] <> '{}' AND policy_id = ANY($2::int[]))
                OR ($3::int[] <> '{}' AND customer_id = ANY($3::int[]))
                OR LOWER(COALESCE(transaction_ref, '')) ~ '^(test|demo)-'
             ORDER BY id`,
            [DEMO_PHONES, polIds, custIds]
        ),
        q(
            `SELECT id, customer_name, wa_phone, status, conversation_id, message_id
             FROM whatsapp_logs
             WHERE ${testPersonCond('customer_name', null, 'wa_phone')}
                OR ($2::int[] <> '{}' AND conversation_id = ANY($2::int[]))
                OR ($3::int[] <> '{}' AND message_id = ANY($3::int[]))
             ORDER BY id`,
            [DEMO_PHONES, convIds, msgIds]
        ),
        q(
            `SELECT id, to_email, from_email, subject, conversation_id, message_id
             FROM email_logs
             WHERE LOWER(COALESCE(to_email, '')) LIKE '%@test.so'
                OR LOWER(COALESCE(from_email, '')) LIKE '%@test.so'
                OR ($1::int[] <> '{}' AND conversation_id = ANY($1::int[]))
                OR ($2::int[] <> '{}' AND message_id = ANY($2::int[]))
             ORDER BY id`,
            [convIds, msgIds]
        ),
        q(
            `SELECT id, message_id, conversation_id, user_name
             FROM message_replies
             WHERE ($1::int[] <> '{}' AND message_id = ANY($1::int[]))
                OR ($2::int[] <> '{}' AND conversation_id = ANY($2::int[]))
             ORDER BY id`,
            [msgIds, convIds]
        )
    ]);

    return {
        customers: customers.rows,
        policies: policies.rows,
        applications: policies.rows.filter(p => p.status === 'Pending'),
        claims: claims.rows,
        payments: payments.rows.filter(p => !p.is_archived && !p.is_deleted),
        archived_payments: payments.rows.filter(p => p.is_archived && !p.is_deleted),
        all_payments: payments.rows,
        messages: messages.rows.filter(m => !m.is_archived),
        archived_messages: messages.rows.filter(m => m.is_archived),
        all_messages: messages.rows,
        support_conversations: conversations.rows,
        whatsapp_logs: waLogs.rows,
        email_logs: emailLogs.rows,
        message_replies: replies.rows
    };
}

async function previewTestData(q) {
    const found = await findTestIds(q);
    return {
        counts: {
            customers: found.customers.length,
            applications: found.applications.length,
            policies: found.policies.length,
            claims: found.claims.length,
            payments: found.payments.length,
            archived_payments: found.archived_payments.length,
            messages: found.messages.length,
            archived_messages: found.archived_messages.length,
            support_conversations: found.support_conversations.length,
            whatsapp_logs: found.whatsapp_logs.length,
            email_logs: found.email_logs.length,
            message_replies: found.message_replies.length
        },
        total_records:
            found.customers.length +
            found.policies.length +
            found.claims.length +
            found.all_payments.length +
            found.all_messages.length +
            found.support_conversations.length +
            found.whatsapp_logs.length +
            found.email_logs.length +
            found.message_replies.length,
        samples: {
            customers: found.customers.slice(0, 10),
            policies: found.policies.slice(0, 10),
            claims: found.claims.slice(0, 10),
            payments: found.all_payments.slice(0, 10),
            messages: found.all_messages.slice(0, 10),
            support_conversations: found.support_conversations.slice(0, 10)
        }
    };
}

async function exportBackupSnapshot(q) {
    const tables = [
        'site_settings', 'roles', 'permissions', 'role_permissions', 'users',
        'customers', 'customer_documents', 'customer_custom_fields',
        'policies', 'payments', 'claims',
        'support_conversations', 'messages', 'message_replies',
        'email_logs', 'whatsapp_logs', 'support_quick_replies', 'activity_log'
    ];
    const data = {};
    for (const t of tables) {
        const cols = t === 'users'
            ? 'id, full_name, email, role, policy_type, is_active, role_id, created_at'
            : '*';
        const r = await q(`SELECT ${cols} FROM ${t} ORDER BY id`).catch(() => ({ rows: [] }));
        data[t] = r.rows;
    }
    return {
        exported_at: new Date().toISOString(),
        service: 'Amaan Insurance Management System',
        tables: data
    };
}

async function cleanupTestData(q, actor) {
    const found = await findTestIds(q);
    const custIds = found.customers.map(r => r.id);
    const polIds = found.policies.map(r => r.id);
    const claimIds = found.claims.map(r => r.id);
    const payIds = found.all_payments.map(r => r.id);
    const msgIds = found.all_messages.map(r => r.id);
    const convIds = found.support_conversations.map(r => r.id);
    const waIds = found.whatsapp_logs.map(r => r.id);
    const emailIds = found.email_logs.map(r => r.id);
    const replyIds = found.message_replies.map(r => r.id);

    const deleted = {
        whatsapp_logs: 0,
        email_logs: 0,
        message_replies: 0,
        messages: 0,
        support_conversations: 0,
        claims: 0,
        payments: 0,
        policies: 0,
        customers: 0
    };

    await q('BEGIN');
    try {
        if (waIds.length) {
            deleted.whatsapp_logs = (await q('DELETE FROM whatsapp_logs WHERE id = ANY($1::int[])', [waIds])).rowCount;
        }
        if (emailIds.length) {
            deleted.email_logs = (await q('DELETE FROM email_logs WHERE id = ANY($1::int[])', [emailIds])).rowCount;
        }
        if (replyIds.length) {
            deleted.message_replies = (await q('DELETE FROM message_replies WHERE id = ANY($1::int[])', [replyIds])).rowCount;
        }
        if (msgIds.length) {
            await q('UPDATE whatsapp_logs SET message_id = NULL WHERE message_id = ANY($1::int[])', [msgIds]);
            await q('UPDATE email_logs SET message_id = NULL WHERE message_id = ANY($1::int[])', [msgIds]);
            deleted.messages = (await q('DELETE FROM messages WHERE id = ANY($1::int[])', [msgIds])).rowCount;
        }
        if (convIds.length) {
            await q('UPDATE whatsapp_logs SET conversation_id = NULL WHERE conversation_id = ANY($1::int[])', [convIds]);
            await q('UPDATE email_logs SET conversation_id = NULL WHERE conversation_id = ANY($1::int[])', [convIds]);
            await q('UPDATE messages SET conversation_id = NULL WHERE conversation_id = ANY($1::int[])', [convIds]);
            deleted.support_conversations = (await q('DELETE FROM support_conversations WHERE id = ANY($1::int[])', [convIds])).rowCount;
        }
        if (claimIds.length) {
            deleted.claims = (await q('DELETE FROM claims WHERE id = ANY($1::int[])', [claimIds])).rowCount;
        }
        if (payIds.length) {
            deleted.payments = (await q('DELETE FROM payments WHERE id = ANY($1::int[])', [payIds])).rowCount;
        }
        if (polIds.length) {
            await q('UPDATE claims SET policy_id = NULL WHERE policy_id = ANY($1::int[])', [polIds]);
            await q('UPDATE payments SET policy_id = NULL WHERE policy_id = ANY($1::int[])', [polIds]);
            deleted.policies = (await q('DELETE FROM policies WHERE id = ANY($1::int[])', [polIds])).rowCount;
        }
        if (custIds.length) {
            await q('UPDATE policies SET customer_id = NULL WHERE customer_id = ANY($1::int[])', [custIds]);
            await q('UPDATE payments SET customer_id = NULL WHERE customer_id = ANY($1::int[])', [custIds]);
            await q('UPDATE messages SET customer_id = NULL WHERE customer_id = ANY($1::int[])', [custIds]);
            deleted.customers = (await q('DELETE FROM customers WHERE id = ANY($1::int[])', [custIds])).rowCount;
        }

        const totalDeleted = Object.values(deleted).reduce((a, b) => a + b, 0);
        if (totalDeleted > 0) {
            await q(
                `INSERT INTO activity_log (user_id, user_name, policy_type, action, details)
                 VALUES ($1, $2, NULL, 'test_data_cleanup', $3)`,
                [
                    actor?.id || null,
                    actor?.full_name || 'System Admin',
                    `Test data cleaned: policies=${deleted.policies}, customers=${deleted.customers}, claims=${deleted.claims}, payments=${deleted.payments}, messages=${deleted.messages}, conversations=${deleted.support_conversations}`
                ]
            );
        }

        await q('COMMIT');
        return { ok: true, deleted, total_deleted: totalDeleted };
    } catch (err) {
        await q('ROLLBACK');
        throw err;
    }
}

module.exports = {
    previewTestData,
    exportBackupSnapshot,
    cleanupTestData
};
