/* ====== WEB-COMICS ====== */
/* Límites (cámbialos aquí). Los paneles se guardan en WebP a 900 px de ancho para ahorrar espacio. */
const COMIC_PANEL_W = 900, COMIC_PANEL_KB = 450, COMIC_PANEL_HARD_KB = 700;
const COMIC_MAX_PANELS = 60, COMIC_COVER_PX = 1200, COMIC_COVER_KB = 450, COMIC_COVER_HARD_KB = 700;
const COMIC_DESC_MAX = 500, COMIC_CH_TITLE_MAX = 60;
const WEEK_MS = 7 * 864e5;

let comics = [], comicsLoaded = false, comicsLoading = null, comicsErr = '';
let comicSort = 'new', comicRand = [];
let curComic = null, curChapters = [], comicVer = 0, comicTitled = false;
const myComicLikes = new Set();
const comicHint = m => /schema cache|does not exist|relation/i.test(m || '') ? T(' (¿ya ejecutaste sql/comics.sql en Supabase?)') : '';
const comicTime = (c, k) => new Date(c[k] || c.created_at).getTime() || 0;
const comicById = id => comics.find(x => x.id === id) || (curComic && curComic.id === id ? curComic : null);
const chapterPaths = ch => [ch.header && ch.header.p, ...(ch.panels || []).map(x => x.p)].filter(Boolean);

/* ----- tabs ----- */
function syncTabs() {
  const comicSide = ['v-comics', 'v-comic', 'v-comicup'].some(id => $('#' + id).classList.contains('on'));
  const colabSide = $('#v-colab').classList.contains('on');
  $('#tabArt').setAttribute('aria-selected', String(!comicSide && !colabSide));
  $('#tabComics').setAttribute('aria-selected', String(comicSide));
  $('#tabColab').setAttribute('aria-selected', String(colabSide));
  if (comicTitled && !$('#v-comic').classList.contains('on')) { setPageTitle(null); comicTitled = false; }
}

/* ----- list ----- */
async function loadComics(force) {
  if (comicsLoading) return comicsLoading;
  if (comicsLoaded && !force) { renderComics(); return; }
  renderComics();
  comicsLoading = (async () => {
    try {
      if (!sb) throw new Error(T('Conexión no disponible.'));
      const { data, error } = await sb.from('comics').select('*').eq('status', ST.APPROVED)
        .order('published_at', { ascending: false }).limit(200);
      if (error) throw error;
      comics = data || []; comicsErr = ''; comicsLoaded = true;
    } catch (e) {
      comics = []; comicsErr = T('No se pudieron cargar los cómics: ') + (e.message || e) + comicHint(e.message);
    }
    comicsLoading = null; renderComics(); loadMyComicLikes();
  })();
  return comicsLoading;
}
function sortComics(list) {
  if (comicSort === 'random') {
    const pos = new Map(comicRand.map((id, i) => [id, i]));
    return list.slice().sort((a, b) => (pos.get(a.id) ?? 1e9) - (pos.get(b.id) ?? 1e9));
  }
  const by = {
    new: (a, b) => comicTime(b, 'published_at') - comicTime(a, 'published_at'),
    updated: (a, b) => comicTime(b, 'updated_at') - comicTime(a, 'updated_at'),
    liked: (a, b) => (b.like_count || 0) - (a.like_count || 0) || comicTime(b, 'published_at') - comicTime(a, 'published_at')
  };
  return list.slice().sort(by[comicSort] || by.new);
}
function shuffleComics() {
  const ids = comics.map(c => c.id);
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  comicRand = ids;
}
function featuredComics(list) {
  const since = Date.now() - WEEK_MS;
  return list.filter(c => comicTime(c, 'updated_at') >= since)
    .sort((a, b) => (b.like_count || 0) - (a.like_count || 0) || comicTime(b, 'updated_at') - comicTime(a, 'updated_at')).slice(0, 4);
}
function comicCard(c) {
  const title = c.title || T('Sin título');
  const since = Date.now() - WEEK_MS;
  const fresh = comicTime(c, 'published_at') > since;
  const upd = !fresh && comicTime(c, 'updated_at') > since;
  const wrap = h('button', { class: 'cwrap', type: 'button', 'aria-label': T('Abrir cómic: ') + title, onclick: () => openComic(c) },
    thumbImg(c.cover_path, { alt: title }),
    h('span', { class: 'cbadge' }, (c.chapter_count || 0) + ' ' + T('cap.')),
    fresh ? h('span', { class: 'cbadge new' }, T('NUEVO')) : upd ? h('span', { class: 'cbadge new' }, T('ACTUALIZADO')) : null);
  return h('div', { class: 'ccard', 'data-comic-id': c.id }, wrap,
    h('div', { class: 'cap' }, h('div', { class: 't' }, title), h('span', {}, T('por '), authorEl(c)),
      h('div', { class: 'acts' }, comicLikeBtn(c), comicShareBtn(c))));
}
function renderComics() {
  if (!$('#cGrid')) return;
  document.querySelectorAll('#cSort [data-sort]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sort === comicSort)));
  const q = query.toLowerCase();
  const mine = comics.filter(c => !!c.nsfw === nsfwOn);
  let list = mine.filter(c => !q || (c.title || '').toLowerCase().includes(q) || (c.author || '').toLowerCase().includes(q) ||
    (c.tags || []).some(t => t.toLowerCase().includes(q)));
  const feat = q ? [] : featuredComics(list);
  $('#cFeatWrap').style.display = feat.length ? '' : 'none';
  $('#cFeat').replaceChildren(...feat.map(comicCard));
  list = sortComics(list);
  $('#cGrid').replaceChildren(...list.map(comicCard));
  $('#cAllH').style.display = list.length ? '' : 'none';
  const e = $('#cEmpty');
  const msg = comicsErr || (!comicsLoaded ? T('Cargando…') : list.length ? '' :
    mine.length ? T('No hay resultados para esa búsqueda.') : nsfwOn ? T('Aún no hay cómics NSFW publicados.') : T('Aún no hay cómics publicados.'));
  e.textContent = msg; e.style.display = msg ? 'block' : 'none';
}
$('#cSort').addEventListener('click', e => {
  const b = e.target.closest('[data-sort]'); if (!b) return;
  comicSort = b.dataset.sort;
  if (comicSort === 'random') shuffleComics();
  renderComics();
});
function onComicNsfw() {
  renderComics();
  if ($('#v-comic').classList.contains('on') && curComic && !!curComic.nsfw !== nsfwOn) go('comics');
}
function onComicsSession() {
  loadMyComicLikes(); renderComics();
  if ($('#v-comic').classList.contains('on') && curComic) { renderComicHead(); ccChrome(); renderComicComments(); }
}

/* ----- likes ----- */
async function loadMyComicLikes() {
  myComicLikes.clear();
  if (user) {
    const uid = user.id;
    try { const { data } = await sb.from('comic_likes').select('comic_id').eq('user_id', uid); if (user && user.id === uid) (data || []).forEach(r => myComicLikes.add(r.comic_id)); } catch (e) {}
  }
  document.querySelectorAll('[data-clike]').forEach(paintComicLike);
}
function paintComicLike(el) {
  const c = comicById(el.dataset.clike), on = myComicLikes.has(el.dataset.clike), n = (c && c.like_count) || 0;
  const label = T('Me gusta');
  const text = n ? String(n) : (el.classList.contains('btn') ? label : '');
  el.classList.toggle('on', on);
  el.setAttribute('aria-label', n ? label + ', ' + n : label);
  el.setAttribute('aria-pressed', on);
  el.replaceChildren(icon(on ? 'likeOn' : 'like', on ? '♥' : '♡'), ...(text ? [h('span', { class: 'lk-count' }, text)] : []));
}
function comicLikeBtn(c, cls) {
  const b = h('button', { class: (cls || 'ic') + ' lk', type: 'button', 'data-clike': c.id, title: T('Me gusta'), onclick: ev => { ev.stopPropagation(); toggleComicLike(c); } });
  paintComicLike(b); return b;
}
async function toggleComicLike(c) {
  if (!user) return toast(T('Entra a tu cuenta para dar like.'));
  const had = myComicLikes.has(c.id);
  const objs = [comics.find(x => x.id === c.id), curComic && curComic.id === c.id ? curComic : null, c].filter((x, i, a) => x && a.indexOf(x) === i);
  const apply = d => {
    d ? myComicLikes.delete(c.id) : myComicLikes.add(c.id);
    objs.forEach(o => { o.like_count = Math.max(0, (o.like_count || 0) + (d ? -1 : 1)); });
    document.querySelectorAll('[data-clike="' + c.id + '"]').forEach(paintComicLike);
  };
  apply(had);
  const r = had ? await sb.from('comic_likes').delete().eq('user_id', user.id).eq('comic_id', c.id)
    : await sb.from('comic_likes').insert({ user_id: user.id, comic_id: c.id });
  if (r.error && !/duplicate/i.test(r.error.message)) { apply(!had); toast('Error: ' + r.error.message); }
}

/* ----- share / links ----- */
const comicSlug = c => [slugify(c.title, 30) || 'comic', slugify(c.author, 20), c.num].filter(Boolean).join('-');
function comicUrl(c) { const u = new URL(location.href); u.search = ''; u.hash = 'c/' + comicSlug(c); return u.href; }
function parseComicRef(s) {
  try { s = decodeURIComponent(s); } catch (e) {}
  s = s.replace(/\/+$/, '');
  if (UUID_RE.test(s)) return s;
  const m = s.match(/(?:^|-)(\d+)$/);
  return m ? m[1] : null;
}
async function shareComic(c) {
  const url = comicUrl(c);
  const data = { title: c.title || 'Share My Art!', text: (c.title || '') + (c.author ? ' — ' + c.author : ''), url };
  if (matchMedia('(pointer:coarse)').matches && navigator.share) {
    try { await navigator.share(data); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); toast(T('Enlace copiado.')); }
  catch (e) { prompt(T('Copia este enlace:'), url); }
}
function comicShareBtn(c, cls) {
  const b = h('button', { class: (cls || 'ic') + ' sh', type: 'button', title: T('Compartir'), onclick: ev => { ev.stopPropagation(); shareComic(c); } }, icon('share', '🔗'));
  if (cls) b.append(h('span', {}, T('Compartir')));
  return b;
}
async function reportComic(c) {
  if (!user) {
    const n = $('#contactNote'); n.textContent = T('Para reportar el cómic «') + (c.title || T('sin título')) + T('», escríbeme por X o Discord indicando el motivo.'); n.style.display = 'block';
    return go('contact');
  }
  if (!confirm(T('¿Reportar este cómic a moderación?'))) return;
  const { error } = await sb.rpc('report_comic', { p_id: c.id });
  toast(error ? T('No se pudo reportar: ') + error.message : T('Gracias, el cómic fue reportado.'));
}
function comicTag(t) { closeLb?.(); go('comics'); const s = $('#search'); s.value = t; query = t; renderComics(); window.scrollTo(0, 0); }

/* ----- open one comic ----- */
function openComic(c) {
  const hash = 'c/' + comicSlug(c);
  if (location.hash === '#' + hash) showComic(c); else location.hash = hash;
}
async function openComicByRef(ref) {
  let c = UUID_RE.test(ref) ? comics.find(x => x.id === ref) : comics.find(x => String(x.num) === ref);
  if (!c) {
    try {
      let q = sb.from('comics').select('*');
      q = UUID_RE.test(ref) ? q.eq('id', ref) : q.eq('num', Number(ref));
      const { data } = await q.limit(1); c = data && data[0];
    } catch (e) {}
  }
  if (!c) { toast(T('Cómic no encontrado.')); return go('comics'); }
  if (!!c.nsfw !== nsfwOn) { toast(T('Este cómic es NSFW. Activa el modo NSFW para verlo.')); return go('comics'); }
  showComic(c);
}
async function showComic(c) {
  curComic = c; curChapters = [];
  const ver = ++comicVer;
  go('comic');
  document.title = c.nsfw ? BASE_TITLE : (c.title || '') + (c.author ? ' — ' + c.author : '') + ' | Share My Art!';
  comicTitled = true;
  renderComicHead();
  $('#cReader').replaceChildren(h('div', { class: 'cm-empty' }, T('Cargando…')));
  ccData = []; clearComicReply(); $('#ccInput').value = ''; ccChrome(); renderComicComments();
  const { data, error } = await sb.from('comic_chapters').select('*').eq('comic_id', c.id).order('num', { ascending: true });
  if (ver !== comicVer) return;
  if (error) { $('#cReader').replaceChildren(h('div', { class: 'cm-empty' }, T('No se pudieron cargar los capítulos.') + comicHint(error.message))); return; }
  curChapters = data || [];
  renderComicHead(); renderReader(); loadComicComments(c.id);
}
function scrollToEl(id) { const el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
function renderComicHead() {
  const c = curComic; if (!c) return;
  const mine = user && c.user_id === user.id;
  const chips = (c.tags || []).map(t => h('button', { class: 'chip', type: 'button', onclick: () => comicTag(t) }, '#' + t));
  const idx = curChapters.map(ch => h('button', { class: 'chip', type: 'button', onclick: () => scrollToEl('cch-' + ch.id) },
    T('Cap. ') + ch.num + (ch.title ? ' · ' + ch.title : '') + (ch.status !== ST.APPROVED ? ' ⏳' : '')));
  const admin = isAdmin && (c.status !== ST.APPROVED || curChapters.some(x => x.status !== ST.APPROVED)) ? h('div', { class: 'cacts cadmin' },
    h('b', {}, 'Admin: '),
    c.status !== ST.APPROVED ? h('button', { class: 'btn primary', type: 'button', onclick: async () => { await comicSetStatus(c, ST.APPROVED); c.status = ST.APPROVED; showComic(c); } }, 'Aprobar cómic') : null,
    c.status !== ST.APPROVED ? h('button', { class: 'btn', type: 'button', onclick: async () => { const r = prompt('Razón del rechazo (la verá el artista):'); if (r === null) return; await comicSetStatus(c, ST.REJECTED, r.trim().slice(0, 300) || null); showComic(c); } }, 'Rechazar') : null,
    ...curChapters.filter(x => x.status !== ST.APPROVED).map(ch => h('button', { class: 'btn', type: 'button', onclick: async () => { await chapterSetStatus(ch, ST.APPROVED); showComic(c); } }, 'Aprobar cap. ' + ch.num))) : null;
  $('#cHead').replaceChildren(
    h('img', { class: 'cv', src: imgUrl(c.cover_path), alt: c.title || '', decoding: 'async' }),
    h('div', { class: 'ci' },
      c.status !== ST.APPROVED ? h('span', { class: 'badge' }, c.status === ST.PENDING ? T('En revisión') : c.status) : null,
      h('h2', {}, c.title || T('Sin título')),
      h('div', { class: 'lba' }, T('Por: '), authorEl(c)),
      chips.length ? h('div', { class: 'lb-tags' }, chips) : null,
      c.description ? h('p', { class: 'lb-description' }, c.description) : null,
      h('div', { class: 'cacts' },
        curChapters.length ? h('button', { class: 'btn primary', type: 'button', onclick: () => scrollToEl('cReader') }, '▶ ' + T('Empezar a leer')) : null,
        comicLikeBtn(c, 'btn'), comicShareBtn(c, 'btn'),
        h('button', { class: 'btn report', type: 'button', onclick: () => reportComic(c) }, icon('report', '⚑'), h('span', {}, T('Reportar'))),
        mine ? h('button', { class: 'btn', type: 'button', onclick: () => { cuPreset = c.id; go('comicup'); } }, '+ ' + T('Añadir capítulo')) : null,
        mine || isAdmin ? h('button', { class: 'btn danger', type: 'button', onclick: () => deleteComic(c, true) }, T('Eliminar')) : null),
      admin,
      idx.length ? h('div', { class: 'cidx' }, h('div', { class: 'lbh' }, T('Capítulos')), idx) : null));
  document.querySelectorAll('[data-clike="' + c.id + '"]').forEach(paintComicLike);
}
function renderReader() {
  const c = curComic, parts = [];
  const img = (o, alt, eager) => h('img', { class: 'cpanel', src: imgUrl(o.p), alt, width: o.w || '', height: o.h || '', decoding: 'async', loading: eager ? 'eager' : 'lazy' });
  if (c.intro && c.intro.p) parts.push(img(c.intro, T('Introducción'), true));
  curChapters.forEach(ch => {
    const sec = h('section', { class: 'cch', id: 'cch-' + ch.id });
    if (ch.header && ch.header.p) sec.append(img(ch.header, T('Capítulo ') + ch.num));
    else sec.append(h('h3', { class: 'cch-t' }, T('Capítulo ') + ch.num + (ch.title ? ' — ' + ch.title : '')));
    if (ch.status !== ST.APPROVED) sec.append(h('div', { class: 'cch-pend' }, T('Capítulo en revisión: solo tú y los administradores lo ven.')));
    (ch.panels || []).forEach((p, i) => sec.append(img(p, T('Capítulo ') + ch.num + ' · ' + (i + 1))));
    if (user && (ch.user_id === user.id || isAdmin)) sec.append(h('div', { class: 'cch-tools' }, h('button', { class: 'btn danger', type: 'button', onclick: () => deleteChapter(ch) }, T('Eliminar capítulo ') + ch.num)));
    parts.push(sec);
  });
  parts.push(curChapters.length ? h('div', { class: 'cend' }, T('Fin de lo publicado hasta ahora. ¡Vuelve cuando haya más capítulos!'))
    : h('div', { class: 'cm-empty' }, T('Este cómic aún no tiene capítulos publicados.')));
  $('#cReader').replaceChildren(...parts);
}

/* ----- comments ----- */
let ccData = [], ccReply = null, ccVer = 0;
function ccChrome() {
  const ta = $('#ccInput'); ta.disabled = !user;
  ta.placeholder = user ? T('Escribe un comentario…') : T('Entra a tu cuenta para comentar.');
  $('#ccSend').textContent = T('Enviar'); $('#ccSend').disabled = !user;
}
function clearComicReply() { ccReply = null; $('#ccRep').hidden = true; }
async function loadComicComments(id) {
  const ver = ++ccVer;
  const { data, error } = await sb.from('comic_comments').select('id,user_id,body,created_at,parent_id').eq('comic_id', id).order('created_at', { ascending: true }).limit(200);
  if (ver !== ccVer || !curComic || curComic.id !== id) return;
  if (error) { $('#ccList').replaceChildren(h('div', { class: 'cm-empty' }, T('No se pudieron cargar los comentarios.'))); return; }
  ccData = data || []; renderComicComments();
}
function ccItem(c, isReply) {
  const p = allProfiles.find(x => x.user_id === c.user_id), name = (p && p.name) || T('Usuario');
  const del = user && (c.user_id === user.id || isAdmin) ? h('button', { class: 'cm-x', type: 'button', 'aria-label': T('Borrar'), title: T('Borrar'), onclick: () => delComicComment(c) }, '✕') : null;
  const rbtn = user ? h('button', { class: 'cm-act', type: 'button', onclick: () => {
    ccReply = { id: c.id, name }; $('#ccRepTxt').textContent = T('Respondiendo a ') + name; $('#ccRep').hidden = false;
    const ta = $('#ccInput'); if (!ta.value.trim()) ta.value = c.parent_id ? '@' + name + ' ' : ''; ta.focus();
  } }, T('Responder')) : null;
  return h('article', { class: 'cm' + (isReply ? ' cm-reply' : '') }, avEl(p, name),
    h('div', { class: 'cm-b' },
      h('div', { class: 'cm-n' }, h('button', { class: 'cm-author', type: 'button', title: name, onclick: () => openProfile(c.user_id) }, name),
        h('time', { class: 'cm-t', datetime: c.created_at }, ago(c.created_at)), del),
      h('p', { class: 'cm-txt' }, c.body), rbtn));
}
function renderComicComments() {
  $('#ccH').textContent = T('Comentarios') + (ccData.length ? ' (' + ccData.length + ')' : '');
  const box = $('#ccList');
  if (!ccData.length) { box.replaceChildren(h('div', { class: 'cm-empty' }, T('Aún no hay comentarios.'))); return; }
  const byId = new Map(ccData.map(c => [c.id, c])), kids = new Map(), roots = [];
  const rootOf = c => { let p = c, n = 0; while (p.parent_id && byId.has(p.parent_id) && n++ < 50) p = byId.get(p.parent_id); return p; };
  ccData.forEach(c => { const r = rootOf(c); if (r === c) roots.push(c); else { if (!kids.has(r.id)) kids.set(r.id, []); kids.get(r.id).push(c); } });
  box.replaceChildren(...roots.map(r => h('div', { class: 'cm-thread' }, ccItem(r, false),
    kids.has(r.id) ? h('div', { class: 'cm-kids' }, ...kids.get(r.id).map(k => ccItem(k, true))) : null)));
}
async function sendComicComment() {
  const ta = $('#ccInput'), body = ta.value.trim(), c = curComic, rp = ccReply;
  if (!user) return toast(T('Entra a tu cuenta para comentar.'));
  if (!body || !c) return;
  $('#ccSend').disabled = true;
  const row = { comic_id: c.id, user_id: user.id, body }; if (rp) row.parent_id = rp.id;
  const { data, error } = await sb.from('comic_comments').insert(row).select('id,user_id,body,created_at,parent_id').single();
  $('#ccSend').disabled = !user;
  if (error) return toast(error.message);
  ta.value = ''; ta.style.height = ''; clearComicReply();
  if (!curComic || curComic.id !== c.id) return;
  ccData.push(data); renderComicComments();
}
async function delComicComment(c) {
  const hasKids = ccData.some(x => x.parent_id === c.id);
  if (!confirm(T(hasKids ? '¿Borrar este comentario y sus respuestas?' : '¿Borrar este comentario?'))) return;
  const { error } = await sb.from('comic_comments').delete().eq('id', c.id);
  if (error) return toast(error.message);
  const gone = new Set([c.id]); let grew = true;
  while (grew) { grew = false; ccData.forEach(x => { if (x.parent_id && gone.has(x.parent_id) && !gone.has(x.id)) { gone.add(x.id); grew = true; } }); }
  ccData = ccData.filter(x => !gone.has(x.id));
  if (ccReply && gone.has(ccReply.id)) clearComicReply();
  renderComicComments();
}
$('#ccRepX').onclick = clearComicReply;
$('#ccSend').onclick = sendComicComment;
$('#ccInput').addEventListener('input', e => { const t = e.target; t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 120) + 'px'; });
$('#ccInput').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer:fine)').matches) { e.preventDefault(); sendComicComment(); } });

/* ----- delete / status ----- */
async function removeFiles(paths) {
  for (let i = 0; i < paths.length; i += 100) { try { await sb.storage.from(BUCKET).remove(paths.slice(i, i + 100)); } catch (e) {} }
}
async function deleteComic(c, fromDetail) {
  if (!confirm(T('¿Eliminar este cómic y todos sus capítulos para siempre?'))) return;
  const { data: chs } = await sb.from('comic_chapters').select('header,panels').eq('comic_id', c.id);
  const { data, error } = await sb.from('comics').delete().eq('id', c.id).select('id');
  if (error) return toast('Error: ' + error.message);
  if (!data || !data.length) return toast(T('No tienes permiso para eliminar este cómic.'));
  await removeFiles([c.cover_path, thumbPath(c.cover_path), c.intro && c.intro.p, ...(chs || []).flatMap(chapterPaths)].filter(Boolean));
  comicsLoaded = false;
  if (fromDetail) go('comics'); else { loadComicMod(); }
  toast(T('Cómic eliminado.'));
}
async function deleteChapter(ch) {
  if (!confirm(T('¿Eliminar este capítulo para siempre?'))) return;
  const { data, error } = await sb.from('comic_chapters').delete().eq('id', ch.id).select('id');
  if (error) return toast('Error: ' + error.message);
  if (!data || !data.length) return toast(T('No tienes permiso para eliminar este capítulo.'));
  await removeFiles(chapterPaths(ch));
  comicsLoaded = false;
  if (curComic) showComic(curComic); else loadComicMod();
}
async function comicSetStatus(c, status, reason) {
  const row = { status, reported: false };
  if (status === ST.REJECTED) row.reject_reason = reason || null;
  let r = await sb.from('comics').update(row).eq('id', c.id);
  if (r.error) return toast('Error: ' + r.error.message);
  r = await sb.from('comic_chapters').update({ status }).eq('comic_id', c.id).eq('status', ST.PENDING);
  if (r.error) toast('Error: ' + r.error.message);
  comicsLoaded = false;
}
async function chapterSetStatus(ch, status, reason) {
  const row = { status }; if (status === ST.REJECTED) row.reject_reason = reason || null;
  const { error } = await sb.from('comic_chapters').update(row).eq('id', ch.id);
  if (error) toast('Error: ' + error.message);
  comicsLoaded = false;
}

/* ----- moderation (admins) ----- */
async function loadComicMod() {
  const box = $('#comicModList'); if (!box) return;
  box.replaceChildren(); if (!isAdmin) return;
  const [cs, chs] = await Promise.all([
    sb.from('comics').select('*').or('status.eq.' + ST.PENDING + ',reported.eq.true').order('created_at', { ascending: true }),
    sb.from('comic_chapters').select('*, comics(title,author,status,nsfw)').eq('status', ST.PENDING).order('created_at', { ascending: true })
  ]);
  if (cs.error) { box.append(h('div', { class: 'hint', style: 'margin:0 16px' }, 'Cómics: ' + cs.error.message + comicHint(cs.error.message))); return; }
  const comicList = cs.data || [];
  const chapList = (chs.data || []).filter(x => x.comics && x.comics.status === ST.APPROVED);
  if (!comicList.length && !chapList.length) { box.append(h('div', { class: 'hint', style: 'margin:0 16px 14px' }, 'Cómics: nada por revisar.')); return; }
  const act = (label, cls, fn) => h('button', { class: 'btn ' + cls, onclick: async ev => { ev.target.disabled = true; await fn(); loadComicMod(); } }, label);
  const reject = fn => async () => { const r = prompt('Razón del rechazo (la verá el artista):'); if (r === null) return; await fn(r.trim().slice(0, 300) || null); };
  box.append(h('h2', { style: 'margin:18px 16px 10px' }, 'Cómics por revisar (' + (comicList.length + chapList.length) + ')'));
  comicList.forEach(c => box.append(h('div', { class: 'mod-item' }, thumbImg(c.cover_path, { alt: '' }),
    h('div', { class: 'info' },
      h('div', {}, h('span', { class: 'badge' }, c.status), c.nsfw ? h('span', { class: 'badge' }, 'NSFW') : null, c.reported ? h('span', { class: 'badge' }, '⚑ reportado') : null),
      h('div', {}, h('b', {}, c.title)), h('div', {}, 'por ' + c.author),
      h('div', { class: 'btns' },
        h('button', { class: 'btn', onclick: () => { if (!!c.nsfw !== nsfwOn) setNsfw(!!c.nsfw); openComic(c); } }, 'Revisar'),
        act('Aprobar', 'primary', () => comicSetStatus(c, ST.APPROVED)),
        act('Rechazar', '', reject(r => comicSetStatus(c, ST.REJECTED, r))),
        act('Eliminar', 'danger', () => deleteComic(c)))))));
  chapList.forEach(ch => box.append(h('div', { class: 'mod-item' },
    h('div', { class: 'info' },
      h('div', {}, h('span', { class: 'badge' }, 'capítulo nuevo')),
      h('div', {}, h('b', {}, 'Cap. ' + ch.num + (ch.title ? ' · ' + ch.title : '')), ' de «' + ch.comics.title + '»'),
      h('div', {}, 'por ' + ch.comics.author + ' · ' + (ch.panels || []).length + ' paneles'),
      h('div', { class: 'btns' },
        h('button', { class: 'btn', onclick: async () => { const { data } = await sb.from('comics').select('*').eq('id', ch.comic_id).limit(1); const c = data && data[0]; if (!c) return; if (!!c.nsfw !== nsfwOn) setNsfw(!!c.nsfw); openComic(c); } }, 'Revisar'),
        act('Aprobar', 'primary', () => chapterSetStatus(ch, ST.APPROVED)),
        act('Rechazar', '', reject(r => chapterSetStatus(ch, ST.REJECTED, r))),
        act('Eliminar', 'danger', () => deleteChapter(ch)))))));
}

/* ----- upload ----- */
let cuPanels = [], cuPreset = null, cuMine = [];
const cuMode = () => (document.querySelector('input[name=cuMode]:checked') || {}).value || 'new';
function cuApplyMode() {
  const chapter = cuMode() === 'chapter';
  $('#cuNew').hidden = chapter; $('#cuChap').hidden = !chapter;
  $('#cuCover').required = !chapter;
  if (chapter) cuUpdateNext(); else $('#cuChapH').textContent = T('Capítulo ') + 1;
}
async function cuNextNum(comicId) {
  const { data } = await sb.from('comic_chapters').select('num').eq('comic_id', comicId).order('num', { ascending: false }).limit(1);
  return ((data && data[0] && data[0].num) || 0) + 1;
}
async function cuUpdateNext() {
  const id = $('#cuComic').value;
  if (!id) { $('#cuChapH').textContent = T('Capítulo'); return; }
  const n = await cuNextNum(id);
  if ($('#cuComic').value === id) $('#cuChapH').textContent = T('Capítulo ') + n;
}
async function prepComicUpload() {
  if (!user) return;
  const me = allProfiles.find(p => p.user_id === user.id);
  if (me && me.name && !$('#cuAuthor').value) $('#cuAuthor').value = me.name;
  const { data } = await sb.from('comics').select('id,title,status').eq('user_id', user.id).order('created_at', { ascending: false });
  cuMine = data || [];
  const sel = $('#cuComic');
  sel.replaceChildren(...cuMine.map(c => h('option', { value: c.id }, c.title + (c.status !== ST.APPROVED ? ' (' + (c.status === ST.PENDING ? T('en revisión') : c.status) + ')' : ''))));
  if (cuPreset && cuMine.some(c => c.id === cuPreset)) {
    sel.value = cuPreset; document.querySelector('input[name=cuMode][value=chapter]').checked = true;
  } else if (!cuMine.length) document.querySelector('input[name=cuMode][value=new]').checked = true;
  cuPreset = null;
  document.querySelector('input[name=cuMode][value=chapter]').disabled = !cuMine.length;
  cuApplyMode();
}
document.querySelectorAll('input[name=cuMode]').forEach(r => r.addEventListener('change', cuApplyMode));
$('#cuComic').addEventListener('change', cuUpdateNext);
const cuPrev = (inp, img) => inp.addEventListener('change', () => {
  const f = inp.files[0]; if (!f) { img.style.display = 'none'; return; }
  img.src = URL.createObjectURL(f); img.style.display = 'block';
});
cuPrev($('#cuCover'), $('#cuCoverPrev'));
function renderCuList() {
  $('#cuCount').textContent = cuPanels.length + '/' + COMIC_MAX_PANELS;
  $('#cuList').replaceChildren(...cuPanels.map((p, i) => h('div', { class: 'pnl' },
    h('img', { src: p.url, alt: '' }), h('span', { class: 'pn' }, String(i + 1)),
    h('div', { class: 'pnb' },
      Object.assign(h('button', { type: 'button', 'aria-label': T('Mover antes'), onclick: () => cuMove(i, -1) }, '‹'), { disabled: i === 0 }),
      Object.assign(h('button', { type: 'button', 'aria-label': T('Mover después'), onclick: () => cuMove(i, 1) }, '›'), { disabled: i === cuPanels.length - 1 }),
      h('button', { type: 'button', 'aria-label': T('Quitar'), onclick: () => { URL.revokeObjectURL(p.url); cuPanels.splice(i, 1); renderCuList(); } }, '✕')))));
}
function cuMove(i, d) { const j = i + d; if (j < 0 || j >= cuPanels.length) return; [cuPanels[i], cuPanels[j]] = [cuPanels[j], cuPanels[i]]; renderCuList(); }
$('#cuPanels').addEventListener('change', e => {
  const files = [...e.target.files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  e.target.value = '';
  for (const f of files) {
    if (cuPanels.length >= COMIC_MAX_PANELS) { toast(T('Máximo de paneles por capítulo: ') + COMIC_MAX_PANELS); break; }
    if (!ALLOWED_TYPES.includes(f.type)) { toast(T('Formato no permitido. Usa JPG, PNG, WebP o GIF.') + ' (' + f.name + ')'); continue; }
    if (f.size > MAX_FILE_MB * 1024 * 1024) { toast(f.name + ': ' + T('pesa más de ') + MAX_FILE_MB + ' MB.'); continue; }
    cuPanels.push({ file: f, url: URL.createObjectURL(f) });
  }
  renderCuList();
});
function cuReset() {
  cuPanels.forEach(p => URL.revokeObjectURL(p.url)); cuPanels = [];
  $('#cuForm').reset(); $('#cuCoverPrev').style.display = 'none'; renderCuList(); updCounters(); cuApplyMode();
}
async function comicEncode(file, maxW, kb, hardKb) {
  const bmp = await createImageBitmap(file);
  if (!bmp.width || !bmp.height) throw new Error(file.name + ': ' + T('imagen no válida.'));
  const s = Math.min(1, maxW / bmp.width);
  const w = Math.max(1, Math.round(bmp.width * s)), hh = Math.max(1, Math.round(bmp.height * s));
  if (hh > 16000) { bmp.close?.(); throw new Error(file.name + ': ' + T('es demasiado alta (máx. 16000 px). Pártela en dos.')); }
  const c = document.createElement('canvas'); c.width = w; c.height = hh;
  c.getContext('2d').drawImage(bmp, 0, 0, w, hh); bmp.close?.();
  let blob;
  for (let q = 0.85; q >= 0.5; q -= 0.07) {
    blob = await new Promise(r => c.toBlob(r, 'image/webp', q));
    if (blob && blob.size <= kb * 1024) break;
  }
  if (!blob || blob.size > hardKb * 1024) throw new Error(file.name + ': ' + T('pesa demasiado incluso comprimida. Redúcela un poco.'));
  return { blob, w, h: hh };
}
async function pool(items, n, fn) {
  let i = 0, err = null; const out = new Array(items.length);
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (!err && i < items.length) { const k = i++; try { out[k] = await fn(items[k], k); } catch (e) { err = err || e; } }
  }));
  if (err) throw err; return out;
}
$('#cuForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (!user) return openAuth();
  const mode = cuMode(), btn = $('#cuBtn');
  let title, author, desc, tags, comicId, coverFile, introFile;
  const headFile = $('#cuChHead').files[0];
  const chTitle = clean($('#cuChTitle').value);
  try {
    if (!cuPanels.length) throw new Error(T('Agrega al menos un panel.'));
    if (chTitle.length > COMIC_CH_TITLE_MAX) throw new Error(T('El título del capítulo es demasiado largo.'));
    for (const f of [headFile, $('#cuIntro').files[0], $('#cuCover').files[0]].filter(Boolean)) {
      if (!ALLOWED_TYPES.includes(f.type)) throw new Error(T('Formato no permitido. Usa JPG, PNG, WebP o GIF.'));
      if (f.size > MAX_FILE_MB * 1024 * 1024) throw new Error(f.name + ': ' + T('pesa más de ') + MAX_FILE_MB + ' MB.');
    }
    if (mode === 'new') {
      title = clean($('#cuTitle').value); author = clean($('#cuAuthor').value); desc = $('#cuDesc').value.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
      if (title.length < 3 || title.length > MAX_TITLE) throw new Error('El título debe tener de 3 a ' + MAX_TITLE + ' caracteres.');
      if (author.length < 2 || author.length > MAX_AUTHOR) throw new Error('El autor debe tener de 2 a ' + MAX_AUTHOR + ' caracteres.');
      if (desc.length > COMIC_DESC_MAX) throw new Error(T('La descripción es demasiado larga.'));
      tags = parseTags($('#cuTags').value); if (!tags.length) throw new Error(T('Agrega al menos 1 tag.'));
      coverFile = $('#cuCover').files[0]; if (!coverFile) throw new Error(T('Falta la portada.'));
      introFile = $('#cuIntro').files[0];
    } else {
      comicId = $('#cuComic').value; if (!comicId) throw new Error(T('Elige un cómic.'));
    }
  } catch (err) { return toast(err.message); }
  btn.disabled = true;
  const uploaded = [];
  let newComicRow = false;
  try {
    let num = 1;
    if (mode === 'new') comicId = crypto.randomUUID(); else num = await cuNextNum(comicId);
    const base = user.id + '/c/' + comicId + '/', rid = () => crypto.randomUUID().slice(0, 6);
    const put = async (blob, path) => {
      const r = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/webp', upsert: false, cacheControl: '31536000' });
      if (r.error) throw r.error; uploaded.push(path); return path;
    };
    const total = cuPanels.length + (headFile ? 1 : 0) + (mode === 'new' ? 1 + (introFile ? 1 : 0) : 0);
    let done = 0; const tick = () => { btn.textContent = T('Subiendo...') + ' ' + (++done) + '/' + total; };
    btn.textContent = T('Subiendo...') + ' 0/' + total;
    let coverPath, intro = null, header = null;
    if (mode === 'new') {
      const bmp = await createImageBitmap(coverFile);
      const cb = await encodeArtWebp(bmp, COMIC_COVER_PX, 0.85, COMIC_COVER_KB * 1024);
      if (!cb || cb.size > COMIC_COVER_HARD_KB * 1024) throw new Error(T('La portada pesa demasiado. Prueba con una más pequeña.'));
      coverPath = await put(cb, base + 'cover-' + rid() + '.webp');
      try { const tb = await encodeArtWebp(await createImageBitmap(coverFile), 600, 0.75, 120 * 1024); if (tb) await put(tb, thumbPath(coverPath)); } catch (e) { console.warn('miniatura', e); }
      tick();
      if (introFile) { const x = await comicEncode(introFile, COMIC_PANEL_W, COMIC_PANEL_KB, COMIC_PANEL_HARD_KB); intro = { p: await put(x.blob, base + 'intro-' + rid() + '.webp'), w: x.w, h: x.h }; tick(); }
    }
    if (headFile) { const x = await comicEncode(headFile, COMIC_PANEL_W, COMIC_PANEL_KB, COMIC_PANEL_HARD_KB); header = { p: await put(x.blob, base + 'ch' + num + '-head-' + rid() + '.webp'), w: x.w, h: x.h }; tick(); }
    const panels = await pool(cuPanels, 3, async (p, k) => {
      const x = await comicEncode(p.file, COMIC_PANEL_W, COMIC_PANEL_KB, COMIC_PANEL_HARD_KB);
      const path = await put(x.blob, base + 'ch' + num + '-' + String(k + 1).padStart(2, '0') + '-' + rid() + '.webp');
      tick(); return { p: path, w: x.w, h: x.h };
    });
    const status = isAdmin ? ST.APPROVED : ST.PENDING;
    if (mode === 'new') {
      const ins = await sb.from('comics').insert({ id: comicId, user_id: user.id, title, author, description: desc || null, tags,
        nsfw: document.querySelector('input[name=cuNsfw]:checked').value === '1', cover_path: coverPath, intro, status });
      if (ins.error) throw ins.error; newComicRow = true;
    }
    const ch = await sb.from('comic_chapters').insert({ comic_id: comicId, user_id: user.id, num, title: chTitle || null, header, panels, status });
    if (ch.error) throw ch.error;
    toast(T(isAdmin ? '¡Publicado!' : '¡Listo! Quedó en revisión y aparecerá cuando sea aprobado.'));
    cuReset(); comicsLoaded = false; go('comics');
  } catch (err) {
    if (newComicRow) { try { await sb.from('comics').delete().eq('id', comicId); } catch (e) {} }
    await removeFiles(uploaded);
    toast(T('No se pudo subir: ') + (err.message || err));
  }
  btn.disabled = false; btn.textContent = T('Enviar a revisión');
});
cuApplyMode(); renderComics();
 
