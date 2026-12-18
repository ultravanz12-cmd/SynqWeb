(function () {
    'use strict';

    const STORAGE_KEYS = {
        REMEMBERED_USER: 'ticketing_remembered_username',
        SESSION: 'ticketing_active_session'
    };

    // ===================================================================
    // ==========
    // PASSWORD HASHING SETUP
    // =============================================================================
    // Note: bcrypt is a Node.js module and cannot run in the browser.
    // The frontend demo accounts below use plain text for simplicity.
    // In production, authentication is handled by the backend (server.js)
    // which uses bcrypt to compare passwords against stored hashes.
    //
    // If you need to hash passwords client-side for any reason,
    // consider using a browser-compatible library like crypto-js.
    // =============================================================================

    // Role-based demo accounts: 1) leadtech -> leadteach/dashboard.html, 2) dev -> dev/dev-dashboard.html
    // These are for demonstration only. Backend authentication uses bcrypt with database.
    const DEMO_ACCOUNTS = [
        {
            username: 'leadtech',
            // Password: lead123 (for demo only - backend uses bcrypt)
            // In production, authenticate against backend API with proper password hashing
            password: 'lead123',
            displayName: 'Lead Engineer',
            role: 'leadtech',
            roleLabel: 'Lead Tech',
            redirectUrl: 'leadteach/dashboard.html'
        },
        {
            username: 'admin',
            // Password: admin123 (for demo only - backend uses bcrypt)
            // In production, authenticate against backend API with proper password hashing
            password: 'admin123',
            displayName: 'Lead Engineer',
            role: 'leadtech',
            roleLabel: 'Lead Tech',
            redirectUrl: 'leadteach/dashboard.html'
        },
        {
            username: 'dev',
            // Password: dev123 (for demo only - backend uses bcrypt)
            // In production, authenticate against backend API with proper password hashing
            password: 'dev123',
            displayName: 'Alex Rivera',
            role: 'dev',
            roleLabel: 'Backend Dev',
            redirectUrl: 'dev/dev-dashboard.html'
        }
    ];

    // ... rest of the existing code continues unchanged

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
            !rememberCheckbox ||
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
            rememberCheckbox.checked = true;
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
        form.addEventListener('submit', function (event) {
            event.preventDefault();
            setFormStatus('', '');

            const credentials = validateFields();
            if (!credentials) {
                return;
            }

            submitBtn.disabled = true;
            submitBtn.textContent = 'SIGNING IN...';

            const matchedAccount = authenticate(credentials.username, credentials.password);

            if (!matchedAccount) {
                submitBtn.disabled = false;
                submitBtn.textContent = 'LOGIN';
                setFormStatus('error', 'Invalid username or password. Please check your credentials and try again.');
                passwordInput.value = '';
                passwordInput.focus();
                return;
            }

            if (rememberCheckbox.checked) {
                safeStorageSet(window.localStorage, STORAGE_KEYS.REMEMBERED_USER, matchedAccount.username);
            } else {
                safeStorageRemove(window.localStorage, STORAGE_KEYS.REMEMBERED_USER);
            }

            const sessionPayload = JSON.stringify({
                username: matchedAccount.username,
                displayName: matchedAccount.displayName,
                role: matchedAccount.role,
                roleLabel: matchedAccount.roleLabel,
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
