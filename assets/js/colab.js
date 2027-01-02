/* ====== COLAB: Share My Art! x Stuff it! ======
   Para añadir o quitar Huglets, edita HUGLETS (nombre del archivo en colab/Huglets/, sin .png). */
const COLAB_DIR = 'colab';
const COLAB_MAX = 6;            // máximo de Huglets en pantalla
const HUGLETS = [
  'allurvia_48','armoress_36','berri_29','bubbly_6','bud_31','champette_47','charry_28','chilly_39',
  'chocki_42','creep_50','dollyreaper_31','drippy_6','ectopom_33','emby_7','fishi_32','flamb_1',
  'flora_11','flurle_35','ghastbelle_32','glacir_37','glitz_39','globule_26','gobphant_46','icy_27',
  'ivyrose_32','jabs_50','k_mu_50','kindle_30','leefy_12','luminano_32','maneko_40','mimira_42',
  'moody_34','mossi_30','mudkei_27','noct_48','patchi_28','pepper_36','pharace_18','pharace_50',
  'pumbl_45','pummel_50','purrpane_29','ruff_49','sertox_48','sting_40','taiga_23','terrini_43',
  'tox_44','vial_38','wrappa_42'
];


/* ---------- Concurso ---------- */
const EVENT = {
  id: 'stuffit',   // mismo valor que en event-stuffit.sql
  start: Date.parse('2027-01-01T00:00:00-06:00'),
  end: Date.parse('2027-01-31T00:00:00-06:00')   // el 30 de enero cuenta completo (hora del centro de México)
};
const eventOpen = () => Date.now() >= EVENT.start && Date.now() < EVENT.end;

/* trae las obras del evento y las junta con `works` para que los likes y el visor funcionen */
async function addEventWorks() {
  const { data, error } = await sb.from('works').select('*').eq('status', ST.APPROVED).eq('event', EVENT.id);
  if (error) return console.warn('evento:', error.message);
  const have = new Set(works.map(w => w.id));
  works.push(...(data || []).filter(w => !have.has(w.id)));
}

function renderColab() {
  const feed = document.getElementById('colabFeed'); if (!feed) return;
  const en = typeof LANG !== 'undefined' && LANG === 'en';
  const open = eventOpen(), over = Date.now() >= EVENT.end;
  const list = works.filter(w => w.event === EVENT.id)
    .sort((a, b) => over
      ? (b.like_count || 0) - (a.like_count || 0) || a.created_at.localeCompare(b.created_at)
      : b.created_at.localeCompare(a.created_at));
  $('#colabGalH').textContent = over ? (en ? 'Final ranking' : 'Clasificación final') : (en ? 'Contest entries' : 'Obras concursantes');
  $('#colabState').textContent = over
    ? (en ? 'Voting is closed. Winners will be confirmed soon.' : 'La votación cerró. Pronto se confirmarán los ganadores.')
    : !open ? (en ? 'The contest starts on January 1st.' : 'El concurso empieza el 1 de enero.')
    : !nsfwOn ? (en ? 'Entries are adults-only (18+).' : 'Las obras son solo para mayores de 18.')
    : list.length ? (en ? 'Vote with the heart. You need an account. Open until January 30th.' : 'Vota con el corazón. Necesitas una cuenta. Abierto hasta el 30 de enero.')
    : (en ? 'No entries yet. Be the first!' : 'Aún no hay obras. ¡Sé la primera persona en participar!');
  const join = $('#colabJoin'), age = $('#colabAge');
  join.hidden = !open; join.textContent = en ? 'Upload my fanart' : 'Subir mi fanart';
  age.hidden = nsfwOn; age.textContent = en ? 'Show entries (18+)' : 'Ver obras (+18)';
  const show = nsfwOn ? list : [];
  feed._cards = show.map((w, i) => {
    const el = card(w, i, show);
    if (over && i < 3) el.prepend(h('div', { class: 'colab-place' }, ['🥇 1', '🥈 2', '🥉 3'][i]));
    return el;
  });
  layoutFeed(feed);
}

document.addEventListener('DOMContentLoaded', () => {
  $('#colabAge').addEventListener('click', () => $('#nsfwSw').click());
  $('#colabJoin').addEventListener('click', () => {
    if (!user) return openAuth();
    go('upload');
    if (isArtist) $('#upEvent').checked = true;
  });
});

/* ---------- Texto del evento (ES / EN). Tipos: h = título, s = sección, p = párrafo, imp = aviso, ul = lista ---------- */
const COLAB_TEXT = {
  es: [
    ['h', '¡LA PRIMERA GRAN COLABORACIÓN DE SHARE MY ART!'],
    ['p', '¡Estamos increíblemente emocionados de anunciar la primera gran colaboración de Share My Art!'],
    ['p', '¡Esta vez nos unimos a Stuff it!, creado por {applchu}!'],
    ['p', 'Para celebrar esta ocasión, organizaremos un concurso de arte dedicado exclusivamente a los fanarts de Stuff it! ¡Será un concurso 100% NSFW! 🔞'],
    ['s', '🏆 PREMIOS'],
    ['p', '¡Las 3 mejores obras de arte ganarán!'],
    ['ul', ['🗝️ Una clave del juego.', '💵 $50 USD.']],
    ['p', 'Los ganadores serán elegidos mediante votaciones públicas directamente en nuestra página web.'],
    ['s', '🎨 ¿CÓMO PARTICIPAR?'],
    ['ul', ['Crea un fanart NSFW de Stuff it!', 'Una vez terminado tu dibujo, súbelo a Share My Art. (Únicamente cuando el evento comience).', 'Tu obra estará disponible para que la comunidad pueda votar por ella públicamente en nuestro sitio web.', '¡Consigue votos de la comunidad y compite por los premios!']],
    ['imp', '¡Importante! No se aceptarán publicaciones anticipadas. Las obras solo podrán subirse una vez que comience el evento.'],
    ['s', '📅 FECHAS DE VOTACIÓN'],
    ['ul', ['🗳️ Inicio: 1 de enero.', '⏳ Último día: 30 de enero.']],
    ['p', '¡Asegúrate de subir tu obra terminada para que toda la comunidad pueda verla y votar por ella!'],
    ['p', '¡Estamos ansiosos por ver su creatividad y sus diferentes interpretaciones del juego!'],
    ['p', 'Un enorme agradecimiento a {applchu} por hacer posible esta colaboración. 💙']
  ],
  en: [
    ['h', '💙 SHARE MY ART\'S FIRST MAJOR COLLABORATION!'],
    ['p', 'We\'re incredibly excited to announce Share My Art\'s first major collaboration!'],
    ['p', 'This time, we\'re teaming up with Stuff it!, created by {applchu}!'],
    ['p', 'To celebrate this occasion, we\'re hosting an art competition dedicated exclusively to Stuff it! fanart. This will be a 100% NSFW competition! 🔞'],
    ['s', '🏆 PRIZES'],
    ['p', 'The TOP 3 artworks will win!'],
    ['ul', ['🗝️ A Game Key.', '💵 $50 USD.']],
    ['p', 'Winners will be determined through public voting directly on our website.'],
    ['s', '🎨 HOW TO PARTICIPATE'],
    ['ul', ['Create some NSFW Stuff it! fanart.', 'Once your artwork is finished, upload it to Share My Art. (Only once the event officially begins).', 'Your submission will be available for the community to vote on publicly through our website.', 'Get votes from the community and compete for the prizes!']],
    ['imp', 'Important! Early submissions will not be accepted. Artwork can only be uploaded once the event officially begins.'],
    ['s', '📅 VOTING PERIOD'],
    ['ul', ['🗳️ Starts: January 1st.', '⏳ Last day: January 30th.']],
    ['p', 'Make sure to upload your finished artwork so the entire community can see it and vote for it!'],
    ['p', 'We can\'t wait to see your creativity and your different interpretations of the game!'],
    ['p', 'A huge thank you to {applchu} for making this collaboration possible. 💙']
  ]
};
function colabRenderText() {
  const box = document.getElementById('colabInfo'); if (!box) return;
  const blocks = COLAB_TEXT[(typeof LANG !== 'undefined' && LANG === 'en') ? 'en' : 'es'];
  box.replaceChildren(...blocks.map(([t, v]) => {
    if (t === 'ul') { const ul = document.createElement('ul'); v.forEach(x => { const li = document.createElement('li'); li.textContent = x; ul.append(li); }); return ul; }
    const el = document.createElement(t === 'h' ? 'h3' : t === 's' ? 'h4' : 'p');
    if (t === 'imp') el.className = 'imp';
    v.split('{applchu}').forEach((part, i) => {            // {applchu} -> enlace en negrita a su X
      if (i) { const a = document.createElement('a'); a.href = 'https://x.com/applchu'; a.target = '_blank'; a.rel = 'noopener noreferrer'; const b = document.createElement('strong'); b.textContent = 'Applchu'; a.append(b); el.append(a); }
      if (part) el.append(document.createTextNode(part));
    });
    return el;
  }));
}
document.addEventListener('DOMContentLoaded', colabRenderText);

const colab = { raf: 0, last: 0, walkers: [] };
const colabStage = () => document.getElementById('colabStage');

function colabPick(n) {
  const pool = HUGLETS.slice();
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.slice(0, n);
}

function colabBuild() {
  const stage = colabStage(); if (!stage) return;
  const lane = stage.querySelector('.colab-lane');
  lane.replaceChildren();
  colab.walkers = colabPick(Math.min(COLAB_MAX, HUGLETS.length)).map(name => {
    const img = document.createElement('img');
    img.src = COLAB_DIR + '/Huglets/' + name + '.png';
    img.alt = ''; img.draggable = false;
    const bob = document.createElement('div'); bob.className = 'hg-bob'; bob.append(img);
    const flip = document.createElement('div'); flip.className = 'hg-flip'; flip.append(bob);
    const el = document.createElement('div'); el.className = 'hg'; el.append(flip);
    lane.append(el);
    const w = {
      el, flip, bob, name,
      x: 0, dir: Math.random() < .5 ? 1 : -1,
      speed: 12 + Math.random() * 12,        // px/s (lentos)
      v: 0,                                  // 0..1, arranca y frena suave
      turning: 0,                            // segundos que faltan de giro
      idle: 0,                               // segundos de pausa
      timer: 3 + Math.random() * 6,          // segundos caminando antes de pausar o girar
      delay: Math.random() * 2, ready: false
    };
    bob.style.animationDuration = (.85 + Math.random() * .3).toFixed(2) + 's';
    bob.style.animationDelay = (-Math.random()).toFixed(2) + 's';
    img.addEventListener('load', () => colabPlace(w, true));
    img.addEventListener('error', () => { el.style.display = 'none'; w.dead = true; });
    return w;
  });
}

function colabBounds(w) {
  const lane = colabStage().querySelector('.colab-lane');
  return Math.max(0, lane.clientWidth - w.el.offsetWidth);
}
function colabPlace(w, first) {
  if (first) { const i = colab.walkers.indexOf(w), n = colab.walkers.length; const slot = colabBounds(w) / n; w.x = Math.min(colabBounds(w), Math.max(0, (i + Math.random()) * slot)); w.ready = true; }
  colabDraw(w);
}
function colabDraw(w) {
  w.el.style.transform = 'translateX(' + w.x.toFixed(1) + 'px)';
  /* al girar, el sprite se aplasta hasta 0 y se abre del otro lado */
  let sx = w.dir;
  if (w.turning > 0) {
    const t = 1 - w.turning / .5;                       // 0 -> 1
    sx = (t < .5 ? w.prevDir * (1 - t * 2) : w.dir * ((t - .5) * 2));
  }
  w.flip.style.transform = 'scaleX(' + sx.toFixed(3) + ')';
}
function colabTurn(w) { w.prevDir = w.dir; w.dir = -w.dir; w.turning = .5; w.timer = 4 + Math.random() * 8; }

function colabTick(now) {
  const dt = Math.min(.05, (now - colab.last) / 1000 || 0); colab.last = now;
  for (const w of colab.walkers) {
    if (w.dead || !w.ready) continue;
    if (w.delay > 0) { w.delay -= dt; continue; }
    const stopped = w.turning > 0 || w.idle > 0;
    w.v += ((stopped ? 0 : 1) - w.v) * Math.min(1, dt * 3);   // aceleración suave
    if (w.turning > 0) w.turning = Math.max(0, w.turning - dt);
    else if (w.idle > 0) w.idle = Math.max(0, w.idle - dt);
    else if ((w.timer -= dt) <= 0) {                     // a veces se detienen a mirar, a veces dan la vuelta
      if (Math.random() < .55) { w.idle = 1.2 + Math.random() * 2.8; w.timer = 3 + Math.random() * 6; if (Math.random() < .35) colabTurn(w); }
      else colabTurn(w);
    }
    w.el.classList.toggle('turning', w.v < .15);          // pausa el balanceo cuando casi no se mueve
    w.x += w.dir * w.speed * w.v * dt;
    const max = colabBounds(w);
    if (w.x <= 0) { w.x = 0; if (w.dir < 0 && !w.turning) colabTurn(w); }
    else if (w.x >= max) { w.x = max; if (w.dir > 0 && !w.turning) colabTurn(w); }
    colabDraw(w);
  }
  colab.raf = requestAnimationFrame(colabTick);
}

function startColab() {
  stopColab();
  colabBuild();
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    colab.walkers.forEach(w => w.el.classList.add('still')); return;  // quietos, sin animar
  }
  colab.last = performance.now();
  colab.raf = requestAnimationFrame(colabTick);
}
function stopColab() { if (colab.raf) cancelAnimationFrame(colab.raf); colab.raf = 0; }
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopColab();
  else if (document.getElementById('v-colab')?.classList.contains('on') && !colab.raf) { colab.last = performance.now(); colab.raf = requestAnimationFrame(colabTick); }
});
window.addEventListener('resize', () => colab.walkers.forEach(w => { if (w.ready) { w.x = Math.min(w.x, colabBounds(w)); colabDraw(w); } }));
