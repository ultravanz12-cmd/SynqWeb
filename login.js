(function () {
    'use strict';

    function initAuthPage() {
        const Store = window.LeadEngineStore;
        if (!Store) {
            return;
        }

        const tabSignIn = document.getElementById('tab-signin');
        const tabSignUp = document.getElementById('tab-signup');
        const panelSignIn = document.getElementById('panel-signin');
        const panelSignUp = document.getElementById('panel-signup');
        const statusBanner = document.getElementById('form-status');
        const gotoSignUpBtn = document.getElementById('goto-signup-btn');
        const gotoSignInBtn = document.getElementById('goto-signin-btn');

        // Sign-in form controls
        const loginForm = document.getElementById('login-form');
        const usernameInput = document.getElementById('username');
        const passwordInput = document.getElementById('password');
        const usernameError = document.getElementById('username-error');
        const passwordError = document.getElementById('password-error');
        const togglePasswordBtn = document.getElementById('toggle-password');
        const rememberCheckbox = document.getElementById('remember-username');
        const loginSubmitBtn = document.getElementById('login-submit');
        const demoButtons = Array.from(document.querySelectorAll('[data-demo-user]'));

        // Sign-up form controls
        const signupForm = document.getElementById('signup-form');
        const signupFullName = document.getElementById('signup-fullname');
        const signupUsername = document.getElementById('signup-username');
        const signupEmail = document.getElementById('signup-email');
        const signupRole = document.getElementById('signup-role');
        const signupSpecialty = document.getElementById('signup-specialty');
        const signupSpecialtyWrap = document.getElementById('signup-specialty-wrap');
        const signupPassword = document.getElementById('signup-password');
        const signupConfirm = document.getElementById('signup-confirm');
        const toggleSignupPasswordBtn = document.getElementById('toggle-signup-password');
        const signupSubmitBtn = document.getElementById('signup-submit');

        const signupFullNameErr = document.getElementById('signup-fullname-error');
        const signupUsernameErr = document.getElementById('signup-username-error');
        const signupEmailErr = document.getElementById('signup-email-error');
        const signupPasswordErr = document.getElementById('signup-password-error');
        const signupConfirmErr = document.getElementById('signup-confirm-error');

        if (!loginForm || !signupForm || !tabSignIn || !tabSignUp || !panelSignIn || !panelSignUp || !statusBanner) {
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

        function bindPasswordToggle(inputEl, buttonEl) {
            if (!inputEl || !buttonEl) {
                return;
            }
            buttonEl.addEventListener('click', function () {
                const isHidden = inputEl.type === 'password';
                inputEl.type = isHidden ? 'text' : 'password';
                buttonEl.textContent = isHidden ? 'Hide' : 'Show';
                buttonEl.setAttribute('aria-pressed', String(isHidden));
                buttonEl.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
            });
        }

        function switchMode(mode) {
            const isSignUp = mode === 'signup';
            tabSignIn.classList.toggle('is-active', !isSignUp);
            tabSignUp.classList.toggle('is-active', isSignUp);
            tabSignIn.setAttribute('aria-selected', String(!isSignUp));
            tabSignUp.setAttribute('aria-selected', String(isSignUp));
            panelSignIn.hidden = isSignUp;
            panelSignUp.hidden = !isSignUp;
            setFormStatus('', '');

            if (isSignUp && signupFullName) {
                signupFullName.focus();
            } else if (!isSignUp && usernameInput) {
                usernameInput.focus();
            }
        }

        function startSessionAndRedirect(account, verbText) {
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

            setFormStatus('success', verbText + ' as ' + account.displayName + ' (' + account.roleLabel + '). Redirecting...');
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

        function validateSignupFields() {
            const fullName = signupFullName.value.trim();
            const username = signupUsername.value.trim();
            const email = signupEmail.value.trim();
            const password = signupPassword.value;
            const confirm = signupConfirm.value;
            const role = signupRole ? signupRole.value : 'dev';
            const specialty = signupSpecialty ? signupSpecialty.value : 'Backend';
            let firstInvalid = null;

            if (fullName.length < 2) {
                setFieldError(signupFullName, signupFullNameErr, 'Enter your full name (at least 2 characters).');
                firstInvalid = signupFullName;
            } else {
                setFieldError(signupFullName, signupFullNameErr, '');
            }

            if (!/^[a-zA-Z0-9._-]{3,24}$/.test(username)) {
                setFieldError(signupUsername, signupUsernameErr, '3-24 chars (letters, numbers, ., _, -).');
                if (!firstInvalid) {
                    firstInvalid = signupUsername;
                }
            } else {
                setFieldError(signupUsername, signupUsernameErr, '');
            }

            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                setFieldError(signupEmail, signupEmailErr, 'Enter a valid work email address.');
                if (!firstInvalid) {
                    firstInvalid = signupEmail;
                }
            } else {
                setFieldError(signupEmail, signupEmailErr, '');
            }

            if (password.length < 6) {
                setFieldError(signupPassword, signupPasswordErr, 'Use at least 6 characters.');
                if (!firstInvalid) {
                    firstInvalid = signupPassword;
                }
            } else {
                setFieldError(signupPassword, signupPasswordErr, '');
            }

            if (!confirm || confirm !== password) {
                setFieldError(signupConfirm, signupConfirmErr, 'Passwords do not match.');
                if (!firstInvalid) {
                    firstInvalid = signupConfirm;
                }
            } else {
                setFieldError(signupConfirm, signupConfirmErr, '');
            }

            if (firstInvalid) {
                firstInvalid.focus();
                return null;
            }

            return {
                fullName: fullName,
                username: username,
                email: email,
                password: password,
                role: role,
                specialty: specialty
            };
        }

        function syncSpecialtyVisibility() {
            if (!signupRole || !signupSpecialtyWrap) {
                return;
            }
            const isLead = signupRole.value === 'leadtech';
            signupSpecialtyWrap.hidden = isLead;
        }

        // Initialize stored username if remembered
        const savedUsername = Store.getRememberedUsername();
        if (savedUsername && usernameInput) {
            usernameInput.value = savedUsername;
            if (rememberCheckbox) {
                rememberCheckbox.checked = true;
            }
            if (passwordInput) {
                passwordInput.focus();
            }
        } else if (usernameInput) {
            usernameInput.focus();
        }

        bindPasswordToggle(passwordInput, togglePasswordBtn);
        bindPasswordToggle(signupPassword, toggleSignupPasswordBtn);

        tabSignIn.addEventListener('click', function () {
            switchMode('signin');
        });
        tabSignUp.addEventListener('click', function () {
            switchMode('signup');
        });
        if (gotoSignUpBtn) {
            gotoSignUpBtn.addEventListener('click', function () {
                switchMode('signup');
            });
        }
        if (gotoSignInBtn) {
            gotoSignInBtn.addEventListener('click', function () {
                switchMode('signin');
            });
        }

        if (signupRole) {
            signupRole.addEventListener('change', syncSpecialtyVisibility);
            syncSpecialtyVisibility();
        }

        // Clear inline errors on input
        const errorClearPairs = [
            [usernameInput, usernameError],
            [passwordInput, passwordError],
            [signupFullName, signupFullNameErr],
            [signupUsername, signupUsernameErr],
            [signupEmail, signupEmailErr],
            [signupPassword, signupPasswordErr],
            [signupConfirm, signupConfirmErr]
        ];
        errorClearPairs.forEach(function (pair) {
            if (pair[0] && pair[1]) {
                pair[0].addEventListener('input', function () {
                    setFieldError(pair[0], pair[1], '');
                    setFormStatus('', '');
                });
            }
        });

        // Quick demo buttons
        demoButtons.forEach(function (btn) {
            btn.addEventListener('click', function () {
                const demoUser = btn.dataset.demoUser || '';
                const demoPass = btn.dataset.demoPass || '';
                switchMode('signin');
                usernameInput.value = demoUser;
                passwordInput.value = demoPass;
                setFieldError(usernameInput, usernameError, '');
                setFieldError(passwordInput, passwordError, '');
                const matched = Store.authenticateAccount(demoUser, demoPass);
                if (matched) {
                    if (rememberCheckbox && rememberCheckbox.checked) {
                        Store.setRememberedUsername(matched.username);
                    }
                    startSessionAndRedirect(matched, 'Signed in');
                }
            });
        });

        // Sign In submission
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
                setFormStatus('error', 'Invalid username or password. Check your credentials or create an account.');
                passwordInput.value = '';
                passwordInput.focus();
                return;
            }

            if (rememberCheckbox && rememberCheckbox.checked) {
                Store.setRememberedUsername(matchedAccount.username);
            } else {
                Store.setRememberedUsername('');
            }

            startSessionAndRedirect(matchedAccount, 'Signed in');
        });

        // Create Account submission
        signupForm.addEventListener('submit', function (event) {
            event.preventDefault();
            setFormStatus('', '');

            const payload = validateSignupFields();
            if (!payload) {
                return;
            }

            signupSubmitBtn.disabled = true;
            signupSubmitBtn.textContent = 'CREATING ACCOUNT...';

            const result = Store.registerAccount(payload);
            if (!result.ok) {
                signupSubmitBtn.disabled = false;
                signupSubmitBtn.textContent = 'CREATE ACCOUNT';
                setFormStatus('error', result.error);
                if (result.error.toLowerCase().includes('username')) {
                    setFieldError(signupUsername, signupUsernameErr, result.error);
                    signupUsername.focus();
                } else {
                    setFieldError(signupEmail, signupEmailErr, result.error);
                    signupEmail.focus();
                }
                return;
            }

            Store.setRememberedUsername(result.account.username);
            startSessionAndRedirect(result.account, 'Account created & signed in');
        });

        if (window.location.hash === '#signup') {
            switchMode('signup');
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initAuthPage);
    } else {
        initAuthPage();
    }
})();
