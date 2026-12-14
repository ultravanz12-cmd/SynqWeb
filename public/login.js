(function () {
    'use strict';

    const STORAGE_KEYS = {
        REMEMBERED_USER: 'ticketing_remembered_username',
        SESSION: 'ticketing_active_session'
    };

    // Where each account type lands after signing in
    const ROLE_HOME = {
        leadtech: 'synqweb/dashboard.html',
        dev: 'dev/dev-dashboard.html',
        enduser: 'enduser/portal.html'
    };

    // Static-preview fallback only (used when the server cannot be reached)
    const DEMO_ACCOUNTS = [
        {
            username: 'admin@gmail.com',
            password: 'password',
            displayName: 'Main Admin',
            role: 'leadtech',
            roleLabel: 'Admin',
            redirectUrl: 'synqweb/dashboard.html'
        },
        {
            username: 'leadtech',
            password: 'lead123',
            displayName: 'Lead Engineer',
            role: 'leadtech',
            roleLabel: 'Lead Tech',
            redirectUrl: 'synqweb/dashboard.html'
        },
        {
            username: 'admin',
            password: 'admin123',
            displayName: 'Lead Engineer',
            role: 'leadtech',
            roleLabel: 'Lead Tech',
            redirectUrl: 'synqweb/dashboard.html'
        },
        {
            username: 'dev',
            password: 'dev123',
            displayName: 'Alex Rivera',
            role: 'dev',
            roleLabel: 'Backend Dev',
            redirectUrl: 'dev/dev-dashboard.html'
        },
        {
            username: 'enduser',
            password: 'user123',
            displayName: 'Jamie Santos',
            role: 'enduser',
            roleLabel: 'End User',
            redirectUrl: 'enduser/portal.html'
        }
    ];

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

    function initLogin() {
        const form = document.getElementById('login-form');
        const usernameInput = document.getElementById('username');
        const passwordInput = document.getElementById('password');
        const usernameError = document.getElementById('username-error');
        const passwordError = document.getElementById('password-error');
        const statusBanner = document.getElementById('form-status');
        const togglePasswordBtn = document.getElementById('toggle-password');
        const rememberCheckbox = document.getElementById('remember-username');
        const submitBtn = document.getElementById('login-submit');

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

        function validateFields() {
            const username = usernameInput.value.trim();
            const password = passwordInput.value;
            let firstInvalid = null;

            if (!username) {
                setFieldError(usernameInput, usernameError, 'Please enter your username.');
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

        function authenticate(username, password) {
            const normalizedUsername = username.toLowerCase();
            return (
                DEMO_ACCOUNTS.find(
                    (account) =>
                        account.username.toLowerCase() === normalizedUsername &&
                        account.password === password
                ) || null
            );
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

        // Toggle password visibility
        togglePasswordBtn.addEventListener('click', function () {
            const isHidden = passwordInput.type === 'password';
            passwordInput.type = isHidden ? 'text' : 'password';
            togglePasswordBtn.textContent = isHidden ? 'Hide' : 'Show';
            togglePasswordBtn.setAttribute('aria-pressed', String(isHidden));
            togglePasswordBtn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
        });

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
            setFormStatus('', '');

            const credentials = validateFields();
            if (!credentials) {
                return;
            }

            submitBtn.disabled = true;
            submitBtn.textContent = 'SIGNING IN...';

            let matchedAccount = null;
            let apiError = '';

            try {
                const response = await fetch('/api/auth/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        username: credentials.username,
                        password: credentials.password
                    })
                });
                const payload = await response.json().catch(function () { return {}; });
                if (response.ok && payload.user) {
                    matchedAccount = {
                        userId: payload.user.id,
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
                }
            } catch (_networkErr) {
                // Static preview fallback when backend server is not running
                matchedAccount = authenticate(credentials.username, credentials.password);
            }

            if (!matchedAccount) {
                submitBtn.disabled = false;
                submitBtn.textContent = 'LOGIN';
                setFormStatus('error', apiError || 'Invalid username or password. Please check your credentials and try again.');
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
                'Signed in as ' + matchedAccount.roleLabel + '. Redirecting...'
            );

            window.setTimeout(function () {
                window.location.href = matchedAccount.redirectUrl;
            }, 350);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initLogin);
    } else {
        initLogin();
    }
})();
