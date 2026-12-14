// tax-receipt-request: the church website's "Demande de formulaire
// d'impôts" form (js/site.js). Public (called with the anon key).
//
// POST { full_name, email, phone?, address?, fiscal_year, message?, lang, website? }
//   website is a honeypot (must stay empty).
// 1. Stores the request in tax_receipt_requests (sql/194).
// 2. If the email is the sign-in email of a member account and that
//    member's receipt(s) for the year are issued (tax_receipts), the
//    official receipt is rebuilt as a PDF (same content as the app's
//    "Download PDF", taxReceiptsMemberBoard.js) and emailed to that
//    account's address -- never to any other address -- status 'sent'.
// 3. Otherwise the finance team (listed in Budget -> Reçus fiscaux,
//    taxReceiptsAdminBoard.js) (finance_team_ids(): the people
//    can_manage_finance() allows) gets a notification and an email with
//    the request, and the person gets an email saying it was received --
//    status 'forwarded'.
// The answer is the same in both cases ({ ok: true }), so the form never
// reveals whether an email belongs to a donor.
// Limits: 3 requests per email and 10 per network address per 24 hours.
//
// Deploy: supabase functions deploy tax-receipt-request (verify_jwt on;
// the website sends the public anon key). Needs RESEND_API_KEY and
// BOOKING_EMAIL_FROM (already set for the other email functions).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { PDFDocument, StandardFonts, rgb } from 'npm:pdf-lib@1.17.1';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const APP = 'https://app.eglisevpd.com';

const DOC = {
  fr: {
    title: "Reçu officiel de don aux fins de l'impôt sur le revenu", charity: "Numéro d'enregistrement de bienfaisance",
    number: 'Numéro de reçu', issued: 'Émis le', year: 'Année fiscale', donor: 'Donateur', amount: 'Montant admissible du don',
    disclaimer: "Ce reçu couvre les dons en argent enregistrés pour le donateur nommé ci-dessus pour l'année fiscale indiquée. Aucun bien ni service n'a été fourni en échange de ces dons, sauf indication contraire.",
  },
  en: {
    title: 'Official Donation Receipt for Income Tax Purposes', charity: 'Charitable registration number',
    number: 'Receipt number', issued: 'Issued on', year: 'Fiscal year', donor: 'Donor', amount: 'Eligible amount of gift',
    disclaimer: 'This receipt covers cash donations recorded for the donor named above for the fiscal year shown. No goods or services were provided in exchange for these donations unless otherwise noted.',
  },
};

// pdf-lib's standard fonts only know Latin-1 (WinAnsi): keep accents,
// replace anything else.
const latin = (s: unknown) => String(s ?? '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/[\u202f]/g, ' ').replace(/[^\x20-\x7e\xa0-\xff]/g, '?');

function money(amount: number, currency: string, lang: 'fr' | 'en') {
  const n = new Intl.NumberFormat(lang === 'fr' ? 'fr-CA' : 'en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(amount) || 0);
  return lang === 'fr' ? `${n} $ ${currency || ''}`.trim() : `$${n} ${currency || ''}`.trim();
}

// The official receipt, laid out like the app's PDF (850 x 1100 px page).
async function receiptPdf(r: Record<string, any>, lang: 'fr' | 'en') {
  const L = DOC[lang];
  const s = r.tenant_info_snapshot || {};
  const doc = await PDFDocument.create();
  const page = doc.addPage([850, 1100]);
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const ink = rgb(0.118, 0.161, 0.231);
  const grey = rgb(0.392, 0.455, 0.545);
  const line = rgb(0.886, 0.91, 0.941);
  const W = 850;
  const center = (text: string, y: number, size: number, f = font, color = ink) => {
    const t = latin(text);
    page.drawText(t, { x: (W - f.widthOfTextAtSize(t, size)) / 2, y, size, font: f, color });
  };
  const wrap = (text: string, size: number, maxW: number, f = font) => {
    const words = latin(text).split(/\s+/); const lines: string[] = []; let cur = '';
    for (const w of words) { const next = cur ? `${cur} ${w}` : w; if (f.widthOfTextAtSize(next, size) > maxW && cur) { lines.push(cur); cur = w; } else cur = next; }
    if (cur) lines.push(cur);
    return lines;
  };
  let y = 1100 - 48 - 20;
  center(s.legal_name || '', y, 20, bold);
  y -= 18;
  if (s.address) { center(s.address, y, 12, font, grey); y -= 16; }
  if (s.charity_registration_number) { center(`${L.charity}: ${s.charity_registration_number}`, y, 12, font, grey); y -= 16; }
  y -= 8;
  page.drawRectangle({ x: 48, y, width: W - 96, height: 2, color: ink });
  y -= 44;
  center(L.title.toUpperCase(), y, 16, bold);
  y -= 40;
  const row = (label: string, value: string, opts: { top?: boolean; big?: boolean } = {}) => {
    if (opts.top) { page.drawRectangle({ x: 48, y: y + 22, width: W - 96, height: 1, color: line }); y -= 8; }
    page.drawText(latin(label), { x: 48, y, size: 14, font, color: grey });
    const size = opts.big ? 18 : 14;
    const f = opts.big || opts.top ? bold : font;
    const v = latin(value);
    page.drawText(v, { x: W - 48 - f.widthOfTextAtSize(v, size), y, size, font: f, color: ink });
    y -= 30;
  };
  row(L.number, r.receipt_number);
  row(L.issued, new Date(r.issued_at).toLocaleDateString(lang === 'fr' ? 'fr-CA' : 'en-CA'));
  row(L.year, String(r.fiscal_year));
  row(L.donor, r.legal_name_snapshot, { top: true });
  row(L.amount, money(r.total_amount, r.currency, lang), { big: true });
  y -= 20;
  for (const l of wrap(L.disclaimer, 11, W - 96)) { page.drawText(l, { x: 48, y, size: 11, font, color: grey }); y -= 16; }
  y -= 60;
  if (typeof s.signature_data === 'string' && s.signature_data.startsWith('data:image/png;base64,')) {
    try {
      const png = await doc.embedPng(Uint8Array.from(atob(s.signature_data.split(',')[1]), (c) => c.charCodeAt(0)));
      const h = 60; const w = (png.width / png.height) * h;
      page.drawImage(png, { x: 48, y, width: w, height: h });
    } catch { /* signature unreadable: leave the space */ }
  }
  y -= 8;
  page.drawRectangle({ x: 48, y, width: 300, height: 1, color: ink });
  y -= 16;
  page.drawText(latin(`${s.signing_authority_name || ''}${s.signing_authority_title ? ` - ${s.signing_authority_title}` : ''}`), { x: 48, y, size: 12, font, color: ink });
  return await doc.save();
}

function b64(bytes: Uint8Array) {
  let bin = ''; const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}

async function sendEmail(to: string[], subject: string, html: string, attachments?: { filename: string; content: string }[], replyTo?: string) {
  const key = Deno.env.get('RESEND_API_KEY');
  if (!key || !to.length) return false;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: Deno.env.get('BOOKING_EMAIL_FROM') || 'onboarding@resend.dev', to, subject, html, ...(attachments ? { attachments } : {}), ...(replyTo ? { reply_to: replyTo } : {}) }),
  });
  if (!res.ok) console.error('tax-receipt-request email failed', res.status, await res.text());
  return res.ok;
}

const wrapHtml = (inner: string) => `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#1e293b;max-width:560px">${inner}<p style="color:#64748b;font-size:13px;margin-top:24px">Communauté La Voix de la Puissance Divine Ottawa — 2244 Russell Rd, Ottawa, ON · 613-302-9093</p></div>`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    if (clean(body.website, 50)) return json({ ok: true }); // honeypot: a bot
    const lang: 'fr' | 'en' = body.lang === 'en' ? 'en' : 'fr';
    const full_name = clean(body.full_name, 200);
    const email = clean(body.email, 254).toLowerCase();
    const phone = clean(body.phone, 40) || null;
    const address = clean(body.address, 400) || null;
    const message = clean(body.message, 2000) || null;
    const fiscal_year = Number(body.fiscal_year);
    const thisYear = new Date().getFullYear();
    if (full_name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || !Number.isInteger(fiscal_year) || fiscal_year < thisYear - 7 || fiscal_year > thisYear) {
      return json({ error: 'INVALID' }, 400);
    }

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
    const ipHash = ip ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`vpd-tax:${ip}`)))).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32) : null;
    const since = new Date(Date.now() - 86400000).toISOString();
    const [{ count: byEmail }, { count: byIp }] = await Promise.all([
      admin.from('tax_receipt_requests').select('id', { count: 'exact', head: true }).ilike('email', email).gte('created_at', since),
      ipHash ? admin.from('tax_receipt_requests').select('id', { count: 'exact', head: true }).eq('ip_hash', ipHash).gte('created_at', since) : Promise.resolve({ count: 0 }),
    ]);
    if ((byEmail ?? 0) >= 3 || (byIp ?? 0) >= 10) return json({ error: 'TOO_MANY' }, 429);

    const { data: memberId } = await admin.rpc('tax_request_find_member', { p_email: email });
    let receipts: Record<string, any>[] = [];
    if (memberId) {
      const { data } = await admin.from('tax_receipts').select('fiscal_year, receipt_number, total_amount, currency, legal_name_snapshot, tenant_info_snapshot, issued_at').eq('member_id', memberId).eq('fiscal_year', fiscal_year);
      receipts = data || [];
    }

    // The receipt goes only to the account's own sign-in address.
    let status: 'sent' | 'forwarded' = 'forwarded';
    if (memberId && receipts.length) {
      const { data: u } = await admin.auth.admin.getUserById(memberId as string);
      const to = u?.user?.email;
      if (to && to.toLowerCase() === email) {
        const attachments = [];
        for (const r of receipts) attachments.push({ filename: `recu-fiscal-${r.fiscal_year}${receipts.length > 1 ? `-${r.currency}` : ''}.pdf`, content: b64(await receiptPdf(r, lang)) });
        const ok = await sendEmail([to],
          lang === 'fr' ? `Votre reçu fiscal ${fiscal_year} — VPD Ottawa` : `Your ${fiscal_year} tax receipt — VPD Ottawa`,
          wrapHtml(lang === 'fr'
            ? `<p>Bonjour ${esc(full_name)},</p><p>Voici votre reçu officiel de don pour l'année ${fiscal_year}, en pièce jointe (PDF).</p><p>Vous pouvez aussi le retrouver à tout moment dans l'application, onglet <b>Impôts</b> : <a href="${APP}/index.html?open=tax">${APP}</a>.</p><p>Merci pour votre générosité.</p>`
            : `<p>Hello ${esc(full_name)},</p><p>Here is your official donation receipt for ${fiscal_year}, attached as a PDF.</p><p>You can also find it anytime in the app, <b>Tax</b> tab: <a href="${APP}/index.html?open=tax">${APP}</a>.</p><p>Thank you for your generosity.</p>`),
          attachments);
        if (ok) status = 'sent';
      }
    }

    const { data: saved, error: saveError } = await admin.from('tax_receipt_requests').insert({
      full_name, email, phone, address, fiscal_year, message, lang, member_id: memberId || null, status, ip_hash: ipHash,
    }).select('id').single();
    if (saveError) console.error('tax-receipt-request save failed', saveError.message);

    if (status === 'forwarded') {
      // Tell the finance team: notification (bell, push/email per their
      // settings) and a direct email with every detail.
      const { data: team } = await admin.rpc('finance_team_ids');
      const ids: string[] = (team || []).map((r: any) => (typeof r === 'string' ? r : r.finance_team_ids || r.id)).filter(Boolean);
      const why = memberId ? 'membre trouvé, reçu pas encore émis / member found, receipt not issued yet' : 'aucun compte avec ce courriel / no account with this email';
      if (ids.length) {
        await admin.from('notifications').insert(ids.map((id) => ({
          recipient_id: id, type: 'tax_receipt_request',
          title: `🧾 Demande de reçu fiscal ${fiscal_year} / Tax receipt request — ${full_name}`,
          body: `${email}${phone ? ` · ${phone}` : ''} — ${why}`,
        })));
        const emails: string[] = [];
        for (const id of ids) { const { data: u } = await admin.auth.admin.getUserById(id); if (u?.user?.email) emails.push(u.user.email); }
        await sendEmail(emails, `Demande de reçu fiscal ${fiscal_year} — ${full_name}`, wrapHtml(`
          <p><b>Nouvelle demande de reçu fiscal depuis le site web.</b></p>
          <table style="border-collapse:collapse;font-size:14px">
            <tr><td style="padding:4px 12px 4px 0;color:#64748b">Nom</td><td>${esc(full_name)}</td></tr>
            <tr><td style="padding:4px 12px 4px 0;color:#64748b">Courriel</td><td>${esc(email)}</td></tr>
            ${phone ? `<tr><td style="padding:4px 12px 4px 0;color:#64748b">Téléphone</td><td>${esc(phone)}</td></tr>` : ''}
            ${address ? `<tr><td style="padding:4px 12px 4px 0;color:#64748b">Adresse</td><td>${esc(address)}</td></tr>` : ''}
            <tr><td style="padding:4px 12px 4px 0;color:#64748b">Année</td><td>${fiscal_year}</td></tr>
            <tr><td style="padding:4px 12px 4px 0;color:#64748b">Situation</td><td>${esc(why)}</td></tr>
            ${message ? `<tr><td style="padding:4px 12px 4px 0;color:#64748b;vertical-align:top">Message</td><td>${esc(message)}</td></tr>` : ''}
          </table>
          <p>Elle apparaît dans l'application, <b>Budget → Reçus fiscaux</b>, section « Demandes du site web » : <a href="${APP}/index.html?open=budget">${APP}</a>. Répondre à ce courriel écrit directement à la personne.</p>`), undefined, email);
      }
      await sendEmail([email],
        lang === 'fr' ? 'Votre demande de reçu fiscal — VPD Ottawa' : 'Your tax receipt request — VPD Ottawa',
        wrapHtml(lang === 'fr'
          ? `<p>Bonjour ${esc(full_name)},</p><p>Nous avons bien reçu votre demande de reçu fiscal pour l'année ${fiscal_year}. L'équipe des finances de la VPD Ottawa vous l'enverra à cette adresse.</p><p>Si vous êtes membre, vous pouvez aussi vous connecter à l'application pour voir vos dons et télécharger vos reçus, onglet <b>Impôts</b> : <a href="${APP}/index.html?open=tax">${APP}</a>.</p>`
          : `<p>Hello ${esc(full_name)},</p><p>We have received your request for a ${fiscal_year} tax receipt. The VPD Ottawa finance team will send it to this address.</p><p>If you are a member, you can also sign in to the app to see your giving and download your receipts, <b>Tax</b> tab: <a href="${APP}/index.html?open=tax">${APP}</a>.</p>`));
    }
    return json({ ok: true, id: saved?.id || null });
  } catch (err) {
    console.error('tax-receipt-request unexpected error', err);
    return json({ error: 'FAILED' }, 500);
  }
});
