// Finance admin's Tax Receipts board -- Tax Settings + donation
// spreadsheet import (both modals, see taxReceiptSettingsModal.js /
// taxDonationImport.js) plus a per-fiscal-year list of running totals
// with a Finalize action. Only reachable via budgetCentralBoard.js's
// oversight-only third tab (hasFinanceOversight()) -- matches how the
// Reimbursements inbox there is oversight-only too, since this is a
// church-wide financial/legal feature, not a per-department one.
// Above the years: tax receipt requests sent from the church website
// (sql/194, tax-receipt-request function) -- the ones already emailed
// automatically, and the ones the team must handle, with a reply-by-email
// link and "Mark handled".
import { t, formatMoney } from '../i18n.js';
import { confirmDialog } from './confirmDialog.js';
import { createTaxReceiptSettingsModal } from './taxReceiptSettingsModal.js';
import { createTaxDonationImportModal } from './taxDonationImport.js';

export function renderTaxReceiptsAdminBoard(container, { supabase, currentUserId }) {
  container.innerHTML = `
    <div class="flex flex-wrap items-center gap-2 mb-4">
      <button type="button" data-action="settings" class="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-sm font-medium hover:bg-slate-200">${t('taxAdmin.settingsButton')}</button>
      <button type="button" data-action="import" class="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700">${t('taxAdmin.importButton')}</button>
    </div>
    <div data-el="web-requests" class="mb-6"></div>
    <div data-el="years-list"><p class="text-sm text-slate-500">${t('common.loading')}</p></div>
  `;

  const yearsListEl = container.querySelector('[data-el="years-list"]');

  const settingsModal = createTaxReceiptSettingsModal({ supabase, currentUserId });
  const importModal = createTaxDonationImportModal({ supabase, currentUserId, onImported: loadYears });

  container.querySelector('[data-action="settings"]').addEventListener('click', () => settingsModal.open());
  container.querySelector('[data-action="import"]').addEventListener('click', () => importModal.open());

  loadYears();
  loadRequests();

  async function loadRequests() {
    const el = container.querySelector('[data-el="web-requests"]');
    const { data, error } = await supabase.from('tax_receipt_requests')
      .select('id, created_at, full_name, email, phone, address, fiscal_year, message, member_id, status, handled_at')
      .order('created_at', { ascending: false }).limit(50);
    if (error) { el.innerHTML = ''; return; } // table not installed yet
    const open = (data || []).filter((r) => r.status === 'forwarded').length;
    const badge = (st) => (st === 'sent'
      ? `<span class="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">${t('taxRequests.sent')}</span>`
      : st === 'handled'
        ? `<span class="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">${t('taxRequests.handled')}</span>`
        : `<span class="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">${t('taxRequests.todo')}</span>`);
    el.innerHTML = `
      <div class="bg-white rounded-xl shadow">
        <div class="flex items-center gap-2 px-4 py-3 border-b border-slate-100">
          <h3 class="font-semibold text-slate-800 flex-1">${t('taxRequests.title')}</h3>
          ${open ? `<span class="text-xs px-2 py-0.5 rounded-full bg-amber-500 text-white font-semibold">${t('taxRequests.openCount', { n: open })}</span>` : ''}
        </div>
        ${(data || []).length ? `<ul class="divide-y divide-slate-100">${data.map((r) => `
          <li class="px-4 py-3">
            <div class="flex flex-wrap items-center gap-2 mb-1"><span class="font-medium text-slate-800">${escapeHtml(r.full_name)}</span>${badge(r.status)}
              <span class="text-xs text-slate-500">${escapeHtml(t('taxRequests.year', { year: r.fiscal_year }))} · ${escapeHtml(new Date(r.created_at).toLocaleString())}</span>
              ${r.member_id ? `<span class="text-xs text-indigo-700">${t('taxRequests.member')}</span>` : `<span class="text-xs text-slate-500">${t('taxRequests.noAccount')}</span>`}</div>
            <p class="text-sm text-slate-600 break-words">${escapeHtml(r.email)}${r.phone ? ` · ${escapeHtml(r.phone)}` : ''}${r.address ? ` · ${escapeHtml(r.address)}` : ''}</p>
            ${r.message ? `<p class="text-sm text-slate-500 mt-1 whitespace-pre-line">${escapeHtml(r.message)}</p>` : ''}
            ${r.status === 'forwarded' ? `<div class="flex flex-wrap gap-3 mt-2">
              <a href="mailto:${encodeURIComponent(r.email)}?subject=${encodeURIComponent(t('taxRequests.mailSubject', { year: r.fiscal_year }))}" class="text-sm font-medium text-indigo-600 hover:text-indigo-800">${t('taxRequests.reply')}</a>
              <button type="button" data-handled="${r.id}" class="text-sm font-medium text-emerald-700 hover:text-emerald-900">${t('taxRequests.markHandled')}</button></div>` : ''}
          </li>`).join('')}</ul>` : `<p class="px-4 py-3 text-sm text-slate-500">${t('taxRequests.none')}</p>`}
      </div>`;
    el.querySelectorAll('[data-handled]').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      const { error: e } = await supabase.from('tax_receipt_requests').update({ status: 'handled', handled_by: currentUserId, handled_at: new Date().toISOString() }).eq('id', b.dataset.handled);
      if (e) { b.disabled = false; window.alert(e.message); return; }
      loadRequests();
    }));
  }

  async function loadYears() {
    yearsListEl.innerHTML = `<p class="text-sm text-slate-500">${t('common.loading')}</p>`;

    const [{ data: entries, error: entriesError }, { data: years, error: yearsError }] = await Promise.all([
      supabase.from('donation_entries').select('fiscal_year, amount, currency, member_id'),
      supabase.from('tax_receipt_years').select('fiscal_year, status'),
    ]);

    if (entriesError || yearsError) {
      yearsListEl.innerHTML = `<p class="text-sm text-rose-600">${t('taxAdmin.loadFailed', { message: (entriesError || yearsError).message })}</p>`;
      return;
    }

    // Grouped by (fiscal_year, currency) -- never blended into one
    // converted number, same reasoning as offeringsBoard.js's period
    // total.
    const statusByYear = new Map((years || []).map((y) => [y.fiscal_year, y.status]));
    const byYear = new Map(); // fiscal_year -> Map<currency, { total, members, unmatchedTotal }>
    (entries || []).forEach((e) => {
      if (!byYear.has(e.fiscal_year)) byYear.set(e.fiscal_year, new Map());
      const byCurrency = byYear.get(e.fiscal_year);
      const currency = e.currency || 'CAD';
      if (!byCurrency.has(currency)) byCurrency.set(currency, { total: 0, members: new Set(), unmatchedTotal: 0 });
      const entry = byCurrency.get(currency);
      if (e.member_id) { entry.total += Number(e.amount); entry.members.add(e.member_id); }
      else entry.unmatchedTotal += Number(e.amount);
    });
    // A year Finance already finalized but that has no donation_entries
    // rows anymore (shouldn't normally happen) still needs to show up.
    (years || []).forEach((y) => { if (!byYear.has(y.fiscal_year)) byYear.set(y.fiscal_year, new Map()); });

    if (byYear.size === 0) {
      yearsListEl.innerHTML = `<p class="text-sm text-slate-500">${t('taxAdmin.noData')}</p>`;
      return;
    }

    const fiscalYears = Array.from(byYear.keys()).sort((a, b) => b - a);
    yearsListEl.innerHTML = fiscalYears.map((year) => {
      const byCurrency = byYear.get(year);
      const status = statusByYear.get(year) || 'open';
      const currencyRows = byCurrency.size > 0 ? Array.from(byCurrency.entries()) : [['CAD', { total: 0, members: new Set(), unmatchedTotal: 0 }]];
      return `
        <div class="border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-3 mb-2">
          <div>
            <div class="font-semibold text-slate-800">${year}</div>
            ${currencyRows.map(([currency, entry]) => `
              <div class="text-sm text-slate-500">${t('taxAdmin.yearSummary', { total: formatAmount(entry.total, currency), members: entry.members.size })}</div>
              ${entry.unmatchedTotal > 0 ? `<div class="text-xs text-amber-600 mt-0.5">${t('taxAdmin.unmatchedTotal', { amount: formatAmount(entry.unmatchedTotal, currency) })}</div>` : ''}
            `).join('')}
          </div>
          <div class="flex items-center gap-2">
            <span class="px-2 py-0.5 rounded-full text-xs font-medium ${status === 'finalized' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}">
              ${status === 'finalized' ? t('taxAdmin.statusFinalized') : t('taxAdmin.statusOpen')}
            </span>
            <button type="button" data-action="finalize" data-year="${year}" class="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-medium hover:bg-slate-900">
              ${status === 'finalized' ? t('taxAdmin.reFinalizeButton') : t('taxAdmin.finalizeButton')}
            </button>
          </div>
        </div>
      `;
    }).join('');

    yearsListEl.querySelectorAll('[data-action="finalize"]').forEach((btn) => {
      btn.addEventListener('click', () => finalizeYear(Number(btn.dataset.year)));
    });
  }

  async function finalizeYear(year) {
    if (!(await confirmDialog({
      message: t('taxAdmin.confirmFinalize', { year }),
      confirmLabel: t('taxAdmin.finalizeButton'),
      danger: false,
    }))) return;

    const { data, error } = await supabase.rpc('finalize_tax_receipt_year', { p_fiscal_year: year });

    if (error) {
      window.alert(t('taxAdmin.finalizeFailed', { message: error.message }));
      return;
    }

    const result = Array.isArray(data) ? data[0] : data;
    const skipped = result?.skipped_members || [];
    let message = t('taxAdmin.finalizeSuccess', { count: result?.issued_count ?? 0 });
    if (skipped.length > 0) {
      message += '\n\n' + t('taxAdmin.finalizeSkipped', { names: skipped.map((m) => m.full_name).join(', ') });
    }
    window.alert(message);
    loadYears();
  }
}

function formatAmount(amount, currency) {
  const base = formatMoney(amount);
  return currency ? `${base} ${currency}` : base;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str == null ? '' : String(str);
  return div.innerHTML;
}
