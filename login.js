(function () {
    'use strict';

    const STORAGE_KEYS = {
        REMEMBERED_USER: 'ticketing_remembered_username',
        SESSION: 'ticketing_active_session'
    };

    // Role-based demo accounts: 1) leadtech -> leadteach/dashboard.html, 2) dev -> dev/dev-dashboard.html
    const DEMO_ACCOUNTS = [
        {
            username: 'leadtech',
            password: 'lead123',
            displayName: 'Lead Engineer',
            role: 'leadtech',
            roleLabel: 'Lead Tech',
            redirectUrl: 'leadteach/dashboard.html'
        },
        {
            username: 'admin',
            password: 'admin123',
            displayName: 'Lead Engineer',
            role: 'leadtech',
            roleLabel: 'Lead Tech',
            redirectUrl: 'leadteach/dashboard.html'
        },
        {
            username: 'dev',
            password: 'dev123',
            displayName: 'Alex Rivera',
            role: 'dev',
            roleLabel: 'Backend Dev',
            redirectUrl: 'dev/dev-dashboard.html'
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
        const demoButtons = Array.from(document.querySelectorAll('.btn-demo[data-demo-role]'));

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

        function setAuthControlsDisabled(disabled) {
            submitBtn.disabled = disabled;
            submitBtn.textContent = disabled ? 'SIGNING IN...' : 'LOGIN';
            demoButtons.forEach(function (btn) {
                btn.disabled = disabled;
            });
        }

        function signInAccount(account, persistRememberedUsername) {
            setAuthControlsDisabled(true);

            if (persistRememberedUsername) {
                if (rememberCheckbox.checked) {
                    safeStorageSet(window.localStorage, STORAGE_KEYS.REMEMBERED_USER, account.username);
                } else {
                    safeStorageRemove(window.localStorage, STORAGE_KEYS.REMEMBERED_USER);
                }
            }

            const sessionPayload = JSON.stringify({
                username: account.username,
                displayName: account.displayName,
                role: account.role,
                roleLabel: account.roleLabel,
                signedInAt: new Date().toISOString()
            });

            safeStorageSet(window.sessionStorage, STORAGE_KEYS.SESSION, sessionPayload);
            setFormStatus(
                'success',
                'Signed in as ' + account.roleLabel + '. Redirecting...'
            );

            window.setTimeout(function () {
                window.location.href = account.redirectUrl;
            }, 350);
        }

        // Handle instant demo login buttons
        demoButtons.forEach(function (btn) {
            btn.addEventListener('click', function () {
                const role = btn.getAttribute('data-demo-role');
                const matchedAccount = DEMO_ACCOUNTS.find(
                    (account) => account.role === role
                );

                if (!matchedAccount) {
                    setFormStatus('error', 'Demo account is unavailable.');
                    return;
                }

                setFieldError(usernameInput, usernameError, '');
                setFieldError(passwordInput, passwordError, '');
                signInAccount(matchedAccount, false);
            });
        });

        // Handle login submission
        form.addEventListener('submit', function (event) {
            event.preventDefault();
            setFormStatus('', '');

            const credentials = validateFields();
            if (!credentials) {
                return;
            }

            setAuthControlsDisabled(true);

            const matchedAccount = authenticate(credentials.username, credentials.password);

            if (!matchedAccount) {
                setAuthControlsDisabled(false);
                setFormStatus('error', 'Invalid username or password. Please check your credentials and try again.');
                passwordInput.value = '';
                passwordInput.focus();
                return;
            }

            signInAccount(matchedAccount, true);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initLogin);
    } else {
        initLogin();
    }
})();
