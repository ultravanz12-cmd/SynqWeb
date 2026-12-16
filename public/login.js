(function () {
    'use strict';

    const STORAGE_KEYS = {
        REMEMBERED_USER: 'ticketing_remembered_username',
        SESSION: 'ticketing_active_session',
        LOCKOUT_UNTIL: 'ticketing_lockout_until'
    };

    // Where each account type lands after signing in
    const ROLE_HOME = {
        leadtech: 'synqweb/dashboard.html',
        dev: 'dev/dev-dashboard.html',
        enduser: 'enduser/portal.html'
    };

    function safeStorageGet(storage, key) {
        try {
            return storage.getItem(key);
        } catch (_err) {
            return null;
        }
    }

    function safeStorageSet(storage, key, value) {
        try {
            storage.setItem(key, value);
        } catch (_err) {
            // Storage may be disabled in restricted browsing contexts
        }
    }

    function safeStorageRemove(storage, key) {
        try {
            storage.removeItem(key);
        } catch (_err) {
            // Ignore storage errors gracefully
        }
    }

    async function checkSystemHealth(pillEl, textEl) {
        if (!pillEl || !textEl) return;
        try {
            const res = await fetch('/health', { headers: { Accept: 'application/json' } });
            if (!res.ok) throw new Error('offline');
            const data = await res.json();
            const dbOk = data && data.database && data.database.status === 'connected';
            pillEl.classList.remove('connection-badge--offline');
            textEl.textContent = dbOk ? 'All Hospital Portals Online' : 'System Online';
        } catch (_err) {
            pillEl.classList.add('connection-badge--offline');
            textEl.textContent = 'Server Unreachable';
        }
    }

    function initLogin() {
        const form = document.getElementById('login-form');
        const usernameInput = document.getElementById('username');
        const passwordInput = document.getElementById('password');
        const usernameError = document.getElementById('username-error');
        const passwordError = document.getElementById('password-error');
        const statusBanner = document.getElementById('form-status');
        const togglePasswordBtn = document.getElementById('toggle-password');
        const eyeOpenIcon = document.getElementById('eye-icon-open');
        const eyeClosedIcon = document.getElementById('eye-icon-closed');
        const rememberCheckbox = document.getElementById('remember-username');
        const submitBtn = document.getElementById('login-submit');
        const submitLabel = document.getElementById('login-submit-label');
        const lockoutCountdown = document.getElementById('lockout-countdown');
        const helpToggleBtn = document.getElementById('help-toggle-btn');
        const helpPanel = document.getElementById('signin-help-panel');
        const statusPill = document.getElementById('system-status-pill');
        const statusText = document.getElementById('system-status-text');

        checkSystemHealth(statusPill, statusText);

        if (
            !form ||
            !usernameInput ||
            !passwordInput ||
            !usernameError ||
            !passwordError ||
            !statusBanner ||
            !togglePasswordBtn ||
            !submitBtn
        ) {
            return;
        }

        let lockTimer = null;

        function setSubmitText(label) {
            if (submitLabel) {
                submitLabel.textContent = label;
            } else {
                submitBtn.textContent = label;
            }
        }

        function setFieldError(inputEl, errorEl, message) {
            errorEl.textContent = message;
            if (message) {
                inputEl.setAttribute('aria-invalid', 'true');
            } else {
                inputEl.removeAttribute('aria-invalid');
            }
        }

        function setFormStatus(type, message) {
            statusBanner.classList.remove('form-status--error', 'form-status--success');
            if (!message) {
                statusBanner.textContent = '';
                statusBanner.hidden = true;
                return;
            }
            statusBanner.textContent = message;
            statusBanner.classList.add(type === 'success' ? 'form-status--success' : 'form-status--error');
            statusBanner.hidden = false;
        }

        function resetButton() {
            submitBtn.disabled = false;
            setSubmitText('Enter Ticketing Portal');
            if (lockoutCountdown) {
                lockoutCountdown.textContent = '';
                lockoutCountdown.hidden = true;
            }
        }

        function endLockout() {
            window.clearInterval(lockTimer);
            lockTimer = null;
            safeStorageRemove(window.localStorage, STORAGE_KEYS.LOCKOUT_UNTIL);
            resetButton();
            setFormStatus('', '');
        }

        function startLockout(until) {
            safeStorageSet(window.localStorage, STORAGE_KEYS.LOCKOUT_UNTIL, String(until));
            window.clearInterval(lockTimer);

            function tick() {
                const left = Math.ceil((until - Date.now()) / 1000);
                if (left <= 0) {
                    endLockout();
                    return;
                }
                const formatted =
                    Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
                submitBtn.disabled = true;
                setSubmitText('Account Locked');
                if (lockoutCountdown) {
                    lockoutCountdown.textContent = 'Try again in ' + formatted;
                    lockoutCountdown.hidden = false;
                }
            }

            lockTimer = window.setInterval(tick, 1000);
            tick();
        }

        function validateFields() {
            const username = usernameInput.value.trim();
            const password = passwordInput.value;
            let firstInvalid = null;

            if (!username) {
                setFieldError(usernameInput, usernameError, 'Please enter your username or email.');
                firstInvalid = usernameInput;
            } else {
                setFieldError(usernameInput, usernameError, '');
            }

            if (!password) {
                setFieldError(passwordInput, passwordError, 'Please enter your password.');
                if (!firstInvalid) {
                    firstInvalid = passwordInput;
                }
            } else {
                setFieldError(passwordInput, passwordError, '');
            }

            if (firstInvalid) {
                firstInvalid.focus();
                return null;
            }

            return { username, password };
        }

        // Restore remembered username if present
        const savedUsername = safeStorageGet(window.localStorage, STORAGE_KEYS.REMEMBERED_USER);
        if (savedUsername) {
            usernameInput.value = savedUsername;
            if (rememberCheckbox) {
                rememberCheckbox.checked = true;
            }
            passwordInput.focus();
        } else {
            usernameInput.focus();
        }

        // Keep the button locked after a page refresh
        // Skip lockout in development mode (?dev=true on URL or window.DEV_MODE=true)
        const isDev =
            window.DEV_MODE === true ||
            window.location.search.includes('dev=true');
        if (!isDev) {
            const savedUntil = Number(safeStorageGet(window.localStorage, STORAGE_KEYS.LOCKOUT_UNTIL));
            if (savedUntil > Date.now()) {
                startLockout(savedUntil);
                setFormStatus('error', 'Too many failed attempts. Please wait for the timer to finish.');
            }
        }

        // Toggle password visibility cleanly using SVG icons
        togglePasswordBtn.addEventListener('click', function () {
            const isHidden = passwordInput.type === 'password';
            passwordInput.type = isHidden ? 'text' : 'password';
            togglePasswordBtn.setAttribute('aria-pressed', String(isHidden));
            togglePasswordBtn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
            if (eyeOpenIcon && eyeClosedIcon) {
                eyeOpenIcon.hidden = isHidden;
                eyeClosedIcon.hidden = !isHidden;
            }
        });

        // Accessible sign-in help disclosure
        if (helpToggleBtn && helpPanel) {
            helpToggleBtn.addEventListener('click', function () {
                const willOpen = helpPanel.hidden;
                helpPanel.hidden = !willOpen;
                helpToggleBtn.setAttribute('aria-expanded', String(willOpen));
            });

            document.addEventListener('keydown', function (event) {
                if (event.key === 'Escape' && !helpPanel.hidden) {
                    helpPanel.hidden = true;
                    helpToggleBtn.setAttribute('aria-expanded', 'false');
                    helpToggleBtn.focus();
                }
            });
        }

        // Clear inline errors as user corrects input
        usernameInput.addEventListener('input', function () {
            if (usernameInput.value.trim()) {
                setFieldError(usernameInput, usernameError, '');
            }
            setFormStatus('', '');
        });

        passwordInput.addEventListener('input', function () {
            if (passwordInput.value) {
                setFieldError(passwordInput, passwordError, '');
            }
            setFormStatus('', '');
        });

        // Handle login submission
        form.addEventListener('submit', async function (event) {
            event.preventDefault();
            if (lockTimer) {
                return;
            }
            setFormStatus('', '');

            const credentials = validateFields();
            if (!credentials) {
                return;
            }

            submitBtn.disabled = true;
            setSubmitText('Signing in...');

            let matchedAccount = null;
            let apiError = '';

            try {
                const response = await fetch('/api/auth/login', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-SynqWeb-Portal': 'login'
                    },
                    body: JSON.stringify({
                        username: credentials.username,
                        password: credentials.password
                    })
                });
                const payload = await response.json().catch(function () { return {}; });
                if (response.ok && payload.user) {
                    matchedAccount = {
                        userId: payload.user.id,
                        sessionId: payload.sessionId || '',
                        token: payload.token || '',
                        email: payload.user.email,
                        username: payload.user.username,
                        displayName: payload.user.displayName,
                        role: payload.user.role,
                        roleLabel: payload.user.roleLabel,
                        isMain: Boolean(payload.user.isMain),
                        allowedModules: Array.isArray(payload.user.allowedModules) ? payload.user.allowedModules : null,
                        redirectUrl: payload.redirectUrl || ROLE_HOME[payload.user.role] || ROLE_HOME.leadtech
                    };
                } else {
                    apiError = payload.error || 'Invalid username or password. Please check your credentials and try again.';
                    if (response.status === 429) {
                        startLockout(Date.now() + (payload.retryAfter || 900) * 1000);
                    }
                }
            } catch (_networkErr) {
                apiError = 'Cannot reach the server. Please try again later.';
            }

            if (!matchedAccount) {
                if (!lockTimer) {
                    resetButton();
                }
                setFormStatus('error', apiError);
                passwordInput.value = '';
                passwordInput.focus();
                return;
            }

            if (rememberCheckbox && rememberCheckbox.checked) {
                safeStorageSet(window.localStorage, STORAGE_KEYS.REMEMBERED_USER, matchedAccount.username);
            } else {
                safeStorageRemove(window.localStorage, STORAGE_KEYS.REMEMBERED_USER);
            }

            const sessionPayload = JSON.stringify({
                userId: matchedAccount.userId || '',
                sessionId: matchedAccount.sessionId || '',
                token: matchedAccount.token || '',
                email: matchedAccount.email || '',
                username: matchedAccount.username,
                displayName: matchedAccount.displayName,
                role: matchedAccount.role,
                roleLabel: matchedAccount.roleLabel,
                isMain: Boolean(matchedAccount.isMain),
                allowedModules: matchedAccount.allowedModules || null,
                signedInAt: new Date().toISOString()
            });

            safeStorageSet(window.sessionStorage, STORAGE_KEYS.SESSION, sessionPayload);
            setFormStatus(
                'success',
                'Signed in as ' + matchedAccount.roleLabel + '. Opening workspace...'
            );

            window.setTimeout(function () {
                window.location.href = matchedAccount.redirectUrl;
            }, 320);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initLogin);
    } else {
        initLogin();
    }
})();
