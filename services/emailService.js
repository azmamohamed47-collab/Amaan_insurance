const nodemailer = require('nodemailer');

function getConfig() {
    const host = (process.env.SMTP_HOST || '').trim();
    const port = Number(process.env.SMTP_PORT || 587);
    const secure = String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || port === 465;
    const user = (process.env.SMTP_USER || '').trim();
    const pass = process.env.SMTP_PASS || '';
    const fromName = (process.env.SMTP_FROM_NAME || 'Amaan Insurance Support').trim();
    const fromEmail = (process.env.SMTP_FROM_EMAIL || user || '').trim();
    const notifyEmail = (process.env.SUPPORT_NOTIFY_EMAIL || '').trim();
    const webhookSecret = (process.env.EMAIL_WEBHOOK_SECRET || '').trim();
    const rejectUnauthorized = String(process.env.SMTP_TLS_REJECT_UNAUTHORIZED || 'true').toLowerCase() !== 'false';
    return { host, port, secure, user, pass, fromName, fromEmail, notifyEmail, webhookSecret, rejectUnauthorized };
}

function escHtml(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function isSmtpConfigured() {
    const c = getConfig();
    return Boolean(c.host && c.fromEmail && (c.user ? Boolean(c.pass) : true));
}

function createTransporter() {
    const c = getConfig();
    if (!c.host) throw new Error('SMTP_HOST lama dejin (.env).');
    if (!c.fromEmail) throw new Error('SMTP_FROM_EMAIL ama SMTP_USER lama dejin (.env).');
    const opts = {
        host: c.host,
        port: c.port,
        secure: c.secure,
        tls: { rejectUnauthorized: c.rejectUnauthorized }
    };
    if (c.user) {
        opts.auth = { user: c.user, pass: c.pass };
    }
    return { transporter: nodemailer.createTransport(opts), config: c };
}

function buildCorporateHtml({ title, bodyText, customerName, footerNote }) {
    const paragraphs = String(bodyText || '')
        .split(/\r?\n/)
        .map(line => line.trim() ? `<p style="margin:0 0 12px 0;line-height:1.6;color:#e5e7eb;font-size:14px;">${escHtml(line)}</p>` : '<br>')
        .join('');

    return `<!DOCTYPE html>
<html lang="so">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:24px;background:#0a0a0a;font-family:'Segoe UI',Arial,sans-serif;color:#ffffff;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;margin:0 auto;background:#171717;border:1px solid #262626;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="padding:20px 24px;background:linear-gradient(135deg,#007FFF 0%,#0047AB 100%);">
        <div style="font-size:18px;font-weight:800;letter-spacing:0.5px;color:#ffffff;">AMAAN INSURANCE</div>
        <div style="font-size:12px;color:#dbeafe;margin-top:4px;">${escHtml(title || 'Customer Support Center')}</div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;">
        ${customerName ? `<p style="margin:0 0 14px 0;font-size:14px;font-weight:700;color:#38BDF8;">Salaan ${escHtml(customerName)},</p>` : ''}
        ${paragraphs}
      </td>
    </tr>
    <tr>
      <td style="padding:16px 24px;border-top:1px solid #262626;background:#111111;font-size:11px;color:#9ca3af;">
        ${escHtml(footerNote || 'Amaan Insurance Customer Support • Fadlan ha ka jawaabin haddii aadan codsanin, ama si toos ah ugu soo jawaab email-kan.')}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function verifySmtpConnection() {
    const { transporter, config } = createTransporter();
    await transporter.verify();
    return { ok: true, host: config.host, port: config.port, fromEmail: config.fromEmail };
}

async function sendSupportEmail({ to, subject, text, title, customerName, footerNote, replyTo, inReplyTo, references }) {
    const cfg = getConfig();
    if (!isSmtpConfigured()) {
        return {
            ok: false,
            status: 'Failed',
            fromEmail: cfg.fromEmail || null,
            messageId: null,
            error: 'SMTP credentials lama dejin (.env: SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM_EMAIL).'
        };
    }

    try {
        const { transporter, config } = createTransporter();
        const headers = {};
        if (inReplyTo) headers['In-Reply-To'] = inReplyTo;
        if (references) headers['References'] = references;

        const info = await transporter.sendMail({
            from: `"${config.fromName.replace(/"/g, '')}" <${config.fromEmail}>`,
            to,
            replyTo: replyTo || config.fromEmail,
            subject: subject || 'Amaan Insurance Support',
            text: String(text || ''),
            html: buildCorporateHtml({ title, bodyText: text, customerName, footerNote }),
            headers
        });

        return {
            ok: true,
            status: 'Sent',
            fromEmail: config.fromEmail,
            messageId: info.messageId || null,
            error: null
        };
    } catch (err) {
        return {
            ok: false,
            status: 'Failed',
            fromEmail: cfg.fromEmail || null,
            messageId: null,
            error: String(err.message || err).slice(0, 400)
        };
    }
}

function getEmailIntegrationStatus() {
    const c = getConfig();
    const missing = [];
    if (!c.host) missing.push('SMTP_HOST');
    if (!c.fromEmail) missing.push('SMTP_FROM_EMAIL');
    if (c.host && c.user && !c.pass) missing.push('SMTP_PASS');
    if (!c.user && !c.fromEmail) missing.push('SMTP_USER');
    if (!c.webhookSecret) missing.push('EMAIL_WEBHOOK_SECRET (ikhtiyaari — inbound webhook)');
    return {
        configured: isSmtpConfigured(),
        hostSet: Boolean(c.host),
        userSet: Boolean(c.user),
        passSet: Boolean(c.pass),
        fromEmail: c.fromEmail || null,
        fromName: c.fromName,
        port: c.port,
        secure: c.secure,
        notifyEmailSet: Boolean(c.notifyEmail),
        webhookSecretSet: Boolean(c.webhookSecret),
        inboundWebhookPath: '/api/webhooks/email',
        statusWebhookPath: '/api/webhooks/email/status',
        missingVars: missing
    };
}

module.exports = {
    getConfig,
    isSmtpConfigured,
    verifySmtpConnection,
    sendSupportEmail,
    getEmailIntegrationStatus,
    buildCorporateHtml
};
