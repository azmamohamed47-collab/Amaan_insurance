// migrations/phase1_backfill_customers.js
// Idempotent transactional backfill linking existing policies, payments, and messages to customers.
'use strict';

const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

function normPhone(v) {
    const raw = String(v ?? '').trim();
    if (!raw || raw.includes('*')) return '';
    let d = raw.replace(/\D/g, '');
    if (d.startsWith('252') && d.length >= 11) d = d.slice(3);
    if (d.startsWith('0') && d.length >= 10) d = d.slice(1);
    return (d.length >= 7 && d.length <= 15) ? d : '';
}

const cleanStr = (v, max = 160) => String(v ?? '').trim().slice(0, max);

async function run() {
    const pool = new Pool({
        connectionString: process.env.DATABASE_URL || undefined,
        host: process.env.PGHOST || 'localhost',
        port: Number(process.env.PGPORT || 5432),
        database: process.env.PGDATABASE || 'amaanah_insurance',
        user: process.env.PGUSER || 'postgres',
        password: process.env.PGPASSWORD || 'asmo'
    });

    const client = await pool.connect();
    try {
        // Ensure schema.sql (including RBAC tables) is applied safely
        const schemaSql = fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8');
        await client.query(schemaSql);

        await client.query('BEGIN');

        // Load existing customers into in-memory dedup maps
        const existing = await client.query('SELECT id, customer_number, full_name, email, primary_phone FROM customers ORDER BY id ASC');
        const byEmail = new Map();
        const byPhone = new Map();
        let maxNum = 0;

        for (const c of existing.rows) {
            const m = String(c.customer_number || '').match(/(\d+)/);
            if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
            if (c.email) byEmail.set(c.email.trim().toLowerCase(), c.id);
            const np = normPhone(c.primary_phone);
            if (np) byPhone.set(np, c.id);
        }

        async function getOrCreate(name, email, phone, createdAt) {
            const em = cleanStr(email, 160).toLowerCase();
            const ph = cleanStr(phone, 40);
            const np = normPhone(ph);

            if (em && byEmail.has(em)) return { id: byEmail.get(em), created: false };
            if (np && byPhone.has(np)) return { id: byPhone.get(np), created: false };

            maxNum += 1;
            const custNo = 'CUS-' + String(maxNum).padStart(5, '0');
            const safeName = cleanStr(name, 160) || em || ph || custNo;
            const ins = await client.query(
                `INSERT INTO customers (customer_number, full_name, email, primary_phone, whatsapp_number, status, category, created_at)
                 VALUES ($1, $2, $3, $4, $4, 'Active', 'Individual', COALESCE($5, CURRENT_TIMESTAMP))
                 RETURNING id`,
                [custNo, safeName, em || null, (ph && !ph.includes('*')) ? ph : null, createdAt || null]
            );
            const cid = ins.rows[0].id;
            if (em) byEmail.set(em, cid);
            if (np) byPhone.set(np, cid);
            return { id: cid, created: true };
        }

        let createdCustomers = 0;
        let linkedPolicies = 0;
        let linkedPayments = 0;
        let linkedMessages = 0;

        // 1. Policies -> Customers
        const pols = await client.query('SELECT id, name, email, phone, created_at FROM policies WHERE customer_id IS NULL ORDER BY id ASC');
        for (const p of pols.rows) {
            const res = await getOrCreate(p.name, p.email, p.phone, p.created_at);
            if (res.created) createdCustomers++;
            await client.query('UPDATE policies SET customer_id = $1 WHERE id = $2', [res.id, p.id]);
            linkedPolicies++;
        }

        // 2. Payments -> Customers (prefer policy's customer_id if policy_id exists)
        const pays = await client.query(
            `SELECT pay.id, pay.sender_name, pay.email, pay.phone_or_card, pay.created_at, pol.customer_id AS pol_customer_id
             FROM payments pay
             LEFT JOIN policies pol ON pol.id = pay.policy_id
             WHERE pay.customer_id IS NULL
             ORDER BY pay.id ASC`
        );
        for (const py of pays.rows) {
            let cid = py.pol_customer_id;
            if (!cid) {
                const res = await getOrCreate(py.sender_name, py.email, py.phone_or_card, py.created_at);
                if (res.created) createdCustomers++;
                cid = res.id;
            }
            await client.query('UPDATE payments SET customer_id = $1 WHERE id = $2', [cid, py.id]);
            linkedPayments++;
        }

        // 3. Messages -> Customers
        const msgs = await client.query('SELECT id, name, email, phone, created_at FROM messages WHERE customer_id IS NULL ORDER BY id ASC');
        for (const m of msgs.rows) {
            const res = await getOrCreate(m.name, m.email, m.phone, m.created_at);
            if (res.created) createdCustomers++;
            await client.query('UPDATE messages SET customer_id = $1 WHERE id = $2', [res.id, m.id]);
            linkedMessages++;
        }

        await client.query('COMMIT');
        console.log(JSON.stringify({
            ok: true,
            created_customers: createdCustomers,
            linked_policies: linkedPolicies,
            linked_payments: linkedPayments,
            linked_messages: linkedMessages
        }, null, 2));
    } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('Migration failed (rolled back):', e.message);
        process.exitCode = 1;
    } finally {
        client.release();
        await pool.end();
    }
}

run();
