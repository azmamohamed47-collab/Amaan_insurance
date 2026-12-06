/* Amaan Insurance — portal.js
   Dashboard-ka loo isticmaalo admin.html iyo dashboard-*.html
   window.PORTAL = { scope: null | 'Caafimaad' | ..., login: 'login-x.html' } */
(function () {
    'use strict';

    // ====================================================================
    // Config & state
    // ====================================================================
    const isLocalDevAltPort = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') && window.location.port && window.location.port !== '5000';
    const API = window.API_BASE || ((window.location.protocol.startsWith('http') && !isLocalDevAltPort) ? '/api' : 'http://localhost:5000/api');
    const CFG = window.PORTAL || { scope: null, login: 'admin-login.html' };
    const SCOPE = CFG.scope || null;
    const TYPES = ['Caafimaad', 'Business', 'Gawaarida', 'Bajaajta', 'Gaas'];
    const TYPE_META = {
        Caafimaad: { emoji: '🏥', list: 'Xubnaha Caymiska' },
        Business: { emoji: '🏢', list: 'Ganacsiyada Caymisan' },
        Gawaarida: { emoji: '🚗', list: 'Gawaarida Caymisan' },
        Bajaajta: { emoji: '🛺', list: 'Bajaajta Caymisan' },
        Gaas: { emoji: '🔥', list: 'Goobaha Gaaska' }
    };
    const STATUS_LABEL = {
        Pending: 'Sugaya', Processing: 'Socota', Active: 'Shaqeynaya', Rejected: 'La diiday',
        Completed: 'La dhammeeyay', Failed: 'Fashilmay', Cancelled: 'La joojiyay', Expired: 'Dhacday',
        Submitted: 'La gudbiyay', Review: 'La baarayo', Approved: 'La ogolaaday', Paid: 'La bixiyay'
    };
    const STATUS_CLS = {
        Pending: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
        Processing: 'bg-blue-500/10 text-blue-400 border-blue-500/30',
        Active: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
        Rejected: 'bg-red-500/10 text-red-400 border-red-500/30',
        Completed: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
        Failed: 'bg-red-500/10 text-red-400 border-red-500/30',
        Cancelled: 'bg-neutral-500/10 text-neutral-400 border-neutral-500/30',
        Expired: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
        Submitted: 'bg-sky-500/10 text-sky-400 border-sky-500/30',
        Review: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
        Approved: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
        Paid: 'bg-blue-500/10 text-blue-400 border-blue-500/30'
    };
    const SITE_LABELS = {
        hero_badge: 'Hero: Calaamadda', hero_title: 'Hero: Cinwaanka', hero_highlight: 'Hero: Qeybta Midabaysan',
        hero_description: 'Hero: Sharaxaad', contact_phone: 'Telefoonka', contact_email: 'Email-ka', contact_address: 'Cinwaanka Xafiiska',
        whatsapp_number: 'Lambarka WhatsApp-ka (Website)',
        evc_merchant: 'EVC Plus Merchant', sahal_merchant: 'Sahal Merchant', zaad_merchant: 'Zaad Merchant',
        edahab_merchant: 'eDahab Merchant', premier_merchant: 'Premier Wallet Merchant',
        plan1_price: 'Qiimaha Qorshaha 1', plan2_price: 'Qiimaha Qorshaha 2', plan3_price: 'Qiimaha Qorshaha 3',
        stat_customers: 'Tirada Macaamiisha', stat_satisfaction: 'Qanacsanaanta'
    };

    const S = {
        user: null, view: 'overview', waAuto: false, unread: 0, supportUnread: 0,
        fields: { common: [], notes: null, types: {} },
        policies: [], payments: [], messages: [], claims: [], activity: [], users: [], settings: {},
        supportStats: null, supportConvs: [], emailLogs: [], waLogs: [], quickReplies: [],
        integrations: { email: {}, whatsapp: {} },
        supportUi: { tab: 'conversations', q: '', channel: '', status: '', priority: '', read: '', date_from: '', date_to: '' },
        ui: {}
    };

    // ====================================================================
    // Helpers
    // ====================================================================
    const $ = id => document.getElementById(id);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const trunc = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
    const fmtNum = v => Number(v || 0).toLocaleString('en-US');
    const money = v => '$' + Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    const fmtDate = d => d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
    const fmtDay = d => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
    const isEmail = s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || '').trim());
    const isSuper = () => S.user && S.user.role === 'super_admin';
    const slug = t => String(t || '').toLowerCase();
    const homeFor = t => (t ? `dashboard-${slug(t)}.html` : 'admin.html');

    const ic = (d, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const ICON = {
        home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
        users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2.2.6 3.5 2.6 3.5 6"/>',
        file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
        mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
        support: '<path d="M4 13v-1a8 8 0 0 1 16 0v1"/><path d="M4 14a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2h2v-6H4zM20 14h-2v6h2a2 2 0 0 0 2-2v-2a2 2 0 0 0-2-2z"/><path d="M12 20v1a2 2 0 0 0 2 2h3"/>',
        wallet: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M16 15h2"/>',
        shield: '<path d="M12 3l8 3v6c0 4.5-3.2 8.2-8 9-4.8-.8-8-4.5-8-9V6l8-3z"/><path d="M9 12l2 2 4-4"/>',
        clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
        key: '<path d="M21 2l-2 2m-7.6 7.6a5 5 0 1 1-7 7 5 5 0 0 1 7-7zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>',
        globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
        menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
        refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
        logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
        user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
        plus: '<path d="M12 5v14M5 12h14"/>',
        chat: '<path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20.5l1.6-5A8.5 8.5 0 1 1 21 11.5z"/>',
        search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
        x: '<path d="M6 6l12 12M18 6L6 18"/>',
        send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"/>',
        check: '<path d="M20 6L9 17l-5-5"/>',
        forward: '<path d="M15 14l5-5-5-5"/><path d="M4 20v-7a4 4 0 0 1 4-4h12"/>',
        trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>'
    };

    // ---- WhatsApp & Email Reply Helpers ----
    const WA_CC = '252';
    function waNumber(raw) {
        let d = String(raw || '').trim().replace(/[^\d+]/g, '');
        if (d.startsWith('+')) d = d.slice(1);
        else if (d.startsWith('00')) d = d.slice(2);
        if (d.startsWith(WA_CC)) {
            // already has country code
        } else if (d.startsWith('0')) {
            d = WA_CC + d.slice(1);
        } else if (d.length > 0 && d.length <= 9) {
            d = WA_CC + d;
        }
        d = d.replace(/\D/g, '');
        return d.length >= 8 && d.length <= 15 ? d : null;
    }
    const waUrl = (raw, text) => {
        const n = waNumber(raw);
        return n ? `https://wa.me/${n}${text ? '?text=' + encodeURIComponent(text) : ''}` : null;
    };
    const waIcon = (phone, text) => {
        const u = waUrl(phone, text);
        return u ? `<a href="${u}" target="_blank" rel="noopener" title="Fur WhatsApp (wa.me)" class="inline-flex w-7 h-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 transition">${ic(ICON.chat, 14)}</a>` : '';
    };

    const mailtoUrl = (email, subject, body) => {
        if (!email) return null;
        const p = [];
        if (subject) p.push('subject=' + encodeURIComponent(subject));
        if (body) p.push('body=' + encodeURIComponent(body));
        return `mailto:${encodeURIComponent(email)}${p.length ? '?' + p.join('&') : ''}`;
    };
    const gmailUrl = (email, subject, body) => {
        if (!email) return null;
        let u = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}`;
        if (subject) u += `&su=${encodeURIComponent(subject)}`;
        if (body) u += `&body=${encodeURIComponent(body)}`;
        return u;
    };
    const mailIcon = (email, subject, body) => {
        const u = mailtoUrl(email, subject, body);
        return u ? `<a href="${u}" title="Fur Email App (mailto)" class="inline-flex w-7 h-7 items-center justify-center rounded-lg bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 transition">${ic(ICON.mail, 14)}</a>` : '';
    };

    // ---- UI building blocks ----
    const badge = s => `<span class="inline-block px-2.5 py-1 rounded-full text-[11px] font-bold border ${STATUS_CLS[s] || 'bg-neutral-800 text-neutral-300 border-neutral-700'}">${esc(STATUS_LABEL[s] || s || '—')}</span>`;
    const typeBadge = t => `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-500/10 text-blue-300 border border-blue-500/20">${(TYPE_META[t] || {}).emoji || '📄'} ${esc(t || 'Guud')}</span>`;
    const INPUT = 'w-full px-4 py-2.5 rounded-xl bg-neutral-950 border border-neutral-800 text-sm text-white focus:border-blue-500 focus:outline-none transition';
    const BTN = 'px-4 py-2.5 rounded-xl azure-gradient text-white font-bold text-xs hover:opacity-90 transition shadow-lg shadow-blue-500/20 inline-flex items-center justify-center gap-2 disabled:opacity-60';
    const BTN_GHOST = 'px-3 py-2 rounded-xl border border-neutral-800 hover:border-blue-500/40 text-neutral-300 hover:text-blue-300 font-semibold text-xs transition inline-flex items-center justify-center gap-2';
    const CARD = 'bg-neutral-900 border border-neutral-800 rounded-2xl';

    let toastTimer;
    function toast(msg, ok = true) {
        const t = $('toast');
        t.textContent = msg;
        t.className = 'fixed bottom-6 right-6 z-[80] max-w-sm px-5 py-3 rounded-xl text-xs font-semibold border shadow-2xl ' +
            (ok ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' : 'bg-red-500/15 text-red-300 border-red-500/40');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => t.classList.add('hidden'), 4000);
    }

    // ---- API ----
    function clearSession() {
        ['amaan_token', 'amaan_user', 'amaan_home', 'amaanah_token', 'amaanah_user', 'amaanah_home'].forEach(k => localStorage.removeItem(k));
    }
    async function api(path, opts = {}) {
        const token = localStorage.getItem('amaan_token') || localStorage.getItem('amaanah_token');
        let res;
        try {
            res = await fetch(API + path, {
                method: opts.method || 'GET',
                headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}),
                body: opts.body ? JSON.stringify(opts.body) : undefined
            });
        } catch (e) {
            throw new Error('Server-ku ma shaqaynayo (' + API.replace('/api', '') + ').');
        }
        if (res.status === 401) {
            clearSession();
            window.location.replace(CFG.login);
            throw new Error('Fadlan dib u gal.');
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Khalad ayaa dhacay.');
        return data;
    }

    // ---- Scope filtering (Maamule Guud oo ku jira dashboard-ka nooc gaar ah) ----
    function mine(arr, isMsg) {
        if (!SCOPE) return arr;
        const s = SCOPE.toLowerCase();
        return arr.filter(r => {
            const t = String(r.policy_type || '').toLowerCase();
            return t === s || (isMsg && (!t || t === 'guud'));
        });
    }

    // ====================================================================
    // Modal + generic form
    // ====================================================================
    const modals = [];
    function openModal(inner, wide) {
        const el = document.createElement('div');
        el.className = 'fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-4 sm:p-8';
        el.innerHTML = `<div class="fade-in w-full ${wide ? 'max-w-4xl' : 'max-w-xl'} ${CARD} shadow-2xl my-auto" role="dialog" aria-modal="true">${inner}</div>`;
        document.body.appendChild(el);
        const api_ = { el, close() { el.remove(); const i = modals.indexOf(api_); if (i > -1) modals.splice(i, 1); } };
        el.addEventListener('mousedown', e => { if (e.target === el) api_.close(); });
        modals.push(api_);
        return api_;
    }
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && modals.length) modals[modals.length - 1].close(); });

    const modalHead = (title, sub) => `
        <div class="flex items-start justify-between gap-4 p-6 border-b border-neutral-800">
            <div class="min-w-0"><h3 class="text-lg font-extrabold">${title}</h3>${sub ? `<p class="text-xs text-neutral-400 mt-1">${sub}</p>` : ''}</div>
            <button type="button" data-act="closemodal" aria-label="Xidh" class="w-9 h-9 shrink-0 rounded-xl border border-neutral-800 hover:border-red-500/50 text-neutral-400 hover:text-red-400 flex items-center justify-center">${ic(ICON.x, 16)}</button>
        </div>`;

    // field: {name,label,type,options:[[v,l]],value,required,placeholder,half,showWhen:{name,value},rows,hint}
    function fieldHtml(f) {
        const id = 'f_' + f.name + '_' + Math.random().toString(36).slice(2, 6);
        if (f.type === 'hidden') return `<input type="hidden" name="${esc(f.name)}" value="${esc(f.value)}">`;
        let control;
        const common = `id="${id}" name="${esc(f.name)}" ${f.required ? 'required' : ''} ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ''}`;
        if (f.type === 'select') {
            control = `<select ${common} class="${INPUT}">${(f.options || []).map(o => {
                const [v, l] = Array.isArray(o) ? o : [o, o];
                return `<option value="${esc(v)}" ${String(f.value ?? '') === String(v) ? 'selected' : ''}>${esc(l)}</option>`;
            }).join('')}</select>`;
        } else if (f.type === 'textarea') {
            control = `<textarea ${common} rows="${f.rows || 3}" class="${INPUT}">${esc(f.value)}</textarea>`;
        } else {
            control = `<input ${common} type="${f.type || 'text'}" ${f.min !== undefined ? `min="${f.min}"` : ''} ${f.step ? `step="${f.step}"` : ''} value="${esc(f.value)}" class="${INPUT}" autocomplete="off">`;
        }
        const span = f.half ? '' : 'sm:col-span-2';
        const show = f.showWhen ? `data-sw-name="${esc(f.showWhen.name)}" data-sw-value="${esc(f.showWhen.value)}"` : '';
        return `<div data-wrap class="${span}" ${show}>
            <label for="${id}" class="block text-xs font-semibold text-neutral-300 mb-1.5">${esc(f.label)}</label>
            ${control}${f.hint ? `<p class="text-[11px] text-neutral-500 mt-1">${esc(f.hint)}</p>` : ''}
        </div>`;
    }

    function bindConditional(form) {
        const sync = () => form.querySelectorAll('[data-sw-name]').forEach(w => {
            const src = form.querySelector(`[name="${w.dataset.swName}"]`);
            w.classList.toggle('hidden', !src || src.value !== w.dataset.swValue);
        });
        form.addEventListener('change', sync);
        sync();
    }
    function collect(form) {
        const out = {};
        form.querySelectorAll('[name]').forEach(el => {
            const w = el.closest('[data-wrap]');
            if (w && w.classList.contains('hidden')) return;
            out[el.name] = el.value;
        });
        return out;
    }
    // Hubi in input-yada qarsoon aysan "required" ahayn (browser-ku wuu joojin lahaa foomka)
    function relaxHidden(form) {
        form.querySelectorAll('[data-wrap].hidden [required]').forEach(el => el.removeAttribute('required'));
    }

    function openForm(cfg) {
        const m = openModal(`
            ${modalHead(cfg.title, cfg.subtitle)}
            <form class="p-6 space-y-5" novalidate>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">${cfg.fields.map(fieldHtml).join('')}</div>
                <div data-err class="hidden p-3 rounded-xl text-xs font-semibold bg-red-500/15 text-red-300 border border-red-500/40"></div>
                <div class="flex justify-end gap-3">
                    <button type="button" data-act="closemodal" class="${BTN_GHOST}">Jooji</button>
                    <button type="submit" class="${BTN}">${cfg.submit || 'Keydi'}</button>
                </div>
            </form>`, cfg.wide);
        const form = m.el.querySelector('form');
        bindConditional(form);
        const first = form.querySelector('input:not([type=hidden]),select,textarea'); if (first) first.focus();
        form.addEventListener('submit', async e => {
            e.preventDefault();
            relaxHidden(form);
            // Hubi required gacanta (novalidate waa la isticmaalay si hidden fields u ogolaado)
            for (const el of form.querySelectorAll('[required]')) {
                if (el.closest('[data-wrap]').classList.contains('hidden')) continue;
                if (!String(el.value).trim()) { el.focus(); el.classList.add('border-red-500'); return; }
                el.classList.remove('border-red-500');
            }
            const btn = form.querySelector('button[type=submit]'), err = form.querySelector('[data-err]');
            err.classList.add('hidden'); btn.disabled = true;
            try { await cfg.onSubmit(collect(form), m); m.close(); }
            catch (ex) { err.textContent = ex.message; err.classList.remove('hidden'); btn.disabled = false; }
        });
        return m;
    }

    // ====================================================================
    // Generic list view (search + filters + pagination + table)
    // ====================================================================
    function listView(cfg) {
        const ui = S.ui[cfg.id] = S.ui[cfg.id] || { q: '', status: '', type: '', page: 1 };
        const perPage = cfg.perPage || 15;
        const showType = !SCOPE && cfg.typeFilter !== false;
        $('view').innerHTML = `
            <div class="fade-in space-y-5">
                ${cfg.intro ? `<p class="text-sm text-neutral-400">${cfg.intro}</p>` : ''}
                <div class="flex flex-wrap items-center gap-3">
                    <div class="relative flex-1 min-w-[220px]">
                        <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500 pointer-events-none">${ic(ICON.search, 16)}</span>
                        <input id="lq" type="search" value="${esc(ui.q)}" placeholder="Raadi..." class="${INPUT} pl-10">
                    </div>
                    ${cfg.statuses ? `<select id="ls" class="${INPUT} !w-auto"><option value="">Dhammaan xaaladaha</option>${cfg.statuses.map(([v, l]) => `<option value="${v}" ${ui.status === v ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}
                    ${showType ? `<select id="lt" class="${INPUT} !w-auto"><option value="">Dhammaan noocyada</option>${TYPES.map(t => `<option value="${t}" ${ui.type === t ? 'selected' : ''}>${TYPE_META[t].emoji} ${t}</option>`).join('')}</select>` : ''}
                    ${cfg.actions || ''}
                </div>
                <div id="lcount" class="text-xs text-neutral-500"></div>
                <div class="${CARD} overflow-hidden"><div class="overflow-x-auto" id="ltbl"></div></div>
                <div id="lpager" class="hidden flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-400"></div>
            </div>`;

        const draw = () => {
            const needle = ui.q.trim().toLowerCase();
            const rows = cfg.rows().filter(r => {
                if (needle && !cfg.search(r).toLowerCase().includes(needle)) return false;
                if (ui.status && !(cfg.statusFn ? cfg.statusFn(r, ui.status) : r.status === ui.status)) return false;
                if (showType && ui.type && String(r.policy_type || '').toLowerCase() !== ui.type.toLowerCase()) return false;
                return true;
            });
            const totalPages = Math.max(1, Math.ceil(rows.length / perPage));
            if (ui.page > totalPages) ui.page = totalPages;
            if (ui.page < 1) ui.page = 1;
            const start = (ui.page - 1) * perPage;
            const pageRows = rows.slice(start, start + perPage);

            $('lcount').textContent = rows.length + ' natiijo';
            const cols = typeof cfg.columns === 'function' ? cfg.columns() : cfg.columns;
            $('ltbl').innerHTML = pageRows.length ? `
                <table class="w-full text-left">
                    <thead><tr class="text-[11px] uppercase tracking-wide text-neutral-500 bg-neutral-950/50">
                        ${cols.map(c => `<th class="px-4 py-3 font-bold whitespace-nowrap">${c.h}</th>`).join('')}
                    </tr></thead>
                    <tbody>${pageRows.map(r => `<tr class="border-t border-neutral-800 hover:bg-neutral-800/30 transition ${cfg.rowCls ? cfg.rowCls(r) : ''}">
                        ${cols.map(c => `<td class="px-4 py-3 text-sm align-top ${c.cls || ''}">${c.cell(r)}</td>`).join('')}
                    </tr>`).join('')}</tbody>
                </table>` : `<div class="p-12 text-center text-sm text-neutral-500">${cfg.empty || 'Wax xog ah lama helin.'}</div>`;

            const pager = $('lpager');
            if (rows.length > perPage) {
                pager.classList.remove('hidden');
                pager.innerHTML = `
                    <span>Bogga <b>${ui.page}</b> / ${totalPages} (${start + 1}–${Math.min(start + perPage, rows.length)} ee ${rows.length})</span>
                    <div class="flex gap-2">
                        <button type="button" id="lprev" class="${BTN_GHOST}" ${ui.page <= 1 ? 'disabled style="opacity:.4;pointer-events:none"' : ''}>← Hore</button>
                        <button type="button" id="lnext" class="${BTN_GHOST}" ${ui.page >= totalPages ? 'disabled style="opacity:.4;pointer-events:none"' : ''}>Xiga →</button>
                    </div>`;
                $('lprev').onclick = () => { if (ui.page > 1) { ui.page--; draw(); } };
                $('lnext').onclick = () => { if (ui.page < totalPages) { ui.page++; draw(); } };
            } else {
                pager.classList.add('hidden');
                pager.innerHTML = '';
            }
        };
        $('lq').addEventListener('input', e => { ui.q = e.target.value; ui.page = 1; draw(); });
        if ($('ls')) $('ls').addEventListener('change', e => { ui.status = e.target.value; ui.page = 1; draw(); });
        if ($('lt')) $('lt').addEventListener('change', e => { ui.type = e.target.value; ui.page = 1; draw(); });
        S.redraw = draw;
        draw();
    }

    // ====================================================================
    // Views
    // ====================================================================
    const statCard = (label, val, sub) => `
        <div class="${CARD} p-5">
            <p class="text-xs text-neutral-500 font-semibold">${label}</p>
            <p class="text-3xl font-extrabold mt-2">${typeof val === 'number' ? fmtNum(val) : val}</p>
            <p class="text-xs text-neutral-400 mt-1">${sub || '&nbsp;'}</p>
        </div>`;

    function vOverview() {
        const d = S.dash;
        const P = mine(S.policies).filter(p => p.status !== 'Cancelled'), PAY = mine(S.payments), M = mine(S.messages, true).filter(m => !m.is_archived), C = mine(S.claims);
        const ex = d?.executive || {
            total_policies: P.length,
            active_policies: P.filter(p => p.status === 'Active').length,
            cancelled_policies: mine(S.policies).filter(p => p.status === 'Cancelled').length,
            active_customers: (S.customers || []).filter(c => c.status === 'Active').length || P.filter(p => p.status === 'Active').length,
            total_customers: (S.customers || []).length,
            written_premium: P.filter(p => p.status === 'Active').reduce((a, p) => a + Number(p.premium_amount || 0), 0),
            total_coverage: P.filter(p => p.status === 'Active').reduce((a, p) => a + Number(p.coverage_amount || 0), 0),
            total_revenue: PAY.filter(p => p.status === 'Completed').reduce((a, p) => a + Number(p.amount || 0), 0),
            pending_applications: P.filter(p => p.status === 'Pending').length,
            pending_claims: C.filter(c => c.status === 'Submitted' || c.status === 'Review').length,
            retention_rate: 100,
            loss_ratio: 0
        };
        const fin = d?.financial || {
            collected_revenue: ex.total_revenue,
            completed_payments_count: PAY.filter(p => p.status === 'Completed').length,
            pending_payments_amount: PAY.filter(p => p.status === 'Pending').reduce((a, p) => a + Number(p.amount || 0), 0),
            pending_payments_count: PAY.filter(p => p.status === 'Pending').length,
            claims_paid_amount: C.filter(c => c.status === 'Paid').reduce((a, c) => a + Number(c.approved_amount || 0), 0),
            paid_claims_count: C.filter(c => c.status === 'Paid').length,
            net_position: ex.total_revenue - C.filter(c => c.status === 'Paid').reduce((a, c) => a + Number(c.approved_amount || 0), 0),
            monthly_revenue: []
        };
        const pend = d?.pending || {
            applications: P.filter(p => p.status === 'Pending').slice(0, 6),
            claims: C.filter(c => c.status === 'Submitted' || c.status === 'Review').slice(0, 5),
            payments: PAY.filter(p => p.status === 'Pending').slice(0, 5),
            unread_messages: M.filter(m => !m.is_read).length,
            total_messages: M.length
        };
        const perf = d?.performance || {
            by_type: TYPES.map(t => ({
                policy_type: t,
                total_policies: P.filter(p => p.policy_type === t).length,
                active_policies: P.filter(p => p.policy_type === t && p.status === 'Active').length,
                pending_policies: P.filter(p => p.policy_type === t && p.status === 'Pending').length,
                written_premium: P.filter(p => p.policy_type === t && p.status === 'Active').reduce((a, p) => a + Number(p.premium_amount || 0), 0),
                collected_revenue: PAY.filter(p => p.policy_type === t && p.status === 'Completed').reduce((a, p) => a + Number(p.amount || 0), 0)
            })),
            top_customers: [],
            recent_activity: mine(S.activity).slice(0, 6)
        };

        // Palette matching the executive reference aesthetic
        const BAR_COLORS = ['#3b82f6', '#22c55e', '#eab308', '#a855f7', '#f97316', '#94a3b8'];
        const byType = (perf.by_type && perf.by_type.length) ? perf.by_type : TYPES.map(t => ({ policy_type: t, total_policies: 0, active_policies: 0, written_premium: 0, collected_revenue: 0 }));
        const maxPrem = Math.max(1, ...byType.map(x => Number(x.written_premium || x.total_policies || 0)));
        const totalMix = Math.max(1, byType.reduce((s, x) => s + Number(x.total_policies || 0), 0));

        // Build SVG Donut segments
        const r = 46, cx = 60, cy = 60, circ = 2 * Math.PI * r;
        let offset = 0;
        const donutSegs = byType.map((x, i) => {
            const val = Number(x.total_policies || 0);
            const pct = val / totalMix;
            const len = pct * circ;
            const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="transparent" stroke="${BAR_COLORS[i % BAR_COLORS.length]}" stroke-width="18" stroke-dasharray="${len.toFixed(2)} ${(circ - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" />`;
            offset += len;
            return seg;
        }).join('');

        // Monthly revenue bars (real DB months)
        const months = (fin.monthly_revenue || []);
        const maxM = Math.max(1, ...months.map(m => Number(m.collected || 0)));
        const avgM = months.length ? months.reduce((s, m) => s + Number(m.collected || 0), 0) / months.length : 0;

        const execCard = (title, val, sub, colorCls) => `
            <div class="${CARD} p-5 border border-neutral-800/90 hover:border-neutral-700 transition">
                <p class="text-2xl sm:text-3xl font-extrabold tracking-tight ${colorCls}">${val}</p>
                <p class="text-[11px] font-bold uppercase tracking-wider text-neutral-400 mt-2">${title}</p>
                <p class="text-xs text-neutral-400 mt-1">${sub}</p>
            </div>`;

        $('view').innerHTML = `
            <div class="fade-in space-y-6">
                <!-- A. EXECUTIVE OVERVIEW -->
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2 class="text-base font-extrabold tracking-tight">A. Executive Overview — Guudmarka Shirkadda</h2>
                        <p class="text-xs text-neutral-400">Xogta rasmiga ah ee tooska uga imanaysa PostgreSQL</p>
                    </div>
                    <span class="text-xs font-semibold text-neutral-400 px-3 py-1 rounded-full bg-neutral-900 border border-neutral-800">${SCOPE ? TYPE_META[SCOPE].label : 'Dhammaan Laamaha & Qaybaha'}</span>
                </div>

                <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    ${execCard('Wadarta Polisiyada', fmtNum(ex.total_policies), `${fmtNum(ex.active_policies)} shaqeynaya • ${fmtNum(ex.cancelled_policies)} la joojiyay`, 'text-blue-400')}
                    ${execCard('Macaamiisha Firfircoon', fmtNum(ex.active_customers), `${fmtNum(ex.total_customers)} wadarta diiwaangashan`, 'text-purple-400')}
                    ${execCard('Dakhliga Guud (La Ururiyay)', money(ex.total_revenue), `Premium firfircoon: ${money(ex.written_premium)}`, 'text-emerald-400')}
                    ${execCard('Codsiyada & Claims Sugaya', fmtNum(ex.pending_applications + ex.pending_claims), `${fmtNum(ex.pending_applications)} codsi • ${fmtNum(ex.pending_claims)} magdhow`, 'text-amber-400')}
                </div>

                <!-- B. FINANCIAL ANALYTICS + D. COMPANY PERFORMANCE (Charts matching reference) -->
                <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <!-- Horizontal Bar Chart: Performance by Insurance Type -->
                    <div class="${CARD} p-5 lg:col-span-7">
                        <div class="flex items-center justify-between mb-4">
                            <h3 class="text-sm font-extrabold">Waxqabadka Noocyada Caymiska (D. Company Performance)</h3>
                            <span class="text-[11px] text-neutral-400">Written Premium</span>
                        </div>
                        <div class="space-y-3.5">
                            ${byType.map((x, i) => {
                                const val = Number(x.written_premium || 0);
                                const pct = Math.max(val > 0 ? 6 : 0, Math.round((val / maxPrem) * 100));
                                return `<div class="grid grid-cols-12 items-center gap-3 text-xs">
                                    <div class="col-span-4 sm:col-span-3 font-semibold text-neutral-300 truncate">${esc(x.policy_type)}</div>
                                    <div class="col-span-5 sm:col-span-6 h-3.5 rounded-full bg-neutral-800/80 overflow-hidden">
                                        <div class="h-full rounded-full transition-all" style="width:${pct}%;background:${BAR_COLORS[i % BAR_COLORS.length]}"></div>
                                    </div>
                                    <div class="col-span-3 text-right font-bold text-neutral-200">${money(val)}</div>
                                </div>`;
                            }).join('')}
                        </div>
                    </div>

                    <!-- Donut Chart: Policy Mix -->
                    <div class="${CARD} p-5 lg:col-span-5">
                        <div class="flex items-center justify-between mb-4">
                            <h3 class="text-sm font-extrabold">Qaybaha Polisiyada (Policy Mix)</h3>
                            <span class="text-[11px] text-neutral-400">${fmtNum(ex.total_policies)} wadarta</span>
                        </div>
                        <div class="flex items-center gap-5">
                            <div class="relative shrink-0">
                                <svg width="120" height="120" viewBox="0 0 120 120" class="-rotate-90">
                                    <circle cx="60" cy="60" r="46" fill="transparent" stroke="#1f2937" stroke-width="18" />
                                    ${donutSegs}
                                </svg>
                                <div class="absolute inset-0 flex flex-col items-center justify-center text-center">
                                    <span class="text-lg font-extrabold">${fmtNum(ex.total_policies)}</span>
                                    <span class="text-[10px] text-neutral-400">Polis</span>
                                </div>
                            </div>
                            <div class="flex-1 space-y-2 min-w-0">
                                ${byType.map((x, i) => {
                                    const pct = Math.round((Number(x.total_policies || 0) / totalMix) * 100);
                                    return `<div class="flex items-center justify-between text-xs gap-2">
                                        <span class="flex items-center gap-2 truncate text-neutral-300">
                                            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${BAR_COLORS[i % BAR_COLORS.length]}"></span>
                                            <span class="truncate">${esc(x.policy_type)}</span>
                                        </span>
                                        <span class="font-bold text-neutral-200 shrink-0">${pct}%</span>
                                    </div>`;
                                }).join('')}
                            </div>
                        </div>
                    </div>
                </div>

                <!-- B. FINANCIAL ANALYTICS (Monthly Revenue + KPIs) & Top Customers -->
                <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div class="${CARD} p-5 lg:col-span-6">
                        <div class="flex items-center justify-between mb-3">
                            <h3 class="text-sm font-extrabold">B. Falanqaynta Maaliyadda (Financial Analytics)</h3>
                            <span class="text-[11px] text-emerald-400 font-bold">Net: ${money(fin.net_position)}</span>
                        </div>
                        <div class="grid grid-cols-3 gap-3 mb-4 text-xs">
                            <div class="p-3 rounded-xl bg-neutral-900/70 border border-neutral-800">
                                <p class="text-neutral-400">La Ururiyay</p>
                                <p class="text-sm font-extrabold text-emerald-400 mt-1">${money(fin.collected_revenue)}</p>
                            </div>
                            <div class="p-3 rounded-xl bg-neutral-900/70 border border-neutral-800">
                                <p class="text-neutral-400">Sugaya Xaqiijin</p>
                                <p class="text-sm font-extrabold text-amber-400 mt-1">${money(fin.pending_payments_amount)}</p>
                            </div>
                            <div class="p-3 rounded-xl bg-neutral-900/70 border border-neutral-800">
                                <p class="text-neutral-400">Magdhow La Bixiyay</p>
                                <p class="text-sm font-extrabold text-red-400 mt-1">${money(fin.claims_paid_amount)}</p>
                            </div>
                        </div>
                        <div class="h-32 flex items-end gap-2 pt-2 border-t border-neutral-800/80">
                            ${months.length ? months.map((m, idx) => {
                                const h = Math.max(12, Math.round((Number(m.collected || 0) / maxM) * 100));
                                const isLast = idx === months.length - 1;
                                return `<div class="flex-1 flex flex-col items-center gap-1 min-w-0" title="${esc(m.label)}: ${money(m.collected)}">
                                    <div class="w-full rounded-t-md ${isLast ? 'bg-blue-500' : 'bg-emerald-500/80'}" style="height:${h}%"></div>
                                    <span class="text-[10px] text-neutral-400 truncate w-full text-center">${esc(m.label)}</span>
                                </div>`;
                            }).join('') : '<p class="text-xs text-neutral-500 my-auto mx-auto">Weli wax lacag la xaqiijiyay ah lama diiwaangelin bilahan.</p>'}
                        </div>
                        <div class="flex items-center justify-between text-[11px] text-neutral-400 mt-3">
                            <span>Retention: <strong class="text-emerald-400">${ex.retention_rate}%</strong> • Loss Ratio: <strong class="text-amber-400">${ex.loss_ratio}%</strong></span>
                            <span>Celcelis Bishiiba: <strong class="text-neutral-200">${money(avgM)}</strong></span>
                        </div>
                    </div>

                    <!-- Top Customers Table -->
                    <div class="${CARD} p-5 lg:col-span-6">
                        <div class="flex items-center justify-between mb-3">
                            <h3 class="text-sm font-extrabold">Macaamiisha Ugu Sareeya (Top Customers)</h3>
                            <a href="#custmgmt" class="text-[11px] font-bold text-blue-400 hover:underline">Dhammaan →</a>
                        </div>
                        <div class="overflow-x-auto">
                            <table class="w-full text-xs">
                                <thead>
                                    <tr class="text-neutral-400 border-b border-neutral-800 text-left">
                                        <th class="py-2 pr-2">#</th>
                                        <th class="py-2 pr-2">MACMIILKA</th>
                                        <th class="py-2 pr-2 text-right">POLISI</th>
                                        <th class="py-2 pr-2 text-right">PREMIUM</th>
                                        <th class="py-2 text-right">LA BIXIYAY</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${(perf.top_customers || []).length ? perf.top_customers.map((tc, idx) => `
                                        <tr class="border-b border-neutral-800/60 last:border-0 hover:bg-neutral-900/50 cursor-pointer" data-act="custprofile" data-id="${tc.id}">
                                            <td class="py-2.5 pr-2 text-neutral-500 font-bold">${idx + 1}</td>
                                            <td class="py-2.5 pr-2 font-semibold text-neutral-200 truncate max-w-[160px]">${esc(tc.full_name)}</td>
                                            <td class="py-2.5 pr-2 text-right text-emerald-400 font-bold">${fmtNum(tc.active_policies)}</td>
                                            <td class="py-2.5 pr-2 text-right font-semibold">${money(tc.written_premium)}</td>
                                            <td class="py-2.5 text-right text-blue-400 font-bold">${money(tc.total_paid)}</td>
                                        </tr>`).join('') : '<tr><td colspan="5" class="py-6 text-center text-neutral-500">Xog macmiil lama helin.</td></tr>'}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                <!-- C. PENDING ACTIVITIES & RECENT LOGS -->
                <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div class="${CARD} p-5">
                        <div class="flex items-center justify-between mb-4">
                            <h3 class="text-sm font-extrabold">C. Hawlaha Sugaya (Pending Activities)</h3>
                            <span class="text-[11px] text-neutral-400">${fmtNum(pend.unread_messages)} fariin aan la akhrin</span>
                        </div>
                        ${pend.applications.length ? pend.applications.map(p => `
                            <div class="flex items-center justify-between gap-3 py-3 border-t border-neutral-800 first:border-0">
                                <div class="min-w-0">
                                    <p class="text-sm font-bold truncate">${esc(p.name)}</p>
                                    <p class="text-xs text-neutral-400 truncate">${esc(p.policy_type)} • ${money(p.premium_amount)} • ${fmtDay(p.created_at)}</p>
                                </div>
                                <div class="flex gap-2 shrink-0">
                                    <button data-act="pstatus" data-id="${p.id}" data-status="Active" class="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 text-[11px] font-bold hover:bg-emerald-500/25">Ansax</button>
                                    <button data-act="pstatus" data-id="${p.id}" data-status="Rejected" class="px-3 py-1.5 rounded-lg bg-red-500/15 text-red-300 text-[11px] font-bold hover:bg-red-500/25">Diid</button>
                                </div>
                            </div>`).join('') : '<p class="text-sm text-neutral-500">Codsi sugaya ma jiro. ✅</p>'}
                    </div>
                    <div class="${CARD} p-5">
                        <h3 class="text-sm font-extrabold mb-4">Dhaqdhaqaaqii Ugu Dambeeyay</h3>
                        ${(perf.recent_activity || []).length ? perf.recent_activity.map(a => `
                            <div class="py-3 border-t border-neutral-800 first:border-0">
                                <p class="text-sm"><span class="font-bold">${esc(a.user_name || 'Macmiil')}</span> <span class="text-neutral-400">• ${esc(a.action)}</span></p>
                                <p class="text-xs text-neutral-500 truncate">${esc(a.details || '')} • ${fmtDate(a.created_at)}</p>
                            </div>`).join('') : '<p class="text-sm text-neutral-500">Wax dhaqdhaqaaq ah ma jiraan.</p>'}
                    </div>
                </div>
            </div>`;
    }

    // ---- Macaamiisha (khaanado gaar ah nooc kasta) ----
    const fieldsFor = type => [...(S.fields.common || []), ...((S.fields.types || {})[type] || []), ...(S.fields.notes ? [S.fields.notes] : [])];
    const typeKeyFields = type => ((S.fields.types || {})[type] || []).filter(f => f.type !== 'textarea').slice(0, 3);
    const detailVal = (p, key) => (p.details || {})[key] || '';
    function detailSummary(p) {
        const f = ((S.fields.types || {})[p.policy_type] || []).filter(x => x.type !== 'textarea');
        const parts = f.map(x => detailVal(p, x.key) ? `<span class="text-neutral-500">${esc(x.label.split(' (')[0])}:</span> ${esc(detailVal(p, x.key))}` : '').filter(Boolean).slice(0, 2);
        return parts.length ? parts.join('<br>') : '<span class="text-neutral-600">—</span>';
    }

    function vCustomers() {
        const title = SCOPE ? TYPE_META[SCOPE].list : 'Macaamiisha';
        const kf = SCOPE ? typeKeyFields(SCOPE) : [];
        listView({
            id: 'customers',
            intro: SCOPE ? `Halkan waxaa ku jira dhammaan ${title.toLowerCase()} iyo xogtooda gaarka ah. Guji <b>Profile</b> si aad u aragto ama u beddesho.` : 'Dhammaan macaamiisha qeyb kasta. Guji Profile si aad u aragto xogta gaarka ah.',
            rows: () => mine(S.policies).filter(p => p.status !== 'Cancelled'),
            search: p => [p.name, p.email, p.phone, p.policy_type, ...Object.values(p.details || {})].join(' '),
            statuses: [['Active', 'Shaqeynaya'], ['Pending', 'Sugaya'], ['Rejected', 'La diiday']],
            actions: `<button data-act="newpolicy" class="${BTN}">${ic(ICON.plus, 14)} Diiwaangeli ${SCOPE ? '' : 'Macmiil'}</button>`,
            columns: () => [
                { h: 'Macmiilka', cell: p => `<p class="font-bold">${esc(p.name)}</p><p class="text-xs text-neutral-500">${esc(p.email)}</p>` },
                { h: 'Telefoon', cell: p => `<div class="flex items-center gap-2"><span>${esc(p.phone || '—')}</span>${waIcon(p.phone)}</div>` },
                ...(SCOPE ? kf.map(f => ({ h: esc(f.label.split(' (')[0]), cell: p => esc(detailVal(p, f.key)) || '<span class="text-neutral-600">—</span>' }))
                    : [{ h: 'Nooca', cell: p => typeBadge(p.policy_type) }, { h: 'Faahfaahin', cell: detailSummary }]),
                { h: 'Xaalad', cell: p => badge(p.status) },
                { h: '', cell: p => `<button data-act="profile" data-id="${p.id}" class="${BTN_GHOST}">${ic(ICON.user, 14)} Profile</button>` }
            ],
            empty: `${title} wali lama diiwaangelin.`
        });
    }

    function policyFormFields() {
        const fields = [
            { name: 'name', label: 'Magaca Buuxa', required: true, half: true },
            { name: 'email', label: 'Email', type: 'email', required: true, half: true },
            { name: 'phone', label: 'Telefoon / WhatsApp', placeholder: '+252 61 000 0000', half: true },
            SCOPE ? { name: 'policy_type', type: 'hidden', value: SCOPE }
                : { name: 'policy_type', label: 'Nooca Caymiska', type: 'select', options: TYPES.map(t => [t, TYPE_META[t].emoji + ' ' + t]), half: true },
            { name: 'premium_amount', label: 'Premium ($)', type: 'number', min: 0, step: '0.01', value: 50, half: true },
            { name: 'coverage_amount', label: 'Coverage ($)', type: 'number', min: 0, step: '0.01', value: 10000, half: true },
            { name: 'status', label: 'Xaalad', type: 'select', options: [['Active', 'Shaqeynaya'], ['Pending', 'Sugaya']], half: true }
        ];
        const dFields = (type, cond) => ((S.fields.types || {})[type] || []).map(f => ({ name: 'd_' + f.key, label: f.label, type: f.type, options: f.options, half: f.type !== 'textarea', showWhen: cond ? { name: 'policy_type', value: type } : undefined }));
        const common = (S.fields.common || []).map(f => ({ name: 'd_' + f.key, label: f.label, half: true }));
        const types = SCOPE ? dFields(SCOPE, false) : TYPES.flatMap(t => dFields(t, true));
        return [...fields, ...common, ...types, ...(S.fields.notes ? [{ name: 'd_notes', label: S.fields.notes.label, type: 'textarea' }] : [])];
    }
    const splitDetails = v => {
        const body = {}, details = {};
        Object.keys(v).forEach(k => k.startsWith('d_') ? (details[k.slice(2)] = v[k]) : (body[k] = v[k]));
        return Object.assign(body, { details });
    };

    function openNewPolicy() {
        openForm({
            title: SCOPE ? 'Diiwaangeli ' + SCOPE : 'Diiwaangeli Macmiil Cusub', wide: true, submit: 'Diiwaangeli',
            fields: policyFormFields(),
            onSubmit: async v => {
                const p = await api('/policies', { method: 'POST', body: splitDetails(v) });
                S.policies.unshift(p);
                toast('✅ Macmiilka waa la diiwaangeliyay.');
                route();
            }
        });
    }

    // ---- Profile macmiil ----
    async function openProfile(id) {
        const m = openModal(`<div class="p-12 text-center text-sm text-neutral-400">Waa la soo rarayaa...</div>`, true);
        let d;
        try { d = await api(`/policies/${id}/profile`); } catch (e) { m.close(); return toast(e.message, false); }
        const p = d.policy, fields = fieldsFor(p.policy_type);
        const section = (title, items, render) => `
            <div><h4 class="text-xs font-extrabold text-neutral-300 mb-2">${title} <span class="text-neutral-500 font-semibold">(${items.length})</span></h4>
            ${items.length ? `<div class="${CARD} divide-y divide-neutral-800">${items.map(render).join('')}</div>` : '<p class="text-xs text-neutral-600">Waxba ma jiraan.</p>'}</div>`;

        m.el.firstElementChild.innerHTML = `
            ${modalHead(`${TYPE_META[p.policy_type]?.emoji || ''} ${esc(p.name)}`, `${esc(p.email)} • Polis #${p.id} • ${fmtDay(p.created_at)}`)}
            <div class="p-6 space-y-6">
                <div class="flex flex-wrap items-center gap-3">
                    ${typeBadge(p.policy_type)} ${badge(p.status)}
                    <span class="text-xs text-neutral-400">Premium <b class="text-white">${money(p.premium_amount)}</b> • Coverage <b class="text-white">${money(p.coverage_amount)}</b></span>
                    <span class="flex-1"></span>
                    ${waUrl(p.phone) ? `<a href="${waUrl(p.phone)}" target="_blank" rel="noopener" class="${BTN_GHOST} !text-emerald-300 !border-emerald-500/30">${ic(ICON.chat, 14)} WhatsApp</a>` : ''}
                </div>
                <form id="pform" class="space-y-4" novalidate>
                    <h4 class="text-xs font-extrabold text-neutral-300">Xogta Macmiilka</h4>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        ${fieldHtml({ name: 'name', label: 'Magaca', value: p.name, half: true })}
                        ${fieldHtml({ name: 'phone', label: 'Telefoon / WhatsApp', value: p.phone || '', half: true })}
                        ${fields.map(f => fieldHtml({ name: 'd_' + f.key, label: f.label, type: f.type, options: f.options, value: (p.details || {})[f.key] || '', half: f.type !== 'textarea' })).join('')}
                    </div>
                    <div data-err class="hidden p-3 rounded-xl text-xs font-semibold bg-red-500/15 text-red-300 border border-red-500/40"></div>
                    <div class="flex justify-end"><button type="submit" class="${BTN}">Keydi Isbeddelka</button></div>
                </form>
                <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    ${section('Lacag-bixinta', d.payments, x => `<div class="px-4 py-3 flex items-center justify-between gap-3 text-xs"><div><p class="font-bold text-sm">${money(x.amount)} • ${esc(x.payment_method)}</p><p class="text-neutral-500">${fmtDate(x.created_at)}</p></div>${badge(x.status)}</div>`)}
                    ${section('Magdhowga', d.claims, x => `<div class="px-4 py-3 flex items-center justify-between gap-3 text-xs"><div class="min-w-0"><p class="font-bold text-sm">#${x.id} • ${money(x.claim_amount)}</p><p class="text-neutral-500 truncate">${esc(trunc(x.description, 60))}</p></div>${badge(x.status)}</div>`)}
                    ${section('Fariimaha', d.messages, x => `<div class="px-4 py-3 flex items-center justify-between gap-3 text-xs"><div class="min-w-0"><p class="text-sm truncate">${esc(trunc(x.message, 70))}</p><p class="text-neutral-500">${fmtDate(x.created_at)}</p></div><button data-act="thread" data-id="${x.id}" class="${BTN_GHOST}">Fur</button></div>`)}
                    ${section('Polisiyo Kale', d.other_policies, x => `<div class="px-4 py-3 flex items-center justify-between gap-3 text-xs"><div><p class="font-bold text-sm">${esc(x.policy_type)} • #${x.id}</p><p class="text-neutral-500">${fmtDay(x.created_at)}</p></div>${badge(x.status)}</div>`)}
                </div>
            </div>`;

        const form = $('pform');
        form.addEventListener('submit', async e => {
            e.preventDefault();
            const v = splitDetails(collect(form)), btn = form.querySelector('button[type=submit]'), err = form.querySelector('[data-err]');
            btn.disabled = true; err.classList.add('hidden');
            try {
                const up = await api(`/policies/${id}/details`, { method: 'PUT', body: { name: v.name, phone: v.phone, details: v.details } });
                const i = S.policies.findIndex(x => x.id === id); if (i > -1) S.policies[i] = up;
                toast('✅ Xogta waa la keydiyay.');
                if (S.view === 'customers') route();
                m.close();
            } catch (ex) { err.textContent = ex.message; err.classList.remove('hidden'); btn.disabled = false; }
        });
    }

    // ---- Codsiyada (polisiyo) ----
    function vPolicies() {
        listView({
            id: 'policies',
            rows: () => mine(S.policies).filter(p => p.status !== 'Cancelled'),
            search: p => [p.id, p.name, p.email, p.phone, p.policy_type].join(' '),
            statuses: [['Pending', 'Sugaya'], ['Active', 'Shaqeynaya'], ['Rejected', 'La diiday']],
            actions: `<button data-act="newpolicy" class="${BTN}">${ic(ICON.plus, 14)} Codsi Cusub</button>`,
            columns: () => [
                { h: '#', cell: p => p.id, cls: 'text-neutral-500' },
                { h: 'Macmiilka', cell: p => `<p class="font-bold">${esc(p.name)}</p><p class="text-xs text-neutral-500">${esc(p.email)}</p>` },
                ...(!SCOPE ? [{ h: 'Nooca', cell: p => typeBadge(p.policy_type) }] : []),
                { h: 'Telefoon', cell: p => `<div class="flex items-center gap-2"><span>${esc(p.phone || '—')}</span>${waIcon(p.phone)}</div>` },
                { h: 'Premium', cell: p => money(p.premium_amount) },
                { h: 'Coverage', cell: p => money(p.coverage_amount) },
                { h: 'Taariikh', cell: p => fmtDay(p.created_at), cls: 'whitespace-nowrap text-neutral-400' },
                { h: 'Xaalad', cell: p => badge(p.status) },
                { h: 'Beddel', cell: p => `<select data-chg="pstatus" data-id="${p.id}" class="${INPUT} !w-auto !py-1.5 !text-xs">${['Pending', 'Active', 'Rejected', 'Cancelled'].map(s => `<option value="${s}" ${p.status === s ? 'selected' : ''}>${STATUS_LABEL[s]}</option>`).join('')}</select>` }
            ],
            empty: 'Codsi wali lama helin.'
        });
    }
    async function setPolicy(id, status, reason) {
        if (status === 'Cancelled' && typeof reason !== 'string') {
            return openForm({
                title: `Jooji Caymiska #${id}`,
                subtitle: 'Xogta caymiskan lama tirtirayo; waxaa loo wareejinayaa Cancelled Insurance.',
                submit: 'Xaqiiji Joojinta',
                fields: [{ name: 'reason', label: 'Sababta Joojinta (Reason for cancellation)', type: 'textarea', required: true }],
                onSubmit: async d => { await setPolicy(id, 'Cancelled', d.reason); }
            });
        }
        try {
            const up = await api('/policies/' + id, { method: 'PUT', body: { status, reason } });
            const i = S.policies.findIndex(x => x.id === id); if (i > -1) S.policies[i] = Object.assign(S.policies[i], up);
            toast(status === 'Cancelled' ? '✅ Caymiska waxaa loo wareejiyay Cancelled Insurance.' : '✅ Xaaladda waa la beddelay.');
        } catch (e) { toast(e.message, false); }
        route();
    }

    async function deletePolicy(id) {
        const p = S.policies.find(x => x.id === id);
        if (!p) return;
        if (!window.confirm(`Ma hubtaa inaad si joogto ah u tirtirto caymiska #${id} (${p.name})?`)) return;
        try {
            await api('/policies/' + id, { method: 'DELETE' });
            S.policies = S.policies.filter(x => x.id !== id);
            toast('🗑️ Caymiska waa la tirtiray.');
            route();
        } catch (e) { toast(e.message, false); }
    }

    // ====================================================================
    // CUSTOMER MANAGEMENT — full CRUD with profiles, custom fields, docs
    // ====================================================================

    // State for customers (loaded separately)
    S.customers = S.customers || [];

    const CUST_STATUS_LABEL  = { Active: 'Firfircoon', Inactive: 'Aan firfircoonayn', Suspended: 'La xannibye' };
    const CUST_STATUS_CLS    = {
        Active:   'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
        Inactive: 'bg-neutral-500/10 text-neutral-400 border-neutral-500/30',
        Suspended:'bg-red-500/10 text-red-400 border-red-500/30'
    };
    const custBadge = s => `<span class="inline-block px-2.5 py-1 rounded-full text-[11px] font-bold border ${CUST_STATUS_CLS[s]||'bg-neutral-800 text-neutral-300 border-neutral-700'}">${esc(CUST_STATUS_LABEL[s]||s||'—')}</span>`;
    const catBadge  = c => `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-500/10 text-blue-300 border border-blue-500/20">${esc(c||'Individual')}</span>`;

    // Load customers from API (called on demand)
    async function loadCustomers() {
        try {
            const r = await api('/customers?limit=200');
            S.customers = r.customers || [];
        } catch (e) { S.customers = []; toast(e.message, false); }
    }

    // ---- Customer Registration Form ----
    function openRegisterCustomer(prefill) {
        openForm({
            title: '👤 Diiwaangeli Macmiil Cusub',
            subtitle: 'Buuxi xogta macmiilka. Haddii email ama telefoon hore jiro, system-ku wuxuu ogaan doonaa.',
            wide: true,
            submit: 'Diiwaangeli Macmiilka',
            fields: [
                { name: 'full_name',       label: 'Magaca Buuxa',           required: true, half: true, value: prefill?.name || '' },
                { name: 'gender',          label: 'Jinsiga',                type: 'select', half: true,
                  options: [['','— Dooro —'],['Lab','Lab'],['Dheddig','Dheddig'],['Kale','Kale']], value: '' },
                { name: 'date_of_birth',   label: 'Taariikhda Dhalashada',  type: 'date', half: true, value: '' },
                { name: 'nationality',     label: 'Danjinimada',            half: true, value: '' },
                { name: 'primary_phone',   label: 'Telefoonka Ugu Muhiimsan', half: true, value: prefill?.phone || '' },
                { name: 'whatsapp_number', label: 'Lambarka WhatsApp',      half: true, value: prefill?.phone || '' },
                { name: 'email',           label: 'Email',                  type: 'email', half: true, value: prefill?.email || '' },
                { name: 'alt_phone',       label: 'Telefoon Kale (Ikhtiyaari)', half: true, value: '' },
                { name: 'address',         label: 'Cinwaanka',              half: true, value: '' },
                { name: 'city',            label: 'Magaalada',              half: true, value: '' },
                { name: 'id_type',         label: 'Nooca ID-ga',            type: 'select', half: true,
                  options: [['','— Dooro —'],['Aqoonsi','Aqoonsi (National ID)'],['Passport','Passport'],['Warqad Socodsiinta','Warqad Socodsiinta'],['Shatiga Darawalnimada','Shatiga Darawalnimada'],['Kale','Kale']], value: '' },
                { name: 'id_number',       label: 'Lambarka ID-ga',         half: true, value: '' },
                { name: 'passport_number', label: 'Lambarka Passportka (Ikht.)', half: true, value: '' },
                { name: 'category',        label: 'Nooca Macmiilka',        type: 'select', half: true,
                  options: [['Individual','Shaqsiga'],['Business','Ganacsi'],['VIP','VIP'],['Government','Dowladda'],['NGO','NGO'],['Kale','Kale']], value: 'Individual' },
                { name: 'status',          label: 'Xaaladda',               type: 'select', half: true,
                  options: [['Active','Firfircoon'],['Inactive','Aan firfircoonayn'],['Suspended','La xannibye']], value: 'Active' },
                { name: 'admin_notes',     label: 'Qoraallo Admin (Ikhtiyaari)', type: 'textarea', value: '' }
            ],
            onSubmit: async v => {
                // Dedup check first
                const dup = await api('/customers/check-dedup', { method: 'POST', body: { email: v.email, phone: v.primary_phone } });
                if (dup.exists) {
                    throw new Error(`Macmiilkan hore ayaa jira: ${dup.customer.full_name} (${dup.customer.customer_number}). Haddaad rabto u fur Profile-kiisa.`);
                }
                const c = await api('/customers', { method: 'POST', body: v });
                S.customers.unshift(c);
                toast(`✅ ${c.full_name} (${c.customer_number}) waa la diiwaangeliyay.`);
                route();
            }
        });
    }

    // ---- Customer List View ----
    function vCustomerMgmt() {
        const ui = S.ui.custmgmt = S.ui.custmgmt || { q: '', status: '', type: '', page: 1 };

        // Load customers if empty
        if (!S.customers.length) {
            $('view').innerHTML = '<div class="p-20 text-center text-sm text-neutral-500">⏳ Macaamiisha waa la soo rarayaa...</div>';
            loadCustomers().then(() => { if (S.view === 'custmgmt') route(); });
            return;
        }

        listView({
            id: 'custmgmt',
            intro: 'Diiwaanka Dhexe ee Macaamiisha. Macmiil kasta wuxuu leeyahay profile u gaar ah oo la xiriira polisiyada, lacag-bixinta, iyo fariimaha.',
            rows: () => {
                let list = S.customers;
                if (ui.status) list = list.filter(c => c.status === ui.status);
                return list;
            },
            search: c => [c.customer_number, c.full_name, c.email, c.primary_phone, c.city, c.category, c.id_number].join(' '),
            statuses: [['Active','Firfircoon'],['Inactive','Aan firfircoonayn'],['Suspended','La xannibye']],
            typeFilter: false,
            actions: `
                <button data-act="newcustomer" class="${BTN}">${ic(ICON.plus, 14)} Macmiil Cusub</button>
                <button data-act="refreshcustomers" class="${BTN_GHOST}">${ic(ICON.refresh, 14)} Cusboonaysii</button>`,
            columns: () => [
                { h: 'ID',       cell: c => `<span class="font-mono text-xs text-blue-400">${esc(c.customer_number||'—')}</span>`, cls: 'whitespace-nowrap' },
                { h: 'Macmiilka',cell: c => `
                    <div class="flex items-center gap-2.5">
                        <div class="w-9 h-9 rounded-full bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-sm font-extrabold text-blue-300 shrink-0">
                            ${esc((c.full_name||'?').charAt(0).toUpperCase())}
                        </div>
                        <div><p class="font-bold">${esc(c.full_name)}</p>
                        <p class="text-xs text-neutral-500">${esc(c.email||'Email ma jiro')}</p></div>
                    </div>` },
                { h: 'Telefoon', cell: c => `<div class="flex items-center gap-2"><span>${esc(c.primary_phone||'—')}</span>${waIcon(c.primary_phone||c.whatsapp_number)}</div>` },
                { h: 'Polisiyo', cell: c => `<div class="text-center"><span class="text-lg font-extrabold">${fmtNum(c.policy_count||0)}</span><p class="text-[11px] text-emerald-400">${fmtNum(c.active_policies||0)} firfircoon</p></div>` },
                { h: 'Lacag Bixiyay', cell: c => `<span class="text-emerald-400 font-bold">${money(c.total_paid||0)}</span>` },
                { h: 'Nooca',    cell: c => catBadge(c.category) },
                { h: 'Diiwaangelinta', cell: c => fmtDay(c.created_at), cls: 'whitespace-nowrap text-xs text-neutral-400' },
                { h: 'Xaalad',   cell: c => custBadge(c.status) },
                { h: 'Ficil',    cell: c => `
                    <div class="flex items-center gap-1.5">
                        <button data-act="custprofile" data-id="${c.id}" class="${BTN_GHOST}">${ic(ICON.user,14)} Profile</button>
                        <button data-act="custedit"    data-id="${c.id}" class="${BTN_GHOST}">${ic(ICON.key,14)}</button>
                    </div>` }
            ],
            empty: 'Macmiil wali lama diiwaangelin. Guji "Macmiil Cusub" si aad u bilaabto.'
        });
    }

    // ---- Full Customer Profile Modal ----
    async function openCustomerProfile(custId) {
        const m = openModal(`<div class="p-16 text-center text-sm text-neutral-400">⏳ Waa la soo rarayaa...</div>`, true);
        let d;
        try { d = await api(`/customers/${custId}`); }
        catch (e) { m.close(); return toast(e.message, false); }
        const c = d.customer;

        const infoRow = (label, val) => val
            ? `<div><p class="text-[11px] text-neutral-500 font-semibold">${esc(label)}</p><p class="text-sm font-bold mt-0.5">${esc(val)}</p></div>`
            : '';

        const section = (title, items, renderFn) => `
            <div>
                <h4 class="text-xs font-extrabold text-neutral-300 uppercase tracking-wide mb-3">${esc(title)} <span class="text-neutral-500 font-normal normal-case">(${items.length})</span></h4>
                ${items.length
                    ? `<div class="${CARD} divide-y divide-neutral-800">${items.map(renderFn).join('')}</div>`
                    : `<p class="text-xs text-neutral-600 italic">Waxba ma jiraan.</p>`}
            </div>`;

        const renderCustomField = (f, idx) => `
            <div class="px-4 py-3 flex items-center justify-between gap-3 group" data-cffield="${f.id}">
                <div class="min-w-0 flex-1">
                    <span class="text-[11px] font-bold text-blue-400">${esc(f.field_name)}</span>
                    <span class="text-[11px] text-neutral-500 ml-1">(${esc(f.field_type)})</span>
                    <p class="text-sm text-white mt-0.5">${esc(f.field_value||'—')}</p>
                </div>
                <div class="flex gap-1 opacity-0 group-hover:opacity-100 transition">
                    <button data-act="editcffield" data-id="${custId}" data-fid="${f.id}" data-fname="${esc(f.field_name)}" data-fval="${esc(f.field_value||'')}" class="${BTN_GHOST} !py-1">Beddel</button>
                    <button data-act="delcffield"  data-id="${custId}" data-fid="${f.id}" class="px-2.5 py-1 rounded-lg bg-red-500/10 text-red-400 text-xs font-bold hover:bg-red-500/20 transition">✕</button>
                </div>
            </div>`;

        m.el.firstElementChild.innerHTML = `
            ${modalHead(`${esc(c.full_name)}`, `${esc(c.customer_number)} • ${esc(c.category||'Individual')} • Diiwaangelinta: ${fmtDay(c.created_at)}`)}
            <div class="p-6 space-y-6 overflow-y-auto max-h-[80vh]">

                <!-- Status bar -->
                <div class="flex flex-wrap items-center gap-3">
                    ${custBadge(c.status)} ${catBadge(c.category)}
                    ${c.primary_phone ? `<a href="${waUrl(c.primary_phone)||'#'}" target="_blank" rel="noopener" class="${BTN_GHOST} !text-emerald-300 !border-emerald-500/30">${ic(ICON.chat,14)} WhatsApp</a>` : ''}
                    ${c.email ? `<a href="${mailtoUrl(c.email,'Amaan Insurance','')}" class="${BTN_GHOST} !text-blue-300 !border-blue-500/30">${ic(ICON.mail,14)} Email</a>` : ''}
                    <span class="flex-1"></span>
                    <button data-act="custeditfull" data-id="${c.id}" class="${BTN}">${ic(ICON.key,14)} Beddel Xogta</button>
                </div>

                <!-- Personal & Contact Info -->
                <div class="${CARD} p-5">
                    <h4 class="text-xs font-extrabold text-neutral-400 uppercase tracking-wide mb-4">Xogta Shakhsiga</h4>
                    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                        ${infoRow('Magaca Buuxa',   c.full_name)}
                        ${infoRow('Jinsiga',         c.gender)}
                        ${infoRow('Taariikhda Dhalashada', c.date_of_birth ? fmtDay(c.date_of_birth) : '')}
                        ${infoRow('Danjinimada',     c.nationality)}
                        ${infoRow('Telefoon Ugu Muhiimsan', c.primary_phone)}
                        ${infoRow('Lambarka WhatsApp', c.whatsapp_number)}
                        ${infoRow('Email',           c.email)}
                        ${infoRow('Telefoon Kale',   c.alt_phone)}
                        ${infoRow('Cinwaanka',       c.address)}
                        ${infoRow('Magaalada',       c.city)}
                        ${infoRow('Nooca ID-ga',     c.id_type)}
                        ${infoRow('Lambarka ID',     c.id_number)}
                        ${infoRow('Passportka',      c.passport_number)}
                    </div>
                    ${c.admin_notes ? `<div class="mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200"><b>📝 Admin Notes:</b> ${esc(c.admin_notes)}</div>` : ''}
                </div>

                <!-- Summary Stats -->
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    ${statCard('Polisiyo', d.policies.length, fmtNum(d.policies.filter(p=>p.status==='Active').length)+' firfircoon')}
                    ${statCard('Lacag Bixiyay', money(d.payments.filter(p=>p.status==='Completed').reduce((a,p)=>a+Number(p.amount||0),0)), fmtNum(d.payments.length)+' transaction')}
                    ${statCard('Fariimaha', d.messages.length, '')}
                    ${statCard('Dukumiintiyada', d.documents.length, '')}
                </div>

                <!-- Insurance Policies history -->
                ${section('Polisiyada Caymiska', d.policies, p => `
                    <div class="px-4 py-3 flex items-center justify-between gap-3">
                        <div>
                            <p class="text-sm font-bold">${typeBadge(p.policy_type)} ${esc(p.policy_type)} #${p.id}</p>
                            <p class="text-xs text-neutral-500 mt-0.5">Premium: ${money(p.premium_amount)} • Coverage: ${money(p.coverage_amount)} • ${fmtDay(p.created_at)}</p>
                            ${p.status==='Cancelled'&&p.cancel_reason?`<p class="text-xs text-red-300 mt-0.5">Sababta: ${esc(p.cancel_reason)}</p>`:''}
                        </div>
                        ${badge(p.status)}
                    </div>`)}

                <!-- Payments -->
                ${section('Lacag-bixinta', d.payments, p => `
                    <div class="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                        <div>
                            <p class="font-bold text-sm">${money(p.amount)} • ${esc(p.payment_method)}</p>
                            <p class="text-neutral-500">${esc(p.invoice_number||p.transaction_ref||'—')} • ${fmtDate(p.created_at)}</p>
                        </div>
                        ${badge(p.status)}
                    </div>`)}

                <!-- Messages -->
                ${section('Fariimaha & Jawaabaha', d.messages, msg => `
                    <div class="px-4 py-3 flex items-center justify-between gap-3">
                        <div class="min-w-0 flex-1">
                            <p class="text-sm truncate">${esc(trunc(msg.message,80))}</p>
                            <p class="text-xs text-neutral-500 mt-0.5">${fmtDate(msg.created_at)} • ${(msg.replies||[]).length} jawaab</p>
                        </div>
                        <button data-act="thread" data-id="${msg.id}" class="${BTN_GHOST}">Fur</button>
                    </div>`)}

                <!-- Custom Fields -->
                <div>
                    <div class="flex items-center justify-between mb-3">
                        <h4 class="text-xs font-extrabold text-neutral-300 uppercase tracking-wide">Xog Dheeraad ah (Custom Fields)</h4>
                        <button data-act="addcffield" data-id="${c.id}" class="${BTN_GHOST} !text-xs">${ic(ICON.plus,13)} Ku dar Field</button>
                    </div>
                    <div id="custFieldsList" class="${CARD} ${d.custom_fields.length?'divide-y divide-neutral-800':'p-4'}">
                        ${d.custom_fields.length
                            ? d.custom_fields.map(renderCustomField).join('')
                            : '<p class="text-xs text-neutral-600 italic">Custom field wali ma jiro.</p>'}
                    </div>
                </div>

                <!-- Documents -->
                <div>
                    <div class="flex items-center justify-between mb-3">
                        <h4 class="text-xs font-extrabold text-neutral-300 uppercase tracking-wide">Dukumiintiyada</h4>
                        <button data-act="adddoc" data-id="${c.id}" class="${BTN_GHOST} !text-xs">${ic(ICON.plus,13)} Ku dar Dukumiin</button>
                    </div>
                    <div id="custDocsList" class="${CARD} ${d.documents.length?'divide-y divide-neutral-800':'p-4'}">
                        ${d.documents.length
                            ? d.documents.map(doc => `
                                <div class="px-4 py-3 flex items-center justify-between gap-3 group">
                                    <div class="min-w-0 flex-1">
                                        <p class="text-sm font-bold">${esc(doc.doc_name)}</p>
                                        <p class="text-xs text-neutral-500">${esc(doc.doc_type||'Other')} • ${fmtDay(doc.created_at)}</p>
                                        ${doc.file_url ? `<a href="${esc(doc.file_url)}" target="_blank" class="text-xs text-blue-400 hover:underline">🔗 Fur Dukumiinta</a>` : ''}
                                    </div>
                                    <button data-act="deldoc" data-id="${c.id}" data-did="${doc.id}" class="opacity-0 group-hover:opacity-100 px-2.5 py-1 rounded-lg bg-red-500/10 text-red-400 text-xs font-bold hover:bg-red-500/20 transition">✕</button>
                                </div>`).join('')
                            : '<p class="text-xs text-neutral-600 italic">Dukumiin wali ma jiro.</p>'}
                    </div>
                </div>

            </div>`;
    }

    // ---- Edit Customer (full form) ----
    async function openEditCustomer(custId) {
        const c = S.customers.find(x => x.id === custId);
        if (!c) { toast('Macmiilka lama helin.', false); return; }
        openForm({
            title: `✏️ Beddel: ${c.full_name}`,
            subtitle: c.customer_number,
            wide: true,
            submit: 'Keydi Isbeddelka',
            fields: [
                { name: 'full_name',       label: 'Magaca Buuxa',           required: true, half: true, value: c.full_name||'' },
                { name: 'gender',          label: 'Jinsiga',                type: 'select', half: true,
                  options: [['','— Dooro —'],['Lab','Lab'],['Dheddig','Dheddig'],['Kale','Kale']], value: c.gender||'' },
                { name: 'date_of_birth',   label: 'Taariikhda Dhalashada',  type: 'date', half: true, value: c.date_of_birth?String(c.date_of_birth).slice(0,10):'' },
                { name: 'nationality',     label: 'Danjinimada',            half: true, value: c.nationality||'' },
                { name: 'primary_phone',   label: 'Telefoonka Ugu Muhiimsan', half: true, value: c.primary_phone||'' },
                { name: 'whatsapp_number', label: 'Lambarka WhatsApp',      half: true, value: c.whatsapp_number||'' },
                { name: 'email',           label: 'Email',  type: 'email',  half: true, value: c.email||'' },
                { name: 'alt_phone',       label: 'Telefoon Kale',          half: true, value: c.alt_phone||'' },
                { name: 'address',         label: 'Cinwaanka',              half: true, value: c.address||'' },
                { name: 'city',            label: 'Magaalada',              half: true, value: c.city||'' },
                { name: 'id_type',         label: 'Nooca ID-ga',            type: 'select', half: true,
                  options: [['','— Dooro —'],['Aqoonsi','Aqoonsi'],['Passport','Passport'],['Warqad Socodsiinta','Warqad Socodsiinta'],['Shatiga Darawalnimada','Shatiga Darawalnimada'],['Kale','Kale']], value: c.id_type||'' },
                { name: 'id_number',       label: 'Lambarka ID-ga',         half: true, value: c.id_number||'' },
                { name: 'passport_number', label: 'Passportka',             half: true, value: c.passport_number||'' },
                { name: 'category',        label: 'Nooca Macmiilka',        type: 'select', half: true,
                  options: [['Individual','Shaqsiga'],['Business','Ganacsi'],['VIP','VIP'],['Government','Dowladda'],['NGO','NGO'],['Kale','Kale']], value: c.category||'Individual' },
                { name: 'status',          label: 'Xaaladda',               type: 'select', half: true,
                  options: [['Active','Firfircoon'],['Inactive','Aan firfircoonayn'],['Suspended','La xannibye']], value: c.status||'Active' },
                { name: 'admin_notes',     label: 'Qoraallo Admin',         type: 'textarea', value: c.admin_notes||'' }
            ],
            onSubmit: async v => {
                const up = await api(`/customers/${custId}`, { method: 'PUT', body: v });
                const idx = S.customers.findIndex(x => x.id === custId);
                if (idx > -1) S.customers[idx] = Object.assign(S.customers[idx], up);
                toast(`✅ ${up.full_name} — xogta waa la cusboonaysiiyay.`);
                route();
            }
        });
    }

    // ---- Add Custom Field ----
    async function openAddCustomField(custId) {
        openForm({
            title: 'Ku Dar Xog Dheeraad ah',
            subtitle: 'Custom Field — iyaga ma daba joogaan code ama database change.',
            fields: [
                { name: 'field_name',  label: 'Magaca Field-ka', required: true, half: true, placeholder: 'Tusaale: Employer, Blood Group...' },
                { name: 'field_type',  label: 'Nooca',           type: 'select', half: true,
                  options: [['text','Qoraal'],['number','Nambar'],['date','Taariikh'],['boolean','Haa/Maya'],['textarea','Qoraal Dheer']] },
                { name: 'field_value', label: 'Qiimaha',         type: 'textarea', value: '' }
            ],
            onSubmit: async v => {
                const f = await api(`/customers/${custId}/fields`, { method: 'POST', body: v });
                toast('✅ Field-ka waa la kudaray.');
                // Refresh profile modal
                modals[modals.length - 1]?.close();
                openCustomerProfile(custId);
            }
        });
    }

    // ---- Edit Custom Field ----
    async function openEditCustomField(custId, fid, fname, fval) {
        openForm({
            title: `Beddel: ${fname}`,
            fields: [
                { name: 'field_value', label: fname, type: 'textarea', value: fval }
            ],
            onSubmit: async v => {
                await api(`/customers/${custId}/fields/${fid}`, { method: 'PUT', body: { field_value: v.field_value } });
                toast('✅ Field-ka waa la cusboonaysiiyay.');
                modals[modals.length - 1]?.close();
                openCustomerProfile(custId);
            }
        });
    }

    // ---- Add Document ----
    async function openAddDocument(custId) {
        openForm({
            title: 'Ku Dar Dukumiin',
            fields: [
                { name: 'doc_name', label: 'Magaca Dukumiinta', required: true, half: true, placeholder: 'Tusaale: Aqoonsi, Contract...' },
                { name: 'doc_type', label: 'Nooca',             type: 'select', half: true,
                  options: [['Other','Kale'],['ID','Aqoonsi (ID)'],['Passport','Passport'],['Contract','Heshiis (Contract)'],['Medical','Dukumiin Caafimaad']] },
                { name: 'file_url', label: 'URL-ka Faylka (Ikhtiyaari)', placeholder: 'https://...', value: '' }
            ],
            onSubmit: async v => {
                await api(`/customers/${custId}/documents`, { method: 'POST', body: v });
                toast('✅ Dukumiinta waa la kudaray.');
                modals[modals.length - 1]?.close();
                openCustomerProfile(custId);
            }
        });
    }

    // ---- Cancelled Insurance ----
    function vCancelledInsurance() {
        const ui = S.ui.cancelled = S.ui.cancelled || { q: '', status: '', type: '', date: '', page: 1 };
        listView({
            id: 'cancelled',
            intro: 'Diiwaanka caymisyada la joojiyay. Xogta lama tirtiro si taariikhda caymiska loo ilaaliyo.',
            rows: () => mine(S.policies).filter(p => p.status === 'Cancelled' && (!ui.date || String(p.cancelled_at || '').slice(0, 10) === ui.date)),
            search: p => [p.id, p.name, p.phone, p.email, p.policy_type, p.cancel_reason, p.previous_status].join(' '),
            actions: `<input id="cancelDateFilter" type="date" value="${esc(ui.date)}" class="${INPUT} !w-auto" title="Filter by cancellation date">`,
            columns: () => [
                { h: 'Policy ID', cell: p => `#${p.id}`, cls: 'font-mono text-neutral-400' },
                { h: 'Macmiilka', cell: p => `<p class="font-bold">${esc(p.name)}</p><p class="text-xs text-neutral-500">${esc(p.phone || '—')}</p>` },
                ...(!SCOPE ? [{ h: 'Nooca', cell: p => typeBadge(p.policy_type) }] : []),
                { h: 'Xaaladdii Hore', cell: p => badge(p.previous_status || 'Pending') },
                { h: 'Taariikhda Joojinta', cell: p => fmtDate(p.cancelled_at), cls: 'whitespace-nowrap text-xs text-neutral-400' },
                { h: 'Sababta Joojinta', cell: p => `<p class="max-w-xs text-neutral-300">${esc(p.cancel_reason || '—')}</p>` },
                {
                    h: 'Ficil', cell: p => `<div class="flex items-center gap-1.5">
                        <button data-act="profile" data-id="${p.id}" class="${BTN_GHOST}">${ic(ICON.user, 14)} Taariikh</button>
                        <button data-act="restorepolicy" data-id="${p.id}" class="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 text-xs font-bold transition">Soo celi</button>
                        <button data-act="deletepolicy" data-id="${p.id}" class="px-2.5 py-1.5 rounded-lg bg-red-500/15 text-red-300 hover:bg-red-500/25 text-xs font-bold transition">Delete</button>
                    </div>`
                }
            ],
            empty: 'Caymis la joojiyay ma jiro.'
        });
        const df = $('cancelDateFilter');
        if (df) df.addEventListener('change', () => { ui.date = df.value; ui.page = 1; S.redraw && S.redraw(); });
    }

    // ---- Fariimaha + Email + WhatsApp ----
    function vMessages() {
        listView({
            id: 'messages',
            intro: 'Fariimaha macaamiisha. Guji <b>Ka jawaab</b> si aad ugu jawaabto, ama <b>Archive</b> marka la dhammeeyo.',
            rows: () => mine(S.messages, true).filter(m => !m.is_archived),
            search: m => [m.name, m.email, m.wa_phone, m.subject, m.message, m.policy_type].join(' '),
            statuses: [['unread', 'Aan la akhrin'], ['read', 'La akhriyay'], ['unreplied', 'Aan la jawaabin'], ['replied', 'La jawaabay']],
            statusFn: (m, v) => v === 'unread' ? !m.is_read : v === 'read' ? !!m.is_read : v === 'unreplied' ? !m.reply_count : m.reply_count > 0,
            rowCls: m => m.is_read ? '' : 'bg-blue-500/[0.04]',
            columns: () => [
                {
                    h: 'Macmiilka',
                    cell: m => `
                        <p class="${m.is_read ? 'font-semibold' : 'font-extrabold'}">
                            ${!m.is_read ? '<span class="inline-block w-2 h-2 rounded-full bg-blue-400 mr-2"></span>' : ''}${esc(m.name)}
                        </p>
                        ${m.email ? `
                            <a href="${mailtoUrl(m.email, 'Re: ' + (m.subject || 'Amaan Insurance'), 'Salaan ' + m.name.split(' ')[0] + ',\n\nWaad ku mahadsan tahay inaad la soo xiriirtay Amaan Insurance.\n\n')}" title="Toos ugu fur Email App (mailto)" class="inline-flex items-center gap-1 mt-1 text-xs text-sky-400 hover:text-sky-300 font-medium">
                                ${ic(ICON.mail, 12)} ${esc(m.email)}
                            </a>` : '<span class="text-xs text-neutral-500">Email ma jiro</span>'}
                    `
                },
                ...(!SCOPE ? [{ h: 'Qeybta', cell: m => typeBadge(m.policy_type) }] : []),
                { h: 'Fariinta', cell: m => `${m.subject ? `<p class="text-xs font-bold text-neutral-200 mb-0.5">${esc(trunc(m.subject, 50))}</p>` : ''}<p class="max-w-md text-neutral-300">${esc(trunc(m.message, 100))}</p>` },
                {
                    h: 'WhatsApp',
                    cell: m => {
                        const cleanP = waNumber(m.wa_phone);
                        if (!cleanP) return '<span class="text-xs text-neutral-500">Lambar ma jiro</span>';
                        const quickWa = waUrl(cleanP, `Salaan ${m.name.split(' ')[0]}, waad ku mahadsan tahay inaad la soo xiriirtay Amaan Insurance. Waxaan kaaga soo jawaabaynaa fariintaadii ku saabsanayd: "${trunc(m.message, 60)}"`);
                        return `
                            <div class="flex items-center gap-2">
                                <span class="text-xs font-mono text-neutral-300">${esc(m.wa_phone)}</span>
                                <a href="${quickWa}" target="_blank" rel="noopener" title="Toos u fur WhatsApp (wa.me)" class="px-2 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25 text-[11px] font-bold inline-flex items-center gap-1 transition">
                                    ${ic(ICON.chat, 12)} WhatsApp
                                </a>
                            </div>`;
                    }
                },
                { h: 'Taariikh', cell: m => fmtDate(m.created_at), cls: 'whitespace-nowrap text-xs text-neutral-400' },
                { h: 'Xaalad', cell: m => `<div class="flex flex-col gap-1 items-start">${m.reply_count ? `<span class="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-emerald-500/10 text-emerald-400 border-emerald-500/30">${m.reply_count} jawaab</span>` : '<span class="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-amber-500/10 text-amber-400 border-amber-500/30">Sugaya</span>'}<span class="text-[10px] ${m.is_read ? 'text-neutral-500' : 'text-sky-400 font-bold'}">${m.is_read ? 'La akhriyay' : 'Cusub (Unread)'}</span></div>` },
                { h: 'Ficil', cell: m => `<div class="flex flex-wrap gap-1.5">
                    <button data-act="thread" data-id="${m.id}" class="${BTN_GHOST}">${ic(ICON.chat, 14)} Ka jawaab</button>
                    <button data-act="toggleread" data-id="${m.id}" class="${BTN_GHOST}" title="Beddel Read/Unread">${m.is_read ? 'Unread' : 'Read'}</button>
                    <button data-act="archivemsg" data-id="${m.id}" class="px-2.5 py-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 text-xs font-bold transition" title="U dir Archived Messages">Archive</button>
                </div>` }
            ],
            empty: 'Fariin cusub ma jirto.'
        });
    }

    // ---- Archived / Completed Messages ----
    function vArchivedMessages() {
        const ui = S.ui.archived = S.ui.archived || { q: '', status: '', type: '', date: '', page: 1 };
        listView({
            id: 'archived',
            intro: 'Fariimaha la dhammeystiray ama la kaydiyay (Archived). Waad soo celin kartaa ama tirtiri kartaa.',
            rows: () => mine(S.messages, true).filter(m => m.is_archived && (!ui.date || String(m.archived_at || m.created_at || '').slice(0, 10) === ui.date)),
            search: m => [m.name, m.wa_phone, m.phone, m.email, m.subject, m.message].join(' '),
            actions: `<input id="archDateFilter" type="date" value="${esc(ui.date)}" class="${INPUT} !w-auto" title="Filter by date">`,
            columns: () => [
                { h: '#', cell: m => m.id, cls: 'text-neutral-500' },
                { h: 'Macmiilka', cell: m => `<p class="font-bold">${esc(m.name)}</p><p class="text-xs text-neutral-500">${esc(m.wa_phone || m.email || '—')}</p>` },
                ...(!SCOPE ? [{ h: 'Qeybta', cell: m => typeBadge(m.policy_type) }] : []),
                { h: 'Fariinta', cell: m => `<p class="max-w-md text-neutral-300">${esc(trunc(m.message, 90))}</p>` },
                { h: 'La kaydiyay', cell: m => fmtDate(m.archived_at || m.created_at), cls: 'whitespace-nowrap text-xs text-neutral-400' },
                {
                    h: 'Ficil', cell: m => `<div class="flex flex-wrap gap-1.5">
                        <button data-act="thread" data-id="${m.id}" class="${BTN_GHOST}">${ic(ICON.chat, 14)} Eeg</button>
                        <button data-act="restoremsg" data-id="${m.id}" class="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 text-xs font-bold transition">Soo celi</button>
                        <button data-act="delmsg" data-id="${m.id}" class="px-2.5 py-1.5 rounded-lg bg-red-500/15 text-red-300 hover:bg-red-500/25 text-xs font-bold transition">Tirtir</button>
                    </div>`
                }
            ],
            empty: 'Fariin la archive gareeyay ma jirto.'
        });
        const df = $('archDateFilter');
        if (df) df.addEventListener('change', () => { ui.date = df.value; ui.page = 1; S.redraw && S.redraw(); });
    }

    async function setMsgArchive(id, archived) {
        try {
            const up = await api('/messages/' + id, { method: 'PUT', body: { archived } });
            const msg = S.messages.find(x => x.id === id);
            if (msg) Object.assign(msg, up);
            updateBadge();
            toast(archived ? '✅ Fariinta waxaa loo diray Archived Messages.' : '✅ Fariinta waa la soo celiyay.');
            route();
        } catch (e) { toast(e.message, false); }
    }

    async function deleteMsg(id) {
        if (!window.confirm('Ma hubtaa inaad si joogto ah u tirtirto fariintan?')) return;
        try {
            await api('/messages/' + id, { method: 'DELETE' });
            S.messages = S.messages.filter(x => x.id !== id);
            updateBadge();
            toast('🗑️ Fariinta waa la tirtiray.');
            route();
        } catch (e) { toast(e.message, false); }
    }

    const CHANNEL_LABEL = {
        email: 'Email (SMTP)',
        email_link: 'Email App (mailto)',
        whatsapp: 'WhatsApp (API)',
        whatsapp_link: 'WhatsApp (wa.me)',
        direct: 'Direct Dashboard Reply',
        note: 'Qoraal gudaha ah',
        auto_reply: 'Otomaatig (Auto-Reply)'
    };
    async function toggleMsgRead(id) {
        const msg = S.messages.find(x => x.id === id);
        if (!msg) return;
        try {
            const up = await api('/messages/' + id, { method: 'PUT', body: { read: !msg.is_read } });
            msg.is_read = up.is_read;
            updateBadge();
            if (S.view === 'messages' && S.redraw) S.redraw();
            toast(msg.is_read ? '✅ Fariinta waxaa loo calaamadeeyay Read.' : '✅ Fariinta waxaa loo calaamadeeyay Unread.');
        } catch (e) { toast(e.message, false); }
    }

    async function openThread(id) {
        const msg = S.messages.find(x => x.id === id);
        if (!msg) return toast('Fariinta lama helin.', false);
        const m = openModal(`<div class="p-12 text-center text-sm text-neutral-400">Waa la soo rarayaa...</div>`, true);
        let replies = [];
        try { replies = await api(`/messages/${id}/replies`); } catch (e) { m.close(); return toast(e.message, false); }

        if (!msg.is_read) {
            api('/messages/' + id, { method: 'PUT', body: { read: true } }).then(() => { msg.is_read = true; updateBadge(); if (S.view === 'messages' && S.redraw) S.redraw(); }).catch(() => { });
        }

        const first = String(msg.name || '').split(' ')[0];
        const chips = [
            `Salaan ${first}, mahadsanid inaad la soo xiriirtay Amaan Insurance. `,
            `Salaan ${first}, codsigaaga waa nala gaaray. Kooxdayadu waxay kula soo xiriiri doontaa dhawaan.`,
            `Salaan ${first}, fadlan noo soo dir lambarka polisigaaga si aan kuu caawino.`
        ];
        const bubbles = () => `
            <div class="flex"><div class="max-w-[85%] rounded-2xl rounded-tl-sm bg-neutral-800 px-4 py-3">
                <p class="text-sm whitespace-pre-wrap break-words">${esc(msg.message)}</p>
                <p class="text-[11px] text-neutral-500 mt-1.5">${esc(msg.name)} • ${fmtDate(msg.created_at)}</p></div></div>
            ${replies.map(r => `<div class="flex justify-end"><div class="max-w-[85%] rounded-2xl rounded-tr-sm bg-blue-600/25 border border-blue-500/30 px-4 py-3">
                ${r.subject ? `<p class="text-[11px] font-bold text-blue-300 mb-1">${esc(r.subject)}</p>` : ''}
                <p class="text-sm whitespace-pre-wrap break-words">${esc(r.body)}</p>
                <p class="text-[11px] text-blue-200/70 mt-1.5">${esc(r.user_name || 'Kooxda')} • ${fmtDate(r.created_at)} • ${CHANNEL_LABEL[r.channel] || r.channel}
                ${r.wa_status === 'sent' ? ' • ✅ WhatsApp la diray' : r.wa_status === 'opened' ? ' • 📱 wa.me la furay' : r.wa_status === 'failed' ? ' • ❌ ' + esc(r.wa_error || 'fashilmay') : ''}
                ${r.email_status === 'Sent' ? ' • ✅ Email la diray' : r.email_status === 'opened' ? ' • ✉️ mailto la furay' : r.email_status === 'Failed' ? ' • ❌ ' + esc(r.email_error || 'Email fashilmay') : ''}</p></div></div>`).join('')}`;

        const phoneFromPol = (S.policies.find(p => p.email && msg.email && p.email.toLowerCase() === msg.email.toLowerCase())?.phone) || '';
        const finalMsgPhone = msg.wa_phone || phoneFromPol;

        m.el.firstElementChild.innerHTML = `
            ${modalHead(`${esc(msg.name)}`, `${esc(msg.email || 'Email ma jiro')} • ${esc(finalMsgPhone || 'Telefoon ma jiro')} • ${esc(msg.policy_type || 'Guud')}`)}
            <div class="p-6 space-y-5">
                <div id="tthread" class="space-y-3 max-h-[36vh] overflow-y-auto pr-1">${bubbles()}</div>
                <div class="border-t border-neutral-800 pt-4 space-y-3">
                    <div class="flex flex-wrap gap-2">
                        <button type="button" data-tmode="whatsapp" class="px-3.5 py-2 rounded-xl text-xs font-bold border border-emerald-500 bg-emerald-500/15 text-emerald-300 inline-flex items-center gap-1.5">${ic(ICON.chat, 14)} Ka Jawaab WhatsApp</button>
                        <button type="button" data-tmode="email" class="px-3.5 py-2 rounded-xl text-xs font-bold border border-neutral-800 text-neutral-400 hover:border-blue-500/40 inline-flex items-center gap-1.5">${ic(ICON.mail, 14)} Ka Jawaab Email</button>
                        <button type="button" data-tmode="note" class="px-3.5 py-2 rounded-xl text-xs font-bold border border-neutral-800 text-neutral-300 hover:border-neutral-600 inline-flex items-center gap-1.5">📝 Qoraal Gudaha ah</button>
                    </div>
                    <div class="flex flex-wrap gap-2">${chips.map(c => `<button type="button" data-act="chip" data-text="${esc(c)}" class="px-3 py-1.5 rounded-full border border-neutral-800 hover:border-blue-500/40 text-[11px] text-neutral-400 hover:text-blue-300 transition">${esc(trunc(c, 38))}</button>`).join('')}</div>
                    
                    <div id="tEmailFields" class="hidden grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label for="tEmailTo" class="block text-xs font-semibold text-neutral-400 mb-1">Email-ka Macmiilka</label>
                            <input id="tEmailTo" type="email" value="${esc(msg.email || '')}" placeholder="macmiil@example.com" class="${INPUT}">
                            <p class="text-[11px] ${msg.email ? 'text-emerald-400' : 'text-amber-400'} mt-1">${msg.email ? '✅ Email-ka macmiilka si toos ah ayaa database-ka looga soo qaaday.' : 'Macmiilku email ma laha — fadlan email-kiisa geli.'}</p>
                        </div>
                        <div>
                            <label for="tEmailSubj" class="block text-xs font-semibold text-neutral-400 mb-1">Cinwaanka (Subject)</label>
                            <input id="tEmailSubj" type="text" value="${esc('Re: ' + (msg.subject || 'Fariintaada Amaan Insurance'))}" class="${INPUT}">
                        </div>
                    </div>

                    <div id="tWaFields">
                        <label for="tPhone" class="block text-xs font-semibold text-neutral-300 mb-1.5">Lambarka Macmiilka (WhatsApp / Telefoon)</label>
                        <input id="tPhone" type="tel" value="${esc(finalMsgPhone)}" placeholder="+252 61 429 9319" class="${INPUT}">
                        <p class="text-[11px] ${finalMsgPhone ? 'text-emerald-400' : 'text-amber-400'} mt-1">${finalMsgPhone ? '✅ Lambarka macmiilka si toos ah ayaa database-ka looga soo qaaday.' : 'Macmiilku lambar ma laha — fadlan lambarkiisa geli.'}</p>
                    </div>

                    <textarea id="tBody" rows="4" placeholder="Qor jawaabta macmiilka..." class="${INPUT}"></textarea>
                    
                    <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <p id="tTipText" class="text-[11px] text-neutral-400">💡 <b>Fur WhatsApp:</b> Wuxuu toos u furayaa WhatsApp isagoo lambarka macmiilka iyo fariinta wada wata.</p>
                        <div class="flex flex-wrap justify-end gap-2" id="tActions"></div>
                    </div>
                    <div id="tErr" class="hidden p-3 rounded-xl text-xs font-semibold bg-red-500/15 text-red-300 border border-red-500/40"></div>
                </div>
            </div>`;
        const box = $('tthread'); box.scrollTop = box.scrollHeight;

        let tMode = 'whatsapp';
        const syncMode = () => {
            m.el.querySelectorAll('[data-tmode]').forEach(b => {
                const on = b.dataset.tmode === tMode;
                b.className = 'px-3.5 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition ' +
                    (on ? (tMode === 'whatsapp' ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300' : 'border-blue-500 bg-blue-500/15 text-blue-300')
                        : 'border-neutral-800 text-neutral-400 hover:border-neutral-600');
            });
            $('tEmailFields').classList.toggle('hidden', tMode !== 'email');
            $('tWaFields').classList.toggle('hidden', tMode !== 'whatsapp');
            const act = $('tActions');
            const tip = $('tTipText');
            if (tMode === 'email') {
                if (tip) tip.innerHTML = '💡 <b>Email App:</b> Wuxuu toos ugu furayaa computer-kaaga (Outlook / Mail / Thunderbird). <b>Gmail:</b> Wuxuu toos u furayaa Gmail Web.';
                act.innerHTML = `
                    <button type="button" data-send="email_link" class="${BTN}">${ic(ICON.mail, 14)} Fur Email App (mailto)</button>
                    <button type="button" data-send="gmail_link" class="${BTN_GHOST}">${ic(ICON.mail, 14)} Fur Gmail Web</button>
                    <button type="button" data-send="direct" class="${BTN_GHOST}">Keydi Jawaabta (Direct)</button>
                    ${Boolean(S.integrations?.email?.configured) ? `<button type="button" data-send="email" class="${BTN_GHOST}">${ic(ICON.send, 14)} Dir Email (SMTP)</button>` : ''}`;
            } else if (tMode === 'whatsapp') {
                if (tip) tip.innerHTML = '💡 <b>Fur WhatsApp:</b> Wuxuu toos lambarka macmiilka (+252...) iyo qoraalka aad diyaarisay ugu dhex-furayaa WhatsApp (Web / Desktop).';
                act.innerHTML = `
                    <button type="button" data-send="whatsapp_link" class="${BTN}">${ic(ICON.chat, 14)} Fur WhatsApp (wa.me / Desktop)</button>
                    <button type="button" data-send="direct" class="${BTN_GHOST}">${ic(ICON.send, 14)} Dir Jawaabta (Direct Dashboard)</button>
                    ${S.waAuto ? `<button type="button" data-send="whatsapp" class="${BTN_GHOST}">${ic(ICON.send, 14)} Dir WhatsApp (API)</button>` : ''}`;
            } else {
                if (tip) tip.innerHTML = '💡 <b>Qoraal Gudaha ah:</b> Xasuusin maamulka u gaar ah oo aan macmiilka loo dirayn.';
                act.innerHTML = `<button type="button" data-send="note" class="${BTN}">Keydi Qoraalka Gudaha</button>`;
            }
            act.querySelectorAll('[data-send]').forEach(btn => btn.addEventListener('click', () => sendReply(btn.dataset.send)));
        };

        async function sendReply(channel) {
            const body = $('tBody').value.trim(), phone = $('tPhone').value.trim(), err = $('tErr');
            const to_email = $('tEmailTo')?.value.trim() || '', subject = $('tEmailSubj')?.value.trim() || '';
            err.classList.add('hidden');
            const fail = t => { err.textContent = t; err.classList.remove('hidden'); };
            if (!body) return fail('Qor jawaabta marka hore.');

            if (channel === 'whatsapp_link') {
                const cleanWa = waNumber(phone);
                if (!cleanWa) return fail('Geli lambar WhatsApp oo sax ah (tusaale: +252 61 429 9319 ama 061 429 9319).');
                const targetUrl = waUrl(cleanWa, body);
                window.open(targetUrl, '_blank');
                $('tActions').querySelectorAll('[data-send]').forEach(b => b.disabled = true);
                try {
                    const r = await api(`/messages/${id}/reply`, { method: 'POST', body: { body, channel: 'whatsapp_link', phone: cleanWa } });
                    replies.push(r.reply); msg.reply_count = (msg.reply_count || 0) + 1; msg.is_read = true;
                    msg.wa_phone = cleanWa;
                    $('tthread').innerHTML = bubbles();
                    $('tthread').scrollTop = $('tthread').scrollHeight;
                    $('tBody').value = '';
                    toast('✅ WhatsApp waa la furay (wa.me), fariintana waa la keydiyay.');
                    updateBadge(); if (S.view === 'messages' && S.redraw) S.redraw();
                } catch (e) { fail(e.message); }
                $('tActions').querySelectorAll('[data-send]').forEach(b => b.disabled = false);
                return;
            }

            if (channel === 'email_link') {
                if (!to_email || !isEmail(to_email)) return fail('Geli email sax ah oo macmiilka ah.');
                const targetUrl = mailtoUrl(to_email, subject, body);
                window.location.href = targetUrl;
                $('tActions').querySelectorAll('[data-send]').forEach(b => b.disabled = true);
                try {
                    const r = await api(`/messages/${id}/reply`, { method: 'POST', body: { body, channel: 'email_link', to_email, subject } });
                    replies.push(r.reply); msg.reply_count = (msg.reply_count || 0) + 1; msg.is_read = true;
                    $('tthread').innerHTML = bubbles();
                    $('tthread').scrollTop = $('tthread').scrollHeight;
                    $('tBody').value = '';
                    toast('✅ Email application-kaaga ayaa la furay (mailto), jawaabtana waa la keydiyay.');
                    updateBadge(); if (S.view === 'messages' && S.redraw) S.redraw();
                } catch (e) { fail(e.message); }
                $('tActions').querySelectorAll('[data-send]').forEach(b => b.disabled = false);
                return;
            }

            if (channel === 'gmail_link') {
                if (!to_email || !isEmail(to_email)) return fail('Geli email sax ah oo macmiilka ah.');
                const targetUrl = gmailUrl(to_email, subject, body);
                window.open(targetUrl, '_blank');
                $('tActions').querySelectorAll('[data-send]').forEach(b => b.disabled = true);
                try {
                    const r = await api(`/messages/${id}/reply`, { method: 'POST', body: { body, channel: 'email_link', to_email, subject } });
                    replies.push(r.reply); msg.reply_count = (msg.reply_count || 0) + 1; msg.is_read = true;
                    $('tthread').innerHTML = bubbles();
                    $('tthread').scrollTop = $('tthread').scrollHeight;
                    $('tBody').value = '';
                    toast('✅ Gmail Web waa la furay, jawaabtana waa la keydiyay.');
                    updateBadge(); if (S.view === 'messages' && S.redraw) S.redraw();
                } catch (e) { fail(e.message); }
                $('tActions').querySelectorAll('[data-send]').forEach(b => b.disabled = false);
                return;
            }

            if (channel === 'email' && !isEmail(to_email)) return fail('Geli email sax ah oo macmiilka ah.');
            if (channel === 'whatsapp' && !waNumber(phone)) return fail('Geli lambar WhatsApp oo sax ah.');

            $('tActions').querySelectorAll('[data-send]').forEach(b => b.disabled = true);
            try {
                const r = await api(`/messages/${id}/reply`, { method: 'POST', body: { body, channel, phone, to_email, subject } });
                replies.push(r.reply); msg.reply_count = (msg.reply_count || 0) + 1; msg.is_read = true;
                if (!msg.wa_phone && waNumber(phone)) msg.wa_phone = waNumber(phone);
                $('tthread').innerHTML = bubbles();
                $('tthread').scrollTop = $('tthread').scrollHeight;
                if (r.reply.wa_status === 'failed') fail('WhatsApp ma dirin: ' + (r.reply.wa_error || 'khalad'));
                else if (r.reply.email_status === 'Failed') fail('Email ma dirin: ' + (r.reply.email_error || 'SMTP khalad'));
                else {
                    $('tBody').value = '';
                    toast(channel === 'note' ? '✅ Qoraalka gudaha waa la keydiyay.' : channel === 'email' ? '✅ Email-ka si guul leh ayaa loo diray.' : channel === 'whatsapp' ? '✅ WhatsApp waa la diray.' : '✅ Jawaabta toos ayaa loo diiwaangeliyay macmiilka.');
                }
                updateBadge(); if (S.view === 'messages' && S.redraw) S.redraw();
            } catch (e) { fail(e.message); }
            $('tActions').querySelectorAll('[data-send]').forEach(b => b.disabled = false);
        }

        m.el.querySelectorAll('[data-tmode]').forEach(b => b.addEventListener('click', () => { tMode = b.dataset.tmode; syncMode(); }));
        syncMode();
    }

    // ---- Lacag-bixinta (SoomarPay + Admin Management) ----
    function vPayments() {
        const ui = S.ui.payments = S.ui.payments || { q: '', status: '', type: '', method: '', page: 1 };
        const methods = ['EVC Plus', 'Zaad', 'Sahal', 'eDahab', 'Premier Wallet', 'Visa', 'MasterCard', 'Mastercard', 'Bank Transfer', 'Cash', 'Jeeb'];
        listView({
            id: 'payments',
            intro: 'Maamulka lacag-bixinta SoomarPay, diiwaangelinta gacanta, iyo rasiidhada. Lacagaha la kaydiyey waxaa laga helaa <b>Archived Payments</b>.',
            rows: () => mine(S.payments).filter(p => !p.is_archived && !p.is_deleted && (!ui.method || p.payment_method === ui.method)),
            search: p => [
                p.sender_name, p.email, p.phone_or_card, p.payment_method,
                p.transaction_ref, p.gateway_transaction_id, p.invoice_number, p.receipt_number,
                p.customer_number, p.policy_id ? `POL-${String(p.policy_id).padStart(5, '0')}` : '', p.policy_type, p.payment_source
            ].join(' '),
            statuses: [
                ['Pending', 'Sugaya'], ['Processing', 'Socota'], ['Completed', 'La xaqiijiyey (Verified)'],
                ['Failed', 'Fashilmay'], ['Cancelled', 'La joojiyay'], ['Expired', 'Dhacday']
            ],
            actions: `
                <select id="payMethodFilter" class="${INPUT} !w-auto">
                    <option value="">Dhammaan hababka</option>
                    ${methods.map(m => `<option value="${esc(m)}" ${ui.method === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}
                </select>
                <button data-act="payexport" class="${BTN_GHOST}">${ic(ICON.file, 14)} Dhoofi CSV</button>
                <button data-act="newpayment" class="${BTN}">${ic(ICON.plus, 14)} Diiwaangeli Lacag-bixin</button>`,
            columns: () => [
                { h: '#', cell: p => p.id, cls: 'text-neutral-500' },
                { h: 'Bixiyaha', cell: p => `<p class="font-bold">${esc(p.sender_name)}</p><p class="text-[11px] text-neutral-500">${esc(p.customer_number || p.email || '')}</p>` },
                ...(!SCOPE ? [{ h: 'Nooca', cell: p => typeBadge(p.policy_type) }] : []),
                { h: 'Habka & Nooca', cell: p => `<p>${esc(p.payment_method)}</p><p class="text-[11px] ${p.payment_source === 'manual' ? 'text-blue-400' : 'text-neutral-500'}">${p.payment_source === 'manual' ? 'Manual Entry' : 'Gateway'}</p>` },
                { h: 'Qaddar', cell: p => `<b>${money(p.amount)}</b> <span class="text-[10px] text-neutral-500">${esc(p.currency || 'USD')}</span>` },
                { h: 'Tixraac / Invoice', cell: p => `<p class="font-mono text-xs text-neutral-300">${esc(p.gateway_transaction_id || p.transaction_ref || '—')}</p><p class="font-mono text-[11px] text-neutral-500">${esc(p.invoice_number || '')}</p>` },
                { h: 'Taariikh', cell: p => fmtDate(p.paid_at || p.created_at), cls: 'whitespace-nowrap text-xs text-neutral-400' },
                { h: 'Xaalad', cell: p => `${badge(p.status)}${p.is_sandbox ? '<span class="block text-[10px] text-amber-400 mt-0.5">SANDBOX</span>' : ''}` },
                {
                    h: 'Ficil', cell: p => `<div class="flex flex-wrap items-center gap-1.5">
                        <button data-act="paydetail" data-id="${p.id}" class="${BTN_GHOST} !px-2.5 !py-1.5 !text-xs">Faahfaahin</button>
                        ${p.status !== 'Completed' && p.status !== 'Cancelled' && p.payment_source !== 'manual' ? `<button data-act="payverify" data-id="${p.id}" class="px-2.5 py-1.5 rounded-lg bg-blue-500/15 text-blue-300 hover:bg-blue-500/25 text-xs font-bold transition">Hubi</button>` : ''}
                        ${p.status !== 'Cancelled' ? `<button data-act="paycancel" data-id="${p.id}" class="px-2.5 py-1.5 rounded-lg bg-red-500/15 text-red-300 hover:bg-red-500/25 text-xs font-bold transition">Cancel</button>` : ''}
                        <button data-act="payarchive" data-id="${p.id}" class="px-2.5 py-1.5 rounded-lg bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 text-xs font-bold transition">Archive</button>
                    </div>`
                }
            ],
            empty: 'Lacag-bixin wali lama helin.'
        });
        const mf = $('payMethodFilter');
        if (mf) mf.addEventListener('change', () => { ui.method = mf.value; ui.page = 1; S.redraw && S.redraw(); });
    }

    function vArchivedPayments() {
        const ui = S.ui.archived_payments = S.ui.archived_payments || { q: '', status: '', type: '', page: 1 };
        const canDel = isSuper() || (S.user?.permissions || []).includes('users.manage');
        listView({
            id: 'archived_payments',
            intro: 'Lacag-bixinaha la keydiyey (Archived Payments). Waxaad dib ugu soo celin kartaa liiska caadiga ah ama ka arki kartaa faahfaahinta.',
            rows: () => mine(S.payments).filter(p => p.is_archived && !p.is_deleted),
            search: p => [
                p.sender_name, p.email, p.customer_number, p.payment_method,
                p.transaction_ref, p.invoice_number, p.archived_by_name, p.policy_type
            ].join(' '),
            statuses: [
                ['Pending', 'Sugaya'], ['Completed', 'La xaqiijiyey'], ['Failed', 'Fashilmay'], ['Cancelled', 'La joojiyay']
            ],
            columns: () => [
                { h: '#', cell: p => p.id, cls: 'text-neutral-500' },
                { h: 'Macmiilka', cell: p => `<p class="font-bold">${esc(p.sender_name)}</p><p class="text-[11px] text-neutral-500">${esc(p.customer_number || p.email || '')}</p>` },
                { h: 'Tixraac / Invoice', cell: p => `<p class="font-mono text-xs text-neutral-300">${esc(p.transaction_ref || '—')}</p><p class="font-mono text-[11px] text-neutral-500">${esc(p.invoice_number || '')}</p>` },
                { h: 'Qaddar', cell: p => `<b>${money(p.amount)}</b> <span class="text-[10px] text-neutral-500">${esc(p.currency || 'USD')}</span>` },
                { h: 'Habka', cell: p => esc(p.payment_method) },
                { h: 'Taariikhda Bixinta', cell: p => fmtDate(p.paid_at || p.created_at), cls: 'text-xs text-neutral-400 whitespace-nowrap' },
                { h: 'Archive-ka', cell: p => `<p class="text-xs text-neutral-300">${esc(p.archived_by_name || 'Admin')}</p><p class="text-[11px] text-neutral-500">${fmtDate(p.archived_at)}</p>` },
                { h: 'Xaalad', cell: p => badge(p.status) },
                {
                    h: 'Ficil', cell: p => `<div class="flex flex-wrap items-center gap-1.5">
                        <button data-act="paydetail" data-id="${p.id}" class="${BTN_GHOST} !px-2.5 !py-1.5 !text-xs">View Details</button>
                        <button data-act="payrestore" data-id="${p.id}" class="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 text-xs font-bold transition">Restore</button>
                        ${canDel ? `<button data-act="paydelete" data-id="${p.id}" class="px-2.5 py-1.5 rounded-lg bg-red-500/15 text-red-300 hover:bg-red-500/25 text-xs font-bold transition">Delete</button>` : ''}
                    </div>`
                }
            ],
            empty: 'Wax lacag-bixin la archive-gareeyey ma jiraan.'
        });
    }

    function openNewPayment() {
        const custOpts = (S.customers || []).map(c => `<option value="${c.id}" data-name="${esc(c.full_name)}" data-email="${esc(c.email || '')}" data-phone="${esc(c.primary_phone || '')}">${esc(c.customer_number)} — ${esc(c.full_name)} (${esc(c.primary_phone || c.email || '')})</option>`).join('');
        const polOpts = mine(S.policies).filter(p => p.status !== 'Cancelled').map(p => `<option value="${p.id}" data-type="${esc(p.policy_type)}" data-name="${esc(p.name)}" data-email="${esc(p.email || '')}" data-phone="${esc(p.phone || '')}" data-amt="${p.premium_amount || 0}">POL-${String(p.id).padStart(5, '0')} — ${esc(p.name)} (${esc(p.policy_type)} • $${p.premium_amount || 0})</option>`).join('');
        const today = new Date().toISOString().slice(0, 10);
        const typeOpts = (SCOPE ? [SCOPE] : TYPES).map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
        const methodOpts = ['EVC Plus', 'Zaad', 'Sahal', 'Visa', 'MasterCard', 'Bank Transfer', 'Cash'].map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join('');

        const m = openModal(`
            ${modalHead('+ Diiwaangeli Lacag-bixin', 'Ku diiwaangeli lacag uu macmiilku bixiyey (Manual Payment)')}
            <form id="npForm" class="p-6 space-y-4 text-xs">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label class="block font-semibold text-neutral-300 mb-1">Dooro Macmiil Diiwaangashan (Ikhtiyaari)</label>
                        <select id="npCustSel" name="customer_id" class="${INPUT}">
                            <option value="">— Macmiil cusub / Gacanta ku qor —</option>
                            ${custOpts}
                        </select>
                    </div>
                    <div>
                        <label class="block font-semibold text-neutral-300 mb-1">Policy Number (Ikhtiyaari)</label>
                        <select id="npPolSel" name="policy_id" class="${INPUT}">
                            <option value="">— Xulo Policy —</option>
                            ${polOpts}
                        </select>
                    </div>
                    <div>
                        <label class="block font-semibold text-neutral-300 mb-1">Magaca Macmiilka *</label>
                        <input id="npName" name="sender_name" type="text" required placeholder="Magaca oo buuxa" class="${INPUT}">
                    </div>
                    <div>
                        <label class="block font-semibold text-neutral-300 mb-1">Telefoon / Email</label>
                        <div class="grid grid-cols-2 gap-2">
                            <input id="npPhone" name="phone_or_card" type="text" placeholder="61xxxxxxx" class="${INPUT}">
                            <input id="npEmail" name="email" type="email" placeholder="email@..." class="${INPUT}">
                        </div>
                    </div>
                    <div>
                        <label class="block font-semibold text-neutral-300 mb-1">Nooca Caymiska *</label>
                        <select id="npType" name="policy_type" required class="${INPUT}">${typeOpts}</select>
                    </div>
                    <div>
                        <label class="block font-semibold text-neutral-300 mb-1">Habka Lacag-bixinta *</label>
                        <select name="payment_method" required class="${INPUT}">${methodOpts}</select>
                    </div>
                    <div>
                        <label class="block font-semibold text-neutral-300 mb-1">Lacagta La Bixiyey *</label>
                        <input id="npAmount" name="amount" type="number" step="0.01" min="0.01" required placeholder="50.00" class="${INPUT}">
                    </div>
                    <div>
                        <label class="block font-semibold text-neutral-300 mb-1">Currency *</label>
                        <select name="currency" class="${INPUT}">
                            <option value="USD">USD ($)</option>
                            <option value="SOS">SOS (Sh.So.)</option>
                            <option value="EUR">EUR (€)</option>
                        </select>
                    </div>
                    <div>
                        <label class="block font-semibold text-neutral-300 mb-1">Transaction Reference *</label>
                        <input name="transaction_ref" type="text" required placeholder="Tusaale: EVC-894210" class="${INPUT}">
                    </div>
                    <div>
                        <label class="block font-semibold text-neutral-300 mb-1">Invoice Number (Auto haddii la dhaafo)</label>
                        <input name="invoice_number" type="text" placeholder="INV-MAN-..." class="${INPUT}">
                    </div>
                    <div>
                        <label class="block font-semibold text-neutral-300 mb-1">Taariikhda Lacag-bixinta *</label>
                        <input name="paid_at" type="date" value="${today}" required class="${INPUT}">
                    </div>
                    <div>
                        <label class="block font-semibold text-neutral-300 mb-1">Xaaladda</label>
                        <select name="status" class="${INPUT}">
                            <option value="Completed">La xaqiijiyey (Verified)</option>
                            <option value="Pending">Sugaya (Pending)</option>
                        </select>
                    </div>
                </div>
                <div>
                    <label class="block font-semibold text-neutral-300 mb-1">Faahfaahin Dheeraad ah</label>
                    <textarea name="notes" rows="2" placeholder="Qoraal kooban oo ku saabsan lacag-bixintan..." class="${INPUT}"></textarea>
                </div>
                <div id="npErr" class="hidden p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 font-semibold"></div>
                <div class="flex justify-end gap-2 pt-2">
                    <button type="button" data-act="closemodal" class="${BTN_GHOST}">Ka Noqo</button>
                    <button type="submit" id="npSub" class="${BTN}">Kaydi Lacag-bixinta</button>
                </div>
            </form>`);

        const cs = m.el.querySelector('#npCustSel');
        const ps = m.el.querySelector('#npPolSel');
        if (cs) cs.addEventListener('change', () => {
            const opt = cs.selectedOptions[0];
            if (!opt || !opt.value) return;
            m.el.querySelector('#npName').value = opt.dataset.name || '';
            m.el.querySelector('#npEmail').value = opt.dataset.email || '';
            m.el.querySelector('#npPhone').value = opt.dataset.phone || '';
        });
        if (ps) ps.addEventListener('change', () => {
            const opt = ps.selectedOptions[0];
            if (!opt || !opt.value) return;
            if (!m.el.querySelector('#npName').value) m.el.querySelector('#npName').value = opt.dataset.name || '';
            if (!m.el.querySelector('#npEmail').value) m.el.querySelector('#npEmail').value = opt.dataset.email || '';
            if (!m.el.querySelector('#npPhone').value) m.el.querySelector('#npPhone').value = opt.dataset.phone || '';
            if (opt.dataset.type) m.el.querySelector('#npType').value = opt.dataset.type;
            if (opt.dataset.amt && Number(opt.dataset.amt) > 0 && !m.el.querySelector('#npAmount').value) {
                m.el.querySelector('#npAmount').value = opt.dataset.amt;
            }
        });

        m.el.querySelector('#npForm').addEventListener('submit', async e => {
            e.preventDefault();
            const err = m.el.querySelector('#npErr'), btn = m.el.querySelector('#npSub');
            err.classList.add('hidden');
            btn.disabled = true;
            try {
                const fd = Object.fromEntries(new FormData(e.target).entries());
                const created = await api('/payments/manual', { method: 'POST', body: fd });
                await loadAll();
                toast(`✅ Lacag-bixinta #${created.id} waa la diiwaangeliyay.`);
                m.close();
                route();
            } catch (ex) {
                err.textContent = ex.message;
                err.classList.remove('hidden');
            } finally { btn.disabled = false; }
        });
    }

    async function cancelPaymentAdmin(id) {
        const p = S.payments.find(x => x.id === id);
        if (!p) return;
        const reason = prompt(`Ma hubtaa inaad joojinayso lacag-bixinta #${id} (${p.sender_name} • ${money(p.amount)})?\nFadlan qor sababta joojinta (ugu yaraan 5 xaraf):`);
        if (reason === null) return;
        if (reason.trim().length < 5) return toast('Sababta joojintu waa inay ahaataa ugu yaraan 5 xaraf.', false);
        try {
            const up = await api(`/payments/${id}/cancel`, { method: 'POST', body: { reason: reason.trim() } });
            Object.assign(p, up);
            await loadAll();
            toast('✅ Lacag-bixinta waa la joojiyay (Cancelled).');
            route();
        } catch (err) { toast(err.message, false); }
    }

    async function archivePaymentAdmin(id) {
        const p = S.payments.find(x => x.id === id);
        if (!p) return;
        if (!confirm(`Ma archive-gareynaysaa lacag-bixinta #${id} (${p.sender_name})? Waxay u guuri doontaa Archived Payments.`)) return;
        try {
            const up = await api(`/payments/${id}/archive`, { method: 'POST' });
            Object.assign(p, up);
            await loadAll();
            toast('✅ Lacag-bixinta waxaa loo raray Archived Payments.');
            route();
        } catch (err) { toast(err.message, false); }
    }

    async function restorePaymentAdmin(id) {
        const p = S.payments.find(x => x.id === id);
        if (!p) return;
        try {
            const up = await api(`/payments/${id}/restore`, { method: 'POST' });
            Object.assign(p, up);
            await loadAll();
            toast('✅ Lacag-bixinta dib ayaa loogu soo celiyay liiska caadiga ah.');
            route();
        } catch (err) { toast(err.message, false); }
    }

    async function deletePaymentAdmin(id) {
        const p = S.payments.find(x => x.id === id);
        if (!p) return;
        const reason = prompt(`XAQIJI TIRTIRIDDA: Ma hubtaa inaad tirtirayso lacag-bixinta #${id} (${p.sender_name})?\nFadlan qor sababta rasmiga ah (ugu yaraan 5 xaraf):`);
        if (reason === null) return;
        if (reason.trim().length < 5) return toast('Sababta tirtiriddu waa inay ahaataa ugu yaraan 5 xaraf.', false);
        try {
            await api(`/payments/${id}`, { method: 'DELETE', body: { reason: reason.trim() } });
            S.payments = S.payments.filter(x => x.id !== id);
            await loadAll();
            toast('✅ Lacag-bixinta si ammaan ah ayaa loo tirtiray (Audit log waa la keydiyay).');
            route();
        } catch (err) { toast(err.message, false); }
    }

    function openPayDetail(id) {
        const p = S.payments.find(x => x.id === id);
        if (!p) return;
        const canDel = isSuper() || (S.user?.permissions || []).includes('users.manage');
        const m = openModal(`
            ${modalHead(`Lacag-bixin #${p.id}`, `${p.sender_name} • ${money(p.amount)} ${p.currency || 'USD'} • ${p.payment_source === 'manual' ? 'Manual Entry' : 'Gateway'}`)}
            <div class="p-6 space-y-5 text-xs">
                <div class="grid grid-cols-2 gap-3 bg-neutral-950 p-4 rounded-2xl border border-neutral-800">
                    <div><span class="text-neutral-500 block">Invoice No.</span><b class="font-mono">${esc(p.invoice_number || '—')}</b></div>
                    <div><span class="text-neutral-500 block">Policy No.</span><b>${p.policy_id ? `POL-${String(p.policy_id).padStart(5, '0')}` : '—'}</b></div>
                    <div><span class="text-neutral-500 block">Customer ID</span><b>${esc(p.customer_number || (p.customer_id ? `CUS-${String(p.customer_id).padStart(5, '0')}` : '—'))}</b></div>
                    <div><span class="text-neutral-500 block">Source</span><b>${p.payment_source === 'manual' ? 'Manual (Admin)' : 'SoomarPay Gateway'}</b></div>
                    <div><span class="text-neutral-500 block">Payment Ref</span><b class="font-mono">${esc(p.transaction_ref || '—')}</b></div>
                    <div><span class="text-neutral-500 block">Gateway Tx ID</span><b class="font-mono">${esc(p.gateway_transaction_id || '—')}</b></div>
                    <div><span class="text-neutral-500 block">Receipt No.</span><b class="font-mono text-emerald-400">${esc(p.receipt_number || '—')}</b></div>
                    <div><span class="text-neutral-500 block">Xaalad</span>${badge(p.status)}</div>
                    <div><span class="text-neutral-500 block">Paid At</span><b>${fmtDate(p.paid_at || p.created_at)}</b></div>
                    <div><span class="text-neutral-500 block">Archive Status</span><b>${p.is_archived ? `Archived (${esc(p.archived_by_name || 'Admin')})` : 'Firfircoon'}</b></div>
                </div>
                ${p.notes ? `<div class="p-3 rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-300"><b>Faahfaahin:</b> ${esc(p.notes)}</div>` : ''}
                ${p.cancel_reason ? `<div class="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300"><b>Sababta Joojinta:</b> ${esc(p.cancel_reason)} (${esc(p.cancelled_by_name || 'Admin')} • ${fmtDate(p.cancelled_at)})</div>` : ''}
                ${p.failure_reason ? `<div class="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300"><b>Sababta:</b> ${esc(p.failure_reason)}</div>` : ''}
                ${p.override_reason ? `<div class="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300"><b>Admin Override:</b> ${esc(p.override_reason)}</div>` : ''}
                <div class="flex flex-wrap gap-2 border-t border-neutral-800 pt-4">
                    ${p.status !== 'Completed' && p.status !== 'Cancelled' && p.payment_source !== 'manual' ? `<button type="button" id="mdlVerifyBtn" class="${BTN}">🔄 Xaqiiji SoomarPay</button>` : ''}
                    ${p.status !== 'Cancelled' ? `<button type="button" id="mdlCancelBtn" class="px-3.5 py-2 rounded-xl bg-red-500/15 text-red-300 hover:bg-red-500/25 font-bold">Cancel Payment</button>` : ''}
                    ${!p.is_archived ? `<button type="button" id="mdlArchBtn" class="px-3.5 py-2 rounded-xl bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 font-bold">Archive</button>` : `<button type="button" id="mdlRestBtn" class="px-3.5 py-2 rounded-xl bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 font-bold">Restore</button>`}
                    ${canDel ? `<button type="button" id="mdlDelBtn" class="px-3.5 py-2 rounded-xl bg-red-600/20 text-red-300 hover:bg-red-600/30 font-bold">Delete</button>` : ''}
                </div>
                ${p.status !== 'Completed' && p.status !== 'Cancelled' ? `
                <div class="border-t border-neutral-800 pt-4 space-y-3">
                    <form id="mdlOverrideForm" class="space-y-2">
                        <p class="font-bold text-neutral-300">Maamule Override (Haddii lacagta gacanta lagu xaqiijiyay):</p>
                        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <select name="status" class="${INPUT}">
                                ${['Pending', 'Processing', 'Completed', 'Failed', 'Cancelled', 'Expired'].map(s => `<option value="${s}" ${p.status === s ? 'selected' : ''}>${STATUS_LABEL[s] || s}</option>`).join('')}
                            </select>
                            <input name="override_reason" type="text" required minlength="5" placeholder="Sababta rasmiga ah (ugu yaraan 5 xaraf)..." class="${INPUT} sm:col-span-2">
                        </div>
                        <button type="submit" class="${BTN_GHOST}">Kaydi Beddelka Maamulka</button>
                    </form>
                </div>` : ''}
            </div>`, true);

        const vb = m.el.querySelector('#mdlVerifyBtn');
        if (vb) vb.addEventListener('click', () => { m.close(); verifyPaymentAdmin(id); });
        const cb = m.el.querySelector('#mdlCancelBtn');
        if (cb) cb.addEventListener('click', () => { m.close(); cancelPaymentAdmin(id); });
        const ab = m.el.querySelector('#mdlArchBtn');
        if (ab) ab.addEventListener('click', () => { m.close(); archivePaymentAdmin(id); });
        const rb = m.el.querySelector('#mdlRestBtn');
        if (rb) rb.addEventListener('click', () => { m.close(); restorePaymentAdmin(id); });
        const db = m.el.querySelector('#mdlDelBtn');
        if (db) db.addEventListener('click', () => { m.close(); deletePaymentAdmin(id); });
        const of = m.el.querySelector('#mdlOverrideForm');
        if (of) of.addEventListener('submit', async e => {
            e.preventDefault();
            const fd = new FormData(of);
            try {
                const up = await api('/payments/' + id, {
                    method: 'PUT',
                    body: { status: fd.get('status'), override_reason: fd.get('override_reason') }
                });
                Object.assign(p, up);
                toast('✅ Lacag-bixinta waa la cusboonaysiiyay.');
                m.close();
                route();
            } catch (err) { toast(err.message, false); }
        });
    }

    async function verifyPaymentAdmin(id) {
        const p = S.payments.find(x => x.id === id);
        if (!p) return;
        const ref = p.gateway_transaction_id || p.transaction_ref || p.invoice_number;
        try {
            const res = await api('/payments/gateway/verify', { method: 'POST', body: { reference: ref } });
            if (res.payment) Object.assign(p, res.payment);
            toast(res.verified ? '✅ Lacag-bixinta waa la xaqiijiyay (Completed).' : `⏳ Xaalad: ${res.payment?.status || 'Pending'} — ${res.message || ''}`);
            route();
        } catch (err) { toast(err.message, false); }
    }

    function exportPaymentsCsv() {
        const rows = mine(S.payments);
        const cols = ['id', 'policy_id', 'invoice_number', 'sender_name', 'email', 'phone_or_card', 'payment_method', 'policy_type', 'amount', 'currency', 'transaction_ref', 'gateway_transaction_id', 'receipt_number', 'status', 'created_at', 'paid_at'];
        const escCsv = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const csv = [cols.join(','), ...rows.map(r => cols.map(c => escCsv(r[c])).join(','))].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `amaan-payments-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
    }

    // ---- Magdhowga ----
    function vClaims() {
        listView({
            id: 'claims',
            rows: () => mine(S.claims),
            search: c => [c.claimant_name, c.email, c.phone, c.description, c.policy_type].join(' '),
            statuses: ['Submitted', 'Review', 'Approved', 'Rejected', 'Paid'].map(s => [s, STATUS_LABEL[s]]),
            actions: `<button data-act="newclaim" class="${BTN}">${ic(ICON.plus, 14)} Magdhow Cusub</button>`,
            columns: () => [
                { h: '#', cell: c => c.id, cls: 'text-neutral-500' },
                { h: 'Codsade', cell: c => `<div class="flex items-center gap-2"><div><p class="font-bold">${esc(c.claimant_name)}</p><p class="text-xs text-neutral-500">${esc(c.phone || c.email || '')}</p></div>${waIcon(c.phone)}</div>` },
                ...(!SCOPE ? [{ h: 'Nooca', cell: c => typeBadge(c.policy_type) }] : []),
                { h: 'La codsaday', cell: c => money(c.claim_amount) },
                { h: 'La ogolaaday', cell: c => Number(c.approved_amount) ? `<b>${money(c.approved_amount)}</b>` : '<span class="text-neutral-600">—</span>' },
                { h: 'Dhacdada', cell: c => fmtDay(c.incident_date), cls: 'whitespace-nowrap text-neutral-400' },
                { h: 'Sharaxaad', cell: c => `<p class="max-w-xs text-neutral-300" title="${esc(c.description)}">${esc(trunc(c.description, 70))}</p>` },
                { h: 'Xaalad', cell: c => badge(c.status) },
                { h: 'Beddel', cell: c => `<select data-chg="claimstatus" data-id="${c.id}" class="${INPUT} !w-auto !py-1.5 !text-xs">${['Submitted', 'Review', 'Approved', 'Rejected', 'Paid'].map(s => `<option value="${s}" ${c.status === s ? 'selected' : ''}>${STATUS_LABEL[s]}</option>`).join('')}</select>` }
            ],
            empty: 'Magdhow wali lama diiwaangelin.'
        });
    }
    function openNewClaim() {
        const active = mine(S.policies).filter(p => p.status === 'Active');
        if (!active.length) return toast('Magdhow waxaa loo diiwaangelin karaa polis Shaqeynaya oo keliya.', false);
        openForm({
            title: 'Magdhow Cusub', submit: 'Diiwaangeli',
            fields: [
                { name: 'policy_id', label: 'Polisiga', type: 'select', options: active.map(p => [p.id, `#${p.id} • ${p.name} • ${p.policy_type}`]) },
                { name: 'claim_amount', label: 'Qaddarka la codsaday ($)', type: 'number', min: 0, step: '0.01', required: true, half: true },
                { name: 'incident_date', label: 'Taariikhda Dhacdada', type: 'date', half: true },
                { name: 'description', label: 'Sharaxaad', type: 'textarea', required: true, rows: 4 }
            ],
            onSubmit: async v => {
                const c = await api('/claims', { method: 'POST', body: v });
                S.claims.unshift(c); toast('✅ Magdhowga waa la diiwaangeliyay.'); route();
            }
        });
    }
    async function setClaim(id, status) {
        const c = S.claims.find(x => x.id === id);
        const save = async approved => {
            try {
                const up = await api('/claims/' + id, { method: 'PUT', body: { status, approved_amount: approved } });
                Object.assign(c, up); toast('✅ Magdhowga waa la cusboonaysiiyay.');
            } catch (e) { toast(e.message, false); }
            route();
        };
        if (status !== 'Approved') return save();
        openForm({
            title: 'Ogolow Magdhowga', subtitle: `${esc(c.claimant_name)} • La codsaday ${money(c.claim_amount)}`, submit: 'Ogolow',
            fields: [{ name: 'amount', label: 'Qaddarka la ogolaaday ($)', type: 'number', min: 0, step: '0.01', required: true, value: c.approved_amount > 0 ? c.approved_amount : c.claim_amount }],
            onSubmit: async v => {
                const up = await api('/claims/' + id, { method: 'PUT', body: { status, approved_amount: v.amount } });
                Object.assign(c, up); toast('✅ Magdhowga waa la ogolaaday.'); route();
            }
        });
        // Haddii la xidho iyada oo aan la keydin, dib u soo celi select-ka
        const mm = modals[modals.length - 1], origClose = mm.close;
        mm.close = () => { origClose(); route(); };
    }

    // ---- Diiwaanka ----
    function vActivity() {
        const rows = mine(S.activity);
        $('view').innerHTML = `
            <div class="fade-in space-y-4">
                ${!SCOPE && isSuper() ? `
                    <div class="flex flex-wrap items-center justify-between gap-3 ${CARD} px-5 py-3.5">
                        <div>
                            <p class="text-sm font-bold">Maamulka Diiwaanka &amp; Nadiifinta Xogta Tijaabada</p>
                            <p class="text-xs text-neutral-400">Soo deji database backup ama hubi oo nadiifi xogta tijaabada ah oo keliya.</p>
                        </div>
                        <button type="button" data-act="testcleanup" class="${BTN_GHOST}">${ic(ICON.trash, 14)} Backup &amp; Test Data Cleanup</button>
                    </div>` : ''}
                <div class="${CARD} divide-y divide-neutral-800">
                    ${rows.length ? rows.map(a => `
                        <div class="px-5 py-4 flex items-start gap-4">
                            <span class="mt-1 w-2 h-2 rounded-full bg-blue-400 shrink-0"></span>
                            <div class="min-w-0 flex-1">
                                <p class="text-sm"><b>${esc(a.user_name || 'Macmiil')}</b> <span class="text-neutral-400">• ${esc(a.action)}</span> ${a.policy_type ? typeBadge(a.policy_type) : ''}</p>
                                <p class="text-xs text-neutral-500 mt-0.5 break-words">${esc(a.details || '')}</p>
                            </div>
                            <span class="text-xs text-neutral-500 whitespace-nowrap">${fmtDate(a.created_at)}</span>
                        </div>`).join('') : '<p class="p-12 text-center text-sm text-neutral-500">Wax dhaqdhaqaaq ah ma jiraan.</p>'}
                </div>
            </div>`;
    }

    async function openTestDataCleanupModal() {
        const m = openModal(`
            ${modalHead('Database Backup & Test Data Cleanup', 'Hubi xogta sample/demo/test-ka ah kahor intaadan tirtirin. Xogta macaamiisha dhabta ah lama taabanayo.')}
            <div id="cleanupBody" class="p-6 space-y-4">
                <p class="text-xs text-neutral-400">Waa la baarayaa dhammaan qaybaha database-ka...</p>
            </div>
        `);
        const body = m.querySelector('#cleanupBody');
        try {
            const p = await api('/admin/test-data/preview');
            const c = p.counts || {};
            const items = [
                ['Customers', c.customers],
                ['Insurance Applications (Pending)', c.applications],
                ['Policies (All Demo)', c.policies],
                ['Claims', c.claims],
                ['Payments', c.payments],
                ['Customer Support Messages', c.messages],
                ['Archived Messages', c.archived_messages],
                ['Archived Payments', c.archived_payments]
            ];
            body.innerHTML = `
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    ${items.map(([lbl, cnt]) => `
                        <div class="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                            <p class="text-[11px] text-neutral-400">${esc(lbl)}</p>
                            <p class="text-lg font-extrabold mt-0.5 ${cnt ? 'text-amber-300' : 'text-emerald-400'}">${cnt || 0}</p>
                        </div>`).join('')}
                </div>
                <p class="text-xs text-neutral-400">Wadarta records-ka tijaabada ah ee la helay (oo ay ku jiraan conversations/logs la xiriira): <b class="text-white">${p.total_records || 0}</b></p>
                <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-neutral-800">
                    <button type="button" id="dlBackupBtn" class="${BTN_GHOST}">${ic(ICON.file, 14)} 1. Soo Deji Database Backup (JSON)</button>
                    <button type="button" id="runCleanupBtn" ${p.total_records ? '' : 'disabled'} class="px-4 py-2.5 rounded-xl bg-red-500/20 text-red-300 hover:bg-red-500/30 border border-red-500/30 text-xs font-extrabold transition disabled:opacity-40">${ic(ICON.trash, 14)} 2. Nadiifi Test Data (${p.total_records || 0})</button>
                </div>`;
            body.querySelector('#dlBackupBtn').addEventListener('click', async () => {
                try {
                    const token = localStorage.getItem('amaan_token') || localStorage.getItem('amaanah_token');
                    const res = await fetch(API + '/admin/backup', { headers: token ? { Authorization: 'Bearer ' + token } : {} });
                    if (!res.ok) throw new Error('Backup lama samayn karo.');
                    const blob = await res.blob();
                    const a = document.createElement('a');
                    a.href = URL.createObjectURL(blob);
                    a.download = `amaan-backup-${new Date().toISOString().slice(0, 10)}.json`;
                    a.click();
                    toast('✅ Database backup waa la soo dejiyay.');
                } catch (err) { toast(err.message, false); }
            });
            body.querySelector('#runCleanupBtn').addEventListener('click', async () => {
                if (!window.confirm(`Ma hubtaa inaad nadiifiso ${p.total_records} records oo tijaabo/sample ah? Fadlan marka hore soo deji Backup.`)) return;
                try {
                    const out = await api('/admin/test-data/cleanup', { method: 'POST' });
                    toast(`✅ Nadiifinta way dhammaatay (${out.total_deleted} records la tirtiray).`);
                    m.close();
                    await refreshAll();
                } catch (err) { toast(err.message, false); }
            });
        } catch (err) {
            body.innerHTML = `<p class="text-xs text-red-400">${esc(err.message)}</p>`;
        }
    }

    // ---- Xubnaha Kooxda (admin keliya) ----
    function vTeam() {
        listView({
            id: 'team',
            typeFilter: false,
            rows: () => S.users,
            search: u => [u.full_name, u.email, u.role, u.policy_type].join(' '),
            statuses: [['on', 'Furan'], ['off', 'Xiran']],
            statusFn: (u, v) => v === 'on' ? u.is_active : !u.is_active,
            actions: `<button data-act="newuser" class="${BTN}">${ic(ICON.plus, 14)} Xubin Cusub</button>`,
            columns: () => [
                { h: 'Magaca', cell: u => `<p class="font-bold">${esc(u.full_name)}</p><p class="text-xs text-neutral-500">${esc(u.email)}</p>` },
                { h: 'Doorka', cell: u => u.role === 'super_admin' ? '<span class="text-xs font-bold text-blue-300">Maamule Guud</span>' : 'Masuul' },
                { h: 'Qeybta', cell: u => u.policy_type ? typeBadge(u.policy_type) : '<span class="text-neutral-600">Dhammaan</span>' },
                { h: 'Xaalad', cell: u => u.is_active ? badge('Active').replace('Shaqeynaya', 'Furan') : badge('Rejected').replace('La diiday', 'Xiran') },
                { h: 'Ficil', cell: u => `<div class="flex gap-2">
                    <button data-act="pwuser" data-id="${u.id}" title="Beddel password-ka" class="${BTN_GHOST}">${ic(ICON.key, 14)}</button>
                    ${u.id === S.user.id ? '' : `<button data-act="toggleuser" data-id="${u.id}" class="${BTN_GHOST}">${u.is_active ? 'Xidh' : 'Fur'}</button>`}</div>` }
            ],
            empty: 'Xubno ma jiraan.'
        });
    }
    function openNewUser() {
        openForm({
            title: 'Xubin Cusub', submit: 'Abuur',
            fields: [
                { name: 'full_name', label: 'Magaca Buuxa', required: true, half: true },
                { name: 'email', label: 'Email', type: 'email', required: true, half: true },
                { name: 'role', label: 'Doorka', type: 'select', options: [['staff', 'Masuul Qeyb'], ['super_admin', 'Maamule Guud']], half: true },
                { name: 'policy_type', label: 'Qeybta', type: 'select', options: TYPES.map(t => [t, TYPE_META[t].emoji + ' ' + t]), half: true, showWhen: { name: 'role', value: 'staff' } },
                { name: 'password', label: 'Password', type: 'password', required: true, hint: 'Ugu yaraan 8 xaraf.' }
            ],
            onSubmit: async v => { S.users.push(await api('/users', { method: 'POST', body: v })); toast('✅ Xubinta waa la abuuray.'); route(); }
        });
    }
    function openPwUser(id) {
        const u = S.users.find(x => x.id === id);
        openForm({
            title: 'Beddel Password-ka', subtitle: esc(u.full_name), submit: 'Beddel',
            fields: [{ name: 'password', label: 'Password cusub', type: 'password', required: true, hint: 'Ugu yaraan 8 xaraf.' }],
            onSubmit: async v => { await api('/users/' + id, { method: 'PUT', body: { password: v.password } }); toast('✅ Password-ka waa la beddelay.'); }
        });
    }
    async function toggleUser(id) {
        const u = S.users.find(x => x.id === id);
        try { Object.assign(u, await api('/users/' + id, { method: 'PUT', body: { is_active: !u.is_active } })); toast('✅ La cusboonaysiiyay.'); }
        catch (e) { toast(e.message, false); }
        route();
    }

    // ---- Website (CMS) ----
    // ---- Website (CMS) ----
    let activeCmsTab = 'general';
    function vCms() {
        const s = S.settings || {};
        const c = (s.cms_data && typeof s.cms_data === 'object') ? s.cms_data : {};

        const tabs = [
            { id: 'general', label: 'Xogta Guud & Branding', icon: 'globe' },
            { id: 'hero', label: 'Homepage & Hero', icon: 'home' },
            { id: 'services', label: 'Adeegyada (Services)', icon: 'file' },
            { id: 'pricing', label: 'Qiimaha & Xirmooyinka', icon: 'wallet' },
            { id: 'content', label: 'About, FAQ & Testimonials', icon: 'chat' },
            { id: 'payment', label: 'Merchant Codes', icon: 'key' }
        ];

        $('view').innerHTML = `
            <div class="fade-in space-y-6">
                <div class="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 pb-4">
                    <div>
                        <h2 class="text-lg font-extrabold">Website Content Management System (CMS)</h2>
                        <p class="text-xs text-neutral-400 mt-0.5">Xog kasta oo website-ka ku jirta si toos ah uga maamul halkan.</p>
                    </div>
                    <div class="flex items-center gap-2">
                        <a href="index.html" target="_blank" rel="noopener" class="${BTN_GHOST}">${ic(ICON.globe, 14)} Eeg Website-ka (Preview)</a>
                        <button type="button" id="saveCmsBtn" class="${BTN}">${ic(ICON.check, 14)} Keydi Dhammaan Isbeddelada</button>
                    </div>
                </div>

                <!-- CMS Tabs -->
                <div class="flex flex-wrap gap-2" id="cmsTabsList">
                    ${tabs.map(t => `
                        <button type="button" data-ctab="${t.id}" class="px-4 py-2.5 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 ${activeCmsTab === t.id ? 'border-blue-500 bg-blue-500/15 text-blue-300' : 'border-neutral-800 text-neutral-400 hover:border-neutral-700'}">
                            ${ic(ICON[t.icon] || ICON.file, 14)} ${esc(t.label)}
                        </button>`).join('')}
                </div>

                <form id="cmsForm" class="${CARD} p-6 space-y-6">
                    <div id="cmsTabContent"></div>
                    <div class="flex items-center justify-between border-t border-neutral-800 pt-5">
                        <span class="text-xs text-neutral-500">Isbeddeladu waxay si toos ah uga muuqanayaan index.html markaad keydiso.</span>
                        <button type="submit" class="${BTN}">${ic(ICON.check, 14)} Keydi Isbeddelada</button>
                    </div>
                </form>
            </div>`;

        function renderCmsTab() {
            const el = $('cmsTabContent');
            if (!el) return;

            document.querySelectorAll('[data-ctab]').forEach(b => {
                const on = b.dataset.ctab === activeCmsTab;
                b.className = `px-4 py-2.5 rounded-xl text-xs font-bold border transition inline-flex items-center gap-2 ${on ? 'border-blue-500 bg-blue-500/15 text-blue-300' : 'border-neutral-800 text-neutral-400 hover:border-neutral-700'}`;
            });

            if (activeCmsTab === 'general') {
                el.innerHTML = `
                    <div class="space-y-4">
                        <h3 class="text-sm font-bold text-blue-400">1. Xogta Guud ee Shirkadda & Branding</h3>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Magaca Shirkadda (Company Name)</label>
                                <input name="c_company_name" type="text" value="${esc(c.company_name || 'Amaan Insurance')}" class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Website Address (URL)</label>
                                <input name="c_website_url" type="url" value="${esc(c.website_url || 'https://amaaninsurance.so')}" placeholder="https://..." class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Logo URL (Sawir)</label>
                                <input name="c_logo_url" type="text" value="${esc(c.logo_url || '')}" placeholder="https://... ama /logo.png" class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Favicon URL</label>
                                <input name="c_favicon_url" type="text" value="${esc(c.favicon_url || '')}" placeholder="https://.../favicon.ico" class="${INPUT}"></div>
                            <div class="sm:col-span-2"><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Sharaxaadda Shirkadda (Meta Description)</label>
                                <textarea name="c_company_description" rows="2" class="${INPUT}">${esc(c.company_description || 'Amaan Insurance waxay bixisaa caymis caafimaad, ganacsi, gawaari, bajaaj iyo gaas. Codso caymis online ah dhowr daqiiqo gudahood.')}</textarea></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Telefoonka Rasmiga ah</label>
                                <input name="contact_phone" type="tel" value="${esc(s.contact_phone || '+252 61 429 9319')}" class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">WhatsApp Number</label>
                                <input name="whatsapp_number" type="tel" value="${esc(s.whatsapp_number || '+252 61 429 9319')}" class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Email-ka Shirkadda</label>
                                <input name="contact_email" type="email" value="${esc(s.contact_email || 'azmamohamed47@gmail.com')}" class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Cinwaanka Xafiiska (Office Address)</label>
                                <input name="contact_address" type="text" value="${esc(s.contact_address || 'KM4, Muqdisho, Soomaaliya')}" class="${INPUT}"></div>
                        </div>

                        <h3 class="text-sm font-bold text-blue-400 pt-4 border-t border-neutral-800">Baraha Bulshada & Footer</h3>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Facebook Page URL</label>
                                <input name="c_social_facebook" type="url" value="${esc(c.social_facebook || '')}" placeholder="https://facebook.com/..." class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Instagram URL</label>
                                <input name="c_social_instagram" type="url" value="${esc(c.social_instagram || '')}" placeholder="https://instagram.com/..." class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">X / Twitter URL</label>
                                <input name="c_social_twitter" type="url" value="${esc(c.social_twitter || '')}" placeholder="https://x.com/..." class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">LinkedIn URL</label>
                                <input name="c_social_linkedin" type="url" value="${esc(c.social_linkedin || '')}" placeholder="https://linkedin.com/company/..." class="${INPUT}"></div>
                            <div class="sm:col-span-2"><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Footer Note / Sharaxaad Kooban</label>
                                <textarea name="c_footer_text" rows="2" class="${INPUT}">${esc(c.footer_text || 'Amaan Insurance — Nidaam caymis casri ah oo sugan.')}</textarea></div>
                            <div class="sm:col-span-2"><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Copyright Text</label>
                                <input name="c_copyright_text" type="text" value="${esc(c.copyright_text || '© 2026 Amaan Insurance. Xuquuqda oo dhan waa la dhowray.')}" class="${INPUT}"></div>
                        </div>
                    </div>`;
            } else if (activeCmsTab === 'hero') {
                el.innerHTML = `
                    <div class="space-y-4">
                        <h3 class="text-sm font-bold text-blue-400">2. Maamulka Qaybta Hero & Statistics</h3>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Hero Badge (Calaamadda Sare)</label>
                                <input name="hero_badge" type="text" value="${esc(s.hero_badge || 'Dalabka online ah waa furan yahay maalin kasta')}" class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Sawirka Hero (Banner Image URL)</label>
                                <input name="c_hero_image_url" type="text" value="${esc(c.hero_image_url || 'https://images.unsplash.com/photo-1556761175-b413da4baf72?auto=format&fit=crop&w=900&q=80')}" class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Cinwaanka Weyn (Hero Title)</label>
                                <input name="hero_title" type="text" value="${esc(s.hero_title || 'Hadday wax kugu dhacaan,')}" class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Qeybta Midabaysan (Hero Highlight)</label>
                                <input name="hero_highlight" type="text" value="${esc(s.hero_highlight || 'waan kuu taagan nahay.')}" class="${INPUT}"></div>
                            <div class="sm:col-span-2"><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Sharaxaadda Hero (Description)</label>
                                <textarea name="hero_description" rows="3" class="${INPUT}">${esc(s.hero_description || 'Caymiska caafimaadka, gaarigaaga, bajaajkaaga, ganacsigaaga iyo gaaska. Dooro mid, buuxi foomka, oo koontadaada waa la furayaa. Magdhowna si degdeg ah ayaa lagu siinayaa.')}</textarea></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Badhanka 1: Qoraalka</label>
                                <input name="c_hero_btn1_text" type="text" value="${esc(c.hero_btn1_text || 'Dalbo Hadda')}" class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Badhanka 1: Link-ga (#apply)</label>
                                <input name="c_hero_btn1_link" type="text" value="${esc(c.hero_btn1_link || '#apply')}" class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Badhanka 2: Qoraalka</label>
                                <input name="c_hero_btn2_text" type="text" value="${esc(c.hero_btn2_text || 'Eeg Adeegyada')}" class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Badhanka 2: Link-ga (#services)</label>
                                <input name="c_hero_btn2_link" type="text" value="${esc(c.hero_btn2_link || '#services')}" class="${INPUT}"></div>
                        </div>

                        <h3 class="text-sm font-bold text-blue-400 pt-4 border-t border-neutral-800">Tirooyinka & Statistics-ka Homepage-ka</h3>
                        <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Macaamiisha (stat_customers)</label>
                                <input name="stat_customers" type="text" value="${esc(s.stat_customers || '3,000+')}" class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Qanacsanaanta (stat_satisfaction)</label>
                                <input name="stat_satisfaction" type="text" value="${esc(s.stat_satisfaction || '98%')}" class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Noocyada Caymiska</label>
                                <input name="c_stat_types" type="text" value="${esc(c.stat_types || '5')}" class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Saacadaha Taageerada</label>
                                <input name="c_stat_support" type="text" value="${esc(c.stat_support || '24/7')}" class="${INPUT}"></div>
                        </div>
                    </div>`;
            } else if (activeCmsTab === 'services') {
                el.innerHTML = `
                    <div class="space-y-4">
                        <h3 class="text-sm font-bold text-blue-400">3. Maamulka Qaybta Adeegyada (Services Section)</h3>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Cinwaanka Qaybta (Services Title)</label>
                                <input name="c_services_title" type="text" value="${esc(c.services_title || 'Noocyada Caymiska Aan Bixinno')}" class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Sharaxaadda Qaybta (Subtitle)</label>
                                <input name="c_services_subtitle" type="text" value="${esc(c.services_subtitle || 'Dooro nooca ku habboon baahidaada. Mid walbaa wuxuu leeyahay qiimo iyo magdhow cad.')}" class="${INPUT}"></div>
                        </div>

                        <div class="space-y-4 pt-3 border-t border-neutral-800">
                            <p class="text-xs text-neutral-400">Hoos ka beddel sharaxaadda 5-ta nooc ee caymiska:</p>
                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div class="bg-neutral-950 p-4 rounded-xl border border-neutral-800 space-y-2">
                                    <span class="text-xs font-bold text-blue-400">🏥 1. Caymiska Caafimaadka</span>
                                    <textarea name="c_serv_caafimaad" rows="2" class="${INPUT}">${esc(c.services?.[0]?.description || 'Ku daboola dhakhtar, daawo, isbitaal iyo qalliin adiga iyo qoyskaagaba, adigoon ka welwelin lacagta degdegga ah.')}</textarea>
                                </div>
                                <div class="bg-neutral-950 p-4 rounded-xl border border-neutral-800 space-y-2">
                                    <span class="text-xs font-bold text-blue-400">🏢 2. Caymiska Business-ka</span>
                                    <textarea name="c_serv_business" rows="2" class="${INPUT}">${esc(c.services?.[1]?.description || 'Ka ilaali dukaankaaga, bakhaarkaaga iyo alaabtaada dab, tuugo iyo khasaare kale oo lama filaan ah.')}</textarea>
                                </div>
                                <div class="bg-neutral-950 p-4 rounded-xl border border-neutral-800 space-y-2">
                                    <span class="text-xs font-bold text-blue-400">🚗 3. Caymiska Gawaarida</span>
                                    <textarea name="c_serv_gawaarida" rows="2" class="${INPUT}">${esc(c.services?.[2]?.description || 'Shil, burbur ama xatooyo, gaarigaaga waa la sii hagaajinayaa ama waa lagu magdhabayaa si degdeg ah.')}</textarea>
                                </div>
                                <div class="bg-neutral-950 p-4 rounded-xl border border-neutral-800 space-y-2">
                                    <span class="text-xs font-bold text-blue-400">🛺 4. Caymiska Bajaajta</span>
                                    <textarea name="c_serv_bajaajta" rows="2" class="${INPUT}">${esc(c.services?.[3]?.description || 'Loogu talagalay darawalada bajaajta. Haddii bajaajku xumaado, shaqadaadu ma joogsato.')}</textarea>
                                </div>
                                <div class="bg-neutral-950 p-4 rounded-xl border border-neutral-800 sm:col-span-2 space-y-2">
                                    <span class="text-xs font-bold text-orange-400">🔥 5. Caymiska Gaaska (Features & Protection)</span>
                                    <textarea name="c_serv_gaas" rows="2" class="${INPUT}">${esc(c.services?.[4]?.description || 'Gaasku wuu faa\'iido badan yahay, laakiin dhibaato ayuu keeni karaa haddii uu daato ama dab qabsado. Caymiskani wuxuu ilaaliyaa goobaha iibiya gaaska, bakhaarada, gawaarida qaada iyo guryaha isticmaala.')}</textarea>
                                </div>
                            </div>
                        </div>
                    </div>`;
            } else if (activeCmsTab === 'pricing') {
                el.innerHTML = `
                    <div class="space-y-4">
                        <h3 class="text-sm font-bold text-blue-400">4. Maamulka Qiimaha & Qorshayaasha (Pricing Plans)</h3>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Cinwaanka Qiimaha (Pricing Title)</label>
                                <input name="c_pricing_title" type="text" value="${esc(c.pricing_title || 'Qiimo Fudud oo Cad')}" class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Sharaxaadda Qiimaha (Subtitle)</label>
                                <input name="c_pricing_subtitle" type="text" value="${esc(c.pricing_subtitle || 'Dooro xirmada kuu qalanta. Foomka waxaa laguu buuxinayaa, waadna beddeli kartaa.')}" class="${INPUT}"></div>
                        </div>

                        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-neutral-800">
                            <!-- Plan 1 -->
                            <div class="bg-neutral-950 p-4 rounded-xl border border-neutral-800 space-y-3">
                                <h4 class="font-bold text-sm text-neutral-200">Qorshaha 1: Aasaasi</h4>
                                <div><label class="block text-xs text-neutral-400 mb-1">Qiimaha Bishii ($)</label>
                                    <input name="plan1_price" type="number" value="${esc(s.plan1_price || '25')}" class="${INPUT}"></div>
                                <div><label class="block text-xs text-neutral-400 mb-1">Magdhowga ($)</label>
                                    <input name="c_plan1_coverage" type="number" value="${esc(c.plans?.[0]?.coverage || '5000')}" class="${INPUT}"></div>
                                <div><label class="block text-xs text-neutral-400 mb-1">Tilmaamaha (midkiiba sadar)</label>
                                    <textarea name="c_plan1_features" rows="3" class="${INPUT}">${esc(Array.isArray(c.plans?.[0]?.features) ? c.plans[0].features.join('\n') : 'Magdhow ilaa $5,000\nTaageero maalmaha shaqada\nCodsi online ah')}</textarea></div>
                            </div>
                            <!-- Plan 2 -->
                            <div class="bg-neutral-950 p-4 rounded-xl border border-blue-500/40 space-y-3">
                                <div class="flex items-center justify-between"><h4 class="font-bold text-sm text-blue-300">Qorshaha 2: Caadi</h4><span class="text-[10px] bg-blue-500/20 text-blue-300 px-2 py-0.5 rounded font-bold">Ugu Caansan</span></div>
                                <div><label class="block text-xs text-neutral-400 mb-1">Qiimaha Bishii ($)</label>
                                    <input name="plan2_price" type="number" value="${esc(s.plan2_price || '50')}" class="${INPUT}"></div>
                                <div><label class="block text-xs text-neutral-400 mb-1">Magdhowga ($)</label>
                                    <input name="c_plan2_coverage" type="number" value="${esc(c.plans?.[1]?.coverage || '10000')}" class="${INPUT}"></div>
                                <div><label class="block text-xs text-neutral-400 mb-1">Tilmaamaha (midkiiba sadar)</label>
                                    <textarea name="c_plan2_features" rows="3" class="${INPUT}">${esc(Array.isArray(c.plans?.[1]?.features) ? c.plans[1].features.join('\n') : 'Magdhow ilaa $10,000\nTaageero toddobaadka oo dhan\nMudnaan magdhow')}</textarea></div>
                            </div>
                            <!-- Plan 3 -->
                            <div class="bg-neutral-950 p-4 rounded-xl border border-neutral-800 space-y-3">
                                <h4 class="font-bold text-sm text-neutral-200">Qorshaha 3: Buuxda</h4>
                                <div><label class="block text-xs text-neutral-400 mb-1">Qiimaha Bishii ($)</label>
                                    <input name="plan3_price" type="number" value="${esc(s.plan3_price || '120')}" class="${INPUT}"></div>
                                <div><label class="block text-xs text-neutral-400 mb-1">Magdhowga ($)</label>
                                    <input name="c_plan3_coverage" type="number" value="${esc(c.plans?.[2]?.coverage || '30000')}" class="${INPUT}"></div>
                                <div><label class="block text-xs text-neutral-400 mb-1">Tilmaamaha (midkiiba sadar)</label>
                                    <textarea name="c_plan3_features" rows="3" class="${INPUT}">${esc(Array.isArray(c.plans?.[2]?.features) ? c.plans[2].features.join('\n') : 'Magdhow ilaa $30,000\nTaageero mudnaan leh\nMagdhow aad u degdeg ah')}</textarea></div>
                            </div>
                        </div>
                    </div>`;
            } else if (activeCmsTab === 'content') {
                el.innerHTML = `
                    <div class="space-y-6">
                        <!-- About & Sida ay u shaqeyso -->
                        <div class="space-y-3">
                            <h3 class="text-sm font-bold text-blue-400">About Us & Maxaad Noogu Doorataa</h3>
                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Cinwaanka About Us</label>
                                    <input name="c_why_title" type="text" value="${esc(c.why_title || 'Maxaad Noogu Doorataa Anaga?')}" class="${INPUT}"></div>
                                <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Sharaxaadda About Us</label>
                                    <input name="c_why_subtitle" type="text" value="${esc(c.why_subtitle || 'Waxaan si dhow ula shaqaynaa macaamiisheena, si caymiska aan bixinno u daboolo baahiyahooda dhabta ah.')}" class="${INPUT}"></div>
                            </div>
                        </div>

                        <!-- FAQ -->
                        <div class="space-y-3 pt-4 border-t border-neutral-800">
                            <h3 class="text-sm font-bold text-blue-400">Su'aalaha Inta Badan La Weydiiyo (FAQ)</h3>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Cinwaanka FAQ</label>
                                <input name="c_faq_title" type="text" value="${esc(c.faq_title || 'Su\'aalaha Inta Badan La Weydiiyo')}" class="${INPUT}"></div>
                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div class="bg-neutral-950 p-3.5 rounded-xl border border-neutral-800 space-y-2">
                                    <input name="c_faq_q1" type="text" value="${esc(c.faqs?.[0]?.q || 'Sidee u codsadaa caymis?')}" class="${INPUT} font-semibold">
                                    <textarea name="c_faq_a1" rows="2" class="${INPUT}">${esc(c.faqs?.[0]?.a || 'Hoos u dhaaf foomka, dooro nooca caymiska, geli magacaaga iyo email-kaaga, kadibna gudbi codsiga.')}</textarea>
                                </div>
                                <div class="bg-neutral-950 p-3.5 rounded-xl border border-neutral-800 space-y-2">
                                    <input name="c_faq_q2" type="text" value="${esc(c.faqs?.[1]?.q || 'Caymiska gaaska yaa qaadan kara?')}" class="${INPUT} font-semibold">
                                    <textarea name="c_faq_a2" rows="2" class="${INPUT}">${esc(c.faqs?.[1]?.a || 'Goobaha iibiya gaaska, bakhaarada, gawaarida qaada silinderada, makhaayadaha iyo guryaha isticmaala gaaska.')}</textarea>
                                </div>
                                <div class="bg-neutral-950 p-3.5 rounded-xl border border-neutral-800 space-y-2">
                                    <input name="c_faq_q3" type="text" value="${esc(c.faqs?.[2]?.q || 'Intee ayay qaadataa magdhowga?')}" class="${INPUT} font-semibold">
                                    <textarea name="c_faq_a3" rows="2" class="${INPUT}">${esc(c.faqs?.[2]?.a || 'Waxay ku xirantahay nooca dhacdada iyo dukumentiyada la helo. Ujeedkayagu waa inaan si degdeg ah kuu xaliyo.')}</textarea>
                                </div>
                                <div class="bg-neutral-950 p-3.5 rounded-xl border border-neutral-800 space-y-2">
                                    <input name="c_faq_q4" type="text" value="${esc(c.faqs?.[3]?.q || 'Qiimaha bishii ma beddeli karaa?')}" class="${INPUT} font-semibold">
                                    <textarea name="c_faq_a4" rows="2" class="${INPUT}">${esc(c.faqs?.[3]?.a || 'Haa. Foomka waad wax ka beddeli kartaa kahor intaadan gudbin, kooxdayaduna waa ku la socodsiinaysaa qiimaha ugu dambeeya.')}</textarea>
                                </div>
                            </div>
                        </div>

                        <!-- Testimonials -->
                        <div class="space-y-3 pt-4 border-t border-neutral-800">
                            <h3 class="text-sm font-bold text-blue-400">Waxay Macaamiishu Naga Yidhaahdaan (Testimonials)</h3>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Cinwaanka Testimonials</label>
                                <input name="c_testimonials_title" type="text" value="${esc(c.testimonials_title || 'Waxay Macaamiishu Naga Yidhaahdaan')}" class="${INPUT}"></div>
                            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div class="bg-neutral-950 p-3.5 rounded-xl border border-neutral-800 space-y-2">
                                    <input name="c_test_name1" type="text" value="${esc(c.testimonials?.[0]?.name || 'Cabdi Maxamed')}" placeholder="Magaca" class="${INPUT} font-bold">
                                    <input name="c_test_role1" type="text" value="${esc(c.testimonials?.[0]?.role || 'Mulkiilaha gaari')}" placeholder="Doorka" class="${INPUT} text-xs">
                                    <textarea name="c_test_quote1" rows="3" class="${INPUT}">${esc(c.testimonials?.[0]?.quote || 'Gaarigaygu shil buu galay, maalmo gudahood ayaa la i magdhabay. Wax dhib ah ma jirin.')}</textarea>
                                </div>
                                <div class="bg-neutral-950 p-3.5 rounded-xl border border-neutral-800 space-y-2">
                                    <input name="c_test_name2" type="text" value="${esc(c.testimonials?.[1]?.name || 'Xaawo Axmed')}" placeholder="Magaca" class="${INPUT} font-bold">
                                    <input name="c_test_role2" type="text" value="${esc(c.testimonials?.[1]?.role || 'Iibiyaha gaaska')}" placeholder="Doorka" class="${INPUT} text-xs">
                                    <textarea name="c_test_quote2" rows="3" class="${INPUT}">${esc(c.testimonials?.[1]?.quote || 'Dukaankayga gaaska waan ku caymiyay. Hadda xaaladaha degdegga ah ma ii cabsi galiyaan.')}</textarea>
                                </div>
                                <div class="bg-neutral-950 p-3.5 rounded-xl border border-neutral-800 space-y-2">
                                    <input name="c_test_name3" type="text" value="${esc(c.testimonials?.[2]?.name || 'Maryan Cali')}" placeholder="Magaca" class="${INPUT} font-bold">
                                    <input name="c_test_role3" type="text" value="${esc(c.testimonials?.[2]?.role || 'Macmiilka caafimaadka')}" placeholder="Doorka" class="${INPUT} text-xs">
                                    <textarea name="c_test_quote3" rows="3" class="${INPUT}">${esc(c.testimonials?.[2]?.quote || 'Foomka waxaan ku buuxiyay in yar. Qiimaha iyo magdhowga si cad ayaa loo sharaxay.')}</textarea>
                                </div>
                            </div>
                        </div>
                    </div>`;
            } else if (activeCmsTab === 'payment') {
                el.innerHTML = `
                    <div class="space-y-4">
                        <h3 class="text-sm font-bold text-blue-400">5. Lambarrada Ganacsiga (Merchant Payment Codes)</h3>
                        <p class="text-xs text-neutral-400">Lambarradan iyo dial codes-kan waxay si toos ah uga muuqanayaan banner-ka lacag-bixinta ee index.html.</p>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">EVC Plus Merchant Code</label>
                                <input name="evc_merchant" type="text" value="${esc(s.evc_merchant || '*712*614299319#')}" class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Sahal Merchant Code</label>
                                <input name="sahal_merchant" type="text" value="${esc(s.sahal_merchant || '*883*630000000#')}" class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Zaad Merchant Code</label>
                                <input name="zaad_merchant" type="text" value="${esc(s.zaad_merchant || '*220*630000000#')}" class="${INPUT}"></div>
                            <div><label class="block text-xs font-semibold text-neutral-300 mb-1.5">eDahab Merchant Code</label>
                                <input name="edahab_merchant" type="text" value="${esc(s.edahab_merchant || '*110*650000000#')}" class="${INPUT}"></div>
                            <div class="sm:col-span-2"><label class="block text-xs font-semibold text-neutral-300 mb-1.5">Premier Wallet Account / Instructions</label>
                                <input name="premier_merchant" type="text" value="${esc(s.premier_merchant || 'Premier Wallet - Amaan')}" class="${INPUT}"></div>
                        </div>
                    </div>`;
            }
        }

        renderCmsTab();

        $('cmsTabsList').addEventListener('click', e => {
            const b = e.target.closest('[data-ctab]');
            if (!b) return;
            activeCmsTab = b.dataset.ctab;
            renderCmsTab();
        });

        async function saveCmsData() {
            const form = $('cmsForm');
            const data = collect(form);

            // Construct payload
            const payload = {
                // Top-level site_settings keys
                hero_badge: data.hero_badge !== undefined ? data.hero_badge : s.hero_badge,
                hero_title: data.hero_title !== undefined ? data.hero_title : s.hero_title,
                hero_highlight: data.hero_highlight !== undefined ? data.hero_highlight : s.hero_highlight,
                hero_description: data.hero_description !== undefined ? data.hero_description : s.hero_description,
                contact_phone: data.contact_phone !== undefined ? data.contact_phone : s.contact_phone,
                contact_email: data.contact_email !== undefined ? data.contact_email : s.contact_email,
                contact_address: data.contact_address !== undefined ? data.contact_address : s.contact_address,
                whatsapp_number: data.whatsapp_number !== undefined ? data.whatsapp_number : s.whatsapp_number,
                evc_merchant: data.evc_merchant !== undefined ? data.evc_merchant : s.evc_merchant,
                sahal_merchant: data.sahal_merchant !== undefined ? data.sahal_merchant : s.sahal_merchant,
                zaad_merchant: data.zaad_merchant !== undefined ? data.zaad_merchant : s.zaad_merchant,
                edahab_merchant: data.edahab_merchant !== undefined ? data.edahab_merchant : s.edahab_merchant,
                premier_merchant: data.premier_merchant !== undefined ? data.premier_merchant : s.premier_merchant,
                plan1_price: data.plan1_price !== undefined ? data.plan1_price : s.plan1_price,
                plan2_price: data.plan2_price !== undefined ? data.plan2_price : s.plan2_price,
                plan3_price: data.plan3_price !== undefined ? data.plan3_price : s.plan3_price,
                stat_customers: data.stat_customers !== undefined ? data.stat_customers : s.stat_customers,
                stat_satisfaction: data.stat_satisfaction !== undefined ? data.stat_satisfaction : s.stat_satisfaction,

                // Rich cms_data JSON
                cms_data: Object.assign({}, c)
            };

            // Merge current tab inputs into cms_data
            if (data.c_company_name !== undefined) payload.cms_data.company_name = data.c_company_name;
            if (data.c_company_description !== undefined) payload.cms_data.company_description = data.c_company_description;
            if (data.c_logo_url !== undefined) payload.cms_data.logo_url = data.c_logo_url;
            if (data.c_favicon_url !== undefined) payload.cms_data.favicon_url = data.c_favicon_url;
            if (data.c_website_url !== undefined) payload.cms_data.website_url = data.c_website_url;
            if (data.c_social_facebook !== undefined) payload.cms_data.social_facebook = data.c_social_facebook;
            if (data.c_social_instagram !== undefined) payload.cms_data.social_instagram = data.c_social_instagram;
            if (data.c_social_twitter !== undefined) payload.cms_data.social_twitter = data.c_social_twitter;
            if (data.c_social_linkedin !== undefined) payload.cms_data.social_linkedin = data.c_social_linkedin;
            if (data.c_footer_text !== undefined) payload.cms_data.footer_text = data.c_footer_text;
            if (data.c_copyright_text !== undefined) payload.cms_data.copyright_text = data.c_copyright_text;

            if (data.c_hero_btn1_text !== undefined) payload.cms_data.hero_btn1_text = data.c_hero_btn1_text;
            if (data.c_hero_btn1_link !== undefined) payload.cms_data.hero_btn1_link = data.c_hero_btn1_link;
            if (data.c_hero_btn2_text !== undefined) payload.cms_data.hero_btn2_text = data.c_hero_btn2_text;
            if (data.c_hero_btn2_link !== undefined) payload.cms_data.hero_btn2_link = data.c_hero_btn2_link;
            if (data.c_hero_image_url !== undefined) payload.cms_data.hero_image_url = data.c_hero_image_url;
            if (data.c_stat_types !== undefined) payload.cms_data.stat_types = data.c_stat_types;
            if (data.c_stat_support !== undefined) payload.cms_data.stat_support = data.c_stat_support;

            if (data.c_services_title !== undefined) payload.cms_data.services_title = data.c_services_title;
            if (data.c_services_subtitle !== undefined) payload.cms_data.services_subtitle = data.c_services_subtitle;
            if (data.c_serv_caafimaad !== undefined || data.c_serv_business !== undefined) {
                payload.cms_data.services = [
                    { icon: '🏥', title: 'Caymiska Caafimaadka', description: data.c_serv_caafimaad || '', policy: 'Caafimaad', cta: 'Dalbo caymiskan →' },
                    { icon: '🏢', title: 'Caymiska Business-ka', description: data.c_serv_business || '', policy: 'Business', cta: 'Dalbo caymiskan →' },
                    { icon: '🚗', title: 'Caymiska Gawaarida', description: data.c_serv_gawaarida || '', policy: 'Gawaarida', cta: 'Dalbo caymiskan →' },
                    { icon: '🛺', title: 'Caymiska Bajaajta', description: data.c_serv_bajaajta || '', policy: 'Bajaajta', cta: 'Dalbo caymiskan →' },
                    { icon: '🔥', title: 'Caymiska Gaaska', description: data.c_serv_gaas || '', policy: 'Gaas', cta: 'Dalbo Caymiska Gaaska', badge: 'Cusub', features: ['Dab iyo qarax gaas', 'Daato iyo khasaare alaab', 'Gaas lagu wado gaari', 'Dhaawac shaqaale iyo dadka ag jooga'] }
                ];
            }

            if (data.c_pricing_title !== undefined) payload.cms_data.pricing_title = data.c_pricing_title;
            if (data.c_pricing_subtitle !== undefined) payload.cms_data.pricing_subtitle = data.c_pricing_subtitle;
            if (data.plan1_price !== undefined || data.c_plan1_features !== undefined) {
                payload.cms_data.plans = [
                    { name: 'Aasaasi', subtitle: 'Waxa lagama maarmaanka ah', price: Number(data.plan1_price) || 25, coverage: Number(data.c_plan1_coverage) || 5000, features: (data.c_plan1_features || '').split('\n').filter(Boolean) },
                    { name: 'Caadi', subtitle: 'Ku habboon dadka intooda badan', price: Number(data.plan2_price) || 50, coverage: Number(data.c_plan2_coverage) || 10000, badge: 'Ugu badan la doortay', features: (data.c_plan2_features || '').split('\n').filter(Boolean) },
                    { name: 'Buuxda', subtitle: 'Ganacsiyada iyo qoysaska waaweyn', price: Number(data.plan3_price) || 120, coverage: Number(data.c_plan3_coverage) || 30000, features: (data.c_plan3_features || '').split('\n').filter(Boolean) }
                ];
            }

            if (data.c_why_title !== undefined) payload.cms_data.why_title = data.c_why_title;
            if (data.c_why_subtitle !== undefined) payload.cms_data.why_subtitle = data.c_why_subtitle;
            if (data.c_faq_title !== undefined) payload.cms_data.faq_title = data.c_faq_title;
            if (data.c_faq_q1 !== undefined) {
                payload.cms_data.faqs = [
                    { q: data.c_faq_q1, a: data.c_faq_a1 || '' },
                    { q: data.c_faq_q2, a: data.c_faq_a2 || '' },
                    { q: data.c_faq_q3, a: data.c_faq_a3 || '' },
                    { q: data.c_faq_q4, a: data.c_faq_a4 || '' }
                ].filter(x => x.q && x.q.trim());
            }

            if (data.c_testimonials_title !== undefined) payload.cms_data.testimonials_title = data.c_testimonials_title;
            if (data.c_test_name1 !== undefined) {
                payload.cms_data.testimonials = [
                    { name: data.c_test_name1, role: data.c_test_role1 || '', quote: data.c_test_quote1 || '' },
                    { name: data.c_test_name2, role: data.c_test_role2 || '', quote: data.c_test_quote2 || '' },
                    { name: data.c_test_name3, role: data.c_test_role3 || '', quote: data.c_test_quote3 || '' }
                ].filter(x => x.name && x.name.trim());
            }

            try {
                S.settings = await api('/site-settings', { method: 'PUT', body: payload });
                toast('✅ Dhammaan xogta CMS-ka website-ka waa la keydiyay!');
            } catch (ex) {
                toast(ex.message, false);
            }
        }

        $('cmsForm').addEventListener('submit', async e => {
            e.preventDefault();
            await saveCmsData();
        });
        $('saveCmsBtn').addEventListener('click', async () => {
            await saveCmsData();
        });
    }

    // ---- Website Content Management (Qoraallada Website-ka + Foomamka + Live Preview) ----
    function vWebsiteContentMgmt() {
        const s = S.settings || {};
        const c = (s.cms_data && typeof s.cms_data === 'object') ? s.cms_data : {};
        const f = (c.forms && typeof c.forms === 'object') ? c.forms : {};

        const val = {
            hero_badge: s.hero_badge || 'Dalabka online ah waa furan yahay maalin kasta',
            hero_title: s.hero_title || 'Hadday wax kugu dhacaan,',
            hero_highlight: s.hero_highlight || 'waan kuu taagan nahay.',
            hero_description: s.hero_description || 'Caymiska caafimaadka, gaarigaaga, bajaajkaaga, ganacsigaaga iyo gaaska. Dooro mid, buuxi foomka, oo koontadaada waa la furayaa. Magdhowna si degdeg ah ayaa lagu siinayaa.',
            hero_btn1_text: c.hero_btn1_text || 'Dalbo Hadda',
            hero_btn2_text: c.hero_btn2_text || 'Eeg Adeegyada',
            services_title: c.services_title || 'Noocyada Caymiska Aan Bixinno',
            services_subtitle: c.services_subtitle || 'Dooro nooca ku habboon baahidaada. Mid walbaa wuxuu leeyahay qiimo iyo magdhow cad.',
            pricing_title: c.pricing_title || 'Qiimo Fudud oo Cad',
            pricing_subtitle: c.pricing_subtitle || 'Dooro xirmada kuu qalanta. Foomka waxaa laguu buuxinayaa, waadna beddeli kartaa.',
            contact_title: c.contact_title || 'Xiriirka & Taageerada',
            contact_subtitle: c.contact_subtitle || 'Nala soo xiriir haddaad su\'aal qabto ama caawimaad u baahan tahay. Kooxdayada ayaa kula soo xiriiraysa si dhakhso ah.',
            contact_phone: s.contact_phone || '+252 61 429 9319',
            whatsapp_number: s.whatsapp_number || '+252 61 429 9319',
            contact_email: s.contact_email || 'azmamohamed47@gmail.com',
            contact_address: s.contact_address || 'KM4, Muqdisho, Soomaaliya',
            footer_text: c.footer_text || '',
            copyright_text: c.copyright_text || '2026 Amaan Insurance. Xuquuqda oo dhan waa la dhowray.',

            apply_title: f.apply_title || 'Codso Caymiska Hadda',
            apply_subtitle: f.apply_subtitle || 'Buuxi foomkan, xogtaaduna si toos ah ayay ugu gelaysaa nidaamka.',
            apply_name_label: f.apply_name_label || 'Magacaaga oo saddexan',
            apply_name_placeholder: f.apply_name_placeholder || 'Tusaale: Asma Mohamed',
            apply_email_label: f.apply_email_label || 'Email-kaaga',
            apply_email_placeholder: f.apply_email_placeholder || 'asma@example.com',
            apply_phone_label: f.apply_phone_label || 'Lambarka Telefoonka',
            apply_phone_placeholder: f.apply_phone_placeholder || '+252 61 000 0000',
            apply_type_label: f.apply_type_label || 'Nooca Caymiska',
            apply_premium_label: f.apply_premium_label || 'Qiimaha Bishii ($)',
            apply_coverage_label: f.apply_coverage_label || 'Cadadka Magdhowga ($)',
            apply_submit_text: f.apply_submit_text || 'Gudbi Codsiga Caymiska',

            contact_form_title: f.contact_form_title || 'Nala Soo Xiriir • Fariin Noo Dir',
            contact_form_subtitle: f.contact_form_subtitle || 'Su\'aal ama caawimaad ma u baahan tahay? Fariintaadu si toos ah ayay u gaaraysaa Customer Support Dashboard-ka.',
            contact_name_placeholder: f.contact_name_placeholder || 'Magacaaga Buuxa (Full Name)',
            contact_email_placeholder: f.contact_email_placeholder || 'Email-kaaga',
            contact_phone_placeholder: f.contact_phone_placeholder || 'Lambarka Telefoonka / WhatsApp (Tusaale: 061 429 9319)',
            contact_subject_placeholder: f.contact_subject_placeholder || 'Cinwaanka (Subject)',
            contact_message_placeholder: f.contact_message_placeholder || 'Qor fariintaada...',
            contact_submit_text: f.contact_submit_text || 'Dir Fariinta'
        };

        const fld = (name, label, v, type = 'text') => `
            <div>
                <label class="block text-xs font-semibold text-neutral-300 mb-1">${esc(label)}</label>
                ${type === 'textarea'
                    ? `<textarea name="${name}" rows="2" class="${INPUT}">${esc(v)}</textarea>`
                    : `<input name="${name}" type="text" value="${esc(v)}" class="${INPUT}">`}
            </div>`;

        $('view').innerHTML = `
            <div class="fade-in space-y-6">
                <div class="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 pb-4">
                    <div>
                        <h2 class="text-lg font-extrabold">Website Content Management</h2>
                        <p class="text-xs text-neutral-400 mt-0.5">Beddel qoraallada website-ka, placeholders-ka foomamka (sida Magaca), iyo tilmaamaha — eeg Preview kahor intaadan keydin.</p>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                        <a href="index.html" target="_blank" rel="noopener" class="${BTN_GHOST}">${ic(ICON.globe, 14)} Fur Website-ka</a>
                        <button type="button" id="wcmSaveTopBtn" class="${BTN}">${ic(ICON.check, 14)} Save Changes</button>
                    </div>
                </div>

                <div class="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                    <form id="wcmForm" class="xl:col-span-7 ${CARD} p-6 space-y-6">
                        <div class="space-y-4">
                            <h3 class="text-sm font-bold text-blue-400">1. Qoraallada Guud ee Website-ka</h3>
                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                ${fld('hero_badge', 'Hero Badge (Qoraalka Sare)', val.hero_badge)}
                                ${fld('hero_title', 'Cinwaanka Hero (Qeybta 1)', val.hero_title)}
                                ${fld('hero_highlight', 'Cinwaanka Hero (Qeybta Buluugga ah)', val.hero_highlight)}
                                ${fld('hero_btn1_text', 'Badhanka 1aad ee Hero', val.hero_btn1_text)}
                                ${fld('hero_btn2_text', 'Badhanka 2aad ee Hero', val.hero_btn2_text)}
                                ${fld('services_title', 'Cinwaanka Adeegyada', val.services_title)}
                                <div class="sm:col-span-2">${fld('hero_description', 'Sharaxaadda Hero', val.hero_description, 'textarea')}</div>
                                <div class="sm:col-span-2">${fld('services_subtitle', 'Sharaxaadda Adeegyada', val.services_subtitle)}</div>
                                ${fld('pricing_title', 'Cinwaanka Qiimaha', val.pricing_title)}
                                ${fld('pricing_subtitle', 'Sharaxaadda Qiimaha', val.pricing_subtitle)}
                                ${fld('contact_title', 'Cinwaanka Xiriirka', val.contact_title)}
                                ${fld('contact_subtitle', 'Sharaxaadda Xiriirka', val.contact_subtitle)}
                                ${fld('contact_phone', 'Telefoonka Shirkadda', val.contact_phone)}
                                ${fld('whatsapp_number', 'Lambarka WhatsApp', val.whatsapp_number)}
                                ${fld('contact_email', 'Email-ka Shirkadda', val.contact_email)}
                                ${fld('contact_address', 'Cinwaanka Xafiiska', val.contact_address)}
                                <div class="sm:col-span-2">${fld('footer_text', 'Qoraalka Footer-ka (ikhtiyaari)', val.footer_text)}</div>
                                <div class="sm:col-span-2">${fld('copyright_text', 'Qoraalka Copyright-ka', val.copyright_text)}</div>
                            </div>
                        </div>

                        <div class="space-y-4 pt-5 border-t border-neutral-800">
                            <h3 class="text-sm font-bold text-blue-400">2. Foomka "Codso Caymiska Hadda"</h3>
                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                ${fld('apply_title', 'Cinwaanka Foomka', val.apply_title)}
                                ${fld('apply_submit_text', 'Qoraalka Badhanka Gudbinta', val.apply_submit_text)}
                                <div class="sm:col-span-2">${fld('apply_subtitle', 'Tilmaanta Hoose ee Foomka', val.apply_subtitle)}</div>
                                ${fld('apply_name_label', 'Label-ka Magaca', val.apply_name_label)}
                                ${fld('apply_name_placeholder', 'Placeholder-ka Magaca (tusaale: Tusaale: Asma Mohamed)', val.apply_name_placeholder)}
                                ${fld('apply_email_label', 'Label-ka Email-ka', val.apply_email_label)}
                                ${fld('apply_email_placeholder', 'Placeholder-ka Email-ka', val.apply_email_placeholder)}
                                ${fld('apply_phone_label', 'Label-ka Telefoonka', val.apply_phone_label)}
                                ${fld('apply_phone_placeholder', 'Placeholder-ka Telefoonka', val.apply_phone_placeholder)}
                                ${fld('apply_type_label', 'Label-ka Nooca Caymiska', val.apply_type_label)}
                                ${fld('apply_premium_label', 'Label-ka Qiimaha Bishii', val.apply_premium_label)}
                                ${fld('apply_coverage_label', 'Label-ka Cadadka Magdhowga', val.apply_coverage_label)}
                            </div>
                        </div>

                        <div class="space-y-4 pt-5 border-t border-neutral-800">
                            <h3 class="text-sm font-bold text-blue-400">3. Foomka Fariimaha Macaamiisha ("Fariin Noo Dir")</h3>
                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                ${fld('contact_form_title', 'Cinwaanka Foomka Fariinta', val.contact_form_title)}
                                ${fld('contact_submit_text', 'Qoraalka Badhanka Fariinta', val.contact_submit_text)}
                                <div class="sm:col-span-2">${fld('contact_form_subtitle', 'Tilmaanta Foomka Fariinta', val.contact_form_subtitle)}</div>
                                ${fld('contact_name_placeholder', 'Placeholder-ka Magaca Fariinta', val.contact_name_placeholder)}
                                ${fld('contact_email_placeholder', 'Placeholder-ka Email-ka Fariinta', val.contact_email_placeholder)}
                                ${fld('contact_phone_placeholder', 'Placeholder-ka Telefoonka Fariinta', val.contact_phone_placeholder)}
                                ${fld('contact_subject_placeholder', 'Placeholder-ka Cinwaanka (Subject)', val.contact_subject_placeholder)}
                                <div class="sm:col-span-2">${fld('contact_message_placeholder', 'Placeholder-ka Sanduuqa Fariinta', val.contact_message_placeholder)}</div>
                            </div>
                        </div>

                        <div class="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-neutral-800">
                            <span class="text-xs text-neutral-500">Preview-ga dhanka midig si toos ah ayuu u beddelmayaa kahor intaadan keydin.</span>
                            <button type="submit" class="${BTN}">${ic(ICON.check, 14)} Save Changes</button>
                        </div>
                    </form>

                    <!-- Live Preview Panel -->
                    <div class="xl:col-span-5 xl:sticky xl:top-24 ${CARD} p-5 space-y-5">
                        <div class="flex items-center justify-between border-b border-neutral-800 pb-3">
                            <div>
                                <p class="text-xs font-extrabold uppercase tracking-wider text-blue-400">Live Preview</p>
                                <p class="text-[11px] text-neutral-400">Sida macmiilku u arki doono bogga hore (kahor Save)</p>
                            </div>
                            <span class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">Preview</span>
                        </div>
                        <div id="wcmPreview" class="space-y-4 text-xs"></div>
                    </div>
                </div>
            </div>`;

        const form = $('wcmForm');
        const preview = $('wcmPreview');

        function renderPreview() {
            const d = collect(form);
            preview.innerHTML = `
                <!-- Hero Preview -->
                <div class="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 space-y-2.5">
                    <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-400 border border-blue-500/20">
                        <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> ${esc(d.hero_badge)}
                    </span>
                    <h4 class="text-base font-extrabold leading-snug">${esc(d.hero_title)} <span class="text-sky-400">${esc(d.hero_highlight)}</span></h4>
                    <p class="text-[11px] text-neutral-400 leading-relaxed">${esc(d.hero_description)}</p>
                    <div class="flex flex-wrap gap-2 pt-1">
                        <span class="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-[11px] font-bold">${esc(d.hero_btn1_text)}</span>
                        <span class="px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-700 text-neutral-200 text-[11px] font-bold">${esc(d.hero_btn2_text)}</span>
                    </div>
                </div>

                <!-- Application Form Preview -->
                <div class="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 space-y-3">
                    <div class="text-center space-y-1">
                        <h4 class="text-sm font-extrabold">${esc(d.apply_title)}</h4>
                        <p class="text-[11px] text-neutral-400">${esc(d.apply_subtitle)}</p>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                            <label class="block text-[10px] font-semibold text-neutral-400 mb-1">${esc(d.apply_name_label)}</label>
                            <input type="text" readonly placeholder="${esc(d.apply_name_placeholder)}" class="w-full px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-[11px] text-white placeholder-neutral-500">
                        </div>
                        <div>
                            <label class="block text-[10px] font-semibold text-neutral-400 mb-1">${esc(d.apply_email_label)}</label>
                            <input type="text" readonly placeholder="${esc(d.apply_email_placeholder)}" class="w-full px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-[11px] text-white placeholder-neutral-500">
                        </div>
                        <div>
                            <label class="block text-[10px] font-semibold text-neutral-400 mb-1">${esc(d.apply_phone_label)}</label>
                            <input type="text" readonly placeholder="${esc(d.apply_phone_placeholder)}" class="w-full px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-[11px] text-white placeholder-neutral-500">
                        </div>
                        <div>
                            <label class="block text-[10px] font-semibold text-neutral-400 mb-1">${esc(d.apply_type_label)}</label>
                            <div class="px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-[11px] text-neutral-300">🏥 Caafimaad</div>
                        </div>
                        <div>
                            <label class="block text-[10px] font-semibold text-neutral-400 mb-1">${esc(d.apply_premium_label)}</label>
                            <div class="px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-[11px] text-neutral-400">50</div>
                        </div>
                        <div>
                            <label class="block text-[10px] font-semibold text-neutral-400 mb-1">${esc(d.apply_coverage_label)}</label>
                            <div class="px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-[11px] text-neutral-400">10000</div>
                        </div>
                    </div>
                    <div class="w-full py-2.5 rounded-xl azure-gradient text-center font-extrabold text-[11px] text-white">${esc(d.apply_submit_text)}</div>
                </div>

                <!-- Contact Form Preview -->
                <div class="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 space-y-2.5">
                    <h4 class="text-xs font-extrabold">${esc(d.contact_form_title)}</h4>
                    <p class="text-[11px] text-neutral-400">${esc(d.contact_form_subtitle)}</p>
                    <input type="text" readonly placeholder="${esc(d.contact_name_placeholder)}" class="w-full px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-[11px] text-white placeholder-neutral-500">
                    <input type="text" readonly placeholder="${esc(d.contact_email_placeholder)}" class="w-full px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-[11px] text-white placeholder-neutral-500">
                    <input type="text" readonly placeholder="${esc(d.contact_phone_placeholder)}" class="w-full px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-[11px] text-white placeholder-neutral-500">
                    <input type="text" readonly placeholder="${esc(d.contact_subject_placeholder)}" class="w-full px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-[11px] text-white placeholder-neutral-500">
                    <textarea readonly rows="2" placeholder="${esc(d.contact_message_placeholder)}" class="w-full px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-[11px] text-white placeholder-neutral-500"></textarea>
                    <div class="w-full py-2 rounded-lg border border-blue-500/40 bg-blue-500/10 text-blue-300 text-center font-bold text-[11px]">${esc(d.contact_submit_text)}</div>
                </div>

                <!-- Footer Preview -->
                <div class="bg-neutral-950 border border-neutral-800 rounded-2xl p-3 text-center space-y-1 text-[10px] text-neutral-400">
                    <p>${esc(d.contact_phone)} • ${esc(d.contact_email)} • ${esc(d.contact_address)}</p>
                    ${d.footer_text ? `<p class="text-neutral-300">${esc(d.footer_text)}</p>` : ''}
                    <p class="text-neutral-500">${esc(d.copyright_text)}</p>
                </div>
            `;
        }

        renderPreview();
        form.addEventListener('input', renderPreview);

        async function saveWcm() {
            const d = collect(form);
            const nextCms = Object.assign({}, c, {
                hero_btn1_text: d.hero_btn1_text,
                hero_btn2_text: d.hero_btn2_text,
                services_title: d.services_title,
                services_subtitle: d.services_subtitle,
                pricing_title: d.pricing_title,
                pricing_subtitle: d.pricing_subtitle,
                contact_title: d.contact_title,
                contact_subtitle: d.contact_subtitle,
                footer_text: d.footer_text,
                copyright_text: d.copyright_text,
                forms: Object.assign({}, f, {
                    apply_title: d.apply_title,
                    apply_subtitle: d.apply_subtitle,
                    apply_name_label: d.apply_name_label,
                    apply_name_placeholder: d.apply_name_placeholder,
                    apply_email_label: d.apply_email_label,
                    apply_email_placeholder: d.apply_email_placeholder,
                    apply_phone_label: d.apply_phone_label,
                    apply_phone_placeholder: d.apply_phone_placeholder,
                    apply_type_label: d.apply_type_label,
                    apply_premium_label: d.apply_premium_label,
                    apply_coverage_label: d.apply_coverage_label,
                    apply_submit_text: d.apply_submit_text,
                    contact_form_title: d.contact_form_title,
                    contact_form_subtitle: d.contact_form_subtitle,
                    contact_name_placeholder: d.contact_name_placeholder,
                    contact_email_placeholder: d.contact_email_placeholder,
                    contact_phone_placeholder: d.contact_phone_placeholder,
                    contact_subject_placeholder: d.contact_subject_placeholder,
                    contact_message_placeholder: d.contact_message_placeholder,
                    contact_submit_text: d.contact_submit_text
                })
            });
            const payload = {
                hero_badge: d.hero_badge,
                hero_title: d.hero_title,
                hero_highlight: d.hero_highlight,
                hero_description: d.hero_description,
                contact_phone: d.contact_phone,
                whatsapp_number: d.whatsapp_number,
                contact_email: d.contact_email,
                contact_address: d.contact_address,
                cms_data: nextCms
            };
            try {
                S.settings = await api('/site-settings', { method: 'PUT', body: payload });
                toast('✅ Qoraallada website-ka iyo foomamka waa la keydiyay!');
            } catch (ex) {
                toast(ex.message, false);
            }
        }

        form.addEventListener('submit', async e => {
            e.preventDefault();
            await saveWcm();
        });
        $('wcmSaveTopBtn').addEventListener('click', saveWcm);
    }

    // ====================================================================
    // Customer Communication & Support Center
    // ====================================================================
    const SUP_STATUS_LABEL = { Open: 'Furan (Open)', Pending: 'Sugaya (Pending)', Replied: 'La Jawaabay', Resolved: 'La Xaliyay' };
    const SUP_STATUS_CLS = {
        Open: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
        Pending: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        Replied: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
        Resolved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
    };
    const SUP_PRIO_CLS = {
        High: 'bg-red-500/15 text-red-300 border-red-500/30',
        Medium: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
        Low: 'bg-neutral-800 text-neutral-300 border-neutral-700'
    };
    const SUP_CH_META = {
        email: { label: 'Email', icon: 'mail', cls: 'bg-blue-500/10 text-blue-300 border-blue-500/25' },
        whatsapp: { label: 'WhatsApp', icon: 'chat', cls: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25' },
        website: { label: 'Website', icon: 'globe', cls: 'bg-sky-500/10 text-sky-300 border-sky-500/25' }
    };
    const supStatusBadge = s => `<span class="inline-block px-2.5 py-1 rounded-full text-[11px] font-bold border ${SUP_STATUS_CLS[s] || 'bg-neutral-800 text-neutral-300 border-neutral-700'}">${esc(SUP_STATUS_LABEL[s] || s || '—')}</span>`;
    const supPrioBadge = p => `<span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${SUP_PRIO_CLS[p] || SUP_PRIO_CLS.Medium}">${esc(p || 'Medium')}</span>`;
    const supChanBadge = c => {
        const m = SUP_CH_META[c] || SUP_CH_META.website;
        return `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${m.cls}">${ic(ICON[m.icon], 12)} ${esc(m.label)}</span>`;
    };
    const deliveryBadge = (s, err) => {
        if (!s) return '';
        const l = String(s).toLowerCase();
        const cls = (l === 'sent' || l === 'delivered' || l === 'read' || l === 'received')
            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
            : l === 'failed'
                ? 'bg-red-500/15 text-red-300 border-red-500/30'
                : 'bg-amber-500/15 text-amber-300 border-amber-500/30';
        return `<span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${cls}" ${err ? `title="${esc(err)}"` : ''}>${esc(s)}</span>`;
    };

    async function loadSupportData() {
        const ui = S.supportUi;
        const qs = new URLSearchParams();
        if (ui.q.trim()) qs.set('q', ui.q.trim());
        if (ui.channel) qs.set('channel', ui.channel);
        if (ui.status) qs.set('status', ui.status);
        if (ui.priority) qs.set('priority', ui.priority);
        if (ui.read) qs.set('read', ui.read);
        if (ui.date_from) qs.set('date_from', ui.date_from);
        if (ui.date_to) qs.set('date_to', ui.date_to);

        const [stats, convs, integrations, qrs] = await Promise.all([
            api('/support/stats'),
            api('/support/conversations' + (qs.toString() ? '?' + qs.toString() : '')),
            api('/support/integrations'),
            api('/support/quick-replies')
        ]);
        S.supportStats = stats;
        S.supportConvs = convs;
        S.integrations = integrations;
        S.quickReplies = qrs;
        if (ui.tab === 'email_logs') S.emailLogs = await api('/support/email-logs');
        else if (ui.tab === 'whatsapp_logs') S.waLogs = await api('/support/whatsapp-logs');
        updateBadge();
    }

    function supportKpisHtml() {
        const st = S.supportStats || { total_messages: 0, unread_messages: 0, pending_responses: 0, replied_messages: 0, resolved_conversations: 0 };
        return `
            <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                ${statCard('Total Messages', st.total_messages, `${st.website_count || 0} Web • ${st.email_count || 0} Email • ${st.whatsapp_count || 0} WA`)}
                ${statCard('Unread Messages', `<span class="${st.unread_messages ? 'text-sky-400' : ''}">${st.unread_messages}</span>`, 'Fariimo aan la akhrin')}
                ${statCard('Pending Responses', `<span class="${st.pending_responses ? 'text-amber-400' : ''}">${st.pending_responses}</span>`, 'Open & Pending')}
                ${statCard('Replied Messages', st.replied_messages, 'La jawaabay')}
                ${statCard('Resolved Conversations', `<span class="text-emerald-400">${st.resolved_conversations}</span>`, 'Wada-sheekaysiyo xiran')}
            </div>`;
    }

    function renderSupportTabContent() {
        const ui = S.supportUi;
        const box = $('supBody');
        if (!box) return;

        if (ui.tab === 'conversations') {
            const rows = S.supportConvs || [];
            box.innerHTML = `
                <div class="space-y-4">
                    <div class="flex flex-wrap items-center gap-3">
                        <div class="relative flex-1 min-w-[220px]">
                            <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500 pointer-events-none">${ic(ICON.search, 16)}</span>
                            <input id="supQ" type="search" value="${esc(ui.q)}" placeholder="Raadi magac, email, telefoon, subject..." class="${INPUT} pl-10">
                        </div>
                        <select id="supChan" class="${INPUT} !w-auto">
                            <option value="">Dhammaan Kanaalada</option>
                            <option value="website" ${ui.channel === 'website' ? 'selected' : ''}>🌐 Website</option>
                            <option value="email" ${ui.channel === 'email' ? 'selected' : ''}>✉️ Email</option>
                            <option value="whatsapp" ${ui.channel === 'whatsapp' ? 'selected' : ''}>💬 WhatsApp</option>
                        </select>
                        <select id="supStat" class="${INPUT} !w-auto">
                            <option value="">Dhammaan Xaaladaha</option>
                            <option value="Open" ${ui.status === 'Open' ? 'selected' : ''}>Open</option>
                            <option value="Pending" ${ui.status === 'Pending' ? 'selected' : ''}>Pending</option>
                            <option value="Replied" ${ui.status === 'Replied' ? 'selected' : ''}>Replied</option>
                            <option value="Resolved" ${ui.status === 'Resolved' ? 'selected' : ''}>Resolved</option>
                        </select>
                        <select id="supPrio" class="${INPUT} !w-auto">
                            <option value="">Dhammaan Muhiimadda</option>
                            <option value="High" ${ui.priority === 'High' ? 'selected' : ''}>🔴 High</option>
                            <option value="Medium" ${ui.priority === 'Medium' ? 'selected' : ''}>🟡 Medium</option>
                            <option value="Low" ${ui.priority === 'Low' ? 'selected' : ''}>⚪ Low</option>
                        </select>
                        <input id="supFrom" type="date" value="${esc(ui.date_from)}" title="Laga bilaabo" class="${INPUT} !w-auto text-xs">
                        <input id="supTo" type="date" value="${esc(ui.date_to)}" title="Ilaa" class="${INPUT} !w-auto text-xs">
                        <button type="button" id="supReset" class="${BTN_GHOST}">Nadiifi</button>
                    </div>
                    <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
                        <span>${rows.length} wada-sheekaysi</span>
                        <div class="flex flex-wrap items-center gap-2">
                            <span class="px-2.5 py-1 rounded-full border bg-emerald-500/10 text-emerald-300 border-emerald-500/30">
                                WhatsApp Support: ${S.integrations?.whatsapp?.configured ? 'Diyaar (API + wa.me)' : 'wa.me Direct (Diyaar ✅)'}
                            </span>
                        </div>
                    </div>
                    <div class="${CARD} overflow-hidden">
                        <div class="overflow-x-auto">
                            ${rows.length ? `
                            <table class="w-full text-left">
                                <thead>
                                    <tr class="text-[11px] uppercase tracking-wide text-neutral-500 bg-neutral-950/50">
                                        <th class="px-4 py-3 font-bold">Macmiilka</th>
                                        <th class="px-4 py-3 font-bold">Email &amp; Telefoon</th>
                                        <th class="px-4 py-3 font-bold">Subject &amp; Fariinta</th>
                                        <th class="px-4 py-3 font-bold">Kanaalka</th>
                                        <th class="px-4 py-3 font-bold">Muhiimadda</th>
                                        <th class="px-4 py-3 font-bold">Xaalad</th>
                                        <th class="px-4 py-3 font-bold">Taariikh</th>
                                        <th class="px-4 py-3 font-bold text-right">Ficil</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${rows.map(c => `
                                    <tr class="border-t border-neutral-800 hover:bg-neutral-800/30 transition ${c.is_read ? '' : 'bg-blue-500/[0.05]'}">
                                        <td class="px-4 py-3 text-sm align-top">
                                            <p class="${c.is_read ? 'font-semibold' : 'font-extrabold'} whitespace-nowrap">
                                                ${!c.is_read ? '<span class="inline-block w-2 h-2 rounded-full bg-sky-400 mr-1.5" title="Aan la akhrin"></span>' : ''}
                                                ${esc(c.customer_name)}
                                            </p>
                                            <div class="mt-1">${typeBadge(c.policy_type)}</div>
                                        </td>
                                        <td class="px-4 py-3 text-xs align-top">
                                            <p class="text-neutral-400">${esc(c.customer_email || '—')}</p>
                                            <div class="flex items-center gap-1.5 mt-1">
                                                ${waNumber(c.customer_phone)
                                                    ? `<span class="text-neutral-200 font-mono">${esc(c.customer_phone)}</span>
                                                       <a href="${waUrl(c.customer_phone, `Salaan ${String(c.customer_name || '').split(' ')[0]}, waad ku mahadsan tahay inaad la soo xiriirtay Amaan Insurance. Waxaan kaaga soo jawaabaynaa fariintaadii ku saabsanayd "${trunc(c.subject || c.last_message_preview, 60)}".`)}" target="_blank" rel="noopener" title="Toos u fur WhatsApp" class="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25 text-[11px] font-bold inline-flex items-center gap-1 transition">${ic(ICON.chat, 12)} WhatsApp</a>`
                                                    : '<span class="text-amber-400 font-semibold">⚠️ Lambarka macmiilka la waayay</span>'}
                                            </div>
                                        </td>
                                        <td class="px-4 py-3 text-xs align-top max-w-xs">
                                            <p class="font-bold text-white truncate">${esc(c.subject)}</p>
                                            <p class="text-neutral-400 mt-0.5 line-clamp-2">${esc(trunc(c.last_message_preview, 100))}</p>
                                        </td>
                                        <td class="px-4 py-3 align-top whitespace-nowrap">${supChanBadge(c.channel)}</td>
                                        <td class="px-4 py-3 align-top whitespace-nowrap">${supPrioBadge(c.priority)}</td>
                                        <td class="px-4 py-3 align-top whitespace-nowrap">${supStatusBadge(c.status)}</td>
                                        <td class="px-4 py-3 text-xs text-neutral-400 align-top whitespace-nowrap">${fmtDate(c.last_message_at)}</td>
                                        <td class="px-4 py-3 align-top text-right whitespace-nowrap">
                                            <div class="inline-flex items-center gap-2">
                                                <button type="button" data-act="supopen" data-id="${c.id}" class="${BTN_GHOST}">${ic(ICON.chat, 13)} Fur</button>
                                                ${c.status !== 'Resolved' ? `<button type="button" data-act="supresolve" data-id="${c.id}" title="Calaamadee La Xaliyay" class="px-2.5 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 text-xs font-semibold transition">${ic(ICON.check, 13)}</button>` : ''}
                                            </div>
                                        </td>
                                    </tr>`).join('')}
                                </tbody>
                            </table>` : '<div class="p-12 text-center text-sm text-neutral-500">Wax wada-sheekaysi ah oo u dhigma raadintaada lama helin.</div>'}
                        </div>
                    </div>
                </div>`;

            let qTimer;
            $('supQ').addEventListener('input', e => {
                ui.q = e.target.value;
                clearTimeout(qTimer);
                qTimer = setTimeout(async () => { await loadSupportData(); renderSupportTabContent(); }, 250);
            });
            const bindFilter = (id, key) => $(id).addEventListener('change', async e => { ui[key] = e.target.value; await loadSupportData(); renderSupportTabContent(); });
            bindFilter('supChan', 'channel');
            bindFilter('supStat', 'status');
            bindFilter('supPrio', 'priority');
            bindFilter('supFrom', 'date_from');
            bindFilter('supTo', 'date_to');
            $('supReset').addEventListener('click', async () => {
                Object.assign(ui, { q: '', channel: '', status: '', priority: '', read: '', date_from: '', date_to: '' });
                await loadSupportData();
                renderSupportTabContent();
            });
        } else if (ui.tab === 'email_logs') {
            const rows = S.emailLogs || [];
            box.innerHTML = `
                <div class="${CARD} overflow-hidden">
                    <div class="p-4 border-b border-neutral-800 flex items-center justify-between">
                        <p class="text-xs text-neutral-400">Diiwaanka Email-ka (Inbound, Replies, Forwards, Notifications) — ${rows.length} diiwaan</p>
                    </div>
                    <div class="overflow-x-auto">
                        ${rows.length ? `
                        <table class="w-full text-left">
                            <thead><tr class="text-[11px] uppercase tracking-wide text-neutral-500 bg-neutral-950/50">
                                <th class="px-4 py-3 font-bold">Nooca</th>
                                <th class="px-4 py-3 font-bold">Loo Diray / Soo Diray</th>
                                <th class="px-4 py-3 font-bold">Subject</th>
                                <th class="px-4 py-3 font-bold">Xaalad</th>
                                <th class="px-4 py-3 font-bold">Taariikh</th>
                                <th class="px-4 py-3 font-bold"></th>
                            </tr></thead>
                            <tbody>
                                ${rows.map(e => `
                                <tr class="border-t border-neutral-800 hover:bg-neutral-800/30">
                                    <td class="px-4 py-3 text-xs whitespace-nowrap"><span class="font-bold">${esc(e.direction)}</span> • <span class="text-neutral-400">${esc(e.action_type)}</span></td>
                                    <td class="px-4 py-3 text-xs"><p class="font-bold text-white">${esc(e.direction === 'inbound' ? e.from_email : e.to_email)}</p><p class="text-neutral-500">${esc(e.customer_name || '')}</p></td>
                                    <td class="px-4 py-3 text-xs max-w-xs"><p class="font-semibold truncate">${esc(e.subject || '—')}</p>${e.error_message ? `<p class="text-red-400 truncate mt-0.5">${esc(e.error_message)}</p>` : ''}</td>
                                    <td class="px-4 py-3">${deliveryBadge(e.status, e.error_message)}</td>
                                    <td class="px-4 py-3 text-xs text-neutral-400 whitespace-nowrap">${fmtDate(e.created_at)}</td>
                                    <td class="px-4 py-3 text-right">${e.conversation_id ? `<button type="button" data-act="supopen" data-id="${e.conversation_id}" class="${BTN_GHOST}">Fur</button>` : ''}</td>
                                </tr>`).join('')}
                            </tbody>
                        </table>` : '<div class="p-12 text-center text-sm text-neutral-500">Wali wax email log ah ma diiwaangashana.</div>'}
                    </div>
                </div>`;
        } else if (ui.tab === 'whatsapp_logs') {
            const rows = S.waLogs || [];
            box.innerHTML = `
                <div class="${CARD} overflow-hidden">
                    <div class="p-4 border-b border-neutral-800 flex items-center justify-between">
                        <p class="text-xs text-neutral-400">Diiwaanka Fariimaha WhatsApp — ${rows.length} diiwaan</p>
                    </div>
                    <div class="overflow-x-auto">
                        ${rows.length ? `
                        <table class="w-full text-left">
                            <thead><tr class="text-[11px] uppercase tracking-wide text-neutral-500 bg-neutral-950/50">
                                <th class="px-4 py-3 font-bold">Jiho</th>
                                <th class="px-4 py-3 font-bold">Macmiil &amp; Lambar</th>
                                <th class="px-4 py-3 font-bold">Fariinta</th>
                                <th class="px-4 py-3 font-bold">Delivery Status</th>
                                <th class="px-4 py-3 font-bold">Taariikh</th>
                                <th class="px-4 py-3 font-bold"></th>
                            </tr></thead>
                            <tbody>
                                ${rows.map(w => `
                                <tr class="border-t border-neutral-800 hover:bg-neutral-800/30">
                                    <td class="px-4 py-3 text-xs whitespace-nowrap font-bold">${w.direction === 'inbound' ? '⬇️ Soo galay' : '⬆️ La diray'}</td>
                                    <td class="px-4 py-3 text-xs"><p class="font-bold text-white">${esc(w.customer_name || 'Macmiil')}</p><p class="text-neutral-400">${esc(w.wa_phone)}</p></td>
                                    <td class="px-4 py-3 text-xs max-w-md"><p class="text-neutral-300 truncate">${esc(trunc(w.message_body, 110))}</p>${w.error_message ? `<p class="text-red-400 truncate mt-0.5">${esc(w.error_message)}</p>` : ''}</td>
                                    <td class="px-4 py-3">${deliveryBadge(w.status, w.error_message)}</td>
                                    <td class="px-4 py-3 text-xs text-neutral-400 whitespace-nowrap">${fmtDate(w.created_at)}</td>
                                    <td class="px-4 py-3 text-right">${w.conversation_id ? `<button type="button" data-act="supopen" data-id="${w.conversation_id}" class="${BTN_GHOST}">Fur</button>` : ''}</td>
                                </tr>`).join('')}
                            </tbody>
                        </table>` : '<div class="p-12 text-center text-sm text-neutral-500">Wali wax WhatsApp log ah ma diiwaangashana.</div>'}
                    </div>
                </div>`;
        } else if (ui.tab === 'settings') {
            const em = S.integrations?.email || {};
            const wa = S.integrations?.whatsapp || {};
            const qrs = S.quickReplies || [];
            box.innerHTML = `
                <!-- Auto-Reply & Messaging Channels Status Banner -->
                <div class="${CARD} p-6 mb-6 space-y-4 border border-emerald-500/30 bg-emerald-500/[0.04]">
                    <div class="flex flex-wrap items-center justify-between gap-3">
                        <div class="flex items-center gap-3">
                            <span class="w-3 h-3 rounded-full bg-emerald-400 animate-pulse"></span>
                            <div>
                                <h3 class="font-extrabold text-base text-white">🤖 Nidaamka Jawaab-celinta Tooska ah (Auto-Reply &amp; Direct Messaging)</h3>
                                <p class="text-xs text-neutral-400 mt-0.5">Fariimaha macaamiisha si toos ah ayaa looga jawaabaa, adigoon ku xirnayn WhatsApp furasho.</p>
                            </div>
                        </div>
                        <span class="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">SHAQAYNAYA (ACTIVE) ✅</span>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                        <div class="p-4 rounded-xl bg-neutral-900/80 border border-neutral-800 space-y-2">
                            <div class="flex items-center justify-between">
                                <span class="text-xs font-bold text-white flex items-center gap-2">⚡ 1. Fariinta Tooska ah ee Macmiilka (Instant Auto-Reply)</span>
                                <span class="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">Otomaatig</span>
                            </div>
                            <p class="text-xs text-neutral-400">Marka macmiilku foomka xiriirka fariin ka soo diro, nidaamku isla markiiba wuxuu si otomaatig ah ugu kaydiyaa wada-sheekaysigiisa fariin xaqiijin ah (Auto-Reply) isagoo wata magaciisa iyo lambarka rasmiga ah ee Amaan Insurance (+252 61 429 9319).</p>
                        </div>
                        <div class="p-4 rounded-xl bg-neutral-900/80 border border-neutral-800 space-y-2">
                            <div class="flex items-center justify-between">
                                <span class="text-xs font-bold text-white flex items-center gap-2">💬 2. Direct Dashboard Reply (Kama baahna WhatsApp)</span>
                                <span class="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300">Toos uga Jawaab</span>
                            </div>
                            <p class="text-xs text-neutral-400">Uma baahnid inaad WhatsApp furto! Gudaha conversation kasta, ku dhufo <b>"Dir Jawaabta (Direct Dashboard Reply)"</b> — fariintu toos ayay ugu kaydsamaysaa nidaamka waxayna noqonaysaa <i>Replied / Resolved</i>.</p>
                        </div>
                    </div>

                    <div class="p-4 rounded-xl bg-neutral-900/50 border border-neutral-800/80 space-y-1 text-xs text-neutral-300">
                        <p class="font-bold text-white flex items-center gap-1.5">📱 3. WhatsApp Direct (wa.me) — Lambarka Toos ayaa loo dhex-geeyaa:</p>
                        <p class="text-neutral-400">Haddii aad doorato inaad WhatsApp ku furto (<b>"Fur WhatsApp (wa.me)"</b>), ma jirto wax lambar ah oo aad gacanta ku qorayso ama raadinayso — nidaamku wuxuu toos lambarka macmiilka (+252...) iyo qoraalka aad diyaarisay ugu furayaa WhatsApp!</p>
                    </div>
                </div>

                <div class="grid grid-cols-1 gap-6">
                    <div class="${CARD} p-6 space-y-4">
                        <div class="flex items-center justify-between gap-2">
                            <h3 class="font-extrabold text-sm flex items-center gap-2">${ic(ICON.chat, 16)} WhatsApp Integration (Habka Keliya ee Jawaab Celinta)</h3>
                            <span class="px-2.5 py-1 rounded-full text-[11px] font-bold border bg-emerald-500/15 text-emerald-300 border-emerald-500/30">${wa.configured ? 'Configured (Meta API + wa.me)' : 'wa.me Direct (Diyaar ✅)'}</span>
                        </div>
                        <div class="text-xs text-neutral-400 space-y-1.5">
                            <p>Habka Hadda: <b class="text-emerald-400">wa.me Toos ah + Direct Reply (Diyaar oo shaqaynaya)</b></p>
                            <p>Lambarka Rasmiga ah: <b class="text-white">+252 61 429 9319</b></p>
                            <p>Webhook URL (Meta API): <code class="text-emerald-300">${esc(wa.webhookPath || '/api/webhooks/whatsapp')}</code></p>
                            ${wa.missingVars?.length ? `<p class="text-neutral-500 pt-1">Meta Cloud API: <i>Ikhtiyaari (Optional) — looma baahna maadaama wa.me Direct &amp; Dashboard Reply ay si buuxda u shaqaynayaan.</i></p>` : ''}
                        </div>
                    </div>
                </div>

                <div class="${CARD} p-6 mt-6 space-y-5">
                    <div class="flex items-center justify-between">
                        <div>
                            <h3 class="font-extrabold text-sm">Quick Replies (Jawaabaha Diyaarsan ee WhatsApp)</h3>
                            <p class="text-xs text-neutral-400 mt-0.5">Shaqaaluhu hal gujis ayay ugu dari karaan jawaabaha WhatsApp.</p>
                        </div>
                    </div>
                    <form id="qrForm" class="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <input id="qrTitle" type="text" required placeholder="Magaca (tusaale: Salaan)" class="${INPUT}">
                        <select id="qrChan" class="${INPUT}">
                            <option value="whatsapp">WhatsApp</option>
                            <option value="all">Dhammaan</option>
                        </select>
                        <input id="qrBody" type="text" required placeholder="Qoraalka jawaabta..." class="${INPUT} sm:col-span-2">
                        <div class="sm:col-span-4 flex justify-end"><button type="submit" class="${BTN}">${ic(ICON.plus, 14)} Ku dar Quick Reply</button></div>
                    </form>
                    <div class="divide-y divide-neutral-800 border-t border-neutral-800">
                        ${qrs.length ? qrs.map(q => `
                        <div class="py-3 flex items-start justify-between gap-4">
                            <div class="min-w-0">
                                <p class="text-xs font-bold text-white">${esc(q.title)} <span class="ml-2 px-2 py-0.5 rounded-full text-[10px] bg-neutral-800 text-neutral-300">${esc(q.channel)}</span></p>
                                <p class="text-xs text-neutral-400 mt-1 break-words">${esc(q.body)}</p>
                            </div>
                            <button type="button" data-act="delqr" data-id="${q.id}" title="Tirtir" class="p-2 rounded-lg text-neutral-500 hover:text-red-400 hover:bg-red-500/10 transition">${ic(ICON.trash, 14)}</button>
                        </div>`).join('') : '<p class="py-4 text-xs text-neutral-500">Quick replies ma jiraan.</p>'}
                    </div>
                </div>`;

            $('qrForm').addEventListener('submit', async e => {
                e.preventDefault();
                try {
                    const created = await api('/support/quick-replies', {
                        method: 'POST',
                        body: { title: $('qrTitle').value.trim(), channel: $('qrChan').value, body: $('qrBody').value.trim() }
                    });
                    S.quickReplies.push(created);
                    toast('✅ Quick reply waa la kaydiyay.');
                    renderSupportTabContent();
                } catch (err) { toast(err.message, false); }
            });
        }
    }

    async function vSupport() {
        const ui = S.supportUi;
        if (ui.tab === 'email_logs') ui.tab = 'conversations';
        $('view').innerHTML = `
            <div class="fade-in space-y-6">
                <div id="supKpis">${supportKpisHtml()}</div>
                <div class="flex flex-wrap gap-2 border-b border-neutral-800 pb-3">
                    <button type="button" data-suptab="conversations" class="px-4 py-2 rounded-xl text-xs font-bold border transition ${ui.tab === 'conversations' ? 'bg-blue-500/15 text-blue-300 border-blue-500/40' : 'border-neutral-800 text-neutral-400 hover:text-white'}">💬 Wada Sheekaysiga</button>
                    <button type="button" data-suptab="whatsapp_logs" class="px-4 py-2 rounded-xl text-xs font-bold border transition ${ui.tab === 'whatsapp_logs' ? 'bg-blue-500/15 text-blue-300 border-blue-500/40' : 'border-neutral-800 text-neutral-400 hover:text-white'}">📱 Diiwaanka WhatsApp</button>
                    <button type="button" data-suptab="settings" class="px-4 py-2 rounded-xl text-xs font-bold border transition ${ui.tab === 'settings' ? 'bg-blue-500/15 text-blue-300 border-blue-500/40' : 'border-neutral-800 text-neutral-400 hover:text-white'}">⚙️ Quick Replies &amp; WhatsApp</button>
                </div>
                <div id="supBody"><p class="py-12 text-center text-sm text-neutral-500">Waa la soo rarayaa...</p></div>
            </div>`;

        document.querySelectorAll('[data-suptab]').forEach(btn => btn.addEventListener('click', async () => {
            ui.tab = btn.dataset.suptab;
            vSupport();
        }));

        try {
            await loadSupportData();
            if ($('supKpis')) $('supKpis').innerHTML = supportKpisHtml();
            renderSupportTabContent();
        } catch (err) {
            if ($('supBody')) $('supBody').innerHTML = `<div class="p-8 text-center text-sm text-red-400">${esc(err.message)}</div>`;
        }
    }

    async function resolveConversation(id) {
        try {
            await api('/support/conversations/' + id, { method: 'PATCH', body: { status: 'Resolved', is_read: true } });
            toast('✅ Wada-sheekaysiga waxaa loo calaamadiyay Resolved.');
            await loadSupportData();
            if (S.view === 'support') {
                if ($('supKpis')) $('supKpis').innerHTML = supportKpisHtml();
                renderSupportTabContent();
            }
        } catch (err) { toast(err.message, false); }
    }

    async function openSupportConversation(id) {
        const m = openModal(`<div class="p-12 text-center text-sm text-neutral-400">Waa la soo rarayaa...</div>`, true);
        let data;
        try { data = await api(`/support/conversations/${id}`); }
        catch (err) { m.close(); return toast(err.message, false); }

        let conv = data.conversation;
        if (!conv.is_read) {
            api(`/support/conversations/${id}`, { method: 'PATCH', body: { is_read: true } }).then(up => {
                conv.is_read = true;
                const found = S.supportConvs.find(x => x.id === id);
                if (found) found.is_read = true;
                loadSupportData().then(() => {
                    if (S.view === 'support' && $('supKpis')) { $('supKpis').innerHTML = supportKpisHtml(); renderSupportTabContent(); }
                }).catch(() => {});
            }).catch(() => {});
        }

        const buildTimeline = () => {
            const items = [
                ...(data.messages || []).map(x => ({
                    kind: 'customer', at: x.created_at, name: x.name, body: x.message,
                    channel: x.channel || conv.channel, subject: x.subject, status: null, error: null
                })),
                ...(data.replies || []).map(r => ({
                    kind: r.sender_type === 'customer' ? 'customer' : (r.reply_type === 'note' ? 'note' : 'admin'),
                    at: r.created_at, name: r.user_name || (r.sender_type === 'customer' ? conv.customer_name : 'Kooxda'),
                    body: r.body, channel: r.channel, subject: r.subject,
                    recipient: r.recipient_email || r.wa_phone,
                    status: r.email_status || r.wa_status,
                    error: r.email_error || r.wa_error
                }))
            ].sort((a, b) => new Date(a.at) - new Date(b.at));

            return items.map(it => {
                if (it.kind === 'customer') {
                    return `<div class="flex"><div class="max-w-[85%] rounded-2xl rounded-tl-sm bg-neutral-800 px-4 py-3">
                        <div class="flex items-center gap-2 mb-1">${supChanBadge(it.channel === 'whatsapp_inbound' ? 'whatsapp' : it.channel === 'email_inbound' ? 'email' : it.channel)}</div>
                        <p class="text-sm whitespace-pre-wrap break-words">${esc(it.body)}</p>
                        <p class="text-[11px] text-neutral-400 mt-1.5">${esc(it.name)} • ${fmtDate(it.at)}</p>
                    </div></div>`;
                }
                if (it.kind === 'note') {
                    return `<div class="flex justify-end"><div class="max-w-[85%] rounded-2xl rounded-tr-sm bg-amber-500/10 border border-amber-500/25 px-4 py-3">
                        <p class="text-[11px] font-bold text-amber-300 mb-1">Qoraal Gudaha ah (Internal Note)</p>
                        <p class="text-sm whitespace-pre-wrap break-words">${esc(it.body)}</p>
                        <p class="text-[11px] text-amber-200/70 mt-1.5">${esc(it.name)} • ${fmtDate(it.at)}</p>
                    </div></div>`;
                }
                const isWa = String(it.channel || '').startsWith('whatsapp');
                const bubbleCls = isWa ? 'bg-emerald-600/20 border-emerald-500/30' : 'bg-blue-600/20 border-blue-500/30';
                return `<div class="flex justify-end"><div class="max-w-[85%] rounded-2xl rounded-tr-sm border ${bubbleCls} px-4 py-3">
                    <div class="flex flex-wrap items-center gap-2 mb-1 text-[11px] text-neutral-300">
                        <span class="font-bold">${isWa ? 'WhatsApp' : it.channel === 'email_forward' ? 'Email Forward' : 'Email Reply'}</span>
                        ${it.recipient ? `<span class="text-neutral-400">→ ${esc(it.recipient)}</span>` : ''}
                        ${deliveryBadge(it.status, it.error)}
                    </div>
                    ${it.subject ? `<p class="text-xs font-bold text-white mb-1">${esc(it.subject)}</p>` : ''}
                    <p class="text-sm whitespace-pre-wrap break-words">${esc(it.body)}</p>
                    ${it.error ? `<p class="text-[11px] text-red-300 mt-1">Khalad: ${esc(it.error)}</p>` : ''}
                    <p class="text-[11px] text-neutral-400 mt-1.5">${esc(it.name)} • ${fmtDate(it.at)}</p>
                </div></div>`;
            }).join('');
        };

        let mode = 'whatsapp';
        const waConfigured = Boolean(S.integrations?.whatsapp?.configured);
        const policiesHtml = (data.matched_policies || []).length
            ? `<div class="flex flex-wrap items-center gap-2 pt-1">
                <span class="text-[11px] text-neutral-500">Polisiyada macmiilka:</span>
                ${data.matched_policies.map(p => `<button type="button" data-act="profile" data-id="${p.id}" class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-neutral-800 hover:bg-neutral-700 text-blue-300 border border-neutral-700">#${p.id} ${esc(p.policy_type)} (${esc(p.status)})</button>`).join('')}
               </div>` : '';

        m.el.firstElementChild.innerHTML = `
            ${modalHead(`${esc(conv.customer_name)} • ${esc(conv.subject)}`, `${esc(conv.customer_email || 'Email ma jiro')} • ${esc(conv.customer_phone || 'Telefoon ma jiro')}`)}
            <div class="p-6 space-y-5">
                <div class="flex flex-wrap items-center justify-between gap-3 bg-neutral-950/60 border border-neutral-800 rounded-2xl p-4">
                    <div class="flex flex-wrap items-center gap-2">
                        ${supChanBadge(conv.channel)}
                        ${typeBadge(conv.policy_type)}
                        <span id="convStatusWrap">${supStatusBadge(conv.status)}</span>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                        <select id="convStatusSel" class="${INPUT} !w-auto !py-1.5 !text-xs">
                            ${['Open', 'Pending', 'Replied', 'Resolved'].map(s => `<option value="${s}" ${conv.status === s ? 'selected' : ''}>${s}</option>`).join('')}
                        </select>
                        <select id="convPrioSel" class="${INPUT} !w-auto !py-1.5 !text-xs">
                            ${['Low', 'Medium', 'High'].map(p => `<option value="${p}" ${conv.priority === p ? 'selected' : ''}>Priority: ${p}</option>`).join('')}
                        </select>
                        <button type="button" id="convResolveBtn" class="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25 text-xs font-bold inline-flex items-center gap-1.5">${ic(ICON.check, 13)} Mark Resolved</button>
                    </div>
                    <div class="w-full">${policiesHtml}</div>
                </div>

                <div id="supTimeline" class="space-y-3 max-h-[36vh] overflow-y-auto pr-1">${buildTimeline()}</div>

                <div class="border-t border-neutral-800 pt-4 space-y-4">
                    <div class="flex flex-wrap gap-2">
                        <button type="button" data-cmode="whatsapp" class="px-3.5 py-2 rounded-xl text-xs font-bold border transition">${ic(ICON.chat, 13)} Reply WhatsApp</button>
                        <button type="button" data-cmode="note" class="px-3.5 py-2 rounded-xl text-xs font-bold border transition">📝 Internal Note</button>
                    </div>

                    <div id="supQrChips" class="flex flex-wrap gap-1.5">
                        ${(S.quickReplies || []).map(qr => `<button type="button" data-qr="${esc(qr.body)}" class="px-3 py-1 rounded-full border border-neutral-800 hover:border-blue-500/40 text-[11px] text-neutral-400 hover:text-blue-300 transition">${esc(qr.title)}</button>`).join('')}
                    </div>

                    <div id="supComposer"></div>
                    <div id="supErr" class="hidden p-3 rounded-xl text-xs font-semibold bg-red-500/15 text-red-300 border border-red-500/40"></div>
                </div>
            </div>`;

        const tl = $('supTimeline');
        tl.scrollTop = tl.scrollHeight;

        const syncMeta = async patch => {
            try {
                const up = await api(`/support/conversations/${id}`, { method: 'PATCH', body: patch });
                conv = up;
                $('convStatusWrap').innerHTML = supStatusBadge(conv.status);
                $('convStatusSel').value = conv.status;
                $('convPrioSel').value = conv.priority;
                toast('✅ Wada-sheekaysiga waa la cusboonaysiiyay.');
                await loadSupportData();
                if (S.view === 'support') { if ($('supKpis')) $('supKpis').innerHTML = supportKpisHtml(); renderSupportTabContent(); }
            } catch (err) { toast(err.message, false); }
        };
        $('convStatusSel').addEventListener('change', e => syncMeta({ status: e.target.value }));
        $('convPrioSel').addEventListener('change', e => syncMeta({ priority: e.target.value }));
        $('convResolveBtn').addEventListener('click', () => syncMeta({ status: 'Resolved', is_read: true }));

        const renderComposer = () => {
            m.el.querySelectorAll('[data-cmode]').forEach(b => {
                const active = b.dataset.cmode === mode;
                b.className = 'px-3.5 py-2 rounded-xl text-xs font-bold border transition inline-flex items-center gap-1.5 ' +
                    (active ? 'bg-blue-500/15 text-blue-300 border-blue-500/40' : 'border-neutral-800 text-neutral-400 hover:text-white');
            });
            $('supErr').classList.add('hidden');
            const comp = $('supComposer');
            if (mode === 'whatsapp') {
                const autoPhone = conv.customer_phone || (S.policies.find(p => p.email && conv.customer_email && p.email.toLowerCase() === conv.customer_email.toLowerCase())?.phone) || '';
                const cleanAutoPhone = waNumber(autoPhone);
                const firstName = String(conv.customer_name || '').split(' ')[0];
                const defaultWaMsg = `Salaan ${firstName}, waad ku mahadsan tahay inaad la soo xiriirtay Amaan Insurance. Waxaan kaaga soo jawaabaynaa fariintaadii ku saabsanayd "${trunc(conv.subject || conv.last_message_preview, 60)}": `;
                comp.innerHTML = `
                    <div class="space-y-3">
                        <div>
                            <label class="block text-xs font-semibold text-neutral-400 mb-1">Lambarka Macmiilka (WhatsApp / Telefoon)</label>
                            <input id="cWaPhone" type="tel" value="${esc(autoPhone)}" placeholder="+252 61 429 9319" class="${INPUT}">
                            <p class="text-[11px] ${cleanAutoPhone ? 'text-emerald-400' : 'text-amber-400 font-semibold'} mt-1">${cleanAutoPhone ? '✅ Lambarka macmiilka si toos ah ayaa database-ka looga soo qaaday.' : '⚠️ Lambarka macmiilka la waayay — macmiilku lambar telefoon ma laha, fadlan geli lambarka.'}</p>
                        </div>
                        <div class="flex flex-wrap gap-1.5" id="cQuickBtns">
                            <span class="text-[11px] text-neutral-400 self-center mr-1">⚡ Jawaabo Diyaarsan:</span>
                            <button type="button" data-tpl="Salaan ${esc(firstName)}, waad ku mahadsan tahay inaad la soo xiriirtay Amaan Insurance. Codsigaaga waa nala gaaray, kooxdayaduna si degdeg ah ayay u xallinaysaa." class="px-2.5 py-1 rounded-lg border border-neutral-800 hover:border-blue-500/40 text-[11px] text-neutral-300">Xaqiijin & Soo Dhaweyn</button>
                            <button type="button" data-tpl="Salaan ${esc(firstName)}, fadlan noo soo dir lambarkaaga aqoonsiga ama lambarka polisiga si aan xogtaada u hubinno." class="px-2.5 py-1 rounded-lg border border-neutral-800 hover:border-blue-500/40 text-[11px] text-neutral-300">Codsi Polis/Aqoonsi</button>
                            <button type="button" data-tpl="Salaan ${esc(firstName)}, waxaan ku faraxsan nahay inaan kuu xaqiijinno in kiiskaagii/su'aashaadii si buuxda loo xalliyay. Mahadsanid." class="px-2.5 py-1 rounded-lg border border-neutral-800 hover:border-blue-500/40 text-[11px] text-neutral-300">Kiiska Waa La Xalliyay</button>
                        </div>
                        <textarea id="cBody" rows="4" placeholder="Qor jawaabta macmiilka..." class="${INPUT}">${esc(defaultWaMsg)}</textarea>
                        <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <label class="flex items-center gap-2 text-xs text-neutral-400 cursor-pointer"><input id="cResolveAfter" type="checkbox" class="accent-emerald-500"> Calaamadee Resolved marka la diro</label>
                            <div class="flex flex-wrap gap-2">
                                <button type="button" id="cWaLinkBtn" class="${BTN}">${ic(ICON.chat, 14)} Fur WhatsApp (wa.me / Desktop)</button>
                                <button type="button" id="cDirectReplyBtn" class="${BTN_GHOST}">${ic(ICON.send, 14)} Dir Jawaabta (Direct Dashboard)</button>
                                ${waConfigured ? `<button type="button" id="cSendBtn" class="${BTN_GHOST}">${ic(ICON.send, 14)} Dir WhatsApp (API)</button>` : ''}
                            </div>
                        </div>
                        <p class="text-[11px] text-neutral-400">💡 <b>Fur WhatsApp:</b> Wuxuu toos lambarka macmiilka (+252...) iyo fariinta ugu dhex-furayaa WhatsApp (Desktop ama Web).</p>
                    </div>`;
                comp.querySelectorAll('[data-tpl]').forEach(tb => tb.addEventListener('click', () => {
                    const ta = $('cBody');
                    if (ta) { ta.value = tb.dataset.tpl; ta.focus(); }
                }));
            } else {
                comp.innerHTML = `
                    <div class="space-y-3">
                        <textarea id="cBody" rows="3" placeholder="Qor xasuusin gudaha ah (macmiilka looma dirayo)..." class="${INPUT}"></textarea>
                        <div class="flex justify-end"><button type="button" id="cSendBtn" class="${BTN}">Keydi Qoraalka Gudaha</button></div>
                    </div>`;
            }

            const showErr = msg => { const e = $('supErr'); e.textContent = msg; e.classList.remove('hidden'); };
            const reloadConv = async () => {
                data = await api(`/support/conversations/${id}`);
                conv = data.conversation;
                $('convStatusWrap').innerHTML = supStatusBadge(conv.status);
                $('convStatusSel').value = conv.status;
                $('supTimeline').innerHTML = buildTimeline();
                $('supTimeline').scrollTop = $('supTimeline').scrollHeight;
                await loadSupportData();
                if (S.view === 'support') { if ($('supKpis')) $('supKpis').innerHTML = supportKpisHtml(); renderSupportTabContent(); }
            };

            const sendBtn = $('cSendBtn');
            if (sendBtn) sendBtn.addEventListener('click', async () => {
                $('supErr').classList.add('hidden');
                const body = $('cBody').value.trim();
                if (!body) return showErr('Qor fariinta marka hore.');
                const payload = {
                    channel: mode,
                    body,
                    subject: $('cEmailSubj')?.value.trim(),
                    to_email: $('cEmailTo')?.value.trim(),
                    phone: $('cWaPhone')?.value.trim(),
                    mark_resolved: Boolean($('cResolveAfter')?.checked)
                };
                sendBtn.disabled = true;
                try {
                    const res = await api(`/support/conversations/${id}/reply`, { method: 'POST', body: payload });
                    $('cBody').value = '';
                    await reloadConv();
                    if (res.reply?.email_status === 'Failed') showErr('Email ma dirin: ' + (res.reply.email_error || 'SMTP khalad'));
                    else if (res.reply?.wa_status === 'failed') showErr('WhatsApp ma dirin: ' + (res.reply.wa_error || 'API khalad'));
                    else toast(mode === 'email' ? '✅ Email-ka waa la diray.' : mode === 'whatsapp' ? '✅ WhatsApp waa la diray.' : '✅ Qoraalka waa la keydiyay.');
                } catch (err) { showErr(err.message); }
                sendBtn.disabled = false;
            });

            const directBtn = $('cDirectReplyBtn');
            if (directBtn) directBtn.addEventListener('click', async () => {
                $('supErr').classList.add('hidden');
                const body = $('cBody').value.trim();
                const phone = $('cWaPhone')?.value.trim();
                if (!body) return showErr('Qor fariinta marka hore.');
                directBtn.disabled = true;
                try {
                    await api(`/support/conversations/${id}/reply`, {
                        method: 'POST',
                        body: { channel: 'direct', body, phone, mark_resolved: Boolean($('cResolveAfter')?.checked) }
                    });
                    $('cBody').value = '';
                    await reloadConv();
                    toast('✅ Jawaabta toos ayaa loo diiwaangeliyay macmiilka.');
                } catch (err) { showErr(err.message); }
                directBtn.disabled = false;
            });

            const waLinkBtn = $('cWaLinkBtn');
            if (waLinkBtn) waLinkBtn.addEventListener('click', async () => {
                $('supErr').classList.add('hidden');
                const body = $('cBody').value.trim();
                const phone = $('cWaPhone')?.value.trim();
                if (!body) return showErr('Qor fariinta marka hore.');
                const cleanWa = waNumber(phone);
                if (!cleanWa) return showErr('⚠️ Lambarka macmiilka la waayay — fadlan geli lambar WhatsApp oo sax ah (tusaale: +252 61 429 9319).');
                const link = waUrl(cleanWa, body);
                window.open(link, '_blank');
                waLinkBtn.disabled = true;
                try {
                    await api(`/support/conversations/${id}/reply`, {
                        method: 'POST',
                        body: { channel: 'whatsapp_link', body, phone: cleanWa, mark_resolved: Boolean($('cResolveAfter')?.checked) }
                    });
                    $('cBody').value = '';
                    await reloadConv();
                    toast('✅ WhatsApp waa la furay (wa.me), fariintana waa la diiwaangeliyay.');
                } catch (err) { showErr(err.message); }
                waLinkBtn.disabled = false;
            });

            const fwdBtn = $('cFwdBtn');
            if (fwdBtn) fwdBtn.addEventListener('click', async () => {
                $('supErr').classList.add('hidden');
                const toEmail = $('cFwdTo').value.trim();
                if (!toEmail) return showErr('Geli email-ka loo gudbinayo.');
                fwdBtn.disabled = true;
                try {
                    const res = await api(`/support/conversations/${id}/forward`, {
                        method: 'POST',
                        body: { to_email: toEmail, subject: $('cFwdSubj').value.trim(), note: $('cBody').value.trim() }
                    });
                    await reloadConv();
                    if (res.emailStatus === 'Failed') showErr('Forward ma dirin: ' + (res.emailError || 'SMTP khalad'));
                    else { $('cBody').value = ''; toast('✅ Email-ka waa la gudbiyay (Forwarded).'); }
                } catch (err) { showErr(err.message); }
                fwdBtn.disabled = false;
            });
        };

        m.el.querySelectorAll('[data-cmode]').forEach(b => b.addEventListener('click', () => { mode = b.dataset.cmode; renderComposer(); }));
        m.el.querySelectorAll('[data-qr]').forEach(b => b.addEventListener('click', () => {
            const tb = $('cBody');
            if (tb) { tb.value = (tb.value ? tb.value + '\n' : '') + b.dataset.qr; tb.focus(); }
        }));
        renderComposer();
    }

    // ====================================================================
    // Shell: navigation, routing, refresh
    // ====================================================================
    function views() {
        const list = [
            { id: 'overview', label: 'Guudmar', icon: 'home', fn: vOverview },
            { id: 'custmgmt', label: 'Maamulka Macaamiisha', icon: 'users', fn: vCustomerMgmt },
            { id: 'customers', label: SCOPE ? TYPE_META[SCOPE].list : 'Codsiyada Polisiga', icon: 'file', fn: vCustomers },
            { id: 'policies', label: 'Codsiyada', icon: 'file', fn: vPolicies },
            { id: 'cancelled', label: 'Cancelled Insurance', icon: 'shield', fn: vCancelledInsurance },
            { id: 'support', label: 'Customer Support', icon: 'support', fn: vSupport, badgeId: 'supportBadge' },
            { id: 'messages', label: 'Fariimaha', icon: 'mail', fn: vMessages, badge: true, badgeId: 'navBadge' },
            { id: 'archived', label: 'Archived Messages', icon: 'mail', fn: vArchivedMessages },
            { id: 'payments', label: 'Lacag-bixinta', icon: 'wallet', fn: vPayments },
            { id: 'archived_payments', label: 'Archived Payments', icon: 'wallet', fn: vArchivedPayments },
            { id: 'claims', label: 'Magdhowga', icon: 'shield', fn: vClaims },
            { id: 'activity', label: 'Diiwaanka', icon: 'clock', fn: vActivity }
        ];
        if (!SCOPE && isSuper()) {
            list.push({ id: 'team', label: 'Xubnaha Kooxda', icon: 'key', fn: vTeam });
            list.push({ id: 'wcm', label: 'Website Content Management', icon: 'file', fn: vWebsiteContentMgmt });
            list.push({ id: 'cms', label: 'Website-ka', icon: 'globe', fn: vCms });
        }
        return list;
    }

    function buildShell() {
        const u = S.user;
        $('userIcon').innerHTML = ic(ICON.user, 20);
        $('userRole').textContent = isSuper() ? 'Maamule Guud' : 'Masuul ' + (u.policy_type || '');
        $('userScope').textContent = u.full_name;
        $('welcomeUser').textContent = SCOPE ? `${TYPE_META[SCOPE].emoji} ${SCOPE}` : 'Ku soo dhawoow, ' + u.full_name.split(' ')[0];
        $('logoutBtn').innerHTML = ic(ICON.logout, 14) + '<span>Ka Bax</span>';
        $('refreshBtn').innerHTML = ic(ICON.refresh, 14) + '<span class="hidden sm:inline">Cusboonaysii</span>';
        $('menuBtn').innerHTML = ic(ICON.menu, 20);
        $('navList').innerHTML = views().map(v => `
            <button type="button" data-nav="${v.id}" class="nav-item w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold text-neutral-300 hover:bg-neutral-900 text-left">
                ${ic(ICON[v.icon], 18)}<span class="flex-1 truncate">${v.label}</span>
                ${v.badgeId ? `<span id="${v.badgeId}" class="hidden min-w-[22px] text-center px-1.5 py-0.5 rounded-full bg-blue-500 text-white text-[11px] font-extrabold"></span>` : ''}
                <span class="nav-dot w-1.5 h-1.5 rounded-full bg-transparent"></span>
            </button>`).join('');

        const sb = $('sidebar'), ov = $('overlay');
        const open = o => { sb.classList.toggle('-translate-x-full', !o); ov.classList.toggle('hidden', !o); };
        $('menuBtn').addEventListener('click', () => open(true));
        ov.addEventListener('click', () => open(false));
        $('navList').addEventListener('click', e => {
            const b = e.target.closest('[data-nav]'); if (!b) return;
            location.hash = b.dataset.nav; open(false);
        });
    }

    function updateBadge() {
        S.unread = mine(S.messages, true).filter(m => !m.is_archived && !m.is_read).length;
        const b = $('navBadge');
        if (b) {
            b.textContent = S.unread > 99 ? '99+' : S.unread;
            b.classList.toggle('hidden', !S.unread);
        }
        S.supportUnread = S.supportStats ? Number(S.supportStats.unread_messages || 0) : S.unread;
        const sb = $('supportBadge');
        if (sb) {
            sb.textContent = S.supportUnread > 99 ? '99+' : S.supportUnread;
            sb.classList.toggle('hidden', !S.supportUnread);
        }
    }

    function route() {
        const list = views();
        const id = (location.hash || '').slice(1);
        const v = list.find(x => x.id === id) || list.find(x => x.id === S.view) || list[0];
        S.view = v.id; S.redraw = null;
        document.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('active', b.dataset.nav === v.id));
        $('pageTitle').textContent = v.label;
        document.title = `Amaan Insurance | ${v.label}${SCOPE ? ' • ' + SCOPE : ''}`;
        updateBadge();
        v.fn();
    }
    window.addEventListener('hashchange', route);

    async function loadAll() {
        const jobs = { policies: '/policies', payments: '/payments', messages: '/messages', claims: '/claims', activity: '/activity', supportStats: '/support/stats', dash: '/dashboard/summary' };
        if (isSuper() && !SCOPE) jobs.users = '/users';
        const keys = Object.keys(jobs);
        const res = await Promise.allSettled(keys.map(k => api(jobs[k])));
        res.forEach((r, i) => { if (r.status === 'fulfilled') S[keys[i]] = r.value; });
        if (res.some(r => r.status === 'rejected')) toast(res.find(r => r.status === 'rejected').reason.message, false);
        if (isSuper() && !SCOPE) { try { S.settings = await api('/site-settings'); } catch (e) { /* ignore */ } }
        // Load customers for Customer Management
        try { await loadCustomers(); } catch (e) { /* ignore — tables may not exist on first boot */ }
    }

    window.refreshAll = async function () {
        const b = $('refreshBtn'); b.disabled = true;
        await loadAll(); route(); b.disabled = false;
        toast('✅ Xogta waa la cusboonaysiiyay.');
    };
    window.logoutAdmin = function () {
        clearSession();
        window.location.replace(CFG.login);
    };

    // Fariimaha cusub — hubi 30 ilbiriqsi kasta
    async function poll() {
        if (document.hidden) return;
        try {
            const beforeMsg = mine(S.messages, true).filter(m => !m.is_read).length;
            const beforeSup = Number(S.supportStats?.unread_messages || 0);
            const [msgs, supStats] = await Promise.all([api('/messages'), api('/support/stats')]);
            S.messages = msgs;
            S.supportStats = supStats;
            const afterMsg = mine(S.messages, true).filter(m => !m.is_read).length;
            const afterSup = Number(supStats?.unread_messages || 0);
            updateBadge();
            if (afterSup > beforeSup) toast('📩 Fariin cusub oo Customer Support ah ayaa timid (' + (afterSup - beforeSup) + ')');
            else if (afterMsg > beforeMsg) toast('📩 Fariin cusub ayaa timid (' + (afterMsg - beforeMsg) + ')');
            if (S.view === 'messages' && S.redraw && !modals.length) S.redraw();
            if (S.view === 'support' && !modals.length) {
                await loadSupportData();
                if ($('supKpis')) $('supKpis').innerHTML = supportKpisHtml();
                renderSupportTabContent();
            }
        } catch (e) { /* ignore */ }
    }

    // ---- Event delegation ----
    document.addEventListener('click', e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const id = Number(b.dataset.id);
        const a = {
            closemodal: () => modals.length && modals[modals.length - 1].close(),
            profile: () => openProfile(id), thread: () => openThread(id), toggleread: () => toggleMsgRead(id),
            archivemsg: () => setMsgArchive(id, true), restoremsg: () => setMsgArchive(id, false), delmsg: () => deleteMsg(id),
            restorepolicy: () => setPolicy(id, 'Active'),
            deletepolicy: () => deletePolicy(id),
            testcleanup: () => openTestDataCleanupModal(),
            supopen: () => openSupportConversation(id),
            supresolve: () => resolveConversation(id),
            delqr: () => api('/support/quick-replies/' + id, { method: 'DELETE' }).then(() => {
                S.quickReplies = S.quickReplies.filter(x => x.id !== id);
                toast('✅ Quick reply waa la tirtiray.');
                renderSupportTabContent();
            }).catch(err => toast(err.message, false)),
            newpolicy: openNewPolicy, newclaim: openNewClaim, newuser: openNewUser,
            paydetail: () => openPayDetail(id), payverify: () => verifyPaymentAdmin(id), payexport: exportPaymentsCsv,
            newpayment: () => openNewPayment(), paycancel: () => cancelPaymentAdmin(id),
            payarchive: () => archivePaymentAdmin(id), payrestore: () => restorePaymentAdmin(id), paydelete: () => deletePaymentAdmin(id),
            pwuser: () => openPwUser(id), toggleuser: () => toggleUser(id),
            pstatus: () => setPolicy(id, b.dataset.status),
            chip: () => { const t = $('tBody'); if (t) { t.value = b.dataset.text; t.focus(); } },
            // ---- Customer Management actions ----
            newcustomer:      () => openRegisterCustomer(),
            refreshcustomers: () => loadCustomers().then(() => { if (S.view === 'custmgmt') route(); }),
            custprofile:      () => openCustomerProfile(id),
            custedit:         () => openEditCustomer(id),
            custeditfull:     () => openEditCustomer(id),
            addcffield:       () => openAddCustomField(id),
            editcffield:      () => { const btn = b; openEditCustomField(id, Number(btn.dataset.fid), btn.dataset.fname, btn.dataset.fval); },
            delcffield:       () => { const fid = Number(b.dataset.fid); if (!confirm('Field-ka ma tirtiraysaa?')) return; api(`/customers/${id}/fields/${fid}`, { method: 'DELETE' }).then(() => { toast('✅ Field la tirtiray.'); openCustomerProfile(id); }).catch(e => toast(e.message, false)); },
            adddoc:           () => openAddDocument(id),
            deldoc:           () => { const did = Number(b.dataset.did); if (!confirm('Dukumiinta ma tirtiraysaa?')) return; api(`/customers/${id}/documents/${did}`, { method: 'DELETE' }).then(() => { toast('✅ Dukumiinta la tirtiray.'); openCustomerProfile(id); }).catch(e => toast(e.message, false)); }
        }[b.dataset.act];
        if (a) a();
    });
    document.addEventListener('change', e => {
        const s = e.target.closest('[data-chg]'); if (!s) return;
        const id = Number(s.dataset.id);
        if (s.dataset.chg === 'pstatus') setPolicy(id, s.value);
        else if (s.dataset.chg === 'claimstatus') setClaim(id, s.value);
        else if (s.dataset.chg === 'paystatus') {
            api('/payments/' + id, { method: 'PUT', body: { status: s.value } })
                .then(up => { const p = S.payments.find(x => x.id === id); Object.assign(p, up); toast('✅ Lacag-bixinta waa la cusboonaysiiyay.'); route(); })
                .catch(err => { toast(err.message, false); route(); });
        }
    });

    // ====================================================================
    // Boot
    // ====================================================================
    (async function boot() {
        if (!localStorage.getItem('amaan_token') && !localStorage.getItem('amaanah_token')) return window.location.replace(CFG.login);
        try { S.user = await api('/me'); } catch (e) {
            if (!localStorage.getItem('amaan_token') && !localStorage.getItem('amaanah_token')) return;     // api() ayaa horey u wareejiyay
            document.body.innerHTML = `<div class="min-h-screen flex items-center justify-center p-6 text-center"><div><p class="text-lg font-extrabold mb-2">Server-ku ma shaqaynayo</p><p class="text-sm text-neutral-400 mb-5">${esc(e.message)}</p><button onclick="location.reload()" class="px-5 py-2.5 rounded-xl azure-gradient font-bold text-sm">Isku day mar kale</button></div></div>`;
            return;
        }
        // Ilaalinta qeybaha: masuulku wuxuu gali karaa qeybtiisa oo keliya
        if (!isSuper()) {
            const home = homeFor(S.user.policy_type);
            if (SCOPE !== S.user.policy_type) return window.location.replace(home);
        }
        buildShell();
        $('view').innerHTML = '<p class="py-20 text-center text-sm text-neutral-500">Waa la soo rarayaa...</p>';
        const meta = api('/type-fields').then(f => { S.fields = f; }).catch(() => { });
        const wa = api('/whatsapp/status').then(r => { S.waAuto = !!r.auto; }).catch(() => { });
        await Promise.all([loadAll(), meta, wa]);
        route();
        setInterval(poll, 30000);
    })();
})();
