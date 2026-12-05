// routes/dashboard.js — Live PostgreSQL Dashboard Summary (4 Executive Sections)
'use strict';

module.exports = function createDashboardRouter({ q, auth, scopeOf, bad }) {
    const express = require('express');
    const router = express.Router();

    router.get('/dashboard/summary', auth, async (req, res) => {
        try {
            const scope = scopeOf(req);
            const hasScope = !!scope && scope !== '__none__';
            const params = hasScope ? [scope] : [];
            const polScope = hasScope ? 'AND LOWER(policy_type) = LOWER($1)' : '';
            const payScope = hasScope ? 'AND LOWER(policy_type) = LOWER($1)' : '';
            const msgScope = hasScope ? 'AND LOWER(policy_type) = LOWER($1)' : '';
            const clmScope = hasScope ? 'AND LOWER(policy_type) = LOWER($1)' : '';

            const [
                polAgg,
                custAgg,
                payAgg,
                clmAgg,
                msgAgg,
                byTypeRes,
                monthlyRevRes,
                monthlyCustRes,
                pendingAppsRes,
                pendingClaimsRes,
                pendingPaysRes,
                topCustRes,
                recentActRes
            ] = await Promise.all([
                // 1. Policies aggregate
                q(`SELECT
                     COUNT(*) FILTER (WHERE status <> 'Cancelled')::int AS total_policies,
                     COUNT(*) FILTER (WHERE status = 'Active')::int     AS active_policies,
                     COUNT(*) FILTER (WHERE status = 'Pending')::int    AS pending_applications,
                     COUNT(*) FILTER (WHERE status = 'Rejected')::int   AS rejected_policies,
                     COUNT(*) FILTER (WHERE status = 'Cancelled')::int  AS cancelled_policies,
                     COALESCE(SUM(premium_amount)  FILTER (WHERE status = 'Active'), 0)::numeric(14,2) AS written_premium,
                     COALESCE(SUM(coverage_amount) FILTER (WHERE status = 'Active'), 0)::numeric(16,2) AS total_coverage
                   FROM policies WHERE 1=1 ${polScope}`, params),

                // 2. Customers aggregate
                hasScope
                    ? q(`SELECT
                           COUNT(DISTINCT c.id)::int AS total_customers,
                           COUNT(DISTINCT c.id) FILTER (WHERE c.status = 'Active')::int AS active_customers
                         FROM customers c
                         JOIN policies p ON p.customer_id = c.id
                         WHERE LOWER(p.policy_type) = LOWER($1)`, params)
                    : q(`SELECT
                           COUNT(*)::int AS total_customers,
                           COUNT(*) FILTER (WHERE status = 'Active')::int AS active_customers
                         FROM customers`),

                // 3. Payments aggregate (never count Pending, Cancelled, Archived, or Deleted in Verified Revenue)
                q(`SELECT
                     COALESCE(SUM(amount) FILTER (WHERE status = 'Completed' AND NOT COALESCE(is_archived, FALSE)), 0)::numeric(14,2) AS collected_revenue,
                     COALESCE(SUM(amount) FILTER (WHERE status = 'Pending'   AND NOT COALESCE(is_archived, FALSE)), 0)::numeric(14,2) AS pending_payments_amount,
                     COALESCE(SUM(amount) FILTER (WHERE status = 'Cancelled'), 0)::numeric(14,2) AS cancelled_payments_amount,
                     COALESCE(SUM(amount) FILTER (WHERE COALESCE(is_archived, FALSE)), 0)::numeric(14,2) AS archived_payments_amount,
                     COUNT(*) FILTER (WHERE status = 'Completed' AND NOT COALESCE(is_archived, FALSE))::int AS completed_payments_count,
                     COUNT(*) FILTER (WHERE status = 'Pending'   AND NOT COALESCE(is_archived, FALSE))::int AS pending_payments_count,
                     COUNT(*) FILTER (WHERE status = 'Failed'    AND NOT COALESCE(is_archived, FALSE))::int AS failed_payments_count,
                     COUNT(*) FILTER (WHERE status = 'Cancelled')::int AS cancelled_payments_count,
                     COUNT(*) FILTER (WHERE COALESCE(is_archived, FALSE))::int AS archived_payments_count
                   FROM payments WHERE NOT COALESCE(is_deleted, FALSE) ${payScope}`, params),

                // 4. Claims aggregate
                q(`SELECT
                     COUNT(*)::int AS total_claims,
                     COUNT(*) FILTER (WHERE status IN ('Submitted','Review'))::int AS pending_claims,
                     COUNT(*) FILTER (WHERE status = 'Paid')::int AS paid_claims_count,
                     COALESCE(SUM(approved_amount) FILTER (WHERE status = 'Paid'), 0)::numeric(14,2) AS claims_paid_amount
                   FROM claims WHERE 1=1 ${clmScope}`, params),

                // 5. Messages & Support aggregate
                q(`SELECT
                     COUNT(*) FILTER (WHERE NOT is_archived AND NOT is_read)::int AS unread_messages,
                     COUNT(*) FILTER (WHERE NOT is_archived)::int AS total_messages
                   FROM messages WHERE 1=1 ${msgScope}`, params),

                // 6. Performance by Insurance Type
                q(`SELECT
                     p.policy_type,
                     COUNT(*) FILTER (WHERE p.status <> 'Cancelled')::int AS total_policies,
                     COUNT(*) FILTER (WHERE p.status = 'Active')::int     AS active_policies,
                     COUNT(*) FILTER (WHERE p.status = 'Pending')::int    AS pending_policies,
                     COALESCE(SUM(p.premium_amount) FILTER (WHERE p.status = 'Active'), 0)::numeric(14,2) AS written_premium,
                     COALESCE((
                       SELECT SUM(pay.amount) FROM payments pay
                       WHERE LOWER(pay.policy_type) = LOWER(p.policy_type) AND pay.status = 'Completed'
                         AND NOT COALESCE(pay.is_archived, FALSE) AND NOT COALESCE(pay.is_deleted, FALSE)
                     ), 0)::numeric(14,2) AS collected_revenue
                   FROM policies p
                   WHERE 1=1 ${polScope}
                   GROUP BY p.policy_type
                   ORDER BY written_premium DESC, total_policies DESC`, params),

                // 7. Monthly revenue trend (last 12 months, only verified non-archived/non-deleted)
                q(`SELECT
                     TO_CHAR(DATE_TRUNC('month', COALESCE(paid_at, created_at)), 'YYYY-MM') AS ym,
                     TO_CHAR(DATE_TRUNC('month', COALESCE(paid_at, created_at)), 'Mon YY')  AS label,
                     COALESCE(SUM(amount) FILTER (WHERE status = 'Completed'), 0)::numeric(14,2) AS collected,
                     COUNT(*) FILTER (WHERE status = 'Completed')::int AS tx_count
                   FROM payments
                   WHERE COALESCE(paid_at, created_at) >= DATE_TRUNC('month', NOW()) - INTERVAL '11 months'
                     AND NOT COALESCE(is_archived, FALSE) AND NOT COALESCE(is_deleted, FALSE)
                   ${payScope}
                   GROUP BY 1, 2
                   ORDER BY 1 ASC`, params),

                // 8. Monthly customer growth (last 6 months)
                q(`SELECT
                     TO_CHAR(DATE_TRUNC('month', created_at), 'YYYY-MM') AS ym,
                     TO_CHAR(DATE_TRUNC('month', created_at), 'Mon YY')  AS label,
                     COUNT(*)::int AS new_customers
                   FROM customers
                   WHERE created_at >= DATE_TRUNC('month', NOW()) - INTERVAL '5 months'
                   GROUP BY 1, 2
                   ORDER BY 1 ASC`),

                // 9. Pending applications list
                q(`SELECT id, name, email, phone, policy_type, premium_amount, created_at
                   FROM policies
                   WHERE status = 'Pending' ${polScope}
                   ORDER BY created_at DESC LIMIT 6`, params),

                // 10. Pending claims list
                q(`SELECT id, claimant_name, policy_type, claim_amount, status, created_at
                   FROM claims
                   WHERE status IN ('Submitted', 'Review') ${clmScope}
                   ORDER BY created_at DESC LIMIT 5`, params),

                // 11. Pending payments list
                q(`SELECT id, sender_name, payment_method, policy_type, amount, transaction_ref, created_at
                   FROM payments
                   WHERE status = 'Pending' AND NOT COALESCE(is_archived, FALSE) AND NOT COALESCE(is_deleted, FALSE) ${payScope}
                   ORDER BY created_at DESC LIMIT 5`, params),

                // 12. Top customers by written premium + paid amount
                hasScope
                    ? q(`SELECT c.id, c.customer_number, c.full_name, c.status,
                                COUNT(DISTINCT p.id) FILTER (WHERE p.status = 'Active')::int AS active_policies,
                                COALESCE(SUM(p.premium_amount) FILTER (WHERE p.status = 'Active'), 0)::numeric(14,2) AS written_premium,
                                COALESCE((SELECT SUM(pay.amount) FROM payments pay WHERE pay.customer_id = c.id AND pay.status = 'Completed'), 0)::numeric(14,2) AS total_paid
                         FROM customers c
                         JOIN policies p ON p.customer_id = c.id
                         WHERE LOWER(p.policy_type) = LOWER($1)
                         GROUP BY c.id
                         ORDER BY written_premium DESC, total_paid DESC
                         LIMIT 5`, params)
                    : q(`SELECT c.id, c.customer_number, c.full_name, c.status,
                                COUNT(DISTINCT p.id) FILTER (WHERE p.status = 'Active')::int AS active_policies,
                                COALESCE(SUM(p.premium_amount) FILTER (WHERE p.status = 'Active'), 0)::numeric(14,2) AS written_premium,
                                COALESCE((SELECT SUM(pay.amount) FROM payments pay WHERE pay.customer_id = c.id AND pay.status = 'Completed'), 0)::numeric(14,2) AS total_paid
                         FROM customers c
                         LEFT JOIN policies p ON p.customer_id = c.id
                         GROUP BY c.id
                         ORDER BY written_premium DESC, total_paid DESC, c.id ASC
                         LIMIT 5`),

                // 13. Recent activity
                q(`SELECT id, user_name, policy_type, action, details, created_at
                   FROM activity_log
                   ${hasScope ? 'WHERE LOWER(policy_type) = LOWER($1)' : ''}
                   ORDER BY created_at DESC LIMIT 6`, params)
            ]);

            const pol = polAgg.rows[0];
            const cust = custAgg.rows[0];
            const pay = payAgg.rows[0];
            const clm = clmAgg.rows[0];
            const msg = msgAgg.rows[0];

            const writtenPremium = Number(pol.written_premium || 0);
            const collectedRevenue = Number(pay.collected_revenue || 0);
            const claimsPaidAmount = Number(clm.claims_paid_amount || 0);
            const totalForRetention = Number(pol.active_policies || 0) + Number(pol.cancelled_policies || 0);
            const retentionRate = totalForRetention > 0 ? Math.round((Number(pol.active_policies) / totalForRetention) * 1000) / 10 : 100;
            const lossRatio = writtenPremium > 0 ? Math.round((claimsPaidAmount / writtenPremium) * 1000) / 10 : 0;

            res.json({
                generated_at: new Date().toISOString(),
                scope: scope || 'ALL',
                executive: {
                    total_policies: Number(pol.total_policies || 0),
                    active_policies: Number(pol.active_policies || 0),
                    cancelled_policies: Number(pol.cancelled_policies || 0),
                    active_customers: Number(cust.active_customers || 0),
                    total_customers: Number(cust.total_customers || 0),
                    written_premium: writtenPremium,
                    total_coverage: Number(pol.total_coverage || 0),
                    total_revenue: collectedRevenue,
                    pending_applications: Number(pol.pending_applications || 0),
                    pending_claims: Number(clm.pending_claims || 0),
                    retention_rate: retentionRate,
                    loss_ratio: lossRatio
                },
                financial: {
                    collected_revenue: collectedRevenue,
                    completed_payments_count: Number(pay.completed_payments_count || 0),
                    pending_payments_amount: Number(pay.pending_payments_amount || 0),
                    pending_payments_count: Number(pay.pending_payments_count || 0),
                    failed_payments_count: Number(pay.failed_payments_count || 0),
                    cancelled_payments_amount: Number(pay.cancelled_payments_amount || 0),
                    cancelled_payments_count: Number(pay.cancelled_payments_count || 0),
                    archived_payments_amount: Number(pay.archived_payments_amount || 0),
                    archived_payments_count: Number(pay.archived_payments_count || 0),
                    claims_paid_amount: claimsPaidAmount,
                    paid_claims_count: Number(clm.paid_claims_count || 0),
                    net_position: Number((collectedRevenue - claimsPaidAmount).toFixed(2)),
                    monthly_revenue: monthlyRevRes.rows
                },
                pending: {
                    applications: pendingAppsRes.rows,
                    claims: pendingClaimsRes.rows,
                    payments: pendingPaysRes.rows,
                    unread_messages: Number(msg.unread_messages || 0),
                    total_messages: Number(msg.total_messages || 0)
                },
                performance: {
                    by_type: byTypeRes.rows,
                    customer_growth: monthlyCustRes.rows,
                    top_customers: topCustRes.rows,
                    recent_activity: recentActRes.rows
                }
            });
        } catch (e) {
            bad(res, e.message, 500);
        }
    });

    return router;
};
