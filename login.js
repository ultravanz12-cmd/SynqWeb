(function () {
    'use strict';

    function initAuthPage() {
        const Store = window.LeadEngineStore;
        if (!Store) {
            return;
        }

        const statusBanner = document.getElementById('form-status');
        const loginForm = document.getElementById('login-form');
        const usernameInput = document.getElementById('username');
        const passwordInput = document.getElementById('password');
        const usernameError = document.getElementById('username-error');
        const passwordError = document.getElementById('password-error');
        const togglePasswordBtn = document.getElementById('toggle-password');
        const rememberCheckbox = document.getElementById('remember-username');
        const loginSubmitBtn = document.getElementById('login-submit');
        const demoButtons = Array.from(document.querySelectorAll('[data-demo-user]'));

        if (!loginForm || !usernameInput || !passwordInput || !statusBanner || !loginSubmitBtn) {
            return;
        }

        function setFieldError(inputEl, errorEl, message) {
            if (!inputEl || !errorEl) {
                return;
            }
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

        function startSessionAndRedirect(account) {
            Store.setSession({
                id: account.id,
                username: account.username,
                email: account.email,
                displayName: account.displayName,
                role: account.role,
                roleLabel: account.roleLabel,
                specialty: account.specialty,
                initials: account.initials,
                avatarClass: account.avatarClass,
                signedInAt: new Date().toISOString()
            });

            setFormStatus('success', 'Signed in as ' + account.displayName + ' (' + account.roleLabel + '). Redirecting...');
            window.setTimeout(function () {
                window.location.href = account.redirectUrl;
            }, 300);
        }

        function validateLoginFields() {
            const identifier = usernameInput.value.trim();
            const password = passwordInput.value;
            let firstInvalid = null;

            if (!identifier) {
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

            return { identifier: identifier, password: password };
        }

        const savedUsername = Store.getRememberedUsername();
        if (savedUsername) {
            usernameInput.value = savedUsername;
            if (rememberCheckbox) {
                rememberCheckbox.checked = true;
            }
            passwordInput.focus();
        } else {
            usernameInput.focus();
        }

        if (togglePasswordBtn) {
            togglePasswordBtn.addEventListener('click', function () {
                const isHidden = passwordInput.type === 'password';
                passwordInput.type = isHidden ? 'text' : 'password';
                togglePasswordBtn.textContent = isHidden ? 'Hide' : 'Show';
                togglePasswordBtn.setAttribute('aria-pressed', String(isHidden));
                togglePasswordBtn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
            });
        }

        usernameInput.addEventListener('input', function () {
            setFieldError(usernameInput, usernameError, '');
            setFormStatus('', '');
        });

        passwordInput.addEventListener('input', function () {
            setFieldError(passwordInput, passwordError, '');
            setFormStatus('', '');
        });

        demoButtons.forEach(function (btn) {
            btn.addEventListener('click', function () {
                const demoUser = btn.dataset.demoUser || '';
                const demoPass = btn.dataset.demoPass || '';
                usernameInput.value = demoUser;
                passwordInput.value = demoPass;
                setFieldError(usernameInput, usernameError, '');
                setFieldError(passwordInput, passwordError, '');
                const matched = Store.authenticateAccount(demoUser, demoPass);
                if (matched) {
                    if (rememberCheckbox && rememberCheckbox.checked) {
                        Store.setRememberedUsername(matched.username);
                    }
                    startSessionAndRedirect(matched);
                }
            });
        });

        loginForm.addEventListener('submit', function (event) {
            event.preventDefault();
            setFormStatus('', '');

            const credentials = validateLoginFields();
            if (!credentials) {
                return;
            }

            loginSubmitBtn.disabled = true;
            loginSubmitBtn.textContent = 'SIGNING IN...';

            const matchedAccount = Store.authenticateAccount(credentials.identifier, credentials.password);

            if (!matchedAccount) {
                loginSubmitBtn.disabled = false;
                loginSubmitBtn.textContent = 'LOGIN';
                setFormStatus('error', 'Invalid username or password. Please check your credentials.');
                passwordInput.value = '';
                passwordInput.focus();
                return;
            }

            if (rememberCheckbox && rememberCheckbox.checked) {
                Store.setRememberedUsername(matchedAccount.username);
            } else {
                Store.setRememberedUsername('');
            }

            startSessionAndRedirect(matchedAccount);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initAuthPage);
    } else {
        initAuthPage();
    }
})();
