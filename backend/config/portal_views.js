"use strict";

/**
 * Server-rendered view data.
 *
 * Nav labels, icons, and chrome copy live here so the EJS templates stay
 * declarative. The browser controllers (frontend/leadteach/dashboard.js and
 * frontend/dev/dev-dashboard.js) still own module content, filtering, and all
 * other interactive behaviour.
 */

const NAV_ICONS = {
  dashboard:
    "M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z",
  tickets:
    "M16.5 6v.75m0 3v.75m0 3v.75m0 3V18m-9-5.25h5.25M7.5 15h3M3.375 5.25c-.621 0-1.125.504-1.125 1.125v3.026a2.999 2.999 0 0 1 0 5.198v3.026c0 .621.504 1.125 1.125 1.125h17.25c.621 0 1.125-.504 1.125-1.125v-3.026a2.999 2.999 0 0 1 0-5.198V6.375c0-.621-.504-1.125-1.125-1.125H3.375Z",
  triage:
    "M11.35 3.836c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75 2.25 2.25 0 0 0-.1-.664m-5.8 0A2.251 2.251 0 0 1 13.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m8.9-4.414c.376.023.75.05 1.124.08 1.131.094 1.976 1.057 1.976 2.192V16.5A2.25 2.25 0 0 1 18 18.75h-2.25m-7.5-10.5H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V18.75m-7.5-10.5h6.375c.621 0 1.125.504 1.125 1.125v9.375m-8.25-3 1.5 1.5 3-3.75",
  team:
    "M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z",
  chart:
    "M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z",
  document:
    "M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z",
  queue:
    "M3.75 12h16.5m-16.5 3.75h16.5M3.75 19.5h16.5M5.625 4.5h12.75a1.875 1.875 0 0 1 0 3.75H5.625a1.875 1.875 0 0 1 0-3.75Z",
  check:
    "M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  portfolio:
    "M20.25 14.15v4.25c0 1.094-.787 2.036-1.872 2.18-2.087.277-4.216.42-6.378.42s-4.291-.143-6.378-.42c-1.085-.144-1.872-1.086-1.872-2.18v-4.25m16.5 0a2.18 2.18 0 0 0 .75-1.661V8.706c0-1.081-.768-2.015-1.837-2.175a48.114 48.114 0 0 0-3.413-.387m4.5 8.006c-.194.165-.42.295-.673.38A23.978 23.978 0 0 1 12 15.75c-2.648 0-5.195-.429-7.577-1.22a2.016 2.016 0 0 1-.673-.38m0 0A2.18 2.18 0 0 1 3 12.489V8.706c0-1.081.768-2.015 1.837-2.175a48.111 48.111 0 0 1 3.413-.387m7.5 0V5.25A2.25 2.25 0 0 0 13.5 3h-3a2.25 2.25 0 0 0-2.25 2.25v.894m7.5 0a48.667 48.667 0 0 0-7.5 0",
  profile:
    "M17.982 18.725A7.488 7.488 0 0 0 12 15.75a7.488 7.488 0 0 0-5.982 2.975m11.963 0a9 9 0 1 0-11.963 0m11.963 0A8.966 8.966 0 0 1 12 21a8.966 8.966 0 0 1-5.982-2.275M15 9.75a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
};

// Demo credentials mirror the seed accounts in frontend/js/store.js. They are
// render-only copy for the quick sign-in buttons; the browser store remains the
// single source of truth for client-side authentication.
const demoAccounts = [
  {
    username: "leadtech",
    password: "lead123",
    label: "Lead Tech Portal",
    shortLabel: "Lead Tech",
  },
  {
    username: "dev",
    password: "dev123",
    label: "Developer Portal",
    shortLabel: "Dev",
  },
];

const authPage = {
  title: "Sign In | Lead Engine Ticketing System",
  description:
    "Sign in or create an account to access the Lead Engine Ticketing System.",
  stylesheet: "css/style.css",
  scripts: [{ src: "js/store.js" }, { src: "js/login.js" }],
  demoAccounts,
};

const leadPortal = {
  title: "Lead Engine | Ticketing System",
  description:
    "Lead Engine Ticketing System — Dashboard, Tickets, Triage Queue, Dev Team, SLA Analytics, and Audit Logs.",
  stylesheet: "../css/dashboard.css",
  scripts: [{ src: "../js/store.js" }, { src: "dashboard.js" }],
  sidebar: {
    label: "Primary navigation",
    brandSub: "LEADTECH",
    navLabel: "System modules",
    activeModule: "dashboard",
    items: [
      { module: "dashboard", label: "Dashboard", icon: NAV_ICONS.dashboard },
      { module: "tickets", label: "Tickets", icon: NAV_ICONS.tickets },
      {
        module: "triage-queue",
        label: "Triage Queue",
        icon: NAV_ICONS.triage,
        badge: { id: "nav-triage-count", count: 4 },
      },
      { module: "dev-team", label: "Dev Team", icon: NAV_ICONS.team },
      {
        module: "sla-analytics",
        label: "SLA & Analytics",
        icon: NAV_ICONS.chart,
      },
      { module: "audit-logs", label: "Audit Logs", icon: NAV_ICONS.document },
    ],
    user: {
      initials: "LE",
      name: "Lead Engineer",
      role: null,
      avatarClass: "avatar--lead",
    },
    menu: {
      switchId: "switch-to-dev-btn",
      switchTitle: "Open Developer Portal",
      switchSub: "Preview as Alex Rivera (Backend Dev)",
      resetSub: "Restore initial seed tickets & logs",
    },
  },
  topbar: {
    section: "Dashboard",
    page: "Overview",
    searchLabel: "Search workspace",
    searchPlaceholder: "Search ticket ID, email, or keyword...",
    alertsTitle: "Lead Alerts",
    filterButton: true,
    primaryButton: null,
    statusPill: null,
    searchButton: false,
    profile: {
      initials: "LT",
      avatarClass: "avatar--lead",
      roleBadge: "Lead Tech",
      name: null,
    },
  },
  modal: { prefix: "lead" },
};

const devPortal = {
  title: "Dev Portal | Lead Engine",
  description:
    "Lead Engine Developer Portal — Assigned Tickets, Active Queue, Resolved History, Verified Portfolio, and Availability.",
  stylesheet: "../css/dashboard.css",
  scripts: [{ src: "../js/store.js" }, { src: "dev-dashboard.js" }],
  sidebar: {
    label: "Developer portal navigation",
    brandSub: "DEV PORTAL",
    navLabel: "Developer modules",
    activeModule: "dashboard",
    items: [
      { module: "dashboard", label: "Dashboard", icon: NAV_ICONS.dashboard },
      {
        module: "my-queue",
        label: "My Queue",
        icon: NAV_ICONS.queue,
        badge: { id: "dev-nav-queue-badge", count: 3 },
      },
      {
        module: "all-assigned",
        label: "All Assigned",
        icon: NAV_ICONS.tickets,
      },
      {
        module: "resolved-history",
        label: "Resolved History",
        icon: NAV_ICONS.check,
      },
      {
        module: "portfolio",
        label: "Portfolio",
        icon: NAV_ICONS.portfolio,
        badge: { id: "dev-nav-portfolio-badge", count: 3 },
      },
      {
        module: "profile-availability",
        label: "Profile & Availability",
        icon: NAV_ICONS.profile,
      },
    ],
    user: {
      initials: "AR",
      name: "Alex Rivera",
      role: "Backend Dev",
      avatarClass: "avatar--blue",
    },
    menu: {
      switchId: "switch-to-lead-btn",
      switchTitle: "Open Lead Tech Portal",
      switchSub: "Preview as Lead Engineer",
      resetSub: "Restore seed tickets & portfolio",
    },
  },
  topbar: {
    section: "Dashboard",
    page: "Developer Overview",
    searchLabel: "Search developer workspace",
    searchPlaceholder: "Search ticket ID, description, or logs...",
    alertsTitle: "Developer Alerts",
    filterButton: false,
    primaryButton: { label: "+ Generate Portfolio" },
    statusPill: { label: "Status: Available" },
    searchButton: true,
    profile: {
      initials: "AR",
      avatarClass: "avatar--blue",
      roleBadge: null,
      name: "Alex Rivera",
    },
  },
  modal: { prefix: "dev" },
};

const loginRedirectPage = {
  title: "Redirecting to Sign In | Lead Engine",
  stylesheet: "css/style.css",
  fontLinks: false,
  refresh: { url: "index.html" },
};

const dashboardRedirectPage = {
  title: "Redirecting to Lead Engine | Ticketing System",
  stylesheet: "css/dashboard.css",
  fontLinks: false,
  refresh: { url: "leadteach/dashboard.html" },
};

module.exports = {
  authPage,
  leadPortal,
  devPortal,
  loginRedirectPage,
  dashboardRedirectPage,
};
