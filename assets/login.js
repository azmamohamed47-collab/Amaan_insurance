/* Amaan Insurance — login.js
   La isticmaalo: admin-login.html iyo login-*.html (window.LOGIN = { code }) */
(function () {
    'use strict';

    var isLocalDevAltPort = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') && window.location.port && window.location.port !== '5000';
    var API = window.API_BASE || ((window.location.protocol.startsWith('http') && !isLocalDevAltPort) ? '/api' : 'http://localhost:5000/api');
    var CFG = window.LOGIN || {};
    var $ = function (id) { return document.getElementById(id); };
    var REMEMBER_KEY = 'amaan_remember_' + (CFG.code || 'ADMIN');

    var form = $('loginForm'), codeEl = $('code'), userEl = $('username'), passEl = $('password');
    var errEl = $('errorMsg'), btn = $('loginBtn'), btnText = $('loginText'), remEl = $('rememberMe');
    if (!form) return;

    function showError(msg) {
        errEl.textContent = msg;
        errEl.classList.remove('hidden');
    }
    function clearError() { errEl.classList.add('hidden'); errEl.textContent = ''; }

    function setBusy(on) {
        btn.disabled = on;
        btn.style.opacity = on ? '.7' : '';
        btn.style.cursor = on ? 'wait' : '';
        btnText.textContent = on ? 'Waa la hubinayaa...' : 'Gal Nidaamka';
    }

    // ---- Iga xasuuso ----
    try {
        var saved = JSON.parse(localStorage.getItem(REMEMBER_KEY) || 'null');
        if (saved) {
            if (!CFG.code && saved.code) codeEl.value = saved.code;
            if (saved.username) userEl.value = saved.username;
            remEl.checked = true;
        }
    } catch (e) { /* ignore */ }

    // ---- Tus / qari password ----
    var tgl = $('togglePwd');
    if (tgl) tgl.addEventListener('click', function () {
        var show = passEl.type === 'password';
        passEl.type = show ? 'text' : 'password';
        $('eyeOn').classList.toggle('hidden', show);
        $('eyeOff').classList.toggle('hidden', !show);
    });

    [codeEl, userEl, passEl].forEach(function (el) { el.addEventListener('input', clearError); });

    // ---- Gal ----
    form.addEventListener('submit', async function (e) {
        e.preventDefault();
        clearError();
        var code = (CFG.code || codeEl.value).trim();
        var username = userEl.value.trim();
        var password = passEl.value;
        if (!code || !username || !password) return showError('Fadlan geli Code-ka, Username-ka iyo Password-ka.');

        setBusy(true);
        try {
            var res = await fetch(API + '/admin-login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code: code, username: username, password: password })
            });
            var data = await res.json().catch(function () { return {}; });
            if (!res.ok || !data.success) {
                setBusy(false);
                return showError(data.error || 'Gelitaanku wuu fashilmay.');
            }

            try {
                if (remEl.checked) localStorage.setItem(REMEMBER_KEY, JSON.stringify({ code: code, username: username }));
                else localStorage.removeItem(REMEMBER_KEY);
            } catch (e2) { /* ignore */ }

            localStorage.setItem('amaan_token', data.token);
            localStorage.setItem('amaan_user', JSON.stringify(data.user));
            localStorage.setItem('amaan_home', data.redirect);
            btnText.textContent = 'Si guul leh ayaad u gashay ✓';
            window.location.href = data.redirect;
        } catch (err) {
            setBusy(false);
            showError('Server-ku ma shaqaynayo. Hubi in Node.js uu ka socdo ' + API.replace('/api', '') + '.');
        }
    });

    // ---- "Toos U Aad Admin Dashboard" (haddii hore loo galay) ----
    window.goToDashboard = async function () {
        clearError();
        var token = localStorage.getItem('amaan_token') || localStorage.getItem('amaanah_token');
        if (!token) return showError('Marka hore gal Code-ka, Username-ka iyo Password-ka.');
        try {
            var res = await fetch(API + '/me', { headers: { Authorization: 'Bearer ' + token } });
            if (!res.ok) throw new Error('expired');
            var u = await res.json();
            var map = { BAJAAJTA: 'bajaajta', BUSINESS: 'business', CAAFIMAAD: 'caafimaad', GAAS: 'gaas', GAWAARIDA: 'gawaarida' };
            var page;
            if (u.role === 'super_admin') page = CFG.code && map[CFG.code] ? 'dashboard-' + map[CFG.code] + '.html' : 'admin.html';
            else page = 'dashboard-' + String(u.policy_type).toLowerCase() + '.html';
            window.location.href = page;
        } catch (e) {
            localStorage.removeItem('amaan_token');
            localStorage.removeItem('amaan_user');
            localStorage.removeItem('amaanah_token');
            localStorage.removeItem('amaanah_user');
            showError('Gelitaankaagii wuu dhacay. Fadlan dib u gal.');
        }
    };
})();
