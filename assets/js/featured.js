/* ====== DESTACADOS (semana / mes) ====== */
/* Hasta 6 obras arriba del feed, ordenadas por likes recibidos en el periodo.
   Necesita sql/featured.sql ejecutado en Supabase. Si no existe, la sección simplemente se oculta. */
const FEAT_MAX = 6, FEAT_DAYS = { week: 7, month: 30 }, FEAT_TTL = 5 * 60e3;
let featPeriod = 'week', featToken = 0;
const featCache = {};   // 'week|0' -> { t, items:[{ w, n }] }

async function fetchFeatured(period) {
  const key = period + '|' + (nsfwOn ? 1 : 0), hit = featCache[key];
  if (hit && Date.now() - hit.t < FEAT_TTL) return hit.items;
  if (!sb) return [];
  const { data, error } = await sb.rpc('featured_works', { p_days: FEAT_DAYS[period], p_nsfw: nsfwOn, p_limit: FEAT_MAX });
  if (error) { console.warn('featured_works:', error.message); return []; }
  const rows = Array.isArray(data) ? data : [];
  const find = id => works.find(x => String(x.id) === String(id));
  const missing = rows.filter(r => !find(r.id)).map(r => r.id);
  let extra = [];
  if (missing.length) {
    const r = await sb.from('works').select('*').in('id', missing).eq('status', ST.APPROVED);
    extra = r.data || [];
  }
  const items = rows.map(r => ({ w: find(r.id) || extra.find(x => String(x.id) === String(r.id)), n: r.n })).filter(x => x.w && !x.w.event)
    .sort((a, b) => (b.w.like_count || 0) - (a.w.like_count || 0));   // orden por los likes que se ven en la tarjeta
  featCache[key] = { t: Date.now(), items };
  return items;
}
async function renderFeatured() {
  const wrap = $('#featWrap'); if (!wrap) return;
  const token = ++featToken;
  if (query || tagFilter) { wrap.style.display = 'none'; return; }   // con búsqueda o filtro de tag, se ocultan
  const items = await fetchFeatured(featPeriod);
  if (token !== featToken) return;                                    // llegó otra petición más nueva
  wrap.style.display = items.length ? '' : 'none';
  if (!items.length) return;
  $('#featH').textContent = T(featPeriod === 'week' ? '⭐ Destacados de la semana' : '⭐ Destacados del mes');
  document.querySelectorAll('#featSort [data-fp]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.fp === featPeriod)));
  const list = items.map(x => x.w);
  $('#featRow').replaceChildren(...items.map((x, i) => {
    const c = card(x.w, i, list, thumbImg(x.w.image_path, {}));
    c.querySelector('.wrap').append(h('span', { class: 'feat-n', title: T('Me gusta') }, '♥ ' + (x.w.like_count || 0)));
    return c;
  }));
}
$('#featSort').addEventListener('click', e => {
  const b = e.target.closest('[data-fp]'); if (!b || b.dataset.fp === featPeriod) return;
  featPeriod = b.dataset.fp; renderFeatured();
});
