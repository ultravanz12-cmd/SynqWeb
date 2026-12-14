(function (global) {
    'use strict';

    const STORAGE_KEYS = {
        STATE: 'lead_engine_app_state_v1',
        SESSION: 'ticketing_active_session',
        REMEMBERED_USER: 'ticketing_remembered_username'
    };

    const DEFAULT_ACCOUNTS = [
        {
            id: 'acct-leadtech',
            username: 'leadtech',
            email: 'lead@leadtech.com',
            password: 'lead123',
            displayName: 'Lead Engineer',
            role: 'leadtech',
            roleLabel: 'Lead Tech',
            specialty: 'Engineering Lead',
            avatarClass: 'avatar--lead',
            initials: 'LE',
            redirectUrl: 'leadteach/dashboard.html'
        },
        {
            id: 'acct-admin',
            username: 'admin',
            email: 'admin@leadtech.com',
            password: 'admin123',
            displayName: 'Jay Cee',
            role: 'leadtech',
            roleLabel: 'Lead Tech',
            specialty: 'Engineering Lead',
            avatarClass: 'avatar--lead',
            initials: 'JC',
            redirectUrl: 'leadteach/dashboard.html'
        },
        {
            id: 'acct-dev',
            username: 'dev',
            email: 'alex.r@leadtech.com',
            password: 'dev123',
            displayName: 'Alex Rivera',
            role: 'dev',
            roleLabel: 'Backend Dev',
            specialty: 'Backend',
            avatarClass: 'avatar--blue',
            initials: 'AR',
            redirectUrl: 'dev/dev-dashboard.html'
        }
    ];

    function createSeedState() {
        return {
            version: 1,
            accounts: DEFAULT_ACCOUNTS.map(function (item) {
                return Object.assign({}, item);
            }),
            developers: [
                {
                    id: 'dev-alex',
                    name: 'Alex Rivera',
                    email: 'alex.r@leadtech.com',
                    initials: 'AR',
                    avatarClass: 'avatar--blue',
                    roleTitle: 'Backend Developer (Senior)',
                    specialty: 'Backend',
                    maxCapacity: 5,
                    slaRate: 96.4,
                    avgResponse: '14m',
                    avgResolve: '1.8h',
                    lifetimeResolved: 38,
                    assignedLifetime: 35,
                    status: 'Active',
                    statusNote: '',
                    dutyStatus: 'Available',
                    workingHours: 'Mon - Fri, 9:00 AM - 5:30 PM (EST)',
                    timezone: 'America/New_York (GMT-5)',
                    primaryFocus: 'Backend / API Engineering',
                    secondarySkills: ['Database Architecture', 'Authentication & Security', 'Performance Tuning'],
                    stackTags: ['Node.js', 'TypeScript', 'Express', 'PostgreSQL', 'Redis', 'Docker', 'JWT', 'Stripe API'],
                    routingPrefs: {
                        autoAssignAuth: true,
                        slackCritical: true,
                        dailyDigest: false,
                        autoSuggestPortfolio: true
                    },
                    oooSchedules: [],
                    weeklyCoverage: [
                        { day: 'Mon', hours: '9:00 AM - 5:30 PM', active: true },
                        { day: 'Tue', hours: '9:00 AM - 5:30 PM', active: true },
                        { day: 'Wed', hours: '9:00 AM - 5:30 PM', active: true },
                        { day: 'Thu', hours: '9:00 AM - 5:30 PM', active: true },
                        { day: 'Fri', hours: '9:00 AM - 5:30 PM', active: true },
                        { day: 'Sat', hours: 'Offline', active: false },
                        { day: 'Sun', hours: 'Offline', active: false }
                    ]
                },
                {
                    id: 'dev-maya',
                    name: 'Maya Lin',
                    email: 'maya.l@leadtech.com',
                    initials: 'ML',
                    avatarClass: 'avatar--amber',
                    roleTitle: 'Frontend Engineer',
                    specialty: 'Frontend',
                    maxCapacity: 5,
                    slaRate: 94.8,
                    avgResponse: '19m',
                    avgResolve: '2.1h',
                    lifetimeResolved: 42,
                    assignedLifetime: 42,
                    status: 'Active',
                    statusNote: '',
                    dutyStatus: 'Available'
                },
                {
                    id: 'dev-jordan',
                    name: 'Jordan K.',
                    email: 'jordan.k@leadtech.com',
                    initials: 'JK',
                    avatarClass: 'avatar--teal',
                    roleTitle: 'Fullstack Developer',
                    specialty: 'Fullstack',
                    maxCapacity: 5,
                    slaRate: 98.1,
                    avgResponse: '16m',
                    avgResolve: '2.2h',
                    lifetimeResolved: 28,
                    assignedLifetime: 28,
                    status: 'Active',
                    statusNote: '',
                    dutyStatus: 'Available'
                },
                {
                    id: 'dev-sarah',
                    name: 'Sarah Chen',
                    email: 'sarah.c@leadtech.com',
                    initials: 'SC',
                    avatarClass: 'avatar--slate',
                    roleTitle: 'Database Engineer',
                    specialty: 'Database',
                    maxCapacity: 5,
                    slaRate: 95.5,
                    avgResponse: '22m',
                    avgResolve: '3.1h',
                    lifetimeResolved: 31,
                    assignedLifetime: 31,
                    status: 'Active',
                    statusNote: '',
                    dutyStatus: 'Available'
                },
                {
                    id: 'dev-liam',
                    name: 'Liam Foster',
                    email: 'liam.f@leadtech.com',
                    initials: 'LF',
                    avatarClass: 'avatar--indigo',
                    roleTitle: 'Mobile Developer',
                    specialty: 'Mobile',
                    maxCapacity: 4,
                    slaRate: 100.0,
                    avgResponse: '15m',
                    avgResolve: '1.9h',
                    lifetimeResolved: 19,
                    assignedLifetime: 19,
                    status: 'Active',
                    statusNote: '',
                    dutyStatus: 'Available'
                },
                {
                    id: 'dev-marcus',
                    name: 'Marcus Vance',
                    email: 'marcus.v@leadtech.com',
                    initials: 'MV',
                    avatarClass: 'avatar--rose',
                    roleTitle: 'Infrastructure Engineer',
                    specialty: 'Infrastructure',
                    maxCapacity: 5,
                    slaRate: 91.2,
                    avgResponse: '31m',
                    avgResolve: '3.8h',
                    lifetimeResolved: 24,
                    assignedLifetime: 24,
                    status: 'At Capacity',
                    statusNote: '5/5 load reached',
                    dutyStatus: 'Busy'
                },
                {
                    id: 'dev-david',
                    name: 'David Kim',
                    email: 'david.k@leadtech.com',
                    initials: 'DK',
                    avatarClass: 'avatar--slate',
                    roleTitle: 'Backend Engineer',
                    specialty: 'Backend',
                    maxCapacity: 5,
                    slaRate: 93.0,
                    avgResponse: '24m',
                    avgResolve: '2.7h',
                    lifetimeResolved: 21,
                    assignedLifetime: 21,
                    status: 'Out of Office',
                    statusNote: 'Returns tomorrow',
                    dutyStatus: 'Out of Office'
                },
                {
                    id: 'dev-elena',
                    name: 'Elena Rostova',
                    email: 'elena.r@leadtech.com',
                    initials: 'ER',
                    avatarClass: 'avatar--teal',
                    roleTitle: 'Frontend Developer',
                    specialty: 'Frontend',
                    maxCapacity: 5,
                    slaRate: null,
                    avgResponse: '—',
                    avgResolve: '—',
                    lifetimeResolved: 0,
                    assignedLifetime: 0,
                    status: 'Invited',
                    statusNote: 'Sent 4h ago',
                    dutyStatus: 'Out of Office'
                }
            ],
            tickets: [
                {
                    id: 'TCK-1046',
                    title: 'Payment Gateway 502 on Webhook Retry',
                    requester: 'ops@merchant-hub.io',
                    environment: 'Webhook v3 / Node 20',
                    category: 'Billing',
                    priority: 'Critical',
                    status: 'Unassigned',
                    assignee: '',
                    slaMinutesLeft: 18,
                    slaLabel: '18m left',
                    overdue: false,
                    reopened: false,
                    description: 'Webhook retry worker receives HTTP 502 from gateway after 3 consecutive idempotent attempts during peak load.',
                    leadNote: 'Needs immediate assignment to Billing or Backend engineer.',
                    progressNote: '',
                    prUrl: '',
                    createdAt: 'Jun 8, 11:30 AM'
                },
                {
                    id: 'TCK-1045',
                    title: 'SSO SAML Redirect Loop on Safari',
                    requester: 'it-admin@northstar.co',
                    environment: 'Safari 17 / macOS',
                    category: 'Auth',
                    priority: 'High',
                    status: 'Unassigned',
                    assignee: '',
                    slaMinutesLeft: 55,
                    slaLabel: '55m left',
                    overdue: false,
                    reopened: false,
                    description: 'Enterprise SSO logins bounce between /auth/callback and IdP endpoint when third-party cookie partitioning is active.',
                    leadNote: 'Check SameSite cookie policy and state nonce persistence.',
                    progressNote: '',
                    prUrl: '',
                    createdAt: 'Jun 8, 11:12 AM'
                },
                {
                    id: 'TCK-1044',
                    title: 'Attachment Upload Fails Over 10MB',
                    requester: 'support@acme.dev',
                    environment: 'Chrome / Windows 11',
                    category: 'Backend',
                    priority: 'Medium',
                    status: 'Unassigned',
                    assignee: '',
                    slaMinutesLeft: 165,
                    slaLabel: '2h 45m left',
                    overdue: false,
                    reopened: true,
                    description: 'Customer reopened ticket after nginx proxy limit caused multipart upload truncation on logs archive.',
                    leadNote: 'Reopened by requester — verify multipart chunk streaming.',
                    progressNote: '',
                    prUrl: '',
                    createdAt: 'Jun 8, 10:40 AM'
                },
                {
                    id: 'TCK-1043',
                    title: 'Audit Export CSV Encoding Issue',
                    requester: 'compliance@finpulse.com',
                    environment: 'Firefox / Linux',
                    category: 'Frontend',
                    priority: 'Low',
                    status: 'Unassigned',
                    assignee: '',
                    slaMinutesLeft: 420,
                    slaLabel: '7h 00m left',
                    overdue: false,
                    reopened: false,
                    description: 'UTF-8 BOM missing when exporting accented reporter names in CSV downloaded on Excel Windows.',
                    leadNote: '',
                    progressNote: '',
                    prUrl: '',
                    createdAt: 'Jun 8, 9:55 AM'
                },
                {
                    id: 'TCK-1042',
                    title: 'Login Error on Checkout',
                    requester: 'user@email.com',
                    environment: 'Chrome / macOS',
                    category: 'Auth',
                    priority: 'Critical',
                    status: 'In Progress',
                    assignee: 'Alex Rivera',
                    slaMinutesLeft: 24,
                    slaLabel: '24m left',
                    overdue: false,
                    reopened: false,
                    description: 'Users unable to complete checkout. Error code 500 thrown during payment submit step. Token verification failed on checkout route.',
                    leadNote: 'Alex, check auth token expiration on payment gateway webhook. The jwt validation seems to fail under peak load.',
                    progressNote: 'Reproduced race condition during concurrent token refresh; adding mutex lock and connection pooling.',
                    prUrl: 'github.com/leadtech/checkout-api/pull/482',
                    createdAt: 'Jun 8, 9:10 AM'
                },
                {
                    id: 'TCK-1041',
                    title: 'DB Timeout on API /checkout-v2',
                    requester: 'dev@example.com',
                    environment: 'Node v18',
                    category: 'Backend',
                    priority: 'High',
                    status: 'In Progress',
                    assignee: 'Alex Rivera',
                    slaMinutesLeft: 75,
                    slaLabel: '1h 15m left',
                    overdue: false,
                    reopened: false,
                    description: 'High p99 latency on order_items lookup when batch checkout jobs run concurrently.',
                    leadNote: 'Coordinate with Sarah if partial index migration is required.',
                    progressNote: 'Profiling slow query plan on order_items composite key.',
                    prUrl: 'github.com/leadtech/checkout-api/pull/485',
                    createdAt: 'Jun 8, 8:42 AM'
                },
                {
                    id: 'TCK-1039',
                    title: 'CSS Broken on Mobile Checkout',
                    requester: 'buyer@gmail.com',
                    environment: 'Safari / iOS',
                    category: 'Frontend',
                    priority: 'Medium',
                    status: 'Awaiting Review',
                    assignee: 'Alex Rivera',
                    slaMinutesLeft: 220,
                    slaLabel: '3h 40m left',
                    overdue: false,
                    reopened: false,
                    description: 'Sticky CTA button overlaps billing zip input at 375px viewport width on iOS Safari.',
                    leadNote: 'Awaiting Lead review before closing out.',
                    progressNote: 'Patched viewport height dvh fallback and sticky padding; ready for review.',
                    prUrl: 'github.com/leadtech/storefront-ui/pull/199',
                    createdAt: 'Jun 8, 7:50 AM'
                },
                {
                    id: 'TCK-1035',
                    title: 'Stripe Webhook Verification Failing',
                    requester: 'billing-bot@app.com',
                    environment: 'Stripe CLI / Prod',
                    category: 'Billing',
                    priority: 'High',
                    status: 'Blocked',
                    assignee: 'Maya Lin',
                    slaMinutesLeft: -25,
                    slaLabel: '25m overdue',
                    overdue: true,
                    reopened: false,
                    description: 'Signature header mismatch when raw request body middleware runs after JSON parser.',
                    leadNote: 'Blocked • Waiting Lead Review on raw-body proxy rule.',
                    progressNote: 'Waiting on gateway secret rotation approval.',
                    prUrl: 'github.com/leadtech/billing-service/pull/112',
                    createdAt: 'Jun 7, 4:15 PM'
                },
                {
                    id: 'TCK-1033',
                    title: 'Analytics dashboard not loading charts',
                    requester: 'manager@corp.com',
                    environment: 'Chrome / Win 11',
                    category: 'Frontend',
                    priority: 'Low',
                    status: 'In Progress',
                    assignee: 'Jordan K.',
                    slaMinutesLeft: 130,
                    slaLabel: '2h 10m left',
                    overdue: false,
                    reopened: false,
                    description: 'SVG chart container collapses to zero height when switching tabs before resize observer triggers.',
                    leadNote: '',
                    progressNote: 'Investigating ResizeObserver callback.',
                    prUrl: '',
                    createdAt: 'Jun 7, 2:00 PM'
                },
                {
                    id: 'TCK-1031',
                    title: 'Memory spike on background workers',
                    requester: 'ops@firm.com',
                    environment: 'Docker / Worker-04',
                    category: 'Infrastructure',
                    priority: 'High',
                    status: 'In Progress',
                    assignee: 'Sarah Chen',
                    slaMinutesLeft: -155,
                    slaLabel: '2h 35m ago',
                    overdue: true,
                    reopened: true,
                    description: 'Worker RSS grows past 1.8GB after processing large CSV imports without stream cleanup.',
                    leadNote: 'Reopened after hotfix; monitor heap snapshot.',
                    progressNote: 'Replacing buffered parser with Node stream pipeline.',
                    prUrl: 'github.com/leadtech/worker-core/pull/77',
                    createdAt: 'Jun 7, 11:20 AM'
                },
                {
                    id: 'TCK-1029',
                    title: 'OAuth session timeout error',
                    requester: 'auth-user@biz.com',
                    environment: 'Edge / macOS',
                    category: 'Auth',
                    priority: 'Medium',
                    status: 'Pending User',
                    assignee: 'Alex Rivera',
                    slaMinutesLeft: 190,
                    slaLabel: 'Paused',
                    overdue: false,
                    reopened: false,
                    description: 'Refresh token invalidation occurs prematurely for users switching workspaces.',
                    leadNote: 'Awaiting HAR capture from reporter.',
                    progressNote: 'Sent diagnostic steps to user.',
                    prUrl: '',
                    createdAt: 'Jun 7, 9:00 AM'
                },
                {
                    id: 'TCK-1028',
                    title: 'Redis cluster failover alert noise',
                    requester: 'sre@leadtech.com',
                    environment: 'Kubernetes / Redis 7',
                    category: 'Infrastructure',
                    priority: 'Critical',
                    status: 'In Progress',
                    assignee: 'Marcus Vance',
                    slaMinutesLeft: -40,
                    slaLabel: '40m overdue',
                    overdue: true,
                    reopened: false,
                    description: 'Alertmanager triggers duplicate P1 alerts during read-replica promotion.',
                    leadNote: 'At capacity escalation — watch Marcus load.',
                    progressNote: 'Tuning sentinel quorum threshold.',
                    prUrl: '',
                    createdAt: 'Jun 7, 8:10 AM'
                },
                {
                    id: 'TCK-1021',
                    title: 'Database Deadlocks on Batch Order Creation',
                    requester: 'dev@example.com',
                    environment: 'PostgreSQL 15',
                    category: 'Database',
                    priority: 'High',
                    status: 'Resolved',
                    assignee: 'Alex Rivera',
                    slaMinutesLeft: 0,
                    slaLabel: 'Met (2.5h)',
                    overdue: false,
                    reopened: false,
                    resolvedDate: 'May 28, 2024',
                    timeframe: 'Last Month',
                    resolvedIn: '2h 30m (SLA target: 4h)',
                    slaMet: true,
                    deployedTo: 'Production (v2.39.0)',
                    verifiedBy: 'Jay Cee (Lead Tech)',
                    prUrl: 'github.com/leadtech/checkout-api/pull/411',
                    fixSummary: 'Diagnosed lock contention on order_items index during concurrent checkout batches. Refactored nested transaction locking, added composite partial indexes, and implemented exponential backoff.',
                    impactSummary: 'Reduced DB CPU usage by 35% during peak hours; completely eliminated batch deadlock errors.',
                    techTags: ['PostgreSQL', 'Query Optimization', 'Database'],
                    showcased: true
                },
                {
                    id: 'TCK-0988',
                    title: 'OAuth2 Token Expiry & Silent Refresh',
                    requester: 'auth-user@biz.com',
                    environment: 'Node v18 / Redis',
                    category: 'Auth',
                    priority: 'Medium',
                    status: 'Resolved',
                    assignee: 'Alex Rivera',
                    slaMinutesLeft: 0,
                    slaLabel: 'Met (3.1h)',
                    overdue: false,
                    reopened: false,
                    resolvedDate: 'May 14, 2024',
                    timeframe: 'Last Month',
                    resolvedIn: '3h 06m (SLA target: 24h)',
                    slaMet: true,
                    deployedTo: 'Production (v2.37.2)',
                    verifiedBy: 'Jay Cee (Lead Tech)',
                    prUrl: 'github.com/leadtech/auth-gateway/pull/308',
                    fixSummary: 'Implemented secure token rotation using Redis-backed secure token store. Fixed refresh loop bug during concurrent session expirations.',
                    impactSummary: 'Resolved login persistence complaints across 12,000+ active user sessions.',
                    techTags: ['OAuth2', 'Redis', 'Backend', 'Security'],
                    showcased: true
                },
                {
                    id: 'TCK-0962',
                    title: 'Stripe Webhook Verification Fix',
                    requester: 'billing-bot@app.com',
                    environment: 'Express / Stripe v14',
                    category: 'Billing',
                    priority: 'High',
                    status: 'Resolved',
                    assignee: 'Alex Rivera',
                    slaMinutesLeft: 0,
                    slaLabel: 'Met (1.2h)',
                    overdue: false,
                    reopened: false,
                    resolvedDate: 'May 10, 2024',
                    timeframe: 'Last Month',
                    resolvedIn: '1h 12m (SLA target: 4h)',
                    slaMet: true,
                    deployedTo: 'Production (v2.36.4)',
                    verifiedBy: 'Jay Cee (Lead Tech)',
                    prUrl: 'github.com/leadtech/billing-service/pull/94',
                    fixSummary: 'Preserved raw payload buffer before JSON parsing on Stripe webhook routes and added strict signature replay tolerance checks.',
                    impactSummary: 'Restored 100% automated invoice settlement webhooks with zero failed renewals.',
                    techTags: ['Stripe API', 'Node.js', 'Billing'],
                    showcased: false
                },
                {
                    id: 'TCK-0955',
                    title: 'User Profile Photo Upload Error',
                    requester: 'client@firm.com',
                    environment: 'Chrome / macOS',
                    category: 'Frontend',
                    priority: 'Medium',
                    status: 'Resolved',
                    assignee: 'Alex Rivera',
                    slaMinutesLeft: 0,
                    slaLabel: 'Met (1.9h)',
                    overdue: false,
                    reopened: false,
                    resolvedDate: 'May 06, 2024',
                    timeframe: 'Last Month',
                    resolvedIn: '1h 54m (SLA target: 24h)',
                    slaMet: true,
                    deployedTo: 'Production (v2.35.1)',
                    verifiedBy: 'Jay Cee (Lead Tech)',
                    prUrl: 'github.com/leadtech/profile-ui/pull/210',
                    fixSummary: 'Fixed client-side MIME validation and added EXIF orientation stripping prior to pre-signed S3 upload.',
                    impactSummary: 'Cut profile upload errors from 6.8% to 0.1%.',
                    techTags: ['TypeScript', 'Frontend'],
                    showcased: false
                },
                {
                    id: 'TCK-0934',
                    title: 'Slow query on order history fetch',
                    requester: 'ops@firm.com',
                    environment: 'PostgreSQL 15',
                    category: 'Database',
                    priority: 'Low',
                    status: 'Resolved',
                    assignee: 'Alex Rivera',
                    slaMinutesLeft: 0,
                    slaLabel: 'Met (3.8h)',
                    overdue: false,
                    reopened: false,
                    resolvedDate: 'Apr 29, 2024',
                    timeframe: 'Last Month',
                    resolvedIn: '3h 48m (SLA target: 48h)',
                    slaMet: true,
                    deployedTo: 'Production (v2.34.0)',
                    verifiedBy: 'Jay Cee (Lead Tech)',
                    prUrl: 'github.com/leadtech/orders-api/pull/188',
                    fixSummary: 'Replaced offset pagination with keyset cursor pagination and added covering index on (customer_id, created_at DESC).',
                    impactSummary: 'Reduced p95 query execution time from 1,420ms to 38ms.',
                    techTags: ['PostgreSQL', 'Node.js'],
                    showcased: false
                },
                {
                    id: 'TCK-0912',
                    title: 'Broken PDF invoice generation',
                    requester: 'billing@biz.com',
                    environment: 'Node v18 / Puppeteer',
                    category: 'Billing',
                    priority: 'Low',
                    status: 'Resolved',
                    assignee: 'Alex Rivera',
                    slaMinutesLeft: 0,
                    slaLabel: 'Met (1.5h)',
                    overdue: false,
                    reopened: false,
                    resolvedDate: 'Apr 24, 2024',
                    timeframe: 'Last Month',
                    resolvedIn: '1h 30m (SLA target: 48h)',
                    slaMet: true,
                    deployedTo: 'Production (v2.33.8)',
                    verifiedBy: 'Jay Cee (Lead Tech)',
                    prUrl: 'github.com/leadtech/invoice-worker/pull/64',
                    fixSummary: 'Bundled deterministic system font fallback and recycled headless Chromium pages safely after rendering.',
                    impactSummary: 'Eliminated timeout failures on multi-page enterprise invoices.',
                    techTags: ['Node.js', 'Docker'],
                    showcased: false
                }
            ],
            portfolio: [
                {
                    id: 'PORT-1042',
                    ticketId: 'TCK-1042',
                    title: 'Authentication Gateway Race Condition Fix',
                    categoryLabel: 'Verified Fix • Auth & Gateway',
                    category: 'Auth',
                    priority: 'Critical Priority',
                    impactLevel: 'High',
                    tags: ['Node.js', 'JWT', 'Stripe API', 'Redis', 'Critical Priority'],
                    summary: 'Investigated and resolved token verification race condition causing 500 errors on payment submission under peak traffic loads. Re-engineered JWT validation middleware and added connection pooling.',
                    impact: 'Eliminated checkout authentication drops for 2,400+ daily active users; 0 recurrence in production. Reduced gateway error rates from 4.2% to <0.01%.',
                    verifiedMeta: 'Verified by Jay Cee (Lead Tech) • Merged PR #482 • Resolved Jun 8, 2024',
                    prUrl: 'https://github.com/leadtech/checkout-api/pull/482',
                    publicShare: true,
                    addedAt: 'Jun 8, 2024'
                },
                {
                    id: 'PORT-1021',
                    ticketId: 'TCK-1021',
                    title: 'Database Deadlocks on Batch Order Creation',
                    categoryLabel: 'Performance Tuning • DB',
                    category: 'Database',
                    priority: 'High Priority',
                    impactLevel: 'High',
                    tags: ['PostgreSQL', 'Query Optimization', 'Database', 'High Priority'],
                    summary: 'Diagnosed lock contention on order_items index during concurrent checkout batches. Refactored nested transaction locking, added composite partial indexes, and implemented exponential backoff.',
                    impact: 'Reduced DB CPU usage by 35% during peak hours; completely eliminated batch deadlock errors.',
                    verifiedMeta: 'Verified by Jay Cee (Lead Tech) • Merged PR #411 • Resolved May 28, 2024',
                    prUrl: 'https://github.com/leadtech/checkout-api/pull/411',
                    publicShare: true,
                    addedAt: 'May 28, 2024'
                },
                {
                    id: 'PORT-0988',
                    ticketId: 'TCK-0988',
                    title: 'OAuth2 Token Expiry & Silent Refresh',
                    categoryLabel: 'Security & Auth',
                    category: 'Auth',
                    priority: 'Medium Priority',
                    impactLevel: 'High',
                    tags: ['OAuth2', 'Redis', 'Backend', 'Security'],
                    summary: 'Implemented secure token rotation using Redis-backed secure token store. Fixed refresh loop bug during session expirations.',
                    impact: 'Resolved login persistence complaints across 12,000+ active user sessions.',
                    verifiedMeta: 'Verified by Jay Cee (Lead Tech) • Merged PR #308 • Resolved May 14, 2024',
                    prUrl: 'https://github.com/leadtech/auth-gateway/pull/308',
                    publicShare: true,
                    addedAt: 'May 14, 2024'
                }
            ],
            portfolioPublicEnabled: true,
            slaSettings: {
                criticalHours: 2,
                highHours: 4,
                mediumHours: 24,
                lowHours: 48,
                targetCompliance: 95
            },
            auditLogs: [
                {
                    id: 'AUD-101',
                    timestamp: 'Jun 8, 11:24 AM',
                    actor: 'Lead Tech',
                    actorAvatar: 'LT',
                    actorClass: 'avatar--lead',
                    action: 'Ticket Assigned',
                    actionBadge: 'badge--primary',
                    target: 'TCK-1042',
                    targetIsTicket: true,
                    details: 'Assigned TCK-1042 (Checkout Error) to Alex Rivera (Backend)',
                    source: '192.168.1.42 (Lead Console)',
                    range: '7d'
                },
                {
                    id: 'AUD-102',
                    timestamp: 'Jun 8, 10:15 AM',
                    actor: 'Dev',
                    actorAvatar: 'DV',
                    actorClass: 'avatar--blue',
                    action: 'Dev Account Created',
                    actionBadge: 'badge--success-solid',
                    target: 'elena.r@leadtech.com',
                    targetIsTicket: false,
                    details: 'Created developer account for Elena Rostova (Frontend) - invite sent',
                    source: '192.168.1.42 (Lead Console)',
                    range: '7d'
                },
                {
                    id: 'AUD-103',
                    timestamp: 'Jun 8, 9:35 AM',
                    actor: 'System',
                    actorAvatar: 'SYS',
                    actorClass: 'system',
                    action: 'Priority Escalated',
                    actionBadge: 'badge--danger-solid',
                    target: 'TCK-1041',
                    targetIsTicket: true,
                    details: 'Escalated priority Low -> Critical on DB timeout report',
                    source: '192.168.1.42 (Lead Console)',
                    range: '7d'
                },
                {
                    id: 'AUD-104',
                    timestamp: 'Jun 7, 7:36 AM',
                    actor: 'Lead Tech',
                    actorAvatar: 'LT',
                    actorClass: 'avatar--lead',
                    action: 'Status Resolved',
                    actionBadge: 'badge--success-solid',
                    target: 'TCK-1039',
                    targetIsTicket: true,
                    details: 'Marked TCK-1039 ready for review: Fixed mobile CSS layout issue',
                    source: '10.0.4.112 (Dev App)',
                    range: '7d'
                },
                {
                    id: 'AUD-105',
                    timestamp: 'Jun 7, 9:22 AM',
                    actor: 'Lead Tech',
                    actorAvatar: 'LT',
                    actorClass: 'avatar--lead',
                    action: 'Auto-Categorized',
                    actionBadge: 'badge--tertiary',
                    target: 'TCK-1032',
                    targetIsTicket: true,
                    details: 'Auto-assigned category: Auth & Access (94% confidence)',
                    source: 'sys-worker-02 (Rule Engine)',
                    range: '7d'
                },
                {
                    id: 'AUD-106',
                    timestamp: 'Jun 7, 8:46 AM',
                    actor: 'Dev',
                    actorAvatar: 'DV',
                    actorClass: 'avatar--blue',
                    action: 'Account Deactivated',
                    actionBadge: 'badge--warning-solid',
                    target: 'david.k@leadtech.com',
                    targetIsTicket: false,
                    details: 'Updated availability (David Kim - Out of Office)',
                    source: '192.168.1.42 (Lead Console)',
                    range: '30d'
                },
                {
                    id: 'AUD-107',
                    timestamp: 'Jun 6, 3:06 AM',
                    actor: 'System',
                    actorAvatar: 'SYS',
                    actorClass: 'system',
                    action: 'SLA Breached Alert',
                    actionBadge: 'badge--danger-solid',
                    target: 'TCK-1025',
                    targetIsTicket: true,
                    details: 'SLA breach: Ticket unresolved after 24h limit',
                    source: 'sla-cron-job (System)',
                    range: '30d'
                }
            ]
        };
    }

    function safeGet(storage, key) {
        try {
            return storage.getItem(key);
        } catch (_err) {
            return null;
        }
    }

    function safeSet(storage, key, value) {
        try {
            storage.setItem(key, value);
        } catch (_err) {
            // Storage may be disabled in restricted browsing contexts
        }
    }

    function safeRemove(storage, key) {
        try {
            storage.removeItem(key);
        } catch (_err) {
            // Ignore storage errors gracefully
        }
    }

    function loadState() {
        const raw = safeGet(global.localStorage, STORAGE_KEYS.STATE);
        if (!raw) {
            const initial = createSeedState();
            saveState(initial);
            return initial;
        }
        try {
            const parsed = JSON.parse(raw);
            if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.tickets) || !Array.isArray(parsed.developers)) {
                const fresh = createSeedState();
                saveState(fresh);
                return fresh;
            }
            return parsed;
        } catch (_err) {
            const fallback = createSeedState();
            saveState(fallback);
            return fallback;
        }
    }

    function saveState(state) {
        safeSet(global.localStorage, STORAGE_KEYS.STATE, JSON.stringify(state));
        return state;
    }

    function resetState() {
        const fresh = createSeedState();
        saveState(fresh);
        return fresh;
    }

    function getSession() {
        const raw = safeGet(global.sessionStorage, STORAGE_KEYS.SESSION);
        if (!raw) {
            return null;
        }
        try {
            return JSON.parse(raw);
        } catch (_err) {
            return null;
        }
    }

    function setSession(sessionObj) {
        safeSet(global.sessionStorage, STORAGE_KEYS.SESSION, JSON.stringify(sessionObj));
    }

    function clearSession() {
        safeRemove(global.sessionStorage, STORAGE_KEYS.SESSION);
    }

    function getRememberedUsername() {
        return safeGet(global.localStorage, STORAGE_KEYS.REMEMBERED_USER) || '';
    }

    function setRememberedUsername(username) {
        if (username) {
            safeSet(global.localStorage, STORAGE_KEYS.REMEMBERED_USER, username);
        } else {
            safeRemove(global.localStorage, STORAGE_KEYS.REMEMBERED_USER);
        }
    }

    function computeInitials(name) {
        const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
        if (!parts.length) {
            return 'US';
        }
        if (parts.length === 1) {
            return parts[0].slice(0, 2).toUpperCase();
        }
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }

    function formatNowTimestamp() {
        const now = new Date();
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        let hours = now.getHours();
        const mins = String(now.getMinutes()).padStart(2, '0');
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12 || 12;
        return months[now.getMonth()] + ' ' + now.getDate() + ', ' + hours + ':' + mins + ' ' + ampm;
    }

    function appendAuditLog(state, entry) {
        const nextId = 'AUD-' + (100 + state.auditLogs.length + 1);
        state.auditLogs.unshift({
            id: nextId,
            timestamp: formatNowTimestamp(),
            actor: entry.actor || 'Lead Tech',
            actorAvatar: entry.actorAvatar || 'LT',
            actorClass: entry.actorClass || 'avatar--lead',
            action: entry.action || 'Ticket Updated',
            actionBadge: entry.actionBadge || 'badge--primary',
            target: entry.target || 'System',
            targetIsTicket: Boolean(entry.targetIsTicket),
            details: entry.details || '',
            source: entry.source || '192.168.1.42 (Lead Console)',
            range: '7d'
        });
    }

    function authenticateAccount(identifier, password) {
        const state = loadState();
        const normalized = String(identifier || '').trim().toLowerCase();
        if (!normalized || !password) {
            return null;
        }
        return (
            state.accounts.find(function (acct) {
                return (
                    (acct.username.toLowerCase() === normalized ||
                        acct.email.toLowerCase() === normalized) &&
                    acct.password === password
                );
            }) || null
        );
    }

    function registerAccount(payload) {
        const state = loadState();
        const fullName = String(payload.fullName || '').trim();
        const username = String(payload.username || '').trim();
        const email = String(payload.email || '').trim().toLowerCase();
        const password = String(payload.password || '');
        const role = payload.role === 'leadtech' ? 'leadtech' : 'dev';
        const specialty = String(payload.specialty || 'Backend').trim();

        const duplicate = state.accounts.find(function (acct) {
            return (
                acct.username.toLowerCase() === username.toLowerCase() ||
                acct.email.toLowerCase() === email
            );
        });

        if (duplicate) {
            return {
                ok: false,
                error:
                    duplicate.username.toLowerCase() === username.toLowerCase()
                        ? 'That username is already registered. Choose a different username.'
                        : 'An account with that work email already exists.'
            };
        }

        const initials = computeInitials(fullName);
        const isLead = role === 'leadtech';
        const newAccount = {
            id: 'acct-' + Date.now(),
            username: username,
            email: email,
            password: password,
            displayName: fullName,
            role: role,
            roleLabel: isLead ? 'Lead Tech' : specialty + ' Dev',
            specialty: isLead ? 'Engineering Lead' : specialty,
            avatarClass: isLead ? 'avatar--lead' : 'avatar--teal',
            initials: initials,
            redirectUrl: isLead ? 'leadteach/dashboard.html' : 'dev/dev-dashboard.html'
        };

        state.accounts.push(newAccount);

        if (!isLead) {
            const devExists = state.developers.some(function (dev) {
                return dev.email.toLowerCase() === email;
            });
            if (!devExists) {
                state.developers.push({
                    id: 'dev-' + Date.now(),
                    name: fullName,
                    email: email,
                    initials: initials,
                    avatarClass: 'avatar--teal',
                    roleTitle: specialty + ' Developer',
                    specialty: specialty,
                    maxCapacity: 5,
                    slaRate: 100.0,
                    avgResponse: '15m',
                    avgResolve: '2.0h',
                    lifetimeResolved: 0,
                    assignedLifetime: 0,
                    status: 'Active',
                    statusNote: 'New member',
                    dutyStatus: 'Available',
                    workingHours: 'Mon - Fri, 9:00 AM - 5:30 PM (EST)',
                    timezone: 'America/New_York (GMT-5)',
                    primaryFocus: specialty + ' Engineering',
                    secondarySkills: ['Ticket Triage', 'System Reliability'],
                    stackTags: [specialty, 'Git', 'REST APIs'],
                    routingPrefs: {
                        autoAssignAuth: true,
                        slackCritical: true,
                        dailyDigest: false,
                        autoSuggestPortfolio: true
                    },
                    oooSchedules: [],
                    weeklyCoverage: [
                        { day: 'Mon', hours: '9:00 AM - 5:30 PM', active: true },
                        { day: 'Tue', hours: '9:00 AM - 5:30 PM', active: true },
                        { day: 'Wed', hours: '9:00 AM - 5:30 PM', active: true },
                        { day: 'Thu', hours: '9:00 AM - 5:30 PM', active: true },
                        { day: 'Fri', hours: '9:00 AM - 5:30 PM', active: true },
                        { day: 'Sat', hours: 'Offline', active: false },
                        { day: 'Sun', hours: 'Offline', active: false }
                    ]
                });
            }
        }

        appendAuditLog(state, {
            actor: isLead ? 'Lead Tech' : 'Dev',
            actorAvatar: isLead ? 'LT' : 'DV',
            actorClass: isLead ? 'avatar--lead' : 'avatar--blue',
            action: isLead ? 'Lead Account Created' : 'Dev Account Created',
            actionBadge: 'badge--success-solid',
            target: email,
            targetIsTicket: false,
            details:
                'Registered ' +
                (isLead ? 'Lead Tech' : specialty + ' Developer') +
                ' account for ' +
                fullName +
                ' (@' +
                username +
                ')',
            source: 'Auth Portal (Sign Up)'
        });

        saveState(state);
        return { ok: true, account: newAccount };
    }

    function getActiveTicketCountForDev(state, devName) {
        return state.tickets.filter(function (ticket) {
            return ticket.assignee === devName && ticket.status !== 'Resolved';
        }).length;
    }

    function getCriticalTicketCountForDev(state, devName) {
        return state.tickets.filter(function (ticket) {
            return ticket.assignee === devName && ticket.status !== 'Resolved' && ticket.priority === 'Critical';
        }).length;
    }

    function downloadTextFile(filename, content, mimeType) {
        const blob = new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.setTimeout(function () {
            URL.revokeObjectURL(url);
        }, 500);
    }

    global.LeadEngineStore = {
        STORAGE_KEYS: STORAGE_KEYS,
        loadState: loadState,
        saveState: saveState,
        resetState: resetState,
        getSession: getSession,
        setSession: setSession,
        clearSession: clearSession,
        getRememberedUsername: getRememberedUsername,
        setRememberedUsername: setRememberedUsername,
        computeInitials: computeInitials,
        formatNowTimestamp: formatNowTimestamp,
        appendAuditLog: appendAuditLog,
        authenticateAccount: authenticateAccount,
        registerAccount: registerAccount,
        getActiveTicketCountForDev: getActiveTicketCountForDev,
        getCriticalTicketCountForDev: getCriticalTicketCountForDev,
        downloadTextFile: downloadTextFile
    };
})(window);
