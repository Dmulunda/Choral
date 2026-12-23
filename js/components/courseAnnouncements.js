// VPD Academy announcements, per course (sql/193).
//
// renderAnnouncementsPage(): the Training page's "Announcements" tab.
//   Everyone sees the announcements of their courses that are meant for
//   them (RLS: approved enrollment, and audience "everyone" or chosen),
//   filtered by course, pinned first, with a "New" mark since their last
//   visit. School admins see every announcement, who it is for, and can
//   post (post_course_announcement(): for everyone who has access to the
//   course, or only for people chosen among them; each of them gets a
//   notification), edit the title / message / pin, and delete.
// renderCourseAnnouncementsPanel(): the latest announcements of one
//   course, shown at the top of the course (coursePlayer.js).
// unseenAnnouncementCount(): for the badge on the tab.
import { confirmDialog } from './confirmDialog.js';
import { attachmentFieldHtml, wireAttachmentField, uploadAttachment, attachmentLinkHtml, wireAttachmentLinks, removeAttachment } from '../utils/attachments.js';
import { t, appLocale } from '../i18n.js';

const SEEN_KEY = 'vpd-course-ann-seen';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmt = (iso) => new Date(iso).toLocaleString(appLocale(), { dateStyle: 'medium', timeStyle: 'short' });
const lastSeen = () => { try { return localStorage.getItem(SEEN_KEY) || ''; } catch { return ''; } };
const markSeen = () => { try { localStorage.setItem(SEEN_KEY, new Date().toISOString()); } catch { /* storage blocked */ } };

export async function unseenAnnouncementCount(supabase) {
  const since = lastSeen();
  let q = supabase.from('course_announcements').select('id', { count: 'exact', head: true });
  if (since) q = q.gt('created_at', since);
  const { count, error } = await q;
  return error ? 0 : count || 0;
}

export function renderAnnouncementsPage(container, { supabase, currentUserId, isSchoolAdmin, courseId = '' }) {
  let courses = [];
  let filter = courseId;
  const seenBefore = lastSeen();

  start();

  async function start() {
    container.innerHTML = `<p class="text-sm text-slate-500">${t('common.loading')}</p>`;
    if (isSchoolAdmin) {
      const { data, error } = await supabase.from('courses').select('id, title, published').order('title');
      if (error) { fail(error); return; }
      courses = data || [];
    } else {
      const { data: mine, error } = await supabase.from('course_enrollments').select('course_id').eq('user_id', currentUserId).eq('status', 'approved');
      if (error) { fail(error); return; }
      const ids = (mine || []).map((e) => e.course_id);
      const { data } = ids.length ? await supabase.from('courses').select('id, title, published').in('id', ids).order('title') : { data: [] };
      courses = data || [];
    }
    container.innerHTML = `
      <div class="flex flex-wrap items-center gap-2 mb-4">
        <h2 class="text-lg font-semibold flex-1 min-w-[10rem]">${t('courseAnn.title')}</h2>
        <label class="sr-only" for="ann-filter">${t('courseAnn.course')}</label>
        <select id="ann-filter" data-el="filter" class="h-10 border border-slate-300 rounded-lg px-3 text-sm bg-white max-w-[16rem]">
          <option value="">${t('courseAnn.allCourses')}</option>
          ${courses.map((c) => `<option value="${c.id}" ${c.id === filter ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}
        </select>
        ${isSchoolAdmin ? `<button type="button" data-action="new" class="h-10 px-4 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700">${t('courseAnn.new')}</button>` : ''}
      </div>
      <div data-el="composer"></div>
      <div data-el="list" class="flex flex-col gap-3"></div>`;
    container.querySelector('[data-el="filter"]').addEventListener('change', (e) => { filter = e.target.value; loadList(); });
    container.querySelector('[data-action="new"]')?.addEventListener('click', () => openComposer());
    await loadList();
    markSeen();
  }

  function fail(error) {
    container.innerHTML = `<p class="text-sm text-rose-600">${esc(t('courseAnn.loadFailed', { message: error.message }))}</p>`;
  }

  async function loadList() {
    const listEl = container.querySelector('[data-el="list"]');
    listEl.innerHTML = `<p class="text-sm text-slate-500">${t('common.loading')}</p>`;
    wireAttachmentLinks(listEl, supabase);
    const query = (cols) => {
      let q = supabase.from('course_announcements').select(cols)
        .order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(200);
      if (filter) q = q.eq('course_id', filter);
      return q;
    };
    const BASE = 'id, course_id, title, body, audience, pinned, created_by, created_at, updated_at';
    let { data: rows, error } = await query(`${BASE}, attachment_path, attachment_name`);
    if (error && /attachment/.test(error.message)) ({ data: rows, error } = await query(BASE));
    if (error) { listEl.innerHTML = `<p class="text-sm text-rose-600">${esc(t('courseAnn.loadFailed', { message: error.message }))}</p>`; return; }
    if (!rows?.length) {
      listEl.innerHTML = `<p class="text-sm text-slate-500 bg-white rounded-xl shadow p-4 sm:p-6">${t(isSchoolAdmin ? 'courseAnn.emptyAdmin' : (courses.length ? 'courseAnn.empty' : 'courseAnn.noCourses'))}</p>`;
      return;
    }
    const recipientsBy = new Map();
    if (isSchoolAdmin) {
      const selectedIds = rows.filter((r) => r.audience === 'selected').map((r) => r.id);
      if (selectedIds.length) {
        const { data: rec } = await supabase.from('course_announcement_recipients').select('announcement_id, user_id').in('announcement_id', selectedIds);
        (rec || []).forEach((r) => { if (!recipientsBy.has(r.announcement_id)) recipientsBy.set(r.announcement_id, []); recipientsBy.get(r.announcement_id).push(r.user_id); });
      }
    }
    const people = [...new Set([...rows.map((r) => r.created_by), ...[...recipientsBy.values()].flat()].filter(Boolean))];
    const { data: profs } = people.length ? await supabase.from('profiles').select('id, full_name').in('id', people) : { data: [] };
    const nameOf = new Map((profs || []).map((p) => [p.id, p.full_name || '—']));
    const titleOf = new Map(courses.map((c) => [c.id, c.title]));

    listEl.innerHTML = '';
    rows.forEach((a) => listEl.appendChild(card(a, { nameOf, titleOf, recipients: recipientsBy.get(a.id) || [] })));
  }

  function card(a, { nameOf, titleOf, recipients }) {
    const el = document.createElement('article');
    el.className = `bg-white rounded-xl shadow p-4 sm:p-5 ${a.pinned ? 'ring-2 ring-amber-300' : ''}`;
    el.dataset.el = 'announcement';
    const isNew = seenBefore && a.created_at > seenBefore;
    const who = a.audience === 'all' ? t('courseAnn.forEveryone')
      : t('courseAnn.forSome', { n: recipients.length, names: recipients.map((id) => nameOf.get(id) || '—').slice(0, 6).join(', ') + (recipients.length > 6 ? '…' : '') });
    el.innerHTML = `
      <div class="flex flex-wrap items-center gap-2 mb-1 text-xs">
        <span class="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold">${esc(titleOf.get(a.course_id) || '')}</span>
        ${a.pinned ? `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">📌 ${t('courseAnn.pinned')}</span>` : ''}
        ${isNew ? `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold">${t('courseAnn.newBadge')}</span>` : ''}
        ${isSchoolAdmin && a.audience === 'selected' ? `<span class="px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 font-semibold">🔒 ${t('courseAnn.private')}</span>` : ''}
      </div>
      <h3 class="text-base font-bold text-slate-800">${esc(a.title)}</h3>
      <p class="text-xs text-slate-500 mb-2">${esc(fmt(a.created_at))}${a.created_by ? ` · ${esc(nameOf.get(a.created_by) || '')}` : ''}</p>
      ${a.body ? `<p class="text-sm text-slate-700 whitespace-pre-line break-words">${esc(a.body)}</p>` : ''}
      ${attachmentLinkHtml(a.attachment_name, a.attachment_path)}
      ${isSchoolAdmin ? `<p class="text-xs text-slate-500 mt-3">👥 ${esc(who)}</p>
        <div class="flex gap-3 mt-2">
          <button type="button" data-action="edit" class="h-9 text-sm font-medium text-indigo-600 hover:text-indigo-800">${t('courseAnn.edit')}</button>
          <button type="button" data-action="delete" class="h-9 text-sm font-medium text-rose-600 hover:text-rose-800">${t('courseAnn.delete')}</button>
        </div>` : ''}`;
    el.querySelector('[data-action="delete"]')?.addEventListener('click', async () => {
      if (!(await confirmDialog({ message: t('courseAnn.confirmDelete', { title: a.title }) }))) return;
      const { error } = await supabase.from('course_announcements').delete().eq('id', a.id);
      if (error) { window.alert(t('courseAnn.saveFailed', { message: error.message })); return; }
      removeAttachment(supabase, a.attachment_path);
      loadList();
    });
    el.querySelector('[data-action="edit"]')?.addEventListener('click', () => editInPlace(el, a));
    return el;
  }

  function editInPlace(el, a) {
    el.innerHTML = `
      <label class="block mb-2"><span class="block text-sm font-semibold text-slate-700 mb-1">${t('courseAnn.fieldTitle')}</span>
        <input type="text" data-f="title" maxlength="200" value="${esc(a.title)}" class="w-full h-10 border border-slate-300 rounded-lg px-3 text-sm"></label>
      <label class="block mb-2"><span class="block text-sm font-semibold text-slate-700 mb-1">${t('courseAnn.fieldBody')}</span>
        <textarea data-f="body" rows="6" maxlength="10000" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm">${esc(a.body)}</textarea></label>
      <label class="inline-flex items-center gap-2 text-sm mb-3"><input type="checkbox" data-f="pinned" ${a.pinned ? 'checked' : ''} class="w-4 h-4"> ${t('courseAnn.pin')}</label>
      <p class="text-xs text-slate-500 mb-3">${t('courseAnn.audienceFixed')}</p>
      <div class="flex gap-2"><button type="button" data-action="save" class="h-10 px-4 rounded-lg bg-indigo-600 text-white text-sm font-semibold">${t('courseAnn.save')}</button>
        <button type="button" data-action="cancel" class="h-10 px-4 rounded-lg border border-slate-300 text-sm">${t('courseAnn.cancel')}</button></div>
      <p data-el="msg" class="text-sm mt-2"></p>`;
    el.querySelector('[data-action="cancel"]').addEventListener('click', loadList);
    el.querySelector('[data-action="save"]').addEventListener('click', async () => {
      const title = el.querySelector('[data-f="title"]').value.trim();
      if (!title) { el.querySelector('[data-el="msg"]').textContent = t('courseAnn.needTitle'); return; }
      const { error } = await supabase.from('course_announcements').update({
        title, body: el.querySelector('[data-f="body"]').value, pinned: el.querySelector('[data-f="pinned"]').checked, updated_at: new Date().toISOString(),
      }).eq('id', a.id);
      if (error) { el.querySelector('[data-el="msg"]').className = 'text-sm mt-2 text-rose-600'; el.querySelector('[data-el="msg"]').textContent = t('courseAnn.saveFailed', { message: error.message }); return; }
      loadList();
    });
  }

  function openComposer() {
    const box = container.querySelector('[data-el="composer"]');
    let students = [];
    box.innerHTML = `
      <form data-el="form" class="bg-white rounded-xl shadow p-4 sm:p-5 mb-4" novalidate>
        <h3 class="text-base font-bold mb-3">${t('courseAnn.newTitle')}</h3>
        <label class="block mb-3"><span class="block text-sm font-semibold text-slate-700 mb-1">${t('courseAnn.course')}</span>
          <select data-f="course" required class="w-full h-10 border border-slate-300 rounded-lg px-3 text-sm bg-white">
            <option value="">${t('courseAnn.chooseCourse')}</option>
            ${courses.map((c) => `<option value="${c.id}" ${c.id === filter ? 'selected' : ''}>${esc(c.title)}${c.published ? '' : ` (${t('courses.draft')})`}</option>`).join('')}
          </select></label>
        <label class="block mb-3"><span class="block text-sm font-semibold text-slate-700 mb-1">${t('courseAnn.fieldTitle')}</span>
          <input type="text" data-f="title" maxlength="200" class="w-full h-10 border border-slate-300 rounded-lg px-3 text-sm"></label>
        <label class="block mb-3"><span class="block text-sm font-semibold text-slate-700 mb-1">${t('courseAnn.fieldBody')}</span>
          <textarea data-f="body" rows="6" maxlength="10000" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"></textarea></label>
        <div class="mb-3">${attachmentFieldHtml(t('announcements.attach'))}</div>
        <fieldset class="mb-3">
          <legend class="text-sm font-semibold text-slate-700 mb-1">${t('courseAnn.whoSees')}</legend>
          <label class="flex items-center gap-2 text-sm min-h-[40px]"><input type="radio" name="ann-aud" value="all" checked class="w-4 h-4"> <span data-el="all-label">${t('courseAnn.audAll', { n: '…' })}</span></label>
          <label class="flex items-center gap-2 text-sm min-h-[40px]"><input type="radio" name="ann-aud" value="selected" class="w-4 h-4"> ${t('courseAnn.audSome')}</label>
          <div data-el="people" class="hidden mt-2 border border-slate-200 rounded-lg p-3">
            <div class="flex flex-wrap gap-2 mb-2">
              <input type="search" data-f="search" placeholder="${esc(t('courseAnn.search'))}" class="flex-1 min-w-[10rem] h-10 border border-slate-300 rounded-lg px-3 text-sm">
              <button type="button" data-action="all" class="h-10 px-3 rounded-lg border border-slate-300 text-sm">${t('courseAnn.selectAll')}</button>
              <button type="button" data-action="none" class="h-10 px-3 rounded-lg border border-slate-300 text-sm">${t('courseAnn.selectNone')}</button>
            </div>
            <p data-el="picked" class="text-xs text-slate-500 mb-2"></p>
            <ul data-el="people-list" class="list-none m-0 p-0 max-h-64 overflow-y-auto divide-y divide-slate-100"></ul>
          </div>
        </fieldset>
        <label class="inline-flex items-center gap-2 text-sm mb-4"><input type="checkbox" data-f="pinned" class="w-4 h-4"> ${t('courseAnn.pin')}</label>
        <div class="flex gap-2"><button type="submit" class="h-10 px-4 rounded-lg bg-indigo-600 text-white text-sm font-semibold disabled:opacity-50">${t('courseAnn.post')}</button>
          <button type="button" data-action="cancel" class="h-10 px-4 rounded-lg border border-slate-300 text-sm">${t('courseAnn.cancel')}</button></div>
        <p data-el="msg" class="text-sm mt-2"></p>
      </form>`;
    const form = box.querySelector('form');
    const f = (k) => form.querySelector(`[data-f="${k}"]`);
    const getAttachment = wireAttachmentField(form, { tooBigMessage: t('announcements.fileTooBig') });
    const peopleEl = form.querySelector('[data-el="people"]');
    const listEl = form.querySelector('[data-el="people-list"]');
    const picked = new Set();
    const msg = (text, tone = 'rose') => { const m = form.querySelector('[data-el="msg"]'); m.className = `text-sm mt-2 text-${tone}-600`; m.textContent = text; };
    const audience = () => form.querySelector('input[name="ann-aud"]:checked').value;

    function drawPeople() {
      const q = f('search').value.trim().toLowerCase();
      const shown = students.filter((s) => !q || s.name.toLowerCase().includes(q));
      listEl.innerHTML = shown.length ? shown.map((s) => `<li><label class="flex items-center gap-2 text-sm min-h-[40px] px-1"><input type="checkbox" value="${s.id}" ${picked.has(s.id) ? 'checked' : ''} class="w-4 h-4"> ${esc(s.name)}</label></li>`).join('')
        : `<li class="text-sm text-slate-500 py-2">${t(students.length ? 'courseAnn.noMatch' : 'courseAnn.noStudents')}</li>`;
      listEl.querySelectorAll('input').forEach((c) => c.addEventListener('change', () => { if (c.checked) picked.add(c.value); else picked.delete(c.value); count(); }));
      count();
    }
    const count = () => { form.querySelector('[data-el="picked"]').textContent = t('courseAnn.pickedCount', { n: picked.size, total: students.length }); };

    async function loadStudents() {
      picked.clear();
      students = [];
      const cid = f('course').value;
      form.querySelector('[data-el="all-label"]').textContent = t('courseAnn.audAll', { n: cid ? '…' : 0 });
      if (!cid) { drawPeople(); return; }
      const { data: enr } = await supabase.from('course_enrollments').select('user_id').eq('course_id', cid).eq('status', 'approved');
      const ids = (enr || []).map((e) => e.user_id);
      const { data: profs } = ids.length ? await supabase.from('profiles').select('id, full_name').in('id', ids) : { data: [] };
      if (f('course').value !== cid) return;
      students = (profs || []).map((p) => ({ id: p.id, name: p.full_name || '—' })).sort((x, y) => x.name.localeCompare(y.name));
      form.querySelector('[data-el="all-label"]').textContent = t('courseAnn.audAll', { n: students.length });
      drawPeople();
    }

    f('course').addEventListener('change', loadStudents);
    form.querySelectorAll('input[name="ann-aud"]').forEach((r) => r.addEventListener('change', () => peopleEl.classList.toggle('hidden', audience() !== 'selected')));
    f('search').addEventListener('input', drawPeople);
    form.querySelector('[data-action="all"]').addEventListener('click', () => { const q = f('search').value.trim().toLowerCase(); students.filter((s) => !q || s.name.toLowerCase().includes(q)).forEach((s) => picked.add(s.id)); drawPeople(); });
    form.querySelector('[data-action="none"]').addEventListener('click', () => { picked.clear(); drawPeople(); });
    form.querySelector('[data-action="cancel"]').addEventListener('click', () => { box.innerHTML = ''; });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const cid = f('course').value;
      const title = f('title').value.trim();
      if (!cid) { msg(t('courseAnn.needCourse')); f('course').focus(); return; }
      if (!title) { msg(t('courseAnn.needTitle')); f('title').focus(); return; }
      if (audience() === 'selected' && !picked.size) { msg(t('courseAnn.needPeople')); return; }
      const btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      msg(t('common.saving'), 'slate');
      let attachment = null;
      const file = getAttachment();
      if (file) {
        try { attachment = await uploadAttachment(supabase, file, `course/${cid}`); } catch (uploadError) {
          btn.disabled = false; msg(t('announcements.attachFailed', { message: uploadError.message })); return;
        }
      }
      const { data: newId, error } = await supabase.rpc('post_course_announcement', {
        p_course_id: cid, p_title: title, p_body: f('body').value, p_audience: audience(),
        p_recipients: audience() === 'selected' ? [...picked] : [], p_pinned: f('pinned').checked,
      });
      if (!error && attachment && newId) {
        const { error: attachError } = await supabase.from('course_announcements').update(attachment).eq('id', newId);
        if (attachError) { btn.disabled = false; msg(t('announcements.attachFailed', { message: attachError.message })); loadList(); return; }
      }
      btn.disabled = false;
      if (error) { msg(t('courseAnn.saveFailed', { message: error.message })); return; }
      box.innerHTML = `<p class="text-sm text-emerald-700 bg-emerald-50 rounded-lg p-3 mb-4">${t('courseAnn.posted')}</p>`;
      loadList();
    });
    loadStudents();
    f('title').focus();
  }
}

// The latest announcements of one course, at the top of the course.
export async function renderCourseAnnouncementsPanel(el, { supabase, courseId, limit = 3, onSeeAll }) {
  const panelQuery = (cols) => supabase.from('course_announcements').select(cols)
    .eq('course_id', courseId).order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(limit + 1);
  let { data, error } = await panelQuery('id, title, body, pinned, created_at, attachment_path, attachment_name');
  if (error && /attachment/.test(error.message)) ({ data, error } = await panelQuery('id, title, body, pinned, created_at'));
  if (error || !data?.length) { el.innerHTML = ''; el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  el.innerHTML = `
    <div class="flex items-center justify-between mb-2"><h3 class="text-sm font-bold text-slate-700">📣 ${t('courseAnn.title')}</h3>
      ${data.length > limit && onSeeAll ? `<button type="button" data-action="all" class="text-sm text-indigo-600 hover:text-indigo-800">${t('courseAnn.seeAll')}</button>` : ''}</div>
    <div class="flex flex-col gap-2">${data.slice(0, limit).map((a) => `<div class="rounded-lg border ${a.pinned ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-slate-50'} p-3">
      <p class="text-sm font-semibold text-slate-800">${a.pinned ? '📌 ' : ''}${esc(a.title)}</p>
      <p class="text-xs text-slate-500 mb-1">${esc(fmt(a.created_at))}</p>
      ${a.body ? `<p class="text-sm text-slate-700 whitespace-pre-line break-words">${esc(a.body)}</p>` : ''}
      ${attachmentLinkHtml(a.attachment_name, a.attachment_path)}</div>`).join('')}</div>`;
  wireAttachmentLinks(el, supabase);
  el.querySelector('[data-action="all"]')?.addEventListener('click', onSeeAll);
}
