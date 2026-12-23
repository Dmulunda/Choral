// Tab navigation — swaps which panel is visible and highlights the active nav link.
import { supabase } from './supabaseClient.js';
import { initVersionCheck } from './versionCheck.js';
import { initLiveBanner } from './components/liveBanner.js';
import { initNotificationAlerts, stopNotificationAlerts, parseChatTarget } from './components/notificationAlerts.js';
import { renderSchedulingTab } from './scheduling.js';
import { renderSongbookTab } from './songbook.js';
import { renderVoiceExercises } from './components/voiceExercises.js';
import { renderUniformSchedule } from './components/uniformSchedule.js';
import { renderAuthScreen } from './components/authScreen.js';
import { renderPasswordRecovery } from './components/passwordRecovery.js';
import { renderMembersTab } from './members.js';
import { renderDashboardTab } from './dashboard.js';
import { renderDeptDashboardTab, HEADCOUNT_DEPARTMENT_KEYS } from './deptDashboard.js';
import { renderHeadcountTallyTab } from './headcountTallyPage.js';
import { renderDeptProjectionTab, teardownProjectionIfActive } from './deptProjection.js';
import { renderDepartmentSuppliesTab } from './components/departmentSupplies.js';
import { renderServiceFlyersTab } from './components/serviceFlyers.js';
import { renderEquipmentInventoryTab, renderInventoryPage, probeInventoryPage, equipmentExtendedAvailable } from './components/equipmentInventory.js';
import { renderDeptSchedulingTab } from './deptScheduling.js';
import { renderSuperAdminHomeTab, openGuestOnboardingHub, openDirectory } from './superAdminHome.js';
import { createUserManagerModal } from './components/userManager.js';
import { renderToolsTab } from './toolsPage.js';
import { renderTrainingTab } from './training.js';
import { renderServiceProgramTab } from './serviceProgram.js';
import { renderTaxTab } from './taxPage.js';
import { renderSurveysTab, focusSurvey } from './surveysPage.js';
import { renderMyTasksTab, refreshMyTasksBadge } from './myTasksPage.js';
import { createDepartmentSettingsModal } from './components/departmentSettingsModal.js';
import { renderEventsTab } from './eventsPage.js';
import { renderSmallGroupsTab } from './smallGroupsPage.js';
import { renderDiscipleshipTab } from './discipleshipPage.js';
import { renderLeadershipInsightsTab } from './leadershipInsightsPage.js';
import { renderSermonsTab } from './sermonsPage.js';
import { renderDocumentsTab } from './documentsPage.js';
import { renderPastoralVisitsTab, probePastoralVisits } from './pastoralVisitsPage.js';
import { renderCalendarTab } from './calendarPage.js';
import { renderChildCheckinTab } from './childCheckinPage.js';
import { renderFlyersTab } from './flyersPage.js';
import { renderStreamingTab } from './streamingPage.js';
import { renderBudgetPageTab } from './budgetPage.js';
import { renderOfferingsPageTab } from './offeringsPage.js';
import { loadSchoolAdminStatus } from './schoolAdmin.js';
import { renderDepartmentApprovals } from './components/departmentApprovals.js';
import { createViewAsPickerModal } from './components/viewAsPicker.js';
import { createReportAbsenceModal } from './components/reportAbsenceModal.js';
import { createJoinDepartmentModal } from './components/joinDepartmentModal.js';
import { createInboxModal } from './components/inboxModal.js';
import { createChatHub } from './components/chatHub.js';
import { createNotificationsModal } from './components/notificationsModal.js';
import { createRulesModal } from './components/rulesModal.js';
import { createAssistantModal } from './components/assistantModal.js';
import { createMonthlyReportModal } from './components/monthlyReportModal.js';
import { createAttendanceManagerModal } from './components/attendanceManager.js';
import { createAppSuggestionModal } from './components/appSuggestionModal.js';
import { createSupportRequestModal } from './components/supportRequestModal.js';
import { createGuestOnboardingModal } from './components/guestOnboardingHub.js';
import { createMemberCaseModal } from './components/memberCaseManager.js';
import { renderPastorMeetingsTab } from './pastorMeetingsPage.js';
import { renderSiteAdminTab } from './siteAdminPage.js';
import { renderPastoralDashboardTab } from './pastoralDashboardPage.js';
import { loadSiteAdminStatus, getIsSiteAdmin } from './siteAdmin.js';
import { createPrayerRequestModal, createPrayerRequestQueueModal } from './components/prayerRequests.js';
import { createPastorMeetingQueueModal } from './components/pastorMeetingRequests.js';
import { createReimbursementInboxModal } from './components/reimbursementModal.js';
import { createMemberRegistrationModal } from './components/memberRegistrationModal.js';
import { createUrgentPrayerCasesModal } from './components/urgentPrayerCases.js';
import { createChangePasswordModal } from './components/changePasswordModal.js';
import { createMyProfileModal } from './components/myProfileModal.js';
import { createMyLettersModal, createDisciplinaryLettersAdminModal } from './components/disciplinaryLetters.js';
import { createChurchAdminManagerModal } from './components/churchAdminManager.js';
import { createInviteLinkModal } from './components/inviteLinkModal.js';
import { createNotificationSettingsModal } from './components/notificationSettingsModal.js';
import { checkSpecialProgramPopup } from './components/specialProgramPopup.js';
import { getLang, setLang, onLangChange, applyStaticTranslations, departmentLabel, departmentIcon, t, loadLabelOverrides } from './i18n.js';
import {
  loadMyDepartments, getMyDepartments, getActiveDepartment, setActiveDepartmentKey,
  getGlobalRole, isViewingAs, getViewAsTarget, startViewAs, stopViewAs, getEffectiveSupabase,
  hasGlobalReach, isActingAsStandardUser, setActingAsStandardUser, isHomeActive, HOME_KEY,
  isPreviewingAsMember, startPreviewAsMember, stopPreviewAsMember, hasAnyDeptLeadership,
  hasFinanceOversight, canRecordOfferings,
} from './departments.js';
import { registerServiceWorker, setAppBadgeCount, clearOfflineData, noteSignedInUser, initOfflineBanner } from './pwa.js';
import { getTheme, setTheme, loadAppTheme } from './theme.js';
import { loadChurchBranding } from './churchBranding.js';
import { confirmLeaveIfProjecting } from './utils/projectionGuard.js';
import { hasUnsavedWork } from './utils/unsavedWorkGuard.js';
import { consumeInteractiveSignIn } from './utils/authIntent.js';
import { confirmDialog } from './components/confirmDialog.js';
import { createCommunicationHubModal } from './components/communicationHubModal.js';

registerServiceWorker();
initOfflineBanner(() => t('offline.banner'));

const tabs = document.querySelectorAll('[data-tab-target]');
const panels = document.querySelectorAll('[data-tab-panel]');
const departmentSwitcherWrapEl = document.querySelector('#department-switcher-wrap');
const departmentSwitcherListEl = document.querySelector('#department-switcher-list');

const deptDashboardNameEl = document.querySelector('[data-el="dept-dashboard-name"]');
const deptSchedulingNameEl = document.querySelector('[data-el="dept-scheduling-name"]');
const comingSoonPanelEl = document.querySelector('#department-coming-soon');
const comingSoonDeptNameEl = comingSoonPanelEl.querySelector('[data-el="dept-name"]');
const comingSoonApprovalsEl = document.querySelector('#department-coming-soon-approvals');
const comingSoonApprovalsListEl = comingSoonApprovalsEl.querySelector('[data-el="approvals-list"]');
const noAccessPanelEl = document.querySelector('#no-department-access');
const inboxBtn = document.querySelector('#inbox-btn');
const inboxBadgeEl = document.querySelector('#inbox-badge');
const refreshBtn = document.querySelector('#refresh-btn');
const helpBtn = document.querySelector('#help-btn');
const sidebarToolsSelect = document.querySelector('#sidebar-tools-select');
const viewAsBtn = document.querySelector('#view-as-btn');
const viewAsBannerEl = document.querySelector('#view-as-banner');
const viewAsBannerTextEl = viewAsBannerEl.querySelector('[data-el="text"]');
const viewAsExitBtn = document.querySelector('#view-as-exit-btn');
const previewAsMemberBtn = document.querySelector('#preview-as-member-btn');
const signOutBtnDesktop = document.querySelector('#sign-out-btn-desktop');
const accountMenuBtn = document.querySelector('#account-menu-btn');
const accountMenuDialog = document.querySelector('#account-menu-dialog');
const quickAccessDialog = document.querySelector('#quick-access-dialog');
const quickAccessListEl = document.querySelector('[data-el="quick-access-list"]');
const notificationsBtn = document.querySelector('#notifications-btn');
const notificationsBadgeEl = document.querySelector('#notifications-badge');
const headerNewMemberBtn = document.querySelector('#header-new-member-btn');
const loginSplashEl = document.querySelector('#login-splash');

// Tabs whose content is fetched from Supabase on first visit rather than
// baked into the initial page load.
const lazyTabs = {
  dashboard: renderDashboardTab,
  scheduling: renderSchedulingTab,
  songbook: renderSongbookTab,
  'voice-exercises': () => renderVoiceExercises(document.querySelector('#voice-exercises-content')),
  uniform: () => {
    const active = getActiveDepartment();
    if (!active) return;
    renderUniformSchedule(document.querySelector('#uniform-content'), {
      supabase: getEffectiveSupabase(),
      departmentId: active.id,
      canAdminister: active.role === 'admin' || active.role === 'super_admin',
    });
  },
  members: renderMembersTab,
  'dept-dashboard': renderDeptDashboardTab,
  'dept-scheduling': renderDeptSchedulingTab,
  'dept-projection': renderDeptProjectionTab,
  'dept-supplies': renderDepartmentSuppliesTab,
  'child-checkin': renderChildCheckinTab,
  'dept-equipment': renderEquipmentInventoryTab,
  'dept-service-flyers': renderServiceFlyersTab,
  inventory: renderInventoryPage,
  'headcount-tally': renderHeadcountTallyTab,
  'super-home': renderSuperAdminHomeTab,
  tools: renderToolsTab,
  training: renderTrainingTab,
  'service-program': renderServiceProgramTab,
  tax: renderTaxTab,
  surveys: renderSurveysTab,
  'my-tasks': renderMyTasksTab,
  events: renderEventsTab,
  'small-groups': renderSmallGroupsTab,
  discipleship: renderDiscipleshipTab,
  insights: renderLeadershipInsightsTab,
  sermons: renderSermonsTab,
  documents: renderDocumentsTab,
  visits: renderPastoralVisitsTab,
  calendar: renderCalendarTab,
  flyers: renderFlyersTab,
  streaming: renderStreamingTab,
  budget: renderBudgetPageTab,
  offerings: renderOfferingsPageTab,
  'pastor-meetings': renderPastorMeetingsTab,
  'site-admin': renderSiteAdminTab,
  'pastoral-dashboard': renderPastoralDashboardTab,
};
let loadedTabs = new Set();
let currentTabName = null;

// Per-tab scroll memory -- the app has no inner scrolling container
// (#app-shell is just min-h-screen; <main> grows with its content), so
// the page itself scrolls and every tab switch used to silently leave
// window.scrollY wherever it was, showing the newly-revealed panel cut
// off partway down instead of from its own top. In-memory map covers
// same-session tab switching instantly; sessionStorage mirror also
// restores it after a reload (pairs with TAB_STORAGE_KEY, which already
// restores which tab a reload lands on -- this restores where on that
// tab too), cleared when the browser tab actually closes since a stale
// scroll offset from days ago isn't worth carrying forever.
const SCROLL_MEMORY_PREFIX = 'choir-hub-scroll-';
const scrollMemory = new Map();

function saveScrollPosition(tabName) {
  if (!tabName) return;
  const y = window.scrollY;
  scrollMemory.set(tabName, y);
  try { sessionStorage.setItem(SCROLL_MEMORY_PREFIX + tabName, String(y)); } catch { /* storage disabled -- in-memory map still covers this session */ }
}

function readScrollPosition(tabName) {
  if (scrollMemory.has(tabName)) return scrollMemory.get(tabName);
  try {
    const raw = sessionStorage.getItem(SCROLL_MEMORY_PREFIX + tabName);
    return raw ? Number(raw) : 0;
  } catch { return 0; }
}

// A freshly-activated tab's content (especially a lazy tab's first
// load) often keeps growing for a few frames as it fetches/renders --
// restoring once immediately would then get silently clamped back to
// whatever the page's shorter height allowed at that instant. Keeps
// re-applying the target scroll position across animation frames until
// the page's height stops changing (or a generous frame cap is hit, so
// a tab that never settles can't loop forever).
function restoreScrollPosition(tabName) {
  const target = readScrollPosition(tabName);
  if (!target) { window.scrollTo(0, 0); return; }
  let attempts = 0;
  let lastHeight = -1;
  const tick = () => {
    window.scrollTo(0, target);
    const height = document.documentElement.scrollHeight;
    attempts += 1;
    if (height !== lastHeight && attempts < 30) {
      lastHeight = height;
      requestAnimationFrame(tick);
    }
  };
  requestAnimationFrame(tick);
}
// Whatever tab was active right before jumping into Site Admin --
// powers that page's own Back button (no top-level tab in this app has
// one otherwise; everything else relies on the global sidebar Home icon).
let siteAdminReturnTab = 'dashboard';
let pastoralDashboardReturnTab = 'dashboard';

// activateTab() only toggles a panel's visibility -- it never unmounts
// or re-renders an already-loaded tab's DOM, so a tab whose data was
// changed from somewhere ELSE (e.g. a Headcount Tally submission
// changing what the Dashboard's headcount history table already
// rendered) stays stale until this is called for it, forcing the next
// visit to actually re-fetch instead of just un-hiding the old DOM.
export function invalidateTabCache(name) {
  loadedTabs.delete(name);
}

// Mirrors departments.js's ACTIVE_DEPT_STORAGE_KEY pattern -- lets a page
// refresh land back on the tab the user was actually viewing instead of
// always resetting to the department's default tab (see showApp() and
// applyActiveDepartment()'s no-active-department branch).
const TAB_STORAGE_KEY = 'choir-hub-last-tab';

// Each department remembers its OWN last-viewed tab separately (e.g.
// Media & Tech -> Projection, Ushers -> Dashboard) -- switching to a
// different department and back restores exactly where you left off
// in it, rather than always landing on that department's default
// Dashboard the way the TAB_KIND_MAP "same kind of page" logic alone
// would. Consulted with priority over that logic in
// applyActiveDepartment() below. Persisted so this survives a reload
// too, same as TAB_STORAGE_KEY.
const DEPARTMENT_LAST_TAB_KEY = 'choir-hub-dept-last-tab';
let departmentLastTab = {};
try { departmentLastTab = JSON.parse(localStorage.getItem(DEPARTMENT_LAST_TAB_KEY)) || {}; } catch { departmentLastTab = {}; }

// Tabs that belong to whichever department is currently active (as
// opposed to global/standalone pages like Site Admin, or Home/Tools) --
// only these get recorded per-department above.
const DEPARTMENT_RELATIVE_TABS = new Set([
  'dashboard', 'scheduling', 'songbook', 'voice-exercises', 'uniform', 'members',
  'dept-dashboard', 'dept-scheduling', 'dept-projection', 'headcount-tally',
  'dept-supplies', 'dept-equipment', 'dept-service-flyers', 'child-checkin',
]);

// Exported so other tab modules can navigate the user elsewhere --
// e.g. eventsPage.js's own "Create Flyer" button switching straight
// to the Flyers tab with that event's details pre-filled.
// Bottom bar (phones): the gold mark sits on the item for the page being
// shown -- Home for the home pages, Schedule for schedules and the
// calendar, Menu for everything reached through the menu.
const BOTTOM_HOME_TABS = new Set(['super-home', 'dashboard', 'dept-dashboard']);
const BOTTOM_SCHEDULE_TABS = new Set(['scheduling', 'dept-scheduling', 'calendar', 'service-program']);
function updateBottomNav(name) {
  document.querySelectorAll('#bottom-nav .bn-item').forEach((el) => {
    let on = false;
    if (el.dataset.tabTarget === 'super-home') on = BOTTOM_HOME_TABS.has(name);
    else if (el.dataset.mobileNav === 'schedule') on = BOTTOM_SCHEDULE_TABS.has(name);
    else if (el.dataset.mobileNav === 'menu') on = !BOTTOM_HOME_TABS.has(name) && !BOTTOM_SCHEDULE_TABS.has(name);
    el.classList.toggle('bg-indigo-600', on);
    el.classList.remove('text-white', 'text-slate-300');
    if (on) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
  });
}

export function activateTab(name) {
  if (!canOpenTab(name)) name = isHomeActive() || !getActiveDepartment() ? 'super-home' : (getActiveDepartment().key === 'choir' ? 'dashboard' : 'dept-dashboard');
  // Only an actual switch should touch scroll memory -- some call sites
  // re-invoke activateTab() with the tab that's already active (e.g.
  // just to refresh nav highlighting), and yanking the user's current
  // scroll position back to an old remembered spot while they're
  // mid-scroll on that same tab would be jarring, not helpful.
  const isSwitchingTab = name !== currentTabName;
  if (isSwitchingTab && currentTabName) saveScrollPosition(currentTabName);

  currentTabName = name;
  localStorage.setItem(TAB_STORAGE_KEY, name);

  const active = getActiveDepartment();
  if (active && DEPARTMENT_RELATIVE_TABS.has(name)) {
    departmentLastTab[active.key] = name;
    localStorage.setItem(DEPARTMENT_LAST_TAB_KEY, JSON.stringify(departmentLastTab));
  }

  panels.forEach((panel) => {
    panel.classList.toggle('hidden', panel.dataset.tabPanel !== name);
  });

  // Queried fresh rather than using the closed-over `tabs` snapshot from
  // script load -- the Budget nav button (see updateBudgetNavVisibility())
  // is inserted dynamically, after that snapshot was taken, specifically
  // so it can be entirely absent for most viewers rather than just
  // CSS-hidden like every other conditional nav item in this file.
  document.querySelectorAll('[data-tab-target]').forEach((tab) => {
    const isActive = tab.dataset.tabTarget === name;
    tab.classList.toggle('bg-indigo-600', isActive);
    tab.classList.toggle('text-white', isActive);
    tab.classList.toggle('text-slate-300', !isActive);
  });
  updateBottomNav(name);

  if (lazyTabs[name] && !loadedTabs.has(name)) {
    loadedTabs.add(name);
    lazyTabs[name]();
  }

  if (isSwitchingTab) restoreScrollPosition(name);
}

document.querySelector('[data-tab-panel="site-admin"] [data-el="site-admin-back"]')
  ?.addEventListener('click', () => activateTab(siteAdminReturnTab || 'dashboard'));
document.querySelector('[data-tab-panel="pastoral-dashboard"] [data-el="pastoral-dashboard-back"]')
  ?.addEventListener('click', () => activateTab(pastoralDashboardReturnTab || 'dashboard'));

// Choir and every other department name the "same kind" of page
// differently (dashboard/dept-dashboard, scheduling/dept-scheduling) —
// this maps between them so switching departments lands you back on
// the same kind of page you were already on, instead of always
// resetting to Dashboard. Tabs with no equivalent on the other side
// (Songbook, Voice Exercises, Members) fall back to Dashboard.
const TAB_KIND_MAP = {
  dashboard: { choir: 'dashboard', other: 'dept-dashboard' },
  'dept-dashboard': { choir: 'dashboard', other: 'dept-dashboard' },
  scheduling: { choir: 'scheduling', other: 'dept-scheduling' },
  'dept-scheduling': { choir: 'scheduling', other: 'dept-scheduling' },
  uniform: { choir: 'uniform', other: 'uniform' },
};

// Pages that render the same thing no matter which department is
// active (their lazyTabs entry takes no department argument) -- a
// reload (e.g. versionCheck.js's auto-update reload) that lands here
// via applyActiveDepartment() must restore the exact same tab, not
// fall through to resolveLandingTab()/the Home default the way a
// department-relative tab correctly does. Before this existed, being
// on Site Admin (or any of these) when a reload fired silently
// bounced you back to Home/Dashboard.
const GLOBAL_STANDALONE_TABS = new Set(['my-tasks', 'training', 'service-program', 'tax', 'surveys', 'pastor-meetings', 'site-admin', 'events', 'flyers', 'streaming', 'pastoral-dashboard', 'small-groups', 'calendar', 'discipleship', 'insights', 'sermons', 'documents', 'visits', 'inventory']);

function resolveLandingTab(previousTabName, active, isChoir) {
  const mapping = TAB_KIND_MAP[previousTabName];
  if (!mapping) return null;
  const target = isChoir ? mapping.choir : mapping.other;
  // Uniform only actually exists for Choir/Ushers, and Scheduling is
  // hidden for Finance and Church Program — landing on either
  // elsewhere would show a page with no way back to it via the nav.
  if (target === 'uniform' && !(isChoir || active.key === 'ushers')) return null;
  if (target === 'dept-scheduling' && (active.key === 'finance' || active.key === 'church_program')) return null;
  return target;
}

// This department's own remembered last tab (see DEPARTMENT_RELATIVE_TABS
// above), re-validated against the department being landed on RIGHT NOW --
// a tab remembered from before a role/kind change (e.g. losing admin,
// or the department no longer being Choir-kind) must never be trusted
// blindly. Takes priority over resolveLandingTab()'s "same kind of
// page" fallback (see call sites below) since it's more specific:
// Media & Tech -> Projection should come straight back as Projection,
// not get treated as "same kind as wherever you just were".
function rememberedDeptTab(active, isChoir) {
  const tab = departmentLastTab[active.key];
  if (!tab) return null;
  const noScheduling = active.key === 'finance' || active.key === 'church_program';
  switch (tab) {
    case 'dashboard': return isChoir ? tab : null;
    case 'dept-dashboard': return !isChoir ? tab : null;
    case 'scheduling': return isChoir && !noScheduling ? tab : null;
    case 'dept-scheduling': return !isChoir && !noScheduling ? tab : null;
    case 'songbook':
    case 'voice-exercises':
    case 'members': return isChoir ? tab : null;
    case 'uniform': return (isChoir || active.key === 'ushers') ? tab : null;
    case 'dept-projection': return active.key === 'media_tech' && isMediaAdmin() ? tab : null;
    case 'dept-equipment': return active.key === 'media_tech' && isMediaAdmin() ? tab : null;
    case 'dept-service-flyers': return active.key === 'media_tech' && isMediaAdmin() ? tab : null;
    case 'dept-supplies': return active.key === 'cleaning' || ADMIN_ROLES.includes(active.role) ? tab : null;
    case 'child-checkin': return active.key === 'ecodem' && childCheckinAvailable ? tab : null;
    case 'headcount-tally': return HEADCOUNT_DEPARTMENT_KEYS.includes(active.key) ? tab : null;
    default: return null;
  }
}

// Budget isn't a choir/other pair like TAB_KIND_MAP's other entries —
// it's the same single tab regardless of department, but only
// actually meaningful for whoever can manage the newly-active
// department's own budget (admin/secretary, mirrors
// budgetCentralBoard.js's own activeIsLeader check) or someone with
// cross-department finance oversight (Pastor/Church Secretary/Super
// Admin/Finance admin, who see the same oversight view no matter
// which department is active). Anyone else switching away from Budget
// lands on Home instead of a Budget page they can't do anything with.
function resolveBudgetLanding(active) {
  if (hasFinanceOversight()) return 'budget';
  if (active.role === 'admin' || active.role === 'secretary') return 'budget';
  return 'super-home';
}

// Applies a visibility/state rule to every element sharing a given
// data-nav-group value. Most groups now live on a single sidebar
// element (mobile drawer and permanent desktop column are the same
// <aside>), but a few (role-switcher-*, view-as-wrap, current-user-*)
// also have a counterpart inside #account-menu-dialog — this keeps
// both in sync from one call instead of a line per surface.
function forEachNavGroup(name, fn) {
  document.querySelectorAll(`[data-nav-group="${name}"]`).forEach(fn);
}

// Who sees what (decided by the church, Nov 2026):
//  * Events, Flyers, Projection and Equipment: Media & Tech admins
//    (and Super Admin) only.
//  * Supplies: every department admin (and all of Cleaning, whose
//    volunteers use it), Inventory: every department admin.
const ADMIN_ROLES = ['admin', 'super_admin'];
function isMediaAdmin() {
  return getMyDepartments().some((d) => d.key === 'media_tech' && ADMIN_ROLES.includes(d.role));
}
function isAnyDepartmentAdmin() {
  return getMyDepartments().some((d) => ADMIN_ROLES.includes(d.role));
}
const MEDIA_ADMIN_TABS = ['events', 'flyers', 'streaming', 'dept-projection', 'dept-equipment', 'dept-service-flyers'];
function canOpenTab(name) {
  if (MEDIA_ADMIN_TABS.includes(name)) return isMediaAdmin();
  return true;
}
export { isAnyDepartmentAdmin };

// The Budget nav button (Finance/Budget module) deliberately isn't
// built-then-CSS-hidden like every other conditional nav item above --
// the spec calls for zero trace for anyone who isn't a department
// admin/secretary or Pastor, so it's only ever constructed and inserted
// into the DOM for hasAnyDeptLeadership() (departments.js), and removed
// again if that ever becomes false mid-session (Standard User Mode,
// View-As). Re-run on every applyActiveDepartment(), same as the
// 'global' nav group right above this call, since department
// leadership can change identity (not just visibility) across those
// mode switches.
const unconditionalNavGroupEl = document.querySelector('#unconditional-nav-group');
let budgetNavBtn = null;
// Budget and Offerings sit together under a "Finance" heading instead of
// mixed in with Academy/Service Program/Tax. The heading only shows when
// at least one of the two buttons exists for this user.
const financeNavGroupEl = (() => {
  const el = document.createElement('div');
  el.id = 'finance-nav-group';
  el.className = 'hidden space-y-1 mb-2 pb-2 border-b border-slate-800';
  const heading = document.createElement('div');
  heading.className = 'px-2 pb-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500';
  heading.setAttribute('data-i18n', 'sidebar.financeGroup');
  heading.textContent = t('sidebar.financeGroup');
  el.appendChild(heading);
  unconditionalNavGroupEl.after(el);
  return el;
})();
function syncFinanceNavGroup() {
  financeNavGroupEl.classList.toggle('hidden', !budgetNavBtn && !offeringsNavBtn);
}
function updateBudgetNavVisibility() {
  if (hasAnyDeptLeadership()) {
    if (!budgetNavBtn) {
      budgetNavBtn = document.createElement('button');
      budgetNavBtn.dataset.tabTarget = 'budget';
      budgetNavBtn.setAttribute('data-i18n', 'nav.budget');
      budgetNavBtn.className = 'w-full text-left px-3 py-2 rounded-lg font-medium transition-colors hover:bg-slate-800';
      budgetNavBtn.textContent = t('nav.budget');
      budgetNavBtn.addEventListener('click', () => {
        activateTab('budget');
        closeSidebar();
      });
      financeNavGroupEl.prepend(budgetNavBtn);
      financeNavGroupEl.prepend(financeNavGroupEl.querySelector('[data-i18n="sidebar.financeGroup"]'));
    }
  } else if (budgetNavBtn) {
    budgetNavBtn.remove();
    budgetNavBtn = null;
  }
  syncFinanceNavGroup();
}

// Same construct-only-if-visible treatment as Budget above, but gated
// on canRecordOfferings() -- any approved Finance team member
// (admin/secretary/member), not just oversight-level like
// hasFinanceOversight(). Recording day-to-day offerings shouldn't
// require being a Finance admin/secretary; deleting one still does
// (see offeringsBoard.js's own canDeleteOfferings() check).
// Nav buttons for new features: each is built only once the table its SQL
// migration creates exists (probed once per session), so pushing the code
// before applying the SQL leaves the sidebar unchanged.
const probedNavTabs = new Set();
var childCheckinAvailable = false; // var: read by functions defined earlier in this file
// Equipment tab for every department once sql/155 is applied
// (Media & Tech only before that).
var equipmentForAllDepts = false;
var equipmentProbed = false;
var childCheckinProbed = false;
// probe (optional): a function returning a Supabase query/RPC promise; the
// button appears only if it succeeds (used for pastoral-only pages).
function addProbedNavButton(tab, labelKey, table, probe) {
  if (probedNavTabs.has(tab)) return;
  probedNavTabs.add(tab);
  const check = probe ? probe() : getEffectiveSupabase().from(table).select('*', { head: true, count: 'exact' }).limit(1);
  check.then(({ error }) => {
    if (error) return;
    const btn = document.createElement('button');
    btn.dataset.tabTarget = tab;
    btn.setAttribute('data-i18n', labelKey);
    btn.className = 'w-full text-left px-3 py-2 rounded-lg font-medium transition-colors hover:bg-slate-800';
    btn.textContent = t(labelKey);
    btn.addEventListener('click', () => { activateTab(tab); closeSidebar(); });
    unconditionalNavGroupEl.appendChild(btn);
  });
}

// Small Groups nav button (sql/147): for everyone, but only
// once that migration is applied -- probed once, then built like Budget.
let smallGroupsNavBtn = null;
let smallGroupsProbed = false;
function updateSmallGroupsNav() {
  if (smallGroupsProbed) return;
  smallGroupsProbed = true;
  getEffectiveSupabase().from('small_groups').select('id', { head: true, count: 'exact' }).limit(1).then(({ error }) => {
    if (error || smallGroupsNavBtn) return;
    smallGroupsNavBtn = document.createElement('button');
    smallGroupsNavBtn.dataset.tabTarget = 'small-groups';
    smallGroupsNavBtn.setAttribute('data-i18n', 'smallGroups.title');
    smallGroupsNavBtn.className = 'w-full text-left px-3 py-2 rounded-lg font-medium transition-colors hover:bg-slate-800';
    smallGroupsNavBtn.textContent = t('smallGroups.title');
    smallGroupsNavBtn.addEventListener('click', () => {
      activateTab('small-groups');
      closeSidebar();
    });
    unconditionalNavGroupEl.appendChild(smallGroupsNavBtn);
  });
}

let offeringsNavBtn = null;
function updateOfferingsNavVisibility() {
  if (canRecordOfferings()) {
    if (!offeringsNavBtn) {
      offeringsNavBtn = document.createElement('button');
      offeringsNavBtn.dataset.tabTarget = 'offerings';
      offeringsNavBtn.setAttribute('data-i18n', 'nav.offerings');
      offeringsNavBtn.className = 'w-full text-left px-3 py-2 rounded-lg font-medium transition-colors hover:bg-slate-800';
      offeringsNavBtn.textContent = t('nav.offerings');
      offeringsNavBtn.addEventListener('click', () => {
        activateTab('offerings');
        closeSidebar();
      });
      financeNavGroupEl.appendChild(offeringsNavBtn);
    }
  } else if (offeringsNavBtn) {
    offeringsNavBtn.remove();
    offeringsNavBtn = null;
  }
  syncFinanceNavGroup();
}

// ---- Department switcher ----
// Only Choir has real screens today — other departments show a
// placeholder until their own phase ships. The switcher itself only
// ever lists departments the signed-in user actually has approved
// access to (or every department, for a super admin/viewer).
// The active department's own pages (Dashboard, Schedule, Projection…)
// are shown right under its row in the menu instead of further down,
// so no scrolling is needed to find them. The two groups are moved
// back to their place before the list is rebuilt.
const deptNavGroups = ['#choir-nav-group', '#lightweight-nav-group'].map((sel) => document.querySelector(sel)).filter(Boolean);
const deptNavAnchor = document.createComment('department pages');
deptNavGroups[0]?.parentNode.insertBefore(deptNavAnchor, deptNavGroups[0]);
function nestDepartmentPages(activeKey) {
  deptNavGroups.forEach((g) => deptNavAnchor.parentNode.insertBefore(g, deptNavAnchor.nextSibling));
  const row = activeKey ? departmentSwitcherListEl.querySelector(`[data-dept-key="${activeKey}"]`) : null;
  if (!row) return;
  const wrap = document.createElement('div');
  wrap.className = 'dept-subnav';
  deptNavGroups.forEach((g) => wrap.appendChild(g));
  row.after(wrap);
  // The active ministry's pages fold away (tap the ministry again);
  // a small arrow shows which way.
  wrap.classList.toggle('hidden', deptSubnavCollapsed);
  row.setAttribute('aria-expanded', String(!deptSubnavCollapsed));
  row.insertAdjacentHTML('beforeend', `<span data-subnav-chevron class="ml-auto text-slate-400 text-xs transition-transform ${deptSubnavCollapsed ? '-rotate-90' : ''}" aria-hidden="true">▾</span>`);
}
let deptSubnavCollapsed = false;

function populateDepartmentSwitcher() {
  deptNavGroups.forEach((g) => deptNavAnchor.parentNode.insertBefore(g, deptNavAnchor.nextSibling));
  const departments = getMyDepartments();
  departmentSwitcherWrapEl.classList.toggle('hidden', departments.length === 0);

  const active = getActiveDepartment();
  const activeKey = active ? active.key : null;

  departmentSwitcherListEl.innerHTML = departments.map((d) => `
    <button type="button" data-dept-key="${d.key}"
        class="w-full text-left px-2 py-1.5 rounded-lg text-[12.8px] font-medium transition-colors flex items-center gap-2.5 ${
          d.key === activeKey ? 'bg-[#2a2d3d] text-white' : 'text-slate-300 hover:bg-[#1e2130] hover:text-white'
        }">
      <span class="dept-badge" style="background:${departmentColor(d.key)}" aria-hidden="true">${departmentInitials(departmentLabel(d.key))}</span>
      <span class="truncate">${departmentLabel(d.key)}</span>
    </button>
  `).join('');
  nestDepartmentPages(activeKey);
}

// Coloured initials instead of emoji in the ministries list -- the
// colour is derived from the key so it stays the same everywhere.
const DEPT_COLORS = ['#7A4E9E', '#2F6F5E', '#B5562C', '#2D5D9F', '#8A6A1F', '#9E3B5A', '#4B6B2E', '#5B4B8A'];
function departmentColor(key) {
  let h = 0;
  for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return DEPT_COLORS[h % DEPT_COLORS.length];
}
function departmentInitials(label) {
  const words = String(label).replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter((w) => w.length > 3 || /^\p{Lu}/u.test(w));
  const letters = (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '?').slice(0, 2));
  return letters.toUpperCase();
}

// Clicking a department in the menu always opens that department's
// home page (its Dashboard), not whatever kind of tab was open before
// (e.g. Ushers' Schedule -> Media's Schedule was confusing).
let landOnDepartmentHome = false;
departmentSwitcherListEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-dept-key]');
  if (!btn) return;
  // Tapping the ministry that is already open only folds/unfolds its
  // pages -- it no longer reloads or switches anything.
  if (btn.dataset.deptKey === getActiveDepartment()?.key && btn.nextElementSibling?.classList.contains('dept-subnav')) {
    deptSubnavCollapsed = !deptSubnavCollapsed;
    btn.nextElementSibling.classList.toggle('hidden', deptSubnavCollapsed);
    btn.setAttribute('aria-expanded', String(!deptSubnavCollapsed));
    btn.querySelector('[data-subnav-chevron]')?.classList.toggle('-rotate-90', deptSubnavCollapsed);
    return;
  }
  deptSubnavCollapsed = false;
  landOnDepartmentHome = true;
  handleDepartmentSwitch(btn.dataset.deptKey).finally(() => { landOnDepartmentHome = false; });
});

function applyActiveDepartment() {
  const active = getActiveDepartment();
  // Captured before any activateTab() call below overwrites it — this
  // is genuinely "the tab we were on a moment ago," used to land back
  // on the same kind of page after a department switch.
  const previousTabName = currentTabName;

  // Unconditional, independent of which tab we're landing on — the
  // projection panel's own teardown (deptDashboard.js) only runs when
  // the dept-dashboard tab itself re-renders, which doesn't happen if
  // you're leaving Media & Tech from its Scheduling tab (TAB_KIND_MAP
  // lands you on the new department's Scheduling tab instead). Without
  // this, the "leave anyway?" guard could stay armed and fire on a
  // later switch away from a completely unrelated department.
  if (active?.key !== 'media_tech') teardownProjectionIfActive();

  // hasGlobalReach() (not the active department's role) drives this,
  // since active is intentionally null while on the Home console —
  // Home itself lives inside this same nav group.
  forEachNavGroup('global', (el) => el.classList.toggle('hidden', !hasGlobalReach()));
  forEachNavGroup('media-admin-nav', (el) => el.classList.toggle('hidden', !isMediaAdmin()));
  updateBudgetNavVisibility();
  updateOfferingsNavVisibility();
  updateSmallGroupsNav();
  addProbedNavButton('calendar', 'calendar.title', 'calendar_items');
  addProbedNavButton('discipleship', 'discipleship.title', 'discipleship_steps');
  addProbedNavButton('sermons', 'sermons.title', 'sermons');
  addProbedNavButton('documents', 'documents.title', 'church_documents');
  addProbedNavButton('visits', 'visits.title', null, probePastoralVisits);
  addProbedNavButton('inventory', 'inventory.title', null, probeInventoryPage);
  addProbedNavButton('insights', 'insights.title', null, () => getEffectiveSupabase().rpc('get_leadership_insights', { p_weeks: 4 }));
  updateSidebarToolsSelect();

  if (!active) {
    if (isHomeActive()) {
      noAccessPanelEl.classList.add('hidden');
      forEachNavGroup('choir', (el) => el.classList.add('hidden'));
      forEachNavGroup('lightweight', (el) => el.classList.add('hidden'));
      forEachNavGroup('members-nav', (el) => el.classList.add('hidden'));
      comingSoonPanelEl.classList.add('hidden');
      loadedTabs.delete('super-home');
      loadedTabs.delete('tools');
      // Home and Tools are the only two tabs valid with no active
      // department (GLOBAL_ONLY_TARGETS) -- any other stored value here
      // is stale (e.g. a department-scoped tab from before switching to
      // Home) and correctly falls back to the default.
      activateTab(GLOBAL_STANDALONE_TABS.has(previousTabName) ? previousTabName : (previousTabName === 'tools' ? 'tools' : 'super-home'));
      return;
    }

    noAccessPanelEl.classList.remove('hidden');
    forEachNavGroup('choir', (el) => el.classList.add('hidden'));
    forEachNavGroup('lightweight', (el) => el.classList.add('hidden'));
    panels.forEach((panel) => panel.classList.add('hidden'));
    comingSoonPanelEl.classList.add('hidden');
    return;
  }

  noAccessPanelEl.classList.add('hidden');

  const isChoir = active.key === 'choir';
  // Every non-Choir department shares the same Dashboard/Scheduling nav
  // shape — "lightweight" departments (generic shift board) and
  // "custom" ones (Preaching, Media & Tech, Ecodem — each with its own
  // bespoke board component, picked by deptScheduling.js) alike, so
  // every department gets Scheduling except Finance and Church Program
  // (sql/065 — its content is all on Dashboard, there's no shift/duty
  // concept to schedule), which explicitly hide just that one tab below.
  const isDeptDashboardKind = active.kind === 'lightweight' || active.kind === 'custom';
  const hasNoScheduling = active.key === 'finance' || active.key === 'church_program';
  forEachNavGroup('choir', (el) => el.classList.toggle('hidden', !isChoir));
  forEachNavGroup('lightweight', (el) => el.classList.toggle('hidden', !isDeptDashboardKind));
  forEachNavGroup('members-nav', (el) => el.classList.toggle('hidden', !isChoir || !(active.role === 'admin' || active.role === 'super_admin')));
  forEachNavGroup('dept-scheduling-nav', (el) => el.classList.toggle('hidden', isDeptDashboardKind && hasNoScheduling));
  // Uniform: Choir always has its own button in choir-nav-group: this
  // one (in the shared lightweight nav) is only for Ushers.
  forEachNavGroup('uniform-nav', (el) => el.classList.toggle('hidden', !(isDeptDashboardKind && active.key === 'ushers')));
  // Projection: its own page, Media & Tech only.
  // Projection and Equipment: Media & Tech admins only.
  const mediaAdminHere = isDeptDashboardKind && active.key === 'media_tech' && isMediaAdmin();
  forEachNavGroup('dept-projection-nav', (el) => el.classList.toggle('hidden', !mediaAdminHere));
  forEachNavGroup('dept-equipment-nav', (el) => el.classList.toggle('hidden', !mediaAdminHere));
  forEachNavGroup('dept-service-flyers-nav', (el) => el.classList.toggle('hidden', !mediaAdminHere));
  // Supplies: Cleaning (all members) and every department's admins.
  forEachNavGroup('dept-supplies-nav', (el) => el.classList.toggle('hidden', !(isDeptDashboardKind && (active.key === 'cleaning' || ADMIN_ROLES.includes(active.role)))));
  // Children's check-in: Sunday School only, once sql/149 is applied.
  forEachNavGroup('child-checkin-nav', (el) => el.classList.toggle('hidden', !(isDeptDashboardKind && active.key === 'ecodem' && childCheckinAvailable)));
  if (!childCheckinProbed && active.key === 'ecodem') {
    childCheckinProbed = true;
    getEffectiveSupabase().from('child_checkins').select('*', { head: true, count: 'exact' }).limit(1).then(({ error }) => {
      childCheckinAvailable = !error;
      if (childCheckinAvailable) forEachNavGroup('child-checkin-nav', (el) => el.classList.toggle('hidden', getActiveDepartment()?.key !== 'ecodem'));
    });
  }
  // Headcount Tally: Ushers/Welcoming & Socialisation/Ecodem, every
  // approved member (not just admin/secretary) -- counting people at
  // the door isn't an admin-only task.
  forEachNavGroup('headcount-tally-nav', (el) => el.classList.toggle('hidden', !(isDeptDashboardKind && HEADCOUNT_DEPARTMENT_KEYS.includes(active.key))));

  loadedTabs.delete('budget');

  if (isChoir) {
    comingSoonPanelEl.classList.add('hidden');
    loadedTabs.delete('uniform');
    activateTab(landOnDepartmentHome ? 'dashboard' : GLOBAL_STANDALONE_TABS.has(previousTabName) ? previousTabName : (previousTabName === 'budget' ? resolveBudgetLanding(active) : (rememberedDeptTab(active, true) || resolveLandingTab(previousTabName, active, true) || 'dashboard')));
  } else if (isDeptDashboardKind) {
    comingSoonPanelEl.classList.add('hidden');
    deptDashboardNameEl.textContent = departmentLabel(active.key);
    deptSchedulingNameEl.textContent = departmentLabel(active.key);
    loadedTabs.delete('uniform');
    // A different department may have been active last time these tab
    // names were used, so force a fresh render rather than trusting the
    // lazy-load cache.
    loadedTabs.delete('dept-dashboard');
    loadedTabs.delete('dept-scheduling');
    loadedTabs.delete('dept-projection');
    loadedTabs.delete('dept-equipment');
    loadedTabs.delete('dept-service-flyers');
    loadedTabs.delete('dept-supplies');
    loadedTabs.delete('child-checkin');
    loadedTabs.delete('headcount-tally');
    activateTab(landOnDepartmentHome ? 'dept-dashboard' : GLOBAL_STANDALONE_TABS.has(previousTabName) ? previousTabName : (previousTabName === 'budget' ? resolveBudgetLanding(active) : (rememberedDeptTab(active, false) || resolveLandingTab(previousTabName, active, false) || 'dept-dashboard')));
  } else {
    // Unreachable today — every department kind ('choir', 'lightweight',
    // 'custom') is handled above; kept as a fallback in case a future
    // department kind ships without dedicated tooling yet.
    currentTabName = null;
    panels.forEach((panel) => panel.classList.add('hidden'));
    comingSoonDeptNameEl.textContent = departmentLabel(active.key);
    comingSoonPanelEl.classList.remove('hidden');

    const canAdminister = active.role === 'admin' || active.role === 'super_admin';
    comingSoonApprovalsEl.classList.toggle('hidden', !canAdminister);
    if (canAdminister) {
      renderDepartmentApprovals(comingSoonApprovalsListEl, {
        supabase,
        departmentId: active.id,
        adminUserId: currentUserId,
      });
    }
  }
}

// Was shared by both a mobile and desktop <select>; the sidebar is a
// single shared element between mobile drawer and desktop column, so
// now there's just one list. No value to revert on cancel the way a
// <select> needed -- nothing visually changes until this actually
// commits, so a cancelled switch just returns without touching state.
export async function handleDepartmentSwitch(nextKey) {
  const active = getActiveDepartment();
  const previousKey = active ? active.key : (isHomeActive() ? HOME_KEY : '');

  if (nextKey !== previousKey && !(await confirmLeaveIfProjecting())) return;

  setActiveDepartmentKey(nextKey);
  applyActiveDepartment();
  populateDepartmentSwitcher();
  updatePreviewAsMemberUI();
  closeSidebar();
}

// ---- Role Switcher: Super Admin Mode vs Standard User Mode ----
function updateRoleSwitcherUI() {
  forEachNavGroup('role-switcher-wrap', (el) => el.classList.toggle('hidden', !getGlobalRole() || isViewingAs()));

  const standard = isActingAsStandardUser();
  forEachNavGroup('role-switcher-admin-btn', (el) => {
    el.classList.toggle('bg-indigo-600', !standard);
    el.classList.toggle('text-white', !standard);
    el.classList.toggle('text-slate-400', standard);
  });
  forEachNavGroup('role-switcher-standard-btn', (el) => {
    el.classList.toggle('bg-indigo-600', standard);
    el.classList.toggle('text-white', standard);
    el.classList.toggle('text-slate-400', !standard);
  });
}

function refreshAfterRoleModeChange() {
  loadedTabs = new Set();
  populateDepartmentSwitcher();
  applyActiveDepartment();
  updateRoleSwitcherUI();
  updateViewAsUI();
  updatePreviewAsMemberUI();
  updateMemberActionsUI();
  refreshInboxBadge();
  refreshNotificationsBadge();
  closeSidebar();
}

forEachNavGroup('role-switcher-admin-btn', (el) => el.addEventListener('click', () => {
  setActingAsStandardUser(false);
  refreshAfterRoleModeChange();
}));

forEachNavGroup('role-switcher-standard-btn', (el) => el.addEventListener('click', () => {
  setActingAsStandardUser(true);
  refreshAfterRoleModeChange();
}));

// ---- Shared banner for View-As / Preview-as-Member ----
// The two are mutually exclusive in practice — View-As is Super-Admin-
// only and only available in Super Admin Mode; Preview-as-Member only
// applies to a literal department admin role, which only surfaces in
// Standard User Mode for a global-role holder (or all the time for a
// regular admin, who never sees View-As at all) — so one banner element
// serving both, keyed off whichever is actually active, is enough.
function updateIdentityBanner() {
  const viewAsTarget = getViewAsTarget();
  const previewing = isPreviewingAsMember();
  const showBanner = !!viewAsTarget || previewing;

  viewAsBannerEl.classList.toggle('hidden', !showBanner);
  viewAsBannerEl.classList.toggle('flex', showBanner);

  if (viewAsTarget) {
    viewAsBannerTextEl.textContent = t('viewAs.banner', { name: viewAsTarget.full_name });
  } else if (previewing) {
    viewAsBannerTextEl.textContent = t('previewAsMember.banner');
  }
}

// ---- Super Admin "View As" mode ----
// getGlobalRole() always reflects the real signed-in user, even while
// isViewingAs() is true, so the entry point itself never disappears
// because of the simulated role — only because view-as is already
// active, or Standard User Mode has stepped out of Super Admin reach.
function updateViewAsUI() {
  const canViewAs = getGlobalRole() === 'super_admin' && !isActingAsStandardUser();
  forEachNavGroup('view-as-wrap', (el) => el.classList.toggle('hidden', !canViewAs || isViewingAs()));
  updateIdentityBanner();
}

function refreshAfterViewAsChange() {
  // The effective Supabase client and the active department both change
  // underneath every tab, so cached tab content can't be trusted — force
  // every tab to re-fetch on next visit, same as a real user switch.
  loadedTabs = new Set();
  populateDepartmentSwitcher();
  applyActiveDepartment();
  updateViewAsUI();
  updatePreviewAsMemberUI();
  updateMemberActionsUI();
  refreshInboxBadge();
  refreshNotificationsBadge();
  closeSidebar();
}

function openViewAsPicker() {
  const modal = createViewAsPickerModal({
    supabase,
    currentUserId,
    onSelect: async (targetUserId, targetFullName) => {
      await startViewAs(targetUserId, targetFullName);
      refreshAfterViewAsChange();
    },
  });
  modal.open();
}

viewAsBtn.addEventListener('click', openViewAsPicker);

viewAsExitBtn.addEventListener('click', () => {
  if (isViewingAs()) stopViewAs();
  if (isPreviewingAsMember()) stopPreviewAsMember();
  refreshAfterViewAsChange();
});

// ---- Department Admin "Preview as Member" ----
// Only offered for a literal department_role of 'admin' — Department
// Secretary is deliberately excluded (announcements-only, no admin
// powers to preview away from), and a global role uses View-As instead.
function updatePreviewAsMemberUI() {
  const active = getActiveDepartment();
  const canPreview = !isPreviewingAsMember() && !isViewingAs() && active?.role === 'admin';
  forEachNavGroup('preview-as-member-wrap', (el) => el.classList.toggle('hidden', !canPreview));
  updateIdentityBanner();
}

function activatePreviewAsMember() {
  startPreviewAsMember();
  refreshAfterViewAsChange();
}

previewAsMemberBtn.addEventListener('click', activatePreviewAsMember);

// ---- Desktop account menu (avatar) ----
// Profile/Change Password/View As/Role mode/Sign out, all in one clear
// centered dialog (same pattern as every other modal in this app, not
// a small anchored dropdown) — reuses runSidebarTool()/
// openViewAsPicker() rather than duplicating what those already do;
// Role Switcher's rows are wired for free by the existing
// forEachNavGroup('role-switcher-admin-btn'/'-standard-btn', ...) calls
// elsewhere, since they share those same data-nav-group values.
function openAccountMenu() {
  accountMenuDialog.classList.remove('hidden');
  accountMenuDialog.classList.add('flex');
}

function closeAccountMenu() {
  accountMenuDialog.classList.add('hidden');
  accountMenuDialog.classList.remove('flex');
}

accountMenuBtn.addEventListener('click', openAccountMenu);
accountMenuDialog.querySelector('[data-action="close-account-menu"]').addEventListener('click', closeAccountMenu);
accountMenuDialog.addEventListener('click', (e) => { if (e.target === accountMenuDialog) closeAccountMenu(); });

accountMenuDialog.addEventListener('click', (e) => {
  const actionBtn = e.target.closest('[data-account-action]');
  if (actionBtn?.dataset.accountAction === 'my-profile') runSidebarTool('my-profile');
  else if (actionBtn?.dataset.accountAction === 'change-password') runSidebarTool('change-password');
  else if (actionBtn?.dataset.accountAction === 'view-as') openViewAsPicker();
  if (actionBtn) closeAccountMenu();
});

function openNotificationsList() {
  const notificationsUserId = getViewAsTarget()?.id || currentUserId;
  if (!notificationsUserId) return;
  const modal = createNotificationsModal({ supabase: getEffectiveSupabase(), currentUserId: notificationsUserId, onRead: refreshNotificationsBadge });
  modal.open();
  closeSidebar();
}

notificationsBtn.addEventListener('click', openNotificationsList);
// A phone notification was tapped while the app was already open (sw.js).
window.addEventListener('cop:open-notifications', openNotificationsList);

// ---- Quick Access dialog (mobile bottom bar's 3-line icon) ----
// Everything that isn't Home/Tools/a department's own nav lives here --
// VPD Academy, Service Program, and Tax are unconditional (same as
// their sidebar nav entries); Budget only appears for department
// leadership (mirrors updateBudgetNavVisibility()'s "zero trace" rule
// -- built fresh each time this opens rather than once at load, same
// reason); everything else here only appears while the relevant
// department is active, mirroring each one's own sidebar nav-group
// gate exactly (applyActiveDepartment() above): Dashboard/Scheduling
// for any department, Songbook/Voice Exercises/Uniform for Choir
// (Uniform for Ushers too), Projection for Media & Tech, Headcount
// Tally for Ushers/Welcoming & Socialisation/Ecodem.
const QUICK_ACCESS_ITEMS_CLASS = 'w-full text-left px-3 py-2.5 rounded-lg font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-2.5';
function buildQuickAccessItems() {
  const active = getActiveDepartment();
  const isChoir = active?.key === 'choir';
  const items = [];
  if (canSeePastoralDashboardClient()) items.push({ icon: '🧑‍🤝‍🧑', label: t('sidebar.pastoralDashboard'), tab: 'pastoral-dashboard' });
  items.push(
    { icon: '🎓', label: t('nav.training'), tab: 'training' },
    { icon: '📖', label: t('nav.serviceProgram'), tab: 'service-program' },
    { icon: '📌', label: t('nav.myTasks'), tab: 'my-tasks' },
    { icon: '🧾', label: t('nav.tax'), tab: 'tax' },
    { icon: '📝', label: t('nav.surveys'), tab: 'surveys' },
  );
  if (isMediaAdmin()) items.push({ icon: '🎟️', label: t('nav.events'), tab: 'events' }, { icon: '🖼️', label: t('nav.flyers'), tab: 'flyers' }, { icon: '🔴', label: t('nav.streaming'), tab: 'streaming' });
  if (hasAnyDeptLeadership()) items.push({ icon: '💰', label: t('nav.budget'), tab: 'budget' });
  if (canRecordOfferings()) items.push({ icon: '🙏', label: t('nav.offerings'), tab: 'offerings' });
  if (active) {
    items.push({ icon: '📊', label: t('nav.dashboard'), tab: isChoir ? 'dashboard' : 'dept-dashboard' });
    if (!(active.key === 'finance' || active.key === 'church_program')) {
      items.push({ icon: '📅', label: t('nav.scheduling'), tab: isChoir ? 'scheduling' : 'dept-scheduling' });
    }
    if (isChoir) items.push({ icon: '🎵', label: t('nav.songbook'), tab: 'songbook' });
    if (isChoir) items.push({ icon: '🎤', label: t('nav.voiceExercises'), tab: 'voice-exercises' });
    if (isChoir || active.key === 'ushers') items.push({ icon: '🎽', label: t('nav.uniform'), tab: 'uniform' });
    if (active.key === 'media_tech' && isMediaAdmin()) items.push({ icon: '🎥', label: t('nav.projection'), tab: 'dept-projection' });
    if (active.key === 'media_tech' && isMediaAdmin()) items.push({ icon: '🎦', label: t('nav.equipment'), tab: 'dept-equipment' });
    if (active.key === 'media_tech' && isMediaAdmin()) items.push({ icon: '📺', label: t('serviceFlyers.title'), tab: 'dept-service-flyers' });
    if (active.key === 'cleaning' || ADMIN_ROLES.includes(active.role)) items.push({ icon: '🧹', label: t('nav.supplies'), tab: 'dept-supplies' });
    if (active.key === 'ecodem' && childCheckinAvailable) items.push({ icon: '🧒', label: t('childCheckin.title'), tab: 'child-checkin' });
    if (HEADCOUNT_DEPARTMENT_KEYS.includes(active.key)) items.push({ icon: '🔢', label: t('nav.headcountTally'), tab: 'headcount-tally' });
  }
  return items;
}

function openQuickAccess() {
  quickAccessListEl.innerHTML = buildQuickAccessItems().map((item) => `
    <button type="button" data-quick-access-tab="${item.tab}" class="${QUICK_ACCESS_ITEMS_CLASS}">
      <span class="text-lg">${item.icon}</span> <span>${item.label}</span>
    </button>
  `).join('');
  quickAccessDialog.classList.remove('hidden');
  quickAccessDialog.classList.add('flex');
}

function closeQuickAccess() {
  quickAccessDialog.classList.add('hidden');
  quickAccessDialog.classList.remove('flex');
}

quickAccessDialog.querySelector('[data-action="close-quick-access"]').addEventListener('click', closeQuickAccess);
quickAccessDialog.addEventListener('click', (e) => {
  if (e.target === quickAccessDialog) { closeQuickAccess(); return; }
  const tabBtn = e.target.closest('[data-quick-access-tab]');
  if (tabBtn) {
    activateTab(tabBtn.dataset.quickAccessTab);
    closeQuickAccess();
  }
});

headerNewMemberBtn.addEventListener('click', () => {
  activateTab('super-home');
  openGuestOnboardingHub();
});

// ---- Report Absence / Inbox ----
// Available to anyone with at least one department, independent of
// which one is currently active. Report Absence is hidden during
// View-As (its RPC call would just be blocked by the read-only
// wrapper — hiding it is clearer than showing a control that can't
// succeed); the Inbox (now in the top bar, not this sidebar group)
// stays visible so a Super Admin previewing another user's view sees
// what that user would see — resolved via getViewAsTarget() rather
// than the real currentUserId in both places below, same as every
// other identity-sensitive spot in this file.
const USHER_ATTENDANCE_ROLES = ['super_admin', 'pastor_admin', 'church_secretary'];
// Same set superAdminHome.js gates its Guest Onboarding button on.
const PASTORAL_TEAM_ROLES = ['super_admin', 'pastor_admin', 'church_secretary'];

// Mirrors pastoralDashboardPage.js's own per-tab visibility checks,
// collapsed into "does at least one tab show" -- shared by the sidebar
// Tools entry and the Quick Access tile so both stay in sync.
function canSeePastoralDashboardClient() {
  return USHER_ATTENDANCE_ROLES.includes(getGlobalRole())
    || getMyDepartments().some((d) => d.role === 'admin')
    || getMyDepartments().some((d) => d.key === 'intercession' && (d.role === 'admin' || d.role === 'secretary'));
}

function updateMemberActionsUI() {
  // Messages is for every signed-in member now (private chats and
  // groups, sql/175), not only people in a department.
  inboxBtn.classList.toggle('hidden', false);
  // Unlike Messages, Notifications never needed department access — it
  // only ever depended on not being mid-View-As (matches the option's
  // old condition in updateSidebarToolsSelect()).
  notificationsBtn.classList.toggle('hidden', isViewingAs());

  const canOpenGuestHub = PASTORAL_TEAM_ROLES.includes(getGlobalRole());
  headerNewMemberBtn.classList.toggle('hidden', !canOpenGuestHub);
  headerNewMemberBtn.classList.toggle('flex', canOpenGuestHub);
}

// ---- Sidebar tools dropdown ----
// Everything from Church Rules through Monthly Report lives in one
// select instead of a stack of separate buttons — rebuilt from scratch
// on every call since each option has its own visibility rule (some
// need department access, some an elevated role, some an active
// department), and there's no cheap way to diff that into individual
// per-option toggles worth the complexity. Picking an option runs its
// action immediately (see runSidebarTool()) and the select snaps back
// to the placeholder — a one-shot action menu, not a persisted choice.
// Communication hub availability: its history table only exists once
// sql/146 is applied. Probed once per session; until then
// the Tools menu simply doesn't list it.
let commHubAvailable = false;
let commHubProbed = false;
let commHubModal = null;
function probeCommunicationHub() {
  if (commHubProbed) return;
  commHubProbed = true;
  getEffectiveSupabase().from('broadcasts').select('id').limit(1).then(({ error }) => {
    commHubAvailable = !error;
    if (commHubAvailable) updateSidebarToolsSelect();
  });
}

function updateSidebarToolsSelect() {
  probeCommunicationHub();
  const hasAccess = getMyDepartments().length > 0;
  const active = getActiveDepartment();

  // Mirrors can_record_attendance() (sql/037, widened by sql/103 then
  // sql/108) — a global role from the pastoral team, an approved
  // admin/secretary in Ushers specifically, ANY approved Welcoming &
  // Socialisation member, or an admin of ANY department (sql/108's
  // "all admins, tenant-wide" widening). Doesn't yet check Church
  // Admin client-side (that flag isn't loaded here) — a Church Admin
  // with no department-admin role of their own would still have the
  // RLS access but miss this sidebar shortcut until Part 6 loads that
  // flag; not a regression, just not caught up yet.
  const canRecordAttendance = USHER_ATTENDANCE_ROLES.includes(getGlobalRole())
    || getMyDepartments().some((d) => d.key === 'ushers' && (d.role === 'admin' || d.role === 'secretary'))
    || getMyDepartments().some((d) => d.key === 'welcoming_socialisation')
    || getMyDepartments().some((d) => d.role === 'admin');

  const options = [{ value: 'church-rules', label: t('sidebar.churchRules') }];
  if (!isViewingAs()) options.push({ value: 'change-password', label: t('sidebar.changePassword') });
  if (!isViewingAs()) options.push({ value: 'my-profile', label: t('sidebar.myProfile') });
  if (!isViewingAs()) options.push({ value: 'my-letters', label: t('sidebar.myLetters') });
  if (getGlobalRole() === 'pastor_admin' || getGlobalRole() === 'super_admin') {
    options.push({ value: 'disciplinary-letters', label: t('sidebar.disciplinaryLetters') });
  }
  if (getGlobalRole() === 'super_admin' && !isViewingAs()) options.push({ value: 'manage-church-admins', label: t('sidebar.manageChurchAdmins') });
  if (getGlobalRole() === 'super_admin' && !isViewingAs()) options.push({ value: 'invite-link', label: t('invite.title') });
  options.push({ value: 'join-department', label: t('sidebar.joinDepartment') });
  options.push({ value: 'pastor-meeting', label: t('sidebar.pastorMeeting') });
  options.push({ value: 'prayer-request', label: t('sidebar.prayerRequest') });
  options.push({ value: 'member-registration', label: t('sidebar.memberRegistration') });
  // Mirrors urgent_prayer_cases' own insert policy (sql/110) as
  // closely as this client can -- same Church-Admin gap noted
  // elsewhere, not loaded client-side yet.
  if (getGlobalRole() === 'super_admin' || getGlobalRole() === 'pastor_admin' || getMyDepartments().some((d) => d.role === 'admin')) {
    options.push({ value: 'urgent-prayer-cases', label: t('sidebar.urgentPrayerCases') });
  }
  if (canRecordAttendance) options.push({ value: 'attendance', label: t('sidebar.attendance') });
  // Communication hub (sql/146): pastoral team, or any department
  // admin/secretary (for their own departments). Listed only once the
  // feature is installed -- see probeCommunicationHub().
  if (commHubAvailable && !isViewingAs() && (['super_admin', 'pastor_admin', 'church_secretary'].includes(getGlobalRole())
    || getMyDepartments().some((d) => d.role === 'admin' || d.role === 'secretary'))) {
    options.push({ value: 'communication-hub', label: t('commHub.title') });
  }
  // Everyone can suggest an improvement — no role gate (sql/047
  // widened this on purpose; it used to be elevated roles only).
  options.push({ value: 'app-suggestion', label: t('sidebar.appSuggestion') });
  options.push({ value: 'support-request', label: t('sidebar.supportRequest') });
  if (getIsSiteAdmin()) options.push({ value: 'site-admin', label: t('sidebar.siteAdmin') });
  if (canSeePastoralDashboardClient()) {
    options.push({ value: 'pastoral-dashboard', label: t('sidebar.pastoralDashboard') });
  }
  if (hasAccess) {
    if (!isViewingAs()) options.push({ value: 'report-absence', label: t('sidebar.reportAbsence') });
    if (active) {
      options.push({ value: 'department-rules', label: t('sidebar.departmentRules') });
      options.push({ value: 'monthly-report', label: t('sidebar.monthlyReport') });
      // Whoever currently holds a guest's/member's case can see it —
      // see sql/042 and sql/043's RLS — so any department admin gets
      // these, not just the pastoral team's oversight hubs.
      if (active.role === 'admin' || active.role === 'super_admin') {
        options.push({ value: 'department-settings', label: `⚙️ ${t('deptSettings.title')}` });
        options.push({ value: 'guest-cases', label: t('sidebar.guestCases') });
        options.push({ value: 'member-cases', label: t('sidebar.memberCases') });
      }
    }
  }

  // Group the one-shot tools so the list scans quickly: personal items,
  // ministry and care, church admin, then help. Each option keeps its own
  // visibility rule above; a group with nothing visible is skipped.
  const TOOL_GROUPS = [
    ['sidebar.groupMe', ['my-profile', 'change-password', 'my-letters', 'report-absence', 'join-department', 'pastor-meeting', 'prayer-request', 'member-registration']],
    ['sidebar.groupMinistry', ['communication-hub', 'church-rules', 'department-rules', 'monthly-report', 'attendance', 'urgent-prayer-cases', 'pastoral-dashboard', 'guest-cases', 'member-cases']],
    ['sidebar.groupAdmin', ['manage-church-admins', 'invite-link', 'church-logo', 'disciplinary-letters', 'plans', 'referral', 'site-admin', 'owner']],
    ['sidebar.groupHelp', ['app-suggestion', 'support-request', 'churchonpoint']],
  ];
  // Explicit colors: inside an <optgroup> some browsers draw the list on a
  // white background while the options inherit the select's white text,
  // which made every item invisible.
  const optionHtml = (o) => `<option value="${o.value}" style="background:#1e293b;color:#ffffff">${escapeHtmlText(o.label)}</option>`;
  const grouped = new Set(TOOL_GROUPS.flatMap(([, values]) => values));
  const groupsHtml = TOOL_GROUPS.map(([labelKey, values]) => {
    const opts = values.map((v) => options.find((o) => o.value === v)).filter(Boolean);
    return opts.length ? `<optgroup label="${escapeHtmlText(t(labelKey)).replaceAll('"', '&quot;')}" style="background:#1e293b;color:#fbbf24">${opts.map(optionHtml).join('')}</optgroup>` : '';
  }).join('');
  // Any option not assigned to a group above still shows, at the end.
  const ungroupedHtml = options.filter((o) => !grouped.has(o.value)).map(optionHtml).join('');
  sidebarToolsSelect.innerHTML = `<option value="" style="background:#1e293b;color:#ffffff">${t('sidebar.more')}</option>` + groupsHtml + ungroupedHtml;
}

function escapeHtmlText(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// First letter of up to the first two words — "Jane Doe" -> "JD",
// "Jane" -> "J", an email address (no space) -> its first letter.
function getInitials(name) {
  if (!name) return '?';
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('');
  return initials.toUpperCase() || '?';
}

function handleToolsSelectChange(selectEl) {
  const value = selectEl.value;
  selectEl.value = '';
  if (value) runSidebarTool(value);
}

sidebarToolsSelect.addEventListener('change', () => handleToolsSelectChange(sidebarToolsSelect));

export function runSidebarTool(value) {
  const active = getActiveDepartment();
  const effectiveSupabase = getEffectiveSupabase();

  if (value === 'change-password') {
    createChangePasswordModal({ supabase: effectiveSupabase }).open();
  } else if (value === 'my-profile') {
    createMyProfileModal({ supabase: effectiveSupabase, userId: currentUserId }).open();
  } else if (value === 'communication-hub') {
    if (!commHubModal) commHubModal = createCommunicationHubModal({ supabase: effectiveSupabase });
    commHubModal.open();
  } else if (value === 'my-letters') {
    createMyLettersModal({ supabase: effectiveSupabase, currentUserId }).open();
  } else if (value === 'disciplinary-letters') {
    createDisciplinaryLettersAdminModal({ supabase: effectiveSupabase, currentUserId }).open();
  } else if (value === 'manage-church-admins') {
    createChurchAdminManagerModal({ supabase: effectiveSupabase }).open();
  } else if (value === 'invite-link') {
    createInviteLinkModal({ supabase: effectiveSupabase, currentUserId }).open();
  } else if (value === 'notifications') {
    createNotificationSettingsModal({ supabase: effectiveSupabase, currentUserId }).open();
  } else if (value === 'church-rules') {
    createRulesModal({
      supabase: effectiveSupabase,
      scope: { type: 'church', canAdminister: hasGlobalReach() && getGlobalRole() === 'super_admin' },
      currentUserId,
      title: t('rules.churchTitle'),
    }).open();
  } else if (value === 'attendance') {
    createAttendanceManagerModal({ supabase: effectiveSupabase, currentUserId }).open();
  } else if (value === 'app-suggestion') {
    createAppSuggestionModal({ supabase: effectiveSupabase, currentUserId }).open();
  } else if (value === 'support-request') {
    createSupportRequestModal({ supabase: effectiveSupabase, currentUserId }).open();
  } else if (value === 'site-admin') {
    siteAdminReturnTab = currentTabName;
    activateTab('site-admin');
  } else if (value === 'pastoral-dashboard') {
    pastoralDashboardReturnTab = currentTabName;
    activateTab('pastoral-dashboard');
  } else if (value === 'report-absence') {
    createReportAbsenceModal({ supabase: effectiveSupabase }).open();
  } else if (value === 'join-department') {
    createJoinDepartmentModal({ supabase: effectiveSupabase, currentUserId }).open();
  } else if (value === 'pastor-meeting') {
    // Replaces the old note-only popup entirely -- opens the real
    // scheduling page (js/pastorMeetingsPage.js) instead.
    activateTab('pastor-meetings');
  } else if (value === 'prayer-request') {
    createPrayerRequestModal({ supabase: effectiveSupabase, currentUserId }).open();
  } else if (value === 'member-registration') {
    createMemberRegistrationModal({ supabase: effectiveSupabase, currentUserId }).open();
  } else if (value === 'urgent-prayer-cases') {
    createUrgentPrayerCasesModal({ supabase: effectiveSupabase, currentUserId }).open();
  } else if (value === 'department-rules' && active) {
    createRulesModal({
      supabase: effectiveSupabase,
      scope: { type: 'department', departmentId: active.id, departmentKey: active.key, canAdminister: active.role === 'admin' || active.role === 'super_admin' },
      currentUserId,
      title: t('rules.departmentTitle', { department: departmentLabel(active.key) }),
    }).open();
  } else if (value === 'monthly-report' && active) {
    createMonthlyReportModal({
      supabase: effectiveSupabase,
      departmentId: active.id,
      departmentKey: active.key,
      canEdit: active.role === 'admin' || active.role === 'super_admin',
      currentUserId,
      title: t('monthlyReport.titleFor', { department: departmentLabel(active.key) }),
    }).open();
  } else if (value === 'department-settings' && active) {
    createDepartmentSettingsModal({
      supabase: effectiveSupabase,
      department: active,
      currentUserId,
      onSaved: async () => {
        await loadLabelOverrides();
        populateDepartmentSwitcher();
        applyStaticTranslations();
      },
    }).open();
  } else if (value === 'guest-cases' && active) {
    createGuestOnboardingModal({
      supabase: effectiveSupabase,
      currentUserId,
      scope: { type: 'department', departmentId: active.id, all: isAnyDeptAdmin(), canAssign: true },
    }).open();
  } else if (value === 'member-cases' && active) {
    createMemberCaseModal({
      supabase: effectiveSupabase,
      currentUserId,
      scope: { type: 'department', departmentId: active.id },
    }).open();
  }

  closeSidebar();
}

// Messages' own badge -- unread direct_messages only now (department
// announcements have no read/unread concept, so they're never part of
// this count). Notifications' own badge is the separate
// refreshNotificationsBadge() below -- each icon counts only what it
// actually shows, instead of one shared combined number.
async function refreshInboxBadge() {
  const inboxUserId = getViewAsTarget()?.id || currentUserId;
  if (!inboxUserId) {
    inboxBadgeEl.classList.add('hidden');
    refreshAppBadgeTotal();
    return;
  }

  let count = 0;
  if (isViewingAs()) {
    ({ count } = await getEffectiveSupabase()
      .from('direct_messages').select('id', { count: 'exact', head: true }).eq('recipient_id', inboxUserId).is('read_at', null));
  } else {
    // Unread private + group messages + pending message requests (sql/175).
    const { data } = await supabase.rpc('my_unread_chat_count');
    count = data || 0;
  }

  inboxBadgeEl.textContent = count > 9 ? '9+' : String(count || 0);
  inboxBadgeEl.classList.toggle('hidden', !count);
  refreshAppBadgeTotal();
}

// Excludes any type the person has muted from in-app display
// (notification_preferences.in_app = false) -- a type they've turned
// off shouldn't still nag them via the unread count either.
async function refreshNotificationsBadge() {
  const userId = getViewAsTarget()?.id || currentUserId;
  if (!userId) {
    notificationsBadgeEl.classList.add('hidden');
    refreshAppBadgeTotal();
    return;
  }

  const effectiveSupabase = getEffectiveSupabase();
  const { data: muted } = await effectiveSupabase
    .from('notification_preferences').select('notification_type').eq('user_id', userId).eq('in_app', false);
  const mutedTypes = (muted || []).map((m) => m.notification_type);

  let query = effectiveSupabase.from('notifications').select('id', { count: 'exact', head: true }).eq('recipient_id', userId).is('read_at', null);
  if (mutedTypes.length > 0) query = query.not('type', 'in', `(${mutedTypes.join(',')})`);
  const { count } = await query;

  notificationsBadgeEl.textContent = count > 9 ? '9+' : String(count || 0);
  notificationsBadgeEl.classList.toggle('hidden', !count);
  refreshAppBadgeTotal();
}

// The OS-level PWA badge (navigator.setAppBadge) stays a single
// combined total across both icons -- there's no second app-icon
// badge to split it onto the way the in-app header has two.
async function refreshAppBadgeTotal() {
  const inboxCount = inboxBadgeEl.classList.contains('hidden') ? 0 : Number(inboxBadgeEl.textContent.replace('+', '')) || 0;
  const notificationsCount = notificationsBadgeEl.classList.contains('hidden') ? 0 : Number(notificationsBadgeEl.textContent.replace('+', '')) || 0;
  setAppBadgeCount(inboxCount + notificationsCount);
}

// The old Messages window: still used while "View as" is on (read-only
// look at someone else's inbox) and, for leaders, to message a whole
// department at once.
function openLegacyInbox() {
  const inboxUserId = getViewAsTarget()?.id || currentUserId;
  const modal = createInboxModal({ supabase: getEffectiveSupabase(), currentUserId: inboxUserId, onRead: refreshInboxBadge });
  modal.open();
}

// Messages (js/components/chatHub.js, sql/175): private chats, message
// requests, private groups, announcements. target: null | 'requests' |
// { type: 'dm' | 'group', id }.
function openChat(target = null) {
  if (!currentUserId) return;
  if (isViewingAs()) { openLegacyInbox(); return; }
  const isLeader = getMyDepartments().some((d) => d.role === 'admin' || d.role === 'secretary') || hasGlobalReach();
  const hub = createChatHub({
    supabase,
    currentUserId,
    onChange: refreshInboxBadge,
    openLegacyInbox: isLeader ? openLegacyInbox : null,
  });
  hub.open(target);
  closeSidebar();
}

inboxBtn.addEventListener('click', () => openChat());

helpBtn.addEventListener('click', () => {
  const modal = createAssistantModal({ supabase: getEffectiveSupabase(), currentUserId });
  modal.open();
  closeSidebar();
});

refreshBtn.addEventListener('click', async () => {
  if (!(await confirmLeaveIfProjecting())) return;
  if (hasUnsavedWork() && !(await confirmDialog({
    message: t('app.refreshConfirmUnsaved'),
    confirmLabel: t('app.refreshAnyway'),
  }))) return;
  window.location.reload();
});

// ---- Language switcher (top bar) ----
document.documentElement.lang = getLang();
applyStaticTranslations();

const topbarLangSelect = document.querySelector('#topbar-lang-select');

function updateLangSelect() {
  topbarLangSelect.value = getLang();
}

topbarLangSelect.addEventListener('change', () => setLang(topbarLangSelect.value));
updateLangSelect();

// ---- Night mode (top bar) ----
const topbarThemeToggle = document.querySelector('#topbar-theme-toggle');
const topbarThemeIconSun = document.querySelector('#topbar-theme-icon-sun');
const topbarThemeIconMoon = document.querySelector('#topbar-theme-icon-moon');

// The button shows what it switches TO (moon = "go dark", sun = "go
// light"), with the words next to it on wide screens and in the phone
// menu, since a bare sun/moon wasn't clear.
function updateThemeIcon() {
  const isDark = getTheme() === 'dark';
  const label = isDark ? t('theme.toLight') : t('theme.toDark');
  topbarThemeIconSun.classList.toggle('hidden', !isDark);
  topbarThemeIconMoon.classList.toggle('hidden', isDark);
  topbarThemeToggle.title = label;
  topbarThemeToggle.setAttribute('aria-label', label);
  const textEl = topbarThemeToggle.querySelector('[data-el="theme-label"]');
  if (textEl) textEl.textContent = label;
  document.querySelectorAll('[data-drawer-action="theme"]').forEach((chip) => {
    chip.textContent = `${isDark ? '☀️' : '🌙'} ${label}`;
  });
}

topbarThemeToggle.addEventListener('click', () => {
  setTheme(getTheme() === 'dark' ? 'light' : 'dark');
  updateThemeIcon();
});
updateThemeIcon();

onLangChange(() => {
  document.documentElement.lang = getLang();
  applyStaticTranslations();
  updateThemeIcon();
  updateLangSelect();
  renderAuthScreen(authScreenEl, { supabase });
  if (!passwordRecoveryEl.classList.contains('hidden')) {
    renderPasswordRecovery(passwordRecoveryEl, { supabase, onDone: () => supabase.auth.signOut() });
  }
  // The switcher's option labels and any "coming soon" department name
  // are built from t()/departmentLabel() at render time, not data-i18n.
  if (getMyDepartments().length > 0) {
    populateDepartmentSwitcher();
    applyActiveDepartment();
  } else {
    // applyActiveDepartment() (called above when there's at least one
    // department) already refreshes this — this covers the zero-
    // department case, where Church Rules is still on offer.
    updateSidebarToolsSelect();
  }
  updateRoleSwitcherUI();
  updateViewAsUI();
  updatePreviewAsMemberUI();
  // Dynamic tab content is generated with hardcoded strings, not
  // data-i18n attributes, so the visible tab needs a full re-render.
  if (currentTabName && lazyTabs[currentTabName]) lazyTabs[currentTabName]();
});

// Home and Tools both represent "no department active" now that the
// department switcher is a plain list rather than a <select> that used
// to fold a "Home" option into the same control (and, via its change
// handler, the same setActiveDepartmentKey(HOME_KEY) call). Clearing
// it here only re-renders the list's own highlighting
// (populateDepartmentSwitcher()) -- NOT the heavier
// applyActiveDepartment(), which has its own "no active department"
// branch that forces the tab back to super-home and would hijack a
// click on Tools into landing on Home instead.
const GLOBAL_ONLY_TARGETS = ['super-home', 'tools'];

tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    if (GLOBAL_ONLY_TARGETS.includes(tab.dataset.tabTarget) && !isHomeActive()) {
      setActiveDepartmentKey(HOME_KEY);
      populateDepartmentSwitcher();
    }
    activateTab(tab.dataset.tabTarget);
    closeSidebar();
  });
});

// ---- Mobile sidebar drawer ----
const sidebar = document.querySelector('#sidebar');
const sidebarBackdrop = document.querySelector('#sidebar-backdrop');
const menuOpenBtn = document.querySelector('#menu-open-btn');
const menuCloseBtn = document.querySelector('#menu-close-btn');

function openSidebar() {
  sidebar.classList.remove('-translate-x-full');
  sidebarBackdrop.classList.remove('hidden');
}

function closeSidebar() {
  sidebar.classList.add('-translate-x-full');
  sidebarBackdrop.classList.add('hidden');
}

menuOpenBtn.addEventListener('click', openSidebar);
menuCloseBtn.addEventListener('click', closeSidebar);
sidebarBackdrop.addEventListener('click', closeSidebar);

// ---- Mobile bottom tab bar ----
// Home reuses the real data-tab-target button (see the `tabs` click
// handler above), so it already shares styling/gating/click-handling
// with the sidebar's own version. The other four need their own
// wiring here since each one's actual destination depends on role
// and/or the currently active department, not a fixed tab name.

// Directory: a global-reach role (Super Admin/Pastor Admin/Church
// Secretary/etc.) gets the real cross-department Directory (same one
// Tools' own Directory tile opens); everyone else gets the roster for
// whichever department they're currently viewing -- same modal
// deptDashboard.js's own "Manage Roster" button opens, just triggered
// from here too instead of requiring a trip to that tab first.
document.querySelectorAll('[data-mobile-nav="directory"]').forEach((el) => el.addEventListener('click', () => {
  if (hasGlobalReach()) {
    openDirectory();
    return;
  }
  const active = getActiveDepartment();
  if (!active) return;
  createUserManagerModal({
    supabase: getEffectiveSupabase(),
    scope: { type: 'department', departmentId: active.id, departmentKey: active.key },
    currentUserId,
    title: t('nav.members'),
  }).open();
}));

// Schedule: jumps straight to whichever scheduling tab is correct for
// the active department (Choir's own vs. the shared dept-scheduling
// tab), reusing resolveLandingTab()'s existing Finance/Church Program
// exclusion (those two have no scheduling at all) rather than
// duplicating that check here.
document.querySelectorAll('[data-mobile-nav="schedule"]').forEach((el) => el.addEventListener('click', async () => {
  const active = getActiveDepartment();
  if (!active) {
    // On Home no department is active, so this used to do nothing.
    // Open the schedule of the department I serve in next, else my
    // first department, else the church calendar.
    closeSidebar();
    let key = null;
    try {
      const { data } = await getEffectiveSupabase().rpc('get_my_upcoming_services', { p_limit: 1 });
      key = data?.[0]?.department_key || null;
    } catch { /* fall through */ }
    const mine = getMyDepartments().filter((d) => d.key !== 'church_program');
    if (!key || !mine.some((d) => d.key === key)) key = mine[0]?.key || null;
    if (key) window.dispatchEvent(new CustomEvent('app:open-department-schedule', { detail: { key } }));
    else window.dispatchEvent(new CustomEvent('app:open-tab', { detail: { tab: 'calendar' } }));
    return;
  }
  const isChoir = active.key === 'choir';
  activateTab(resolveLandingTab('scheduling', active, isChoir) || (isChoir ? 'dashboard' : 'dept-dashboard'));
  closeSidebar();
}));

// Quick Access: opens quick-access-dialog (defined above, near the
// Account dialog it's modeled on) -- VPD Academy, Service Program,
// Budget (department leadership only), and the active department's
// Dashboard.
document.querySelectorAll('[data-mobile-nav="quick-access"]').forEach((el) => el.addEventListener('click', () => { closeSidebar(); openQuickAccess(); }));

// Settings: the Tools tab, for everyone -- not just global-reach roles
// (unlike the sidebar's own Tools nav entry, which stays admin-only;
// see toolsPage.js's "My Account" category for what an ordinary member
// finds here: profile, church rules, change password, etc.).
document.querySelectorAll('[data-mobile-nav="settings"]').forEach((el) => el.addEventListener('click', () => {
  if (!isHomeActive()) {
    setActiveDepartmentKey(HOME_KEY);
    populateDepartmentSwitcher();
  }
  activateTab('tools');
  closeSidebar();
}));

// Menu: the bottom bar's last slot opens the same drawer as the
// header's hamburger. Theme and Help live in that drawer on phones
// (the header only has room for them on desktop), and just forward to
// the header's own buttons so there is one code path for each.
document.querySelectorAll('[data-mobile-nav="menu"]').forEach((el) => el.addEventListener('click', openSidebar));
document.querySelectorAll('[data-drawer-action]').forEach((el) => el.addEventListener('click', () => {
  closeSidebar();
  document.querySelector(el.dataset.drawerAction === 'theme' ? '#topbar-theme-toggle' : '#help-btn')?.click();
}));

// ---- Home page shortcuts (js/components/homeFeed.js) ----
// Home's quick actions and "Mon prochain service" can't import app.js
// (it imports them), so they ask for navigation with window events.
// A tab that the sidebar shows as a button is opened by clicking that
// button, so it keeps the exact same gating and department handling.
window.addEventListener('app:open-tab', (e) => {
  const tab = e.detail?.tab;
  if (!tab) return;
  const navBtn = document.querySelector(`#sidebar [data-tab-target="${tab}"]`);
  if (navBtn) navBtn.click();
  else activateTab(tab);
  window.scrollTo({ top: 0 });
});
window.addEventListener('app:open-department-schedule', async (e) => {
  const key = e.detail?.key;
  if (!key) return;
  await handleDepartmentSwitch(key);
  const active = getActiveDepartment();
  if (!active || active.key !== key) return;
  const isChoir = active.key === 'choir';
  activateTab(resolveLandingTab('scheduling', active, isChoir) || (isChoir ? 'dashboard' : 'dept-dashboard'));
  window.scrollTo({ top: 0 });
});

// ---- Auth gating ----
const authScreenEl = document.querySelector('#auth-screen');
const appShellEl = document.querySelector('#app-shell');
const passwordRecoveryEl = document.querySelector('#password-recovery-screen');
const signOutBtn = document.querySelector('#sign-out-btn');

renderAuthScreen(authScreenEl, { supabase });

let currentUserId = null;
// True from the moment a PASSWORD_RECOVERY event arrives until the member
// either sets a new password or signs out. Guards against the initial
// getSession() check (which sees the same recovery session as a normal
// login) racing the recovery screen and bouncing them into the app.
let isRecovering = false;

function showPasswordRecovery() {
  isRecovering = true;
  authScreenEl.classList.add('hidden');
  appShellEl.classList.add('hidden');
  passwordRecoveryEl.classList.remove('hidden');
  renderPasswordRecovery(passwordRecoveryEl, {
    supabase,
    onDone: () => { isRecovering = false; supabase.auth.signOut(); },
  });
}

// ---- Staying signed in ----
// Users stay signed in on a device until they sign out on purpose (menu
// → Sign out, or My profile → Sign out everywhere). persistSession and
// autoRefreshToken in supabaseClient.js keep renewing the session; there
// is no weekly "Still there?" check any more. The old per-device
// timestamp is removed so it doesn't linger in storage.
localStorage.removeItem('choir-hub-session-started-at');

// Deep-link support for a shared link/QR code (?open=<tab>&dept=<key>)
// — the Headcount Tally tool's "Share Link" button encodes one of
// these so scanning it, once signed in, lands straight on the right
// department's tool instead of wherever normal landing logic would
// otherwise choose. Only consulted once per page load (the query
// string is stripped from the URL afterward) so a later refresh in
// the same tab doesn't keep re-applying it over whatever the user has
// since navigated to themselves.
async function applyDeepLinkFromUrl() {
  const params = new URLSearchParams(window.location.search);
  if (!params.get('open') && !params.get('panel')) return;
  await applyDeepLink(params);
  history.replaceState(null, '', window.location.pathname + window.location.hash);
}

// Opens ?open=<tab>[&dept=<key>][&date=YYYY-MM-DD][&focus=<id>] --
// from the address bar, a tapped notification in the list
// (notificationsModal.js) or a tapped phone alert (sw.js). date/focus
// then scroll to that day or item and highlight it.
async function applyDeepLink(params) {
  const openTab = params.get('open');
  const panel = params.get('panel');
  if (!openTab && !panel) return;
  // A course card on the church website links here with &course=<id>;
  // training.js opens that course (read once, then removed).
  const courseId = params.get('course');
  if (openTab === 'training' && /^[0-9a-f-]{36}$/i.test(courseId || '')) {
    try { sessionStorage.setItem('vpd-open-course', courseId); } catch { /* storage blocked */ }
    loadedTabs.delete('training');
  }

  const deptKey = params.get('dept');
  if (deptKey && getMyDepartments().some((d) => d.key === deptKey)) {
    await handleDepartmentSwitch(deptKey);
  }
  if (openTab === 'surveys' && /^[0-9a-f-]{36}$/i.test(params.get('focus') || '')) {
    focusSurvey(params.get('focus'));
    loadedTabs.delete('surveys');
    activateTab('surveys');
    return;
  }
  if (lazyTabs[openTab]) {
    // Force a fresh render so the item that changed is really there.
    if (params.get('date') || params.get('focus') || panel) loadedTabs.delete(openTab);
    activateTab(openTab);
  }
  const date = params.get('date');
  const focus = params.get('focus');
  if (panel) { openDeepLinkPanel(panel, { focus }); return; }
  if (/^\d{4}-\d{2}-\d{2}$/.test(date || '') || /^[0-9a-f-]{36}$/i.test(focus || '')) {
    focusDeepLinkTarget({ date, focus });
  }
}

// &panel=<name> from a notification (sql/196): opens the list where the
// request is handled -- the prayer queue, pastor meeting requests, the
// newcomer follow-up list, reimbursements -- or scrolls to a section of
// the tab that just opened (data-deeplink="<name>": approvals, fund-requests).
function isAnyDeptAdmin() {
  return ['admin', 'super_admin'].includes(getActiveDepartment()?.role) || getMyDepartments().some((d) => d.role === 'admin');
}

function openDeepLinkPanel(panel, { focus } = {}) {
  const supabase = getEffectiveSupabase();
  const focusId = /^[0-9a-f-]{36}$/i.test(focus || '') ? focus : null;
  if (panel === 'prayer-queue') { createPrayerRequestQueueModal({ supabase }).open(); return; }
  if (panel === 'pastor-meetings') { createPastorMeetingQueueModal({ supabase }).open(); return; }
  if (panel === 'reimbursements') { createReimbursementInboxModal({ supabase, adminUserId: currentUserId }).open(); return; }
  if (panel === 'guest-cases') {
    const active = getActiveDepartment();
    const pastoral = PASTORAL_TEAM_ROLES.includes(getGlobalRole()) && !isActingAsStandardUser();
    createGuestOnboardingModal({
      supabase,
      currentUserId,
      // Department admins see every visitor (sql/197); a member who is
      // only in charge of some sees just those.
      // Anyone can now be put in charge (sql/201): someone who is not an
      // admin and has no department open sees just their own newcomers.
      scope: pastoral ? { type: 'pastoral' }
        : !active ? (isAnyDeptAdmin() ? { type: 'pastoral' } : { type: 'mine', canAssign: false })
        : { type: 'department', departmentId: active.id, all: isAnyDeptAdmin(), canAssign: isAnyDeptAdmin() || ['secretary'].includes(active.role) },
      focusId,
    }).open();
    return;
  }
  const started = Date.now();
  const tick = () => {
    const el = document.querySelector(`[data-deeplink="${CSS.escape(panel)}"]`);
    if (el && el.offsetParent) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('ring-4', 'ring-amber-400', 'ring-offset-2', 'transition');
      setTimeout(() => el.classList.remove('ring-4', 'ring-amber-400', 'ring-offset-2'), 4000);
      return;
    }
    if (Date.now() - started < 6000) setTimeout(tick, 250);
  };
  setTimeout(tick, 300);
}

window.addEventListener('cop:open-link', (e) => {
  try {
    const url = new URL(String(e.detail || ''), window.location.href);
    if (url.pathname.endsWith('live.html')) { window.location.href = url.href; return; }
    const chat = url.searchParams.get('chat');
    if (chat && !url.searchParams.get('open')) { window.__copOpenChatHandler?.(parseChatTarget(chat)); return; }
    applyDeepLink(url.searchParams);
  } catch { /* bad link: stay where we are */ }
});

// Waits (up to ~6s) for the tab to render, then scrolls to the exact
// item (data-focus-id) or the first thing on that date and flashes it.
function focusDeepLinkTarget({ date, focus }) {
  const dateTexts = date ? dateVariants(date) : [];
  const started = Date.now();
  const tick = () => {
    const panel = document.querySelector('[data-tab-panel]:not(.hidden), main') || document.body;
    let el = focus ? panel.querySelector(`[data-focus-id="${CSS.escape(focus)}"]`) : null;
    if (!el && date) el = panel.querySelector(`[data-date="${CSS.escape(date)}"]`);
    if (!el && dateTexts.length) el = findElementWithText(panel, dateTexts);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('ring-4', 'ring-amber-400', 'ring-offset-2', 'rounded-lg', 'transition');
      setTimeout(() => el.classList.remove('ring-4', 'ring-amber-400', 'ring-offset-2'), 4000);
      return;
    }
    if (Date.now() - started < 6000) setTimeout(tick, 250);
  };
  setTimeout(tick, 300);
}

function dateVariants(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const out = [iso, `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`];
  ['fr-CA', 'en-CA'].forEach((loc) => {
    out.push(dt.toLocaleDateString(loc, { day: 'numeric', month: 'long' }));
    out.push(dt.toLocaleDateString(loc, { month: 'short', day: 'numeric' }));
  });
  return [...new Set(out)];
}

function findElementWithText(root, texts) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const value = node.nodeValue.toLowerCase();
    if (!node.parentElement?.offsetParent) continue;
    if (texts.some((tx) => value.includes(tx.toLowerCase()))) {
      // Highlight the item's card, not just the date text.
      return node.parentElement.closest('.border, li, tr, article') || node.parentElement;
    }
  }
  return null;
}

async function showApp(session, { isFreshSignIn = false } = {}) {
  if (session?.user?.id) noteSignedInUser(session.user.id);
  if (isRecovering) return;

  passwordRecoveryEl.classList.add('hidden');
  authScreenEl.classList.add('hidden');
  appShellEl.classList.remove('hidden');

  // A different user signed in than last time — clear cached tab content
  // so scheduling/songbook re-fetch under the new identity.
  if (currentUserId !== session.user.id) {
    loadedTabs = new Set();
    currentUserId = session.user.id;
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, role, removed_at')
    .eq('id', session.user.id)
    .single();

  // Someone a Super Admin removed from the church entirely (see
  // remove_user_from_church in sql/030) keeps their profiles row and
  // Supabase Auth account (avoids cascade-deleting content they authored),
  // but must be blocked from the app itself — this is the client-side
  // half of that gate.
  if (profile?.removed_at) {
    appShellEl.classList.add('hidden');
    window.alert(t('auth.accountRemoved'));
    await supabase.auth.signOut({ scope: 'global' });
    return;
  }

  const displayName = profile?.full_name || session.user.email;
  forEachNavGroup('current-user-name', (el) => { el.textContent = displayName; });
  forEachNavGroup('current-user-initials', (el) => { el.textContent = getInitials(displayName); });

  // Loaded before anything that renders a nav/department label, so
  // renames from menuCustomizer.js are in effect on first paint, not
  // just after a re-render.
  await loadLabelOverrides();
  await loadAppTheme();
  await loadChurchBranding();
  await loadMyDepartments(session.user.id);
  await loadSchoolAdminStatus(session.user.id);
  await loadSiteAdminStatus();

  // A fresh sign-in (not a page-refresh session restore) always resets
  // a global-role holder to Super Admin Mode and their Home console —
  // "upon login" per the routing requirement, not "on every page load."
  // setActingAsStandardUser(false) also calls goHome() internally.
  if (isFreshSignIn && getGlobalRole()) setActingAsStandardUser(false);

  // Seed from the last tab this browser was actually viewing, but only on
  // a fresh page load (currentTabName still at its module-load default) --
  // a later showApp() call in the same session (e.g. after a token
  // refresh) must never clobber a tab the user has since navigated to.
  // resolveLandingTab()'s existing context guards (TAB_KIND_MAP, the
  // uniform/dept-scheduling exclusions) still apply to this value exactly
  // as they do to an in-session department switch, so a stored tab that's
  // invalid for the department being landed on here is never restored.
  if (currentTabName === null) currentTabName = localStorage.getItem(TAB_STORAGE_KEY);

  populateDepartmentSwitcher();
  applyActiveDepartment();
  await applyDeepLinkFromUrl();
  // Count of things given to me (My tasks, sql/199) on the menu.
  refreshMyTasksBadge().catch(() => {});
  updateRoleSwitcherUI();
  updateViewAsUI();
  updatePreviewAsMemberUI();
  updateMemberActionsUI();
  refreshInboxBadge();
  refreshNotificationsBadge();
  checkSpecialProgramPopup(supabase);
  initLiveBanner();
  // Pop-up for new notifications while the app is open, and the offer
  // to turn on phone notifications (js/components/notificationAlerts.js).
  initNotificationAlerts({
    supabase,
    userId: currentUserId,
    onNew: refreshNotificationsBadge,
    onOpen: openNotificationsList,
    onMessage: refreshInboxBadge,
    onOpenChat: openChat,
  });
}

// Shown right after a genuine sign-in (not a page reload restoring an
// existing session) — the real app renders underneath in the
// background so the wait doesn't add to actual load time, then the
// overlay fades away to reveal it. Only shown the very first time this
// browser ever signs in (tracked via HAS_WELCOMED_KEY); every sign-in
// after that skips straight to the app with no delay at all.
const SPLASH_MIN_DURATION_MS = 1100;
const HAS_WELCOMED_KEY = 'choir-hub-has-welcomed';

async function showSplashThenApp(session) {
  if (localStorage.getItem(HAS_WELCOMED_KEY)) {
    await showApp(session, { isFreshSignIn: true });
    return;
  }
  localStorage.setItem(HAS_WELCOMED_KEY, '1');

  loginSplashEl.classList.remove('hidden', 'opacity-0');
  loginSplashEl.classList.add('flex');

  await Promise.all([
    showApp(session, { isFreshSignIn: true }),
    new Promise((resolve) => setTimeout(resolve, SPLASH_MIN_DURATION_MS)),
  ]);

  loginSplashEl.classList.add('opacity-0');
  setTimeout(() => {
    loginSplashEl.classList.add('hidden');
    loginSplashEl.classList.remove('flex');
  }, 700);
}

function showAuth() {
  clearOfflineData();
  currentUserId = null;
  stopNotificationAlerts();
  isRecovering = false;
  stopViewAs();
  passwordRecoveryEl.classList.add('hidden');
  appShellEl.classList.add('hidden');
  authScreenEl.classList.remove('hidden');
  forEachNavGroup('members-nav', (el) => el.classList.add('hidden'));
  departmentSwitcherWrapEl.classList.add('hidden');
  forEachNavGroup('view-as-wrap', (el) => el.classList.add('hidden'));
  viewAsBannerEl.classList.add('hidden');
  forEachNavGroup('preview-as-member-wrap', (el) => el.classList.add('hidden'));
  forEachNavGroup('role-switcher-wrap', (el) => el.classList.add('hidden'));
  inboxBtn.classList.add('hidden');
  inboxBadgeEl.classList.add('hidden');
  notificationsBadgeEl.classList.add('hidden');
  sidebarToolsSelect.innerHTML = '<option value=""></option>';
  headerNewMemberBtn.classList.add('hidden');
  headerNewMemberBtn.classList.remove('flex');
  setAppBadgeCount(0);
}

supabase.auth.getSession().then(({ data: { session }, error }) => {
  if (error) console.error('Supabase session check failed:', error.message);
  if (session) showApp(session); else showAuth();
});

initVersionCheck();

// supabase-js can fire a 'SIGNED_IN' event for reasons that have
// nothing to do with a real, interactive login -- confirmed (via
// console.trace on a live reproduction) that its own internal
// visibilitychange handling re-notifies 'SIGNED_IN' every time this tab
// regains focus, as long as the stored session is still valid. Event
// name alone can't distinguish that from a genuine sign-in, so
// markInteractiveSignIn()/consumeInteractiveSignIn() (js/utils/
// authIntent.js) tag the real ones explicitly instead of guessing from
// firing order -- only a SIGNED_IN that was actually preceded by this
// tab's own signUp()/signInWithPassword() call is ever treated as a
// fresh sign-in (see showApp()'s isFreshSignIn, which resets a
// global-role holder to Home -- exactly what must NOT happen on a
// plain tab switch).
supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY') {
    showPasswordRecovery();
    return;
  }
  if (!session) {
    showAuth();
    return;
  }
  if (event === 'SIGNED_IN' && consumeInteractiveSignIn()) {
    showSplashThenApp(session);
  } else {
    showApp(session);
  }
});

signOutBtn.addEventListener('click', () => supabase.auth.signOut());
signOutBtnDesktop.addEventListener('click', () => supabase.auth.signOut());
