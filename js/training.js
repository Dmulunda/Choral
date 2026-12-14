// Training tab entry point (VPD Academy) — "My Courses" and
// "Announcements" for everyone, plus "Manage Courses" / "Approvals" /
// "Access & Progress" for School Admins (who can also take courses
// themselves, hence sub-tabs rather than an either/or).
// Announcements (sql/193, courseAnnouncements.js) are per course; the
// tab shows how many arrived since the last visit. A course's own page
// shows its latest ones and can open this tab filtered to it
// ('vpd:course-announcements' event).
// A link from the church website (index.html?open=training&course=<id>,
// stored by app.js as sessionStorage 'vpd-open-course') opens that
// course in My Courses: straight into it when enrolled, otherwise
// highlighted with its Request Access button.
import { getEffectiveSupabase } from './departments.js';
import { getIsSchoolAdmin } from './schoolAdmin.js';
import { renderCourseBuilder } from './components/courseBuilder.js';
import { renderCourseCatalog } from './components/courseCatalog.js';
import { renderCourseApprovalQueue } from './components/courseApprovalQueue.js';
import { renderCourseAccessReport } from './components/courseAccessReport.js';
import { renderAnnouncementsPage, unseenAnnouncementCount } from './components/courseAnnouncements.js';
import { t } from './i18n.js';

export async function renderTrainingTab() {
  const supabase = getEffectiveSupabase();
  const container = document.querySelector('#training-content');
  container.innerHTML = `<p class="text-slate-500">${t('common.loading')}</p>`;

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    container.innerHTML = `<p class="text-slate-500">${t('scheduling.pleaseSignIn')}</p>`;
    return;
  }

  const isSchoolAdmin = getIsSchoolAdmin();
  const tabs = [
    ['catalog', t('courses.myCourses')],
    ['announcements', `📣 ${t('courseAnn.title')}`],
    ...(isSchoolAdmin ? [['manage', t('courses.manageTitle')], ['approvals', t('courses.approvalsTab')], ['access', t('courses.accessTab')]] : []),
  ];

  container.innerHTML = `
    <div class="flex gap-2 mb-4 overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0" role="tablist">
      ${tabs.map(([key, label]) => `<button type="button" role="tab" data-tab="${key}" class="shrink-0 whitespace-nowrap px-3 py-1.5 rounded-lg text-sm font-medium inline-flex items-center gap-1.5">${label}${key === 'announcements' ? '<span data-el="ann-badge" class="hidden min-w-[1.25rem] h-5 px-1.5 rounded-full bg-rose-600 text-white text-xs leading-5 text-center"></span>' : ''}</button>`).join('')}
    </div>
    <div data-el="body"></div>`;

  const bodyEl = container.querySelector('[data-el="body"]');
  const badge = container.querySelector('[data-el="ann-badge"]');

  function activate(tab, opts = {}) {
    container.querySelectorAll('[data-tab]').forEach((btn) => {
      const active = btn.dataset.tab === tab;
      btn.setAttribute('aria-selected', String(active));
      btn.classList.toggle('bg-indigo-600', active);
      btn.classList.toggle('text-white', active);
      btn.classList.toggle('text-slate-600', !active);
      btn.classList.toggle('hover:bg-slate-100', !active);
    });
    if (tab === 'catalog') renderCourseCatalog(bodyEl, { supabase, currentUserId: user.id, focusCourseId: opts.courseId });
    else if (tab === 'announcements') {
      badge.classList.add('hidden');
      renderAnnouncementsPage(bodyEl, { supabase, currentUserId: user.id, isSchoolAdmin, courseId: opts.courseId || '' });
    } else if (tab === 'manage') renderCourseBuilder(bodyEl, { supabase, currentUserId: user.id });
    else if (tab === 'approvals') renderCourseApprovalQueue(bodyEl, { supabase });
    else renderCourseAccessReport(bodyEl, { supabase });
  }

  container.querySelectorAll('[data-tab]').forEach((btn) => btn.addEventListener('click', () => activate(btn.dataset.tab)));
  bodyEl.addEventListener('vpd:course-announcements', (e) => activate('announcements', { courseId: e.detail?.courseId }));

  let fromWebsite = null;
  try {
    fromWebsite = sessionStorage.getItem('vpd-open-course');
    sessionStorage.removeItem('vpd-open-course');
  } catch { /* storage blocked */ }
  activate('catalog', { courseId: fromWebsite || undefined });

  unseenAnnouncementCount(supabase).then((n) => {
    if (!n || badge.closest('[aria-selected="true"]')) return;
    badge.textContent = n > 9 ? '9+' : String(n);
    badge.classList.remove('hidden');
  });
}
