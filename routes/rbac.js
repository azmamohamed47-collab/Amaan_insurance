// routes/rbac.js — Enterprise Role-Based Access Control (RBAC)
'use strict';

const DEFAULT_PERMISSIONS = [
    ['dashboard.view',   'dashboard', 'Aragtida Guudmarka & Falanqaynta'],
    ['customers.view',   'customers', 'Aragtida liiska iyo profiles-ka macaamiisha'],
    ['customers.manage', 'customers', 'Diiwaangelinta, wax-ka-beddelka iyo dukumentiyada macaamiisha'],
    ['policies.view',    'policies',  'Aragtida codsiyada iyo polisiyada caymiska'],
    ['policies.manage',  'policies',  'Ansixinta, diidmada, wax-ka-beddelka iyo joojinta polisiyada'],
    ['claims.view',      'claims',    'Aragtida codsiyada magdhowga'],
    ['claims.manage',    'claims',    'Qiimaynta, ansixinta iyo bixinta magdhowga'],
    ['payments.view',    'payments',  'Aragtida lacag-bixinta iyo rasiidhada'],
    ['payments.manage',  'payments',  'Xaqiijinta iyo maamulka lacag-bixinta'],
    ['support.view',     'support',   'Aragtida fariimaha iyo Customer Support'],
    ['support.manage',   'support',   'Ka jawaabista, archive-gareynta iyo xalinta cabashooyinka'],
    ['activity.view',    'activity',  'Aragtida diiwaanka hawlaha (Activity Log)'],
    ['users.manage',     'security',  'Maamulka shaqaalaha, roles-ka iyo permissions-ka'],
    ['settings.manage',  'security',  'Maamulka dejinta guud iyo CMS-ka website-ka']
];

const DEFAULT_ROLES = [
    {
        code: 'super_admin',
        name: 'Maamule Guud (Super Admin)',
        description: 'Awood buuxda oo dhammaan qaybaha system-ka ah',
        perms: DEFAULT_PERMISSIONS.map(p => p[0])
    },
    {
        code: 'branch_manager',
        name: 'Maareeye Laan (Branch Manager)',
        description: 'Maamulka macaamiisha, polisiyada, magdhowga iyo support-ka laanta',
        perms: ['dashboard.view', 'customers.view', 'customers.manage', 'policies.view', 'policies.manage', 'claims.view', 'claims.manage', 'payments.view', 'support.view', 'support.manage', 'activity.view']
    },
    {
        code: 'underwriter',
        name: 'Qiimeeye Khatar (Underwriter)',
        description: 'Dib-u-eegista iyo ansixinta codsiyada caymiska',
        perms: ['dashboard.view', 'customers.view', 'policies.view', 'policies.manage', 'activity.view']
    },
    {
        code: 'claims_officer',
        name: 'Sarkaal Magdhow (Claims Officer)',
        description: 'Maamulka iyo qiimaynta codsiyada magdhowga',
        perms: ['dashboard.view', 'customers.view', 'policies.view', 'claims.view', 'claims.manage', 'activity.view']
    },
    {
        code: 'finance_officer',
        name: 'Sarkaal Maaliyadeed (Finance Officer)',
        description: 'Maamulka lacag-bixinta, xaqiijinta iyo rasiidhada',
        perms: ['dashboard.view', 'customers.view', 'policies.view', 'payments.view', 'payments.manage', 'activity.view']
    },
    {
        code: 'support_agent',
        name: 'Adeegga Macaamiisha (Support Agent)',
        description: 'Maamulka fariimaha, cabashooyinka iyo taageerada macaamiisha',
        perms: ['dashboard.view', 'customers.view', 'support.view', 'support.manage']
    },
    {
        code: 'staff',
        name: 'Masuul Qayb Caymis (Scoped Staff)',
        description: 'Masuul u xiran hal nooc oo caymis ah (ilaaliya awoodihii hore)',
        perms: ['dashboard.view', 'customers.view', 'customers.manage', 'policies.view', 'policies.manage', 'claims.view', 'claims.manage', 'payments.view', 'payments.manage', 'support.view', 'support.manage', 'activity.view']
    }
];

async function seedRbac(q) {
    for (const [code, module, description] of DEFAULT_PERMISSIONS) {
        await q(
            `INSERT INTO permissions (code, module, description) VALUES ($1,$2,$3)
             ON CONFLICT (code) DO UPDATE SET module = EXCLUDED.module, description = EXCLUDED.description`,
            [code, module, description]
        );
    }
    const permRows = await q('SELECT id, code FROM permissions');
    const permMap = new Map(permRows.rows.map(r => [r.code, r.id]));

    const roleMap = new Map();
    for (const r of DEFAULT_ROLES) {
        const res = await q(
            `INSERT INTO roles (code, name, description, is_system) VALUES ($1,$2,$3,TRUE)
             ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description
             RETURNING id, code`,
            [r.code, r.name, r.description]
        );
        const roleId = res.rows[0].id;
        roleMap.set(r.code, roleId);
        // Only seed default permissions if role has none yet (preserves admin customizations)
        const existing = await q('SELECT COUNT(*)::int AS cnt FROM role_permissions WHERE role_id = $1', [roleId]);
        if (existing.rows[0].cnt === 0) {
            for (const pCode of r.perms) {
                const pid = permMap.get(pCode);
                if (pid) {
                    await q('INSERT INTO role_permissions (role_id, permission_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [roleId, pid]);
                }
            }
        }
    }

    // Safely link existing users who don't have role_id yet (never changes users.role or passwords)
    const superId = roleMap.get('super_admin');
    const staffId = roleMap.get('staff');
    if (superId) await q("UPDATE users SET role_id = $1 WHERE role_id IS NULL AND role = 'super_admin'", [superId]);
    if (staffId) await q("UPDATE users SET role_id = $1 WHERE role_id IS NULL AND role <> 'super_admin'", [staffId]);
}

async function getUserRbac(q, user) {
    if (!user) return { rbac_role: null, rbac_role_name: null, permissions: [] };
    if (user.role === 'super_admin') {
        return {
            rbac_role: 'super_admin',
            rbac_role_name: 'Maamule Guud (Super Admin)',
            permissions: DEFAULT_PERMISSIONS.map(p => p[0])
        };
    }
    try {
        const r = await q(
            `SELECT r.code, r.name, ARRAY_REMOVE(ARRAY_AGG(p.code), NULL) AS perms
             FROM users u
             LEFT JOIN roles r ON r.id = COALESCE(u.role_id, (SELECT id FROM roles WHERE code = 'staff' LIMIT 1))
             LEFT JOIN role_permissions rp ON rp.role_id = r.id
             LEFT JOIN permissions p ON p.id = rp.permission_id
             WHERE u.id = $1
             GROUP BY r.code, r.name`,
            [user.id]
        );
        const row = r.rows[0];
        if (!row || !row.code) {
            return { rbac_role: 'staff', rbac_role_name: 'Masuul Qayb Caymis', permissions: DEFAULT_ROLES.find(x => x.code === 'staff').perms };
        }
        return { rbac_role: row.code, rbac_role_name: row.name, permissions: row.perms || [] };
    } catch {
        return { rbac_role: 'staff', rbac_role_name: 'Masuul Qayb Caymis', permissions: DEFAULT_ROLES.find(x => x.code === 'staff').perms };
    }
}

function createRbacRouter({ q, auth, superOnly, bad, idParam, log }) {
    const express = require('express');
    const router = express.Router();

    router.get('/rbac/roles', auth, async (req, res) => {
        try {
            const r = await q(
                `SELECT r.id, r.code, r.name, r.description, r.is_system,
                        COALESCE(ARRAY_REMOVE(ARRAY_AGG(p.code ORDER BY p.code), NULL), '{}') AS permissions,
                        (SELECT COUNT(*)::int FROM users u WHERE u.role_id = r.id) AS user_count
                 FROM roles r
                 LEFT JOIN role_permissions rp ON rp.role_id = r.id
                 LEFT JOIN permissions p ON p.id = rp.permission_id
                 GROUP BY r.id
                 ORDER BY r.id ASC`
            );
            res.json(r.rows);
        } catch (e) { bad(res, e.message, 500); }
    });

    router.get('/rbac/permissions', auth, async (req, res) => {
        try {
            const r = await q('SELECT id, code, module, description FROM permissions ORDER BY module, code');
            res.json(r.rows);
        } catch (e) { bad(res, e.message, 500); }
    });

    router.put('/rbac/roles/:id/permissions', auth, superOnly, async (req, res) => {
        const id = idParam(req);
        if (id === null) return bad(res, 'Role ID waa khalad.');
        const codes = Array.isArray(req.body?.permissions) ? req.body.permissions : null;
        if (!codes) return bad(res, 'Liiska permissions-ka ayaa loo baahan yahay.');
        try {
            const roleRes = await q('SELECT * FROM roles WHERE id = $1', [id]);
            const role = roleRes.rows[0];
            if (!role) return bad(res, 'Role lama helin.', 404);
            if (role.code === 'super_admin') return bad(res, 'Awoodaha Super Admin lama yarayn karo.');

            await q('DELETE FROM role_permissions WHERE role_id = $1', [id]);
            if (codes.length) {
                const permRes = await q('SELECT id FROM permissions WHERE code = ANY($1::text[])', [codes]);
                for (const p of permRes.rows) {
                    await q('INSERT INTO role_permissions (role_id, permission_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [id, p.id]);
                }
            }
            await log(req, 'rbac_role_update', `Permissions la cusboonaysiiyay: ${role.code} (${codes.length})`, null);
            res.json({ ok: true, role_id: id, permissions: codes });
        } catch (e) { bad(res, e.message, 500); }
    });

    router.put('/rbac/users/:id/role', auth, superOnly, async (req, res) => {
        const id = idParam(req);
        const roleId = parseInt(req.body?.role_id, 10);
        if (id === null || !Number.isInteger(roleId)) return bad(res, 'User ID ama Role ID waa khalad.');
        try {
            const uRes = await q('SELECT id, full_name, role FROM users WHERE id = $1', [id]);
            const u = uRes.rows[0];
            if (!u) return bad(res, 'Isticmaalaha lama helin.', 404);
            const rRes = await q('SELECT id, code, name FROM roles WHERE id = $1', [roleId]);
            const role = rRes.rows[0];
            if (!role) return bad(res, 'Role lama helin.', 404);
            if (u.role === 'super_admin' && role.code !== 'super_admin') {
                return bad(res, 'Koontada Super Admin lagama beddeli karo doorkeeda.');
            }
            await q('UPDATE users SET role_id = $1 WHERE id = $2', [role.id, id]);
            await log(req, 'rbac_user_role', `${u.full_name} -> ${role.code}`, null);
            res.json({ ok: true, user_id: id, role_id: role.id, rbac_role: role.code, rbac_role_name: role.name });
        } catch (e) { bad(res, e.message, 500); }
    });

    return router;
}

module.exports = { seedRbac, getUserRbac, createRbacRouter };
