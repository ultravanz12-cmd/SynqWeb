/**
 * Shared ticket helpers for the portals (Super Admin and Admin, Developer, End User).
 *
 * Exposes one namespace, window.SynqTickets, with:
 *   - the signed-in session and authenticated JSON requests (401 -> sign in again)
 *   - labels and badge classes for status, priority and SLA
 *   - small DOM builders, the ticket history timeline and a ticket detail list
 *   - an accessible dialog controller (focus trap, Escape, focus return)
 *   - a toast that never shifts the layout
 *
 * Load it before the page script; both use `defer`, so order is kept.
 */
(function () {
    'use strict';

    const SESSION_KEY = 'ticketing_active_session';
    const LOGIN_PATH = '/login';
    const TOAST_MS = 5000;

    const STATUS = {
        open: { label: 'Open', badge: 'badge badge--warning-soft', hint: 'Waiting for an Admin to assign it' },
        assigned: { label: 'Assigned', badge: 'badge badge--primary-soft', hint: 'A developer has it in their queue' },
        in_progress: { label: 'In Progress', badge: 'badge badge--primary', hint: 'A developer is working on it' },
        resolved: { label: 'Resolved', badge: 'badge badge--success-soft', hint: 'Fixed, waiting for the reporter to confirm' },
        closed: { label: 'Closed', badge: 'badge badge--neutral-soft', hint: 'Done' }
    };

    const PRIORITY = {
        critical: { label: 'Critical', badge: 'badge badge--danger-soft', hint: 'Nobody can work / data is at risk' },
        high: { label: 'High', badge: 'badge badge--orange-soft', hint: 'A main feature is broken' },
        medium: { label: 'Medium', badge: 'badge badge--warning-soft', hint: 'Something is wrong but there is a workaround' },
        low: { label: 'Low', badge: 'badge badge--neutral-soft', hint: 'Small or cosmetic problem' }
    };

    const SLA = {
        on_track: { label: 'On track', className: 'text-success' },
        at_risk: { label: 'At risk', className: 'text-warning' },
        overdue: { label: 'Overdue', className: 'text-danger' },
        met: { label: 'SLA met', className: 'text-success' },
        missed: { label: 'SLA missed', className: 'text-danger' }
    };

    // ---------------------------------------------------------------------
    // Session & requests
    // ---------------------------------------------------------------------
    function getSession() {
        try {
            const raw = window.sessionStorage.getItem(SESSION_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (_err) {
            return null;
        }
    }

    function clearSession() {
        try {
            window.sessionStorage.removeItem(SESSION_KEY);
        } catch (_err) {
            // Storage can be blocked; signing out still navigates away
        }
    }

    async function signOut() {
        if (window.SynqAudit && typeof window.SynqAudit.notifyLogout === 'function') {
            await window.SynqAudit.notifyLogout('manual');
        }
        clearSession();
        window.location.href = LOGIN_PATH;
    }

    /**
     * JSON request with the login token. A 401 means the token is missing or
     * expired (or the account was disabled): send the person back to sign in.
     * Errors carry .status and .fieldErrors for inline form messages.
     */
    async function api(url, options) {
        const opts = options || {};
        const session = getSession();
        const init = { method: opts.method || 'GET', headers: { Accept: 'application/json' } };
        if (session && session.token) init.headers.Authorization = 'Bearer ' + session.token;
        if (opts.body !== undefined) {
            init.headers['Content-Type'] = 'application/json';
            init.body = JSON.stringify(opts.body);
        }

        let res;
        try {
            res = await fetch(url, init);
        } catch (_networkErr) {
            const offline = new Error('Cannot reach the server. Check your connection and try again.');
            offline.status = 0;
            throw offline;
        }

        let data = {};
        try {
            data = await res.json();
        } catch (_err) {
            data = {};
        }
        if (res.status === 401) {
            clearSession();
            window.location.href = LOGIN_PATH;
        }
        if (!res.ok) {
            const error = new Error(data.error || 'Request failed (' + res.status + ').');
            error.status = res.status;
            error.fieldErrors = data.fieldErrors || null;
            throw error;
        }
        return data;
    }

    // ---------------------------------------------------------------------
    // Formatting
    // ---------------------------------------------------------------------
    function plural(n, word) {
        return n + ' ' + word + (n === 1 ? '' : 's');
    }

    function timeAgo(iso) {
        const then = Date.parse(iso);
        if (Number.isNaN(then)) return '';
        const mins = Math.max(0, Math.round((Date.now() - then) / 60000));
        if (mins < 1) return 'just now';
        if (mins < 60) return mins + 'm ago';
        const hours = Math.round(mins / 60);
        if (hours < 24) return hours + 'h ago';
        return Math.round(hours / 24) + 'd ago';
    }

    function formatDateTime(iso) {
        const date = new Date(iso);
        if (Number.isNaN(date.getTime())) return '';
        return date.toLocaleString(undefined, {
            month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
        });
    }

    function formatDuration(ms) {
        const mins = Math.max(1, Math.round(Math.abs(ms) / 60000));
        if (mins < 60) return mins + 'm';
        const hours = Math.floor(mins / 60);
        if (hours < 48) return hours + 'h ' + (mins % 60) + 'm';
        return Math.round(hours / 24) + 'd';
    }

    // "2h 10m left", "Overdue 35m", "SLA met"
    function slaText(ticket) {
        const meta = SLA[ticket.slaState] || SLA.on_track;
        if (ticket.slaState === 'met' || ticket.slaState === 'missed') return meta.label;
        const diff = Date.parse(ticket.dueAt) - Date.now();
        if (Number.isNaN(diff)) return meta.label;
        return diff >= 0 ? formatDuration(diff) + ' left' : 'Overdue ' + formatDuration(diff);
    }

    // ---------------------------------------------------------------------
    // DOM builders
    // ---------------------------------------------------------------------
    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
    }

    function optionText(value) {
        return String(value || '')
            .replace(/[\r\n\t]+/g, ' ')
            .replace(/\s{2,}/g, ' ')
            .trim();
    }

    function statusBadge(status) {
        const meta = STATUS[status] || STATUS.open;
        return el('span', meta.badge, meta.label);
    }

    function priorityBadge(priority) {
        const meta = PRIORITY[priority] || PRIORITY.medium;
        return el('span', meta.badge, meta.label);
    }

    function slaNode(ticket) {
        const meta = SLA[ticket.slaState] || SLA.on_track;
        return el('span', meta.className + ' text-medium', slaText(ticket));
    }

    function emptyRow(colSpan, message) {
        const tr = el('tr', 'empty-state-row');
        const td = el('td', null, message);
        td.colSpan = colSpan;
        tr.appendChild(td);
        return tr;
    }

    function button(label, className, attrs) {
        const btn = el('button', className, label);
        btn.type = 'button';
        Object.keys(attrs || {}).forEach(function (key) {
            btn.setAttribute(key, attrs[key]);
        });
        return btn;
    }

    function setFieldError(input, errorEl, message) {
        if (input) input.setAttribute('aria-invalid', message ? 'true' : 'false');
        if (errorEl) errorEl.textContent = message || '';
    }

    function setFormError(node, message) {
        if (!node) return;
        node.textContent = message || '';
        node.hidden = !message;
    }

    function eventSentence(event) {
        const who = event.actorName || 'Someone';
        switch (event.type) {
            case 'reported': return who + ' reported the issue';
            case 'assigned': return who + ' assigned it to ' + (event.assigneeName || 'a developer');
            case 'reassigned': return who + ' reassigned it to ' + (event.assigneeName || 'another developer');
            case 'priority_changed': return who + ' changed the priority to ' + ((PRIORITY[event.priority] || {}).label || event.priority);
            case 'started': return who + ' started working on it';
            case 'resolved': return who + ' marked it resolved';
            case 'reopened': return who + ' said it is still not fixed';
            case 'confirmed': return who + ' confirmed the fix';
            case 'closed': return who + ' closed the ticket';
            default: return who + ' updated the ticket';
        }
    }

    // Ticket history, oldest first
    function renderTimeline(listEl, history) {
        if (!listEl) return;
        const fragment = document.createDocumentFragment();
        (history || []).forEach(function (event) {
            const li = el('li', 'timeline__item timeline__item--' + event.type);
            const head = el('div', 'timeline__head');
            head.appendChild(el('span', 'timeline__text', eventSentence(event)));
            const time = el('time', 'timeline__time', formatDateTime(event.at));
            time.dateTime = event.at;
            head.appendChild(time);
            li.appendChild(head);
            if (event.note) li.appendChild(el('p', 'timeline__note', event.note));
            fragment.appendChild(li);
        });
        if (!fragment.childNodes.length) fragment.appendChild(el('li', 'timeline__item', 'No history yet.'));
        listEl.textContent = '';
        listEl.appendChild(fragment);
    }

    function detailRow(dl, label, value) {
        const pair = el('div');
        pair.appendChild(el('dt', 'detail-label', label));
        const dd = el('dd', 'detail-value detail-value--wrap');
        if (value instanceof Node) dd.appendChild(value);
        else dd.textContent = value || '\u2014';
        pair.appendChild(dd);
        dl.appendChild(pair);
    }

    /**
     * Fills a ticket detail container (title, facts, description, steps,
     * resolution and history). `view` holds the element references.
     */
    function renderTicketDetail(view, ticket) {
        if (view.code) view.code.textContent = ticket.code;
        if (view.title) view.title.textContent = ticket.title;
        if (view.facts) {
            const dl = view.facts;
            dl.textContent = '';
            detailRow(dl, 'Status', statusBadge(ticket.status));
            detailRow(dl, 'Priority', priorityBadge(ticket.priority));
            detailRow(dl, 'Category', ticket.category);
            detailRow(dl, 'Project', ticket.projectName || 'Not linked to a project');
            detailRow(dl, 'Reported by', ticket.reporter
                ? ticket.reporter.displayName + ' (' + ticket.reporter.email + ')'
                : 'Removed account');
            detailRow(dl, 'Assigned to', ticket.assignee
                ? ticket.assignee.displayName + (ticket.assignee.specialty ? ' — ' + ticket.assignee.specialty : '')
                : 'Not assigned yet');
            detailRow(dl, 'Reported', formatDateTime(ticket.createdAt));
            detailRow(dl, 'SLA', slaNode(ticket));
        }
        if (view.description) view.description.textContent = ticket.description;
        if (view.steps) {
            view.steps.textContent = ticket.steps || 'Not provided.';
        }
        if (view.resolutionWrap) {
            view.resolutionWrap.hidden = !ticket.resolutionNote;
            if (view.resolution) view.resolution.textContent = ticket.resolutionNote || '';
        }
        renderAttachments(view.attachmentsWrap, view.attachments, ticket);
        renderTimeline(view.timeline, ticket.history);
    }

    // ---------------------------------------------------------------------
    // Screenshots: the reporter attaches PNG/JPEG/WebP images to a ticket.
    // The images need the login token, so they are fetched and shown through
    // object URLs (revoked when the list is drawn again).
    // ---------------------------------------------------------------------
    const SCREENSHOT = Object.freeze({
        types: ['image/png', 'image/jpeg', 'image/webp'],
        maxBytes: 3 * 1024 * 1024,
        maxFiles: 5
    });
    const shownUrls = new WeakMap();

    function formatBytes(bytes) {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
        return (Math.round((bytes / (1024 * 1024)) * 10) / 10) + ' MB';
    }

    function attachmentUrl(ticketId, attachmentId) {
        return '/api/tickets/' + encodeURIComponent(ticketId) + '/attachments/' + encodeURIComponent(attachmentId);
    }

    async function fetchScreenshotUrl(ticketId, attachmentId) {
        const session = getSession();
        const headers = session && session.token ? { Authorization: 'Bearer ' + session.token } : {};
        const res = await fetch(attachmentUrl(ticketId, attachmentId), { headers: headers });
        if (res.status === 401) {
            clearSession();
            window.location.href = LOGIN_PATH;
        }
        if (!res.ok) throw new Error('Could not load the screenshot.');
        return URL.createObjectURL(await res.blob());
    }

    function releaseUrls(listEl) {
        (shownUrls.get(listEl) || []).forEach(function (url) { URL.revokeObjectURL(url); });
        shownUrls.set(listEl, []);
    }

    function buildAttachmentItem(ticket, attachment, urls) {
        const li = el('li', 'attachment-item');
        const link = el('a', 'attachment-thumb');
        link.target = '_blank';
        link.rel = 'noopener';
        link.setAttribute('aria-label', 'Open screenshot ' + attachment.fileName + ' in a new tab');
        link.setAttribute('aria-busy', 'true');
        const img = el('img', 'attachment-thumb__img');
        img.alt = 'Screenshot: ' + attachment.fileName;
        img.decoding = 'async';
        link.appendChild(el('span', 'attachment-thumb__status', 'Loading…'));
        li.appendChild(link);

        const caption = el('p', 'attachment-caption');
        caption.appendChild(el('span', 'attachment-caption__name', attachment.fileName));
        caption.appendChild(el('span', 'attachment-caption__meta', formatBytes(attachment.sizeBytes)));
        li.appendChild(caption);

        fetchScreenshotUrl(ticket.id, attachment.id)
            .then(function (url) {
                // The list was drawn again while this image loaded
                if (!li.isConnected) {
                    URL.revokeObjectURL(url);
                    return;
                }
                urls.push(url);
                link.href = url;
                img.src = url;
                link.textContent = '';
                link.appendChild(img);
            })
            .catch(function () {
                link.textContent = '';
                link.appendChild(el('span', 'attachment-thumb__status', 'Could not load'));
            })
            .finally(function () { link.removeAttribute('aria-busy'); });
        return li;
    }

    function renderAttachments(wrap, listEl, ticket) {
        if (!wrap || !listEl) return;
        releaseUrls(listEl);
        const items = Array.isArray(ticket.attachments) ? ticket.attachments : [];
        listEl.textContent = '';
        wrap.hidden = items.length === 0;
        if (!items.length) return;

        const urls = shownUrls.get(listEl);
        const fragment = document.createDocumentFragment();
        items.forEach(function (attachment) {
            fragment.appendChild(buildAttachmentItem(ticket, attachment, urls));
        });
        listEl.appendChild(fragment);
    }

    /** Returns an error message for the chosen files, or '' when they can be uploaded. */
    function checkScreenshots(files) {
        if (files.length > SCREENSHOT.maxFiles) {
            return 'Attach up to ' + SCREENSHOT.maxFiles + ' screenshots.';
        }
        for (let i = 0; i < files.length; i += 1) {
            const file = files[i];
            if (SCREENSHOT.types.indexOf(file.type) === -1) {
                return '"' + file.name + '" is not a PNG, JPEG or WebP image.';
            }
            if (file.size > SCREENSHOT.maxBytes) {
                return '"' + file.name + '" is larger than ' + formatBytes(SCREENSHOT.maxBytes) + '.';
            }
        }
        return '';
    }

    /** Uploads one screenshot to a ticket; resolves to the saved attachment. */
    async function uploadScreenshot(ticketId, file) {
        const session = getSession();
        const headers = { 'Content-Type': file.type, 'X-File-Name': encodeURIComponent(file.name) };
        if (session && session.token) headers.Authorization = 'Bearer ' + session.token;
        let res;
        try {
            res = await fetch('/api/tickets/' + encodeURIComponent(ticketId) + '/attachments', {
                method: 'POST',
                headers: headers,
                body: file
            });
        } catch (_networkErr) {
            throw new Error('Cannot reach the server to upload "' + file.name + '".');
        }
        const data = await res.json().catch(function () { return {}; });
        if (!res.ok) throw new Error(data.error || 'Could not upload "' + file.name + '".');
        return data.attachment;
    }

    // ---------------------------------------------------------------------
    // Profile pictures: resized in the browser and saved as a small data URL
    // ---------------------------------------------------------------------
    const AVATAR = Object.freeze({
        types: ['image/png', 'image/jpeg', 'image/webp'],
        maxBytes: 10 * 1024 * 1024,
        maxSide: 256
    });

    function initials(name, fallback) {
        const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
        return parts.slice(0, 2).map(function (p) { return p.charAt(0).toUpperCase(); }).join('') || fallback || '';
    }

    /** Shows the picture in an .avatar element, or the initials when there is none. */
    function renderAvatar(node, avatarUrl, displayName, fallback) {
        if (!node) return;
        node.textContent = '';
        if (!avatarUrl) {
            node.textContent = initials(displayName, fallback);
            return;
        }
        const img = el('img', 'avatar__img');
        img.src = avatarUrl;
        img.alt = '';
        node.appendChild(img);
    }

    function loadImage(url) {
        return new Promise(function (resolve, reject) {
            const img = new Image();
            img.onload = function () { resolve(img); };
            img.onerror = function () { reject(new Error('That image could not be opened. Try another one.')); };
            img.src = url;
        });
    }

    /** Checks and shrinks a chosen image file; resolves to a JPEG data URL. */
    async function resizeAvatar(file) {
        if (AVATAR.types.indexOf(file.type) === -1) throw new Error('Choose a PNG, JPG, or WebP image.');
        if (file.size > AVATAR.maxBytes) throw new Error('Choose an image under ' + formatBytes(AVATAR.maxBytes) + '.');
        const url = URL.createObjectURL(file);
        try {
            const img = await loadImage(url);
            const scale = Math.min(1, AVATAR.maxSide / Math.max(img.width, img.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('This browser cannot process images.');
            ctx.fillStyle = '#ffffff'; // JPEG has no transparency; without this it turns black
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            return canvas.toDataURL('image/jpeg', 0.85);
        } finally {
            URL.revokeObjectURL(url);
        }
    }

    // ---------------------------------------------------------------------
    // Dialogs: one open at a time, Tab stays inside, Escape closes,
    // focus returns to whatever opened it
    // ---------------------------------------------------------------------
    const dialogState = { active: null, returnFocus: null, onClose: null };

    function focusables(container) {
        return Array.from(container.querySelectorAll(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
        )).filter(function (node) { return !node.hidden && node.getClientRects().length > 0; });
    }

    function openDialog(modal, focusTarget, opener, onClose) {
        if (!modal) return;
        if (dialogState.active && dialogState.active !== modal) {
            dialogState.active.hidden = true;
        } else if (!dialogState.active) {
            dialogState.returnFocus = opener || document.activeElement;
        }
        dialogState.active = modal;
        dialogState.onClose = onClose || null;
        modal.hidden = false;
        const target = focusTarget || focusables(modal)[0];
        if (target) target.focus();
    }

    function closeDialog(focusOverride) {
        const modal = dialogState.active;
        if (!modal) return;
        modal.hidden = true;
        dialogState.active = null;
        const onClose = dialogState.onClose;
        dialogState.onClose = null;
        const target = focusOverride || dialogState.returnFocus;
        dialogState.returnFocus = null;
        if (onClose) onClose();
        const focusTarget = resolveFocusTarget(target) || visibleHeading();
        if (focusTarget) focusTarget.focus();
    }

    // Last resort (the row left the list): the open screen's heading
    function visibleHeading() {
        const heading = Array.from(document.querySelectorAll('.module-view:not([hidden]) h1'))
            .find(function (h) { return !h.closest('[hidden]'); });
        if (heading && !heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
        return heading || null;
    }

    // Lists re-render after a change, so the button that opened the dialog may
    // be gone: fall back to the same action for the same ticket in the new rows.
    function resolveFocusTarget(target) {
        if (!target) return null;
        if (document.contains(target) && target.getClientRects().length > 0) return target;
        const action = target.getAttribute && target.getAttribute('data-action');
        const ticketId = target.getAttribute && target.getAttribute('data-ticket-id');
        if (!action || !ticketId) return null;
        const match = document.querySelector(
            'button[data-action="' + CSS.escape(action) + '"][data-ticket-id="' + CSS.escape(ticketId) + '"]'
        );
        return match && match.getClientRects().length > 0 ? match : null;
    }

    function activeDialog() {
        return dialogState.active;
    }

    // Wire close buttons and backdrop clicks for a modal
    function bindDialog(modal, closeButtons) {
        if (!modal) return;
        modal.addEventListener('click', function (event) {
            if (event.target === modal) closeDialog();
        });
        (closeButtons || []).forEach(function (btn) {
            if (btn) btn.addEventListener('click', function () { closeDialog(); });
        });
    }

    document.addEventListener('keydown', function (event) {
        const modal = dialogState.active;
        if (!modal) return;
        if (event.key === 'Escape') {
            event.preventDefault();
            closeDialog();
            return;
        }
        if (event.key !== 'Tab') return;
        const items = focusables(modal);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        } else if (!modal.contains(document.activeElement)) {
            event.preventDefault();
            first.focus();
        }
    });

    // ---------------------------------------------------------------------
    // Toast (fixed position, created on first use)
    // ---------------------------------------------------------------------
    let toastNode = null;
    let toastTimer = null;

    function toast(type, message) {
        if (!toastNode) {
            toastNode = el('div', 'team-toast');
            toastNode.hidden = true;
            document.body.appendChild(toastNode);
        }
        window.clearTimeout(toastTimer);
        toastNode.className = 'team-toast ' + (type === 'error' ? 'team-toast--error' : 'team-toast--success');
        toastNode.setAttribute('role', type === 'error' ? 'alert' : 'status');
        toastNode.textContent = message;
        toastNode.hidden = false;
        toastTimer = window.setTimeout(function () {
            toastNode.hidden = true;
        }, TOAST_MS);
    }

    const DEFAULT_PAGE_SIZE = 10;

    // Reusable client-side pager using the portal's existing .pager styles.
    // Inserts <nav class="pager"> right after the table wrapper (or list element).
    function createPager(anchorEl, options) {
        const opts = options || {};
        const pageSize = Number.isInteger(opts.pageSize) && opts.pageSize > 0
            ? opts.pageSize
            : DEFAULT_PAGE_SIZE;
        const onChange = typeof opts.onChange === 'function' ? opts.onChange : function () {};
        let page = 1;
        let nav = null;
        let prevBtn = null;
        let nextBtn = null;
        let label = null;

        function ensureDom() {
            if (nav || !anchorEl) return;
            const host = (anchorEl.closest && (anchorEl.closest('.table-scroll') || anchorEl.closest('.table-wrap') || anchorEl.closest('table'))) || anchorEl;
            if (!host || !host.parentNode) return;
            nav = el('nav', 'pager');
            nav.setAttribute('aria-label', opts.label || 'Table pages');
            nav.hidden = true;
            prevBtn = button('Previous', 'btn btn--outline btn--xs');
            label = el('span', 'cell-secondary');
            nextBtn = button('Next', 'btn btn--outline btn--xs');
            prevBtn.addEventListener('click', function () {
                if (page <= 1) return;
                page -= 1;
                onChange(page);
            });
            nextBtn.addEventListener('click', function () {
                page += 1;
                onChange(page);
            });
            nav.appendChild(prevBtn);
            nav.appendChild(label);
            nav.appendChild(nextBtn);
            host.parentNode.insertBefore(nav, host.nextSibling);
        }

        function slice(items) {
            const list = Array.isArray(items) ? items : [];
            const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
            if (page > totalPages) page = totalPages;
            if (page < 1) page = 1;
            ensureDom();
            if (nav) {
                nav.hidden = totalPages <= 1;
                label.textContent = 'Page ' + page + ' of ' + totalPages;
                prevBtn.disabled = page <= 1;
                nextBtn.disabled = page >= totalPages;
            }
            const start = (page - 1) * pageSize;
            return list.slice(start, start + pageSize);
        }

        function setPage(next) {
            const n = Number.parseInt(next, 10);
            page = Number.isInteger(n) && n >= 1 ? n : 1;
        }

        return {
            pageSize: pageSize,
            slice: slice,
            setPage: setPage,
            getPage: function () { return page; }
        };
    }

    function debounce(fn, ms) {
        let timer = null;
        return function () {
            const args = arguments;
            window.clearTimeout(timer);
            timer = window.setTimeout(function () { fn.apply(null, args); }, ms);
        };
    }

    window.SynqTickets = Object.freeze({
        STATUS: STATUS,
        PRIORITY: PRIORITY,
        SLA: SLA,
        getSession: getSession,
        clearSession: clearSession,
        signOut: signOut,
        api: api,
        plural: plural,
        timeAgo: timeAgo,
        formatDateTime: formatDateTime,
        slaText: slaText,
        el: el,
        optionText: optionText,
        button: button,
        statusBadge: statusBadge,
        priorityBadge: priorityBadge,
        slaNode: slaNode,
        emptyRow: emptyRow,
        setFieldError: setFieldError,
        setFormError: setFormError,
        renderTimeline: renderTimeline,
        renderTicketDetail: renderTicketDetail,
        SCREENSHOT: SCREENSHOT,
        formatBytes: formatBytes,
        checkScreenshots: checkScreenshots,
        uploadScreenshot: uploadScreenshot,
        initials: initials,
        renderAvatar: renderAvatar,
        resizeAvatar: resizeAvatar,
        openDialog: openDialog,
        closeDialog: closeDialog,
        activeDialog: activeDialog,
        bindDialog: bindDialog,
        toast: toast,
        PAGE_SIZE: DEFAULT_PAGE_SIZE,
        createPager: createPager,
        debounce: debounce
    });
})();
