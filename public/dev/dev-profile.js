/**
 * Profile & Availability screen of the Developer portal (#profile-availability).
 *
 * Shows the developer's profile card, and an edit form for their photo, basic
 * information, description and availability. Specialty and capacity are shown
 * locked; the server refuses to change them too (PATCH /api/workspace/team/me).
 *
 * Until the developer finishes this once, the same form opens in a modal over
 * the portal that cannot be dismissed. The server remembers that it is done
 * (profileCompletedAt), so it never comes back, on any device.
 *
 * Load it before dev-tickets.js, which requests the developer's stats and hands
 * them over with "synq:dev-stats". After a save this file fires
 * "synq:profile-updated" so the stats are requested again. The Portfolio form
 * saves the same photo and fires "synq:avatar-changed" so the top bar follows.
 */
(function () {
    'use strict';

    const T = window.SynqTickets;
    if (!T) return;

    const SESSION_KEY = 'ticketing_active_session';
    const REMEMBERED_KEY = 'ticketing_remembered_username';
    const API_STATS = '/api/tickets/dev-stats';
    const API_PROFILE = '/api/workspace/team/me';
    const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const USERNAME_PATTERN = /^[A-Za-z0-9._@-]{3,60}$/;
    const LIMITS = { name: 80, email: 254, bio: 500, note: 80 };
    const FALLBACK_INITIALS = 'DV';
    const DUTY = {
        available: { label: 'Available', pill: 'status-pill status-pill--success' },
        at_capacity: { label: 'At Capacity', pill: 'status-pill status-pill--warning' },
        out_of_office: { label: 'Out of Office', pill: 'status-pill status-pill--muted' },
        unassigned: { label: 'Not on Team', pill: 'status-pill status-pill--muted' }
    };

    function byId(id) {
        return document.getElementById(id);
    }

    function setText(node, text) {
        if (node) node.textContent = text;
    }

    function showIdentity(displayName, avatarUrl) {
        setText(byId('topbar-user-name'), displayName);
        T.renderAvatar(byId('topbar-user-avatar'), avatarUrl, displayName, FALLBACK_INITIALS);
    }

    // Keep the signed-in session (and a remembered username) in step with the save
    function updateStoredIdentity(profile) {
        const session = T.getSession();
        if (!session) return;
        const oldUsername = session.username;
        ['displayName', 'username', 'email', 'avatarUrl', 'profileCompletedAt'].forEach(function (key) {
            session[key] = profile[key];
        });
        try {
            window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
            if (window.localStorage.getItem(REMEMBERED_KEY) === oldUsername) {
                window.localStorage.setItem(REMEMBERED_KEY, profile.username);
            }
        } catch (_err) {
            // Storage can be blocked; the new details show again after the next sign-in
        }
    }

    // The Portfolio form saves the same photo (dev-tickets.js fires "synq:avatar-changed")
    function syncAvatar(event) {
        const avatarUrl = event.detail && typeof event.detail.avatarUrl === 'string' ? event.detail.avatarUrl : null;
        const session = T.getSession();
        if (avatarUrl === null || !session) return;
        session.avatarUrl = avatarUrl;
        try {
            window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
        } catch (_err) {
            // Storage can be blocked; the new photo shows again after the next sign-in
        }
        showIdentity(session.displayName, avatarUrl);
    }

    // ---------------------------------------------------------------------
    // Profile card (read-only)
    // ---------------------------------------------------------------------
    function dutyFor(profile) {
        if (profile.capacity === null) return DUTY.unassigned;
        if (profile.availability === 'out_of_office') return DUTY.out_of_office;
        return profile.activeTickets >= profile.capacity ? DUTY.at_capacity : DUTY.available;
    }

    function initProfileCard() {
        const dom = {
            avatar: byId('dev-profile-avatar'),
            name: byId('dev-profile-name'),
            username: byId('dev-profile-username'),
            specialty: byId('dev-profile-specialty'),
            duty: byId('dev-profile-duty'),
            bio: byId('dev-profile-bio'),
            fullName: byId('dev-profile-full-name'),
            infoUsername: byId('dev-profile-info-username'),
            email: byId('dev-profile-email'),
            active: byId('dev-profile-active'),
            capacity: byId('dev-profile-capacity'),
            note: byId('dev-profile-note')
        };

        function render(profile) {
            const duty = dutyFor(profile);
            const onTeam = profile.capacity !== null;
            T.renderAvatar(dom.avatar, profile.avatarUrl, profile.displayName, FALLBACK_INITIALS);
            setText(dom.name, profile.displayName);
            setText(dom.username, '@' + profile.username);
            setText(dom.specialty, profile.specialty);
            if (dom.duty) dom.duty.className = duty.pill;
            setText(dom.duty, duty.label);
            setText(dom.bio, profile.bio || 'No description yet. Select Edit Profile to add one.');
            if (dom.bio) dom.bio.classList.toggle('dev-profile__bio--empty', !profile.bio);
            setText(dom.fullName, profile.displayName);
            setText(dom.infoUsername, profile.username);
            setText(dom.email, profile.email);
            setText(dom.active, String(profile.activeTickets));
            setText(dom.capacity, onTeam ? T.plural(profile.capacity, 'ticket') : 'Not set');
            setText(dom.note, profile.availabilityNote || 'No note');
        }

        document.addEventListener('synq:dev-stats', function (event) {
            const detail = event.detail || {};
            if (detail.profile) render(detail.profile);
            else setText(dom.bio, 'Could not load your profile: ' + (detail.error || 'please try again.'));
        });
    }

    // ---------------------------------------------------------------------
    // Edit form
    // ---------------------------------------------------------------------
    function initEditForm() {
        const view = byId('view-profile-availability');
        const form = byId('dev-profile-form');
        const details = byId('dev-profile-details');
        const editBtn = byId('dev-profile-edit');
        const cancelBtn = byId('dev-profile-cancel');
        const saveBtn = byId('dev-profile-save');
        const formError = byId('dev-profile-form-error');
        const specialtyInput = byId('dev-edit-specialty');
        const capacityInput = byId('dev-edit-capacity');
        const bioCount = byId('dev-edit-bio-count');
        const avatar = {
            preview: byId('dev-edit-avatar-preview'),
            input: byId('dev-edit-avatar'),
            remove: byId('dev-edit-avatar-remove'),
            error: byId('dev-edit-avatar-error')
        };
        const fields = {
            displayName: { input: byId('dev-edit-name'), error: byId('dev-edit-name-error') },
            username: { input: byId('dev-edit-username'), error: byId('dev-edit-username-error') },
            email: { input: byId('dev-edit-email'), error: byId('dev-edit-email-error') },
            bio: { input: byId('dev-edit-bio'), error: byId('dev-edit-bio-error') },
            availability: { input: byId('dev-edit-availability'), error: byId('dev-edit-availability-error') },
            availabilityNote: { input: byId('dev-edit-note'), error: byId('dev-edit-note-error') }
        };
        const gate = {
            root: byId('dev-setup-gate'),
            title: byId('dev-setup-title'),
            slot: byId('dev-setup-slot'),
            status: byId('dev-setup-status'),
            message: byId('dev-setup-message'),
            retry: byId('dev-setup-retry'),
            shell: document.querySelector('.app-shell'),
            availability: byId('dev-edit-availability-group'),
            bioHint: byId('dev-edit-bio-hint')
        };
        const formHome = form ? form.parentNode : null;
        const names = Object.keys(fields);
        if (!view || !form || !details || !editBtn || !cancelBtn || !saveBtn) return;
        if (names.some(function (name) { return !fields[name].input; })) return;

        // photoJob changes whenever the photo choice does, so a slow image that
        // finishes after Remove, Cancel or a newer pick is ignored
        const state = { busy: false, setup: false, onTeam: false, avatarUrl: '', photoJob: 0, photoLoading: false, saved: '' };

        function value(name) {
            return fields[name].input.value.trim();
        }

        function showFieldError(name, message) {
            T.setFieldError(fields[name].input, fields[name].error, message);
        }

        function showPhotoError(message) {
            T.setFieldError(avatar.input, avatar.error, message);
        }

        function clearErrors() {
            names.forEach(function (name) { showFieldError(name, ''); });
            showPhotoError('');
            T.setFormError(formError, '');
        }

        function validateField(name) {
            const text = value(name);
            switch (name) {
                case 'displayName':
                    if (!text) return 'Enter your name.';
                    return text.length > LIMITS.name ? 'Keep your name to ' + LIMITS.name + ' characters or fewer.' : '';
                case 'username':
                    return USERNAME_PATTERN.test(text) ? '' : 'Use 3 to 60 letters, numbers, dots, dashes or underscores, with no spaces.';
                case 'email':
                    return EMAIL_PATTERN.test(text) && text.length <= LIMITS.email ? '' : 'Enter a valid email, like name@company.com.';
                case 'bio':
                    if (state.setup && !text) return 'Add a short description to finish your profile.';
                    return text.length > LIMITS.bio ? 'Keep the description to ' + LIMITS.bio + ' characters or fewer.' : '';
                case 'availabilityNote':
                    return text.length > LIMITS.note ? 'Keep the note to ' + LIMITS.note + ' characters or fewer.' : '';
                default:
                    return '';
            }
        }

        function focusFirstInvalid() {
            const invalid = names.find(function (name) {
                return fields[name].input.getAttribute('aria-invalid') === 'true';
            });
            if (invalid) fields[invalid].input.focus();
            return Boolean(invalid);
        }

        function showPhoto() {
            T.renderAvatar(avatar.preview, state.avatarUrl, value('displayName'), FALLBACK_INITIALS);
            if (avatar.remove) avatar.remove.hidden = !state.avatarUrl;
        }

        function showBioCount() {
            setText(bioCount, fields.bio.input.value.length + ' of ' + LIMITS.bio + ' characters');
        }

        function setPhoto(avatarUrl) {
            state.photoJob += 1;
            state.photoLoading = false;
            state.avatarUrl = avatarUrl;
            showPhoto();
        }

        function buildPayload() {
            const payload = {
                displayName: value('displayName'),
                username: value('username'),
                email: value('email').toLowerCase(),
                bio: value('bio'),
                avatarUrl: state.avatarUrl
            };
            if (state.onTeam && !state.setup) {
                payload.availability = fields.availability.input.value;
                payload.availabilityNote = value('availabilityNote');
            }
            return payload;
        }

        function hasUnsavedChanges() {
            return state.photoLoading || JSON.stringify(buildPayload()) !== state.saved;
        }

        function closeForm(restoreFocus) {
            form.reset();
            setPhoto('');
            clearErrors();
            form.hidden = true;
            details.hidden = false;
            editBtn.hidden = false;
            if (restoreFocus) editBtn.focus();
        }

        function fillForm(profile) {
            state.onTeam = profile.capacity !== null;
            fields.displayName.input.value = profile.displayName;
            fields.username.input.value = profile.username;
            fields.email.input.value = profile.email;
            fields.bio.input.value = profile.bio;
            fields.availability.input.value = profile.availability === 'out_of_office' ? 'out_of_office' : 'available';
            fields.availabilityNote.input.value = profile.availabilityNote;
            // Duty status exists only for developers an Admin added to the team
            fields.availability.input.disabled = !state.onTeam;
            fields.availabilityNote.input.disabled = !state.onTeam;
            if (specialtyInput) specialtyInput.value = profile.specialty;
            if (capacityInput) capacityInput.value = state.onTeam ? T.plural(profile.capacity, 'ticket') : 'Not on Team';
            setPhoto(profile.avatarUrl);
            showBioCount();
            state.saved = JSON.stringify(buildPayload());
        }

        async function openForm() {
            if (state.busy) return;
            state.busy = true;
            editBtn.disabled = true;
            try {
                // Start from what is saved now; an Admin may have changed it
                const data = await T.api(API_STATS);
                clearErrors();
                fillForm(data.profile);
                details.hidden = true;
                editBtn.hidden = true;
                form.hidden = false;
                fields.displayName.input.focus();
            } catch (err) {
                T.toast('error', err.message);
            } finally {
                state.busy = false;
                editBtn.disabled = false;
            }
        }

        async function choosePhoto() {
            const file = avatar.input.files && avatar.input.files[0];
            avatar.input.value = ''; // Choosing the same file again still counts
            if (!file) return;
            state.photoJob += 1;
            const job = state.photoJob;
            state.photoLoading = true;
            showPhotoError('');
            try {
                const avatarUrl = await T.resizeAvatar(file);
                if (job === state.photoJob) setPhoto(avatarUrl);
            } catch (err) {
                if (job !== state.photoJob) return;
                state.photoLoading = false;
                showPhotoError(err.message);
            }
        }

        function showServerError(err) {
            const fieldErrors = err.fieldErrors || {};
            names.forEach(function (name) {
                if (fieldErrors[name]) showFieldError(name, fieldErrors[name]);
            });
            if (fieldErrors.avatarUrl) showPhotoError(fieldErrors.avatarUrl);
            if (focusFirstInvalid()) return;
            if (fieldErrors.avatarUrl) avatar.input.focus();
            else T.setFormError(formError, err.message);
        }

        function saveLabel() {
            return state.setup ? 'Finish Setup' : 'Save Changes';
        }

        function setSaving(isSaving) {
            state.busy = isSaving;
            saveBtn.disabled = isSaving;
            cancelBtn.disabled = isSaving;
            saveBtn.textContent = isSaving ? 'Saving...' : saveLabel();
        }

        async function submitForm(event) {
            event.preventDefault();
            if (state.busy) return;
            T.setFormError(formError, '');
            names.forEach(function (name) { showFieldError(name, validateField(name)); });
            if (focusFirstInvalid()) return;
            if (state.photoLoading) {
                T.setFormError(formError, 'Your photo is still loading. Try again in a moment.');
                return;
            }

            setSaving(true);
            try {
                const data = await T.api(API_PROFILE, { method: 'PATCH', body: buildPayload() });
                updateStoredIdentity(data.profile);
                showIdentity(data.profile.displayName, data.profile.avatarUrl);
                document.dispatchEvent(new CustomEvent('synq:profile-updated'));
                if (state.setup) {
                    closeGate();
                    T.toast('success', 'Your profile is set up. Welcome to the Dev Portal.');
                    return;
                }
                closeForm(!view.hidden);
                T.toast('success', data.changed.length ? 'Profile saved.' : 'Nothing to change. Your profile is the same.');
            } catch (err) {
                showServerError(err);
            } finally {
                setSaving(false);
            }
        }

        // -----------------------------------------------------------------
        // One-time setup gate: covers the portal until the server says the
        // profile is set up. It uses this same form, moved into the gate.
        // -----------------------------------------------------------------
        function showGateMessage(message, canRetry) {
            if (!gate.status) return;
            gate.status.hidden = !message;
            setText(gate.message, message);
            if (gate.retry) gate.retry.hidden = !canRetry;
        }

        function setSetupMode(isSetup) {
            state.setup = isSetup;
            cancelBtn.hidden = isSetup;
            if (gate.availability) gate.availability.hidden = isSetup;
            setText(gate.bioHint, isSetup ? '(required)' : '(optional)');
            fields.bio.input.required = isSetup;
            saveBtn.textContent = saveLabel();
        }

        function openGate() {
            if (state.setup) return;
            if (!form.hidden) closeForm(false);
            setSetupMode(true);
            showGateMessage('Loading your profile...', false);
            gate.root.hidden = false;
            gate.shell.inert = true; // Nothing behind the gate can be clicked or tabbed to
            if (gate.title) gate.title.focus();
        }

        function fillGate(profile) {
            if (!form.hidden) return; // Already open: keep what they typed
            clearErrors();
            fillForm(profile);
            gate.slot.appendChild(form);
            showGateMessage('', false);
            form.hidden = false;
            fields.displayName.input.focus();
        }

        function closeGate() {
            if (!state.setup) return;
            closeForm(false);
            formHome.appendChild(form);
            setSetupMode(false);
            gate.root.hidden = true;
            gate.shell.inert = false;
            const heading = document.querySelector('.module-view:not([hidden]) h1');
            if (heading) {
                heading.setAttribute('tabindex', '-1');
                heading.focus();
            }
        }

        function syncGate(event) {
            const detail = event.detail || {};
            if (!detail.profile) {
                if (state.setup && form.hidden) showGateMessage('Could not load your profile. ' + (detail.error || ''), true);
                return;
            }
            if (detail.profile.profileCompletedAt) {
                // Setup may have been finished in another browser since sign-in
                if (!T.getSession().profileCompletedAt) updateStoredIdentity(detail.profile);
                closeGate();
                return;
            }
            if (T.getSession().profileCompletedAt) return; // A late answer from before the save
            openGate();
            fillGate(detail.profile);
        }

        if (gate.root && gate.slot && gate.shell) {
            document.addEventListener('synq:dev-stats', syncGate);
            // Known from sign-in: cover the portal now, before the profile loads
            if (T.getSession().profileCompletedAt === null) openGate();
            if (gate.retry) {
                gate.retry.addEventListener('click', function () {
                    showGateMessage('Loading your profile...', false);
                    document.dispatchEvent(new CustomEvent('synq:profile-updated'));
                });
            }
        }

        editBtn.addEventListener('click', openForm);
        cancelBtn.addEventListener('click', function () { closeForm(true); });
        form.addEventListener('submit', submitForm);
        form.addEventListener('keydown', function (event) {
            // Escape closes an untouched form; it never throws away typed changes
            if (event.key === 'Escape' && !state.setup && !state.busy && !hasUnsavedChanges()) closeForm(true);
        });
        names.forEach(function (name) {
            fields[name].input.addEventListener('input', function () {
                if (fields[name].input.getAttribute('aria-invalid') === 'true' && !validateField(name)) {
                    showFieldError(name, '');
                }
                T.setFormError(formError, '');
            });
        });
        fields.bio.input.addEventListener('input', showBioCount);
        fields.displayName.input.addEventListener('input', function () {
            if (!state.avatarUrl) showPhoto(); // The initials follow the name
        });
        if (avatar.input) avatar.input.addEventListener('change', choosePhoto);
        if (avatar.remove) {
            avatar.remove.addEventListener('click', function () {
                setPhoto('');
                showPhotoError('');
                if (avatar.input) avatar.input.focus(); // This button is hidden now
            });
        }

        // Leaving the screen locks the profile again
        new MutationObserver(function () {
            if (view.hidden && !form.hidden && !state.busy && !state.setup) closeForm(false);
        }).observe(view, { attributes: true, attributeFilter: ['hidden'] });
    }

    function initDevProfile() {
        const session = T.getSession();
        if (!session || session.role !== 'dev') return;
        if (session.displayName) showIdentity(session.displayName, session.avatarUrl || '');
        document.addEventListener('synq:avatar-changed', syncAvatar);
        initProfileCard();
        initEditForm();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initDevProfile);
    } else {
        initDevProfile();
    }
})();
