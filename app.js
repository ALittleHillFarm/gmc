import { herd } from './herd.js';
import { labels, pattern, predict, treemap, validOptions } from './model.js';

const find = selector => document.querySelector(selector);
const dialog = find('dialog');
const results = find('#results');
const tip = find('#tip');
const paths = {
  pair: 'M9 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm12 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM6 8v4h12V8m-6 4v4m3 3a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  herd: 'M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M16 3a4 4 0 0 1 0 8m2 3a5 5 0 0 1 4 5v2',
  save: 'M5 5q0-2 2-2h10q2 0 2 2v16l-7-5-7 5Z', plus: 'M12 4v16M4 12h16', close: 'M5 5l14 14M19 5 5 19',
  shuffle: 'M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2q3 0 5-4m4-4q2-4 5-4h2m-3-3 3 3-3 3',
  buck: 'M15 15a6 6 0 1 1-12 0 6 6 0 1 1 12 0Zm-2-4 8-8m-7 0h7v7', doe: 'M18 9a6 6 0 1 1-12 0 6 6 0 1 1 12 0Zm-6 6v7m-4-3h8',
  down: 'M5 9l7 7 7-7', info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v5m0-9v.3',
  map: 'M3 5q0-2 2-2h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2ZM11 3v18m0-10h10', list: 'M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13',
  expand: 'M14 4h6v6m0-6-7 7m-3 9H4v-6m0 6 7-7', arrow: 'M9 5l7 7-7 7', check: 'M4 12l5 5L20 6'
};
const icon = key => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
document.querySelectorAll('[data-icon]').forEach(button => button.insertAdjacentHTML('afterbegin', icon(button.dataset.icon)));
const escape = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const title = key => key.split('+').map(item => labels[item]).join(' + ');
const sexName = sex => sex === 'buck' ? 'Buck' : 'Doe';
const percent = number => `${Number((100 * number).toFixed(3))}%`;
const summary = options => options.map(pair => pair.map(key => labels[key]).join(' / ')).join(' or ');
const descriptions = {
  black: 'A solid black base. Both parents must pass black.',
  gold: 'Cream to deep gold. One gold allele masks any other pattern.',
  swiss: 'A dark body with lighter facial stripes and legs.',
  buckskin: 'A lighter body with a dark cape and dark markings.',
  chamoisee: 'A brown body with a dark dorsal stripe and legs.',
  'cou-blanc': 'A pale front half contrasting with darker hindquarters.'
};
function describe(key) {
  if (key.includes('+')) return `Both patterns may show in varying proportions. ${key.split('+').map(item => descriptions[item]).join(' ')}`;
  return descriptions[key] + (['gold', 'black'].includes(key) ? '' : ' Expressed with black or a matching allele.');
}

const storageKey = 'goat-of-many-colors:v1';
let stored;
try { stored = JSON.parse(localStorage.getItem(storageKey)); } catch { stored = null; }
const array = value => Array.isArray(value) ? value : [];
const state = {
  buck: stored?.buck, doe: stored?.doe, saved: array(stored?.saved),
  view: stored?.view === 'list' ? 'list' : 'map',
  custom: array(stored?.custom).filter(goat => typeof goat?.id === 'string' && /^own-[\w-]+$/.test(goat.id) &&
    typeof goat.name === 'string' && ['buck', 'doe'].includes(goat.sex) && validOptions(goat.options)),
  overrides: Object.fromEntries(herd.filter(goat => Object.hasOwn(labels, stored?.overrides?.[goat.id]) &&
    typeof stored.overrides[goat.id] === 'string').map(goat => [goat.id, stored.overrides[goat.id]]))
};
let goats, buck, doe, predictions;
const byId = id => goats.find(goat => goat.id === id);
const own = goat => state.custom.includes(goat);
const matches = (pair, sire, dam) => pair[0] === sire && pair[1] === dam;
function sync() {
  goats = herd.map(goat => {
    const second = state.overrides[goat.id];
    if (!second) return goat;
    const firstAlleles = new Set(goat.options.map(([first]) => first));
    return { ...goat, options: Array.from(firstAlleles, first => [first, second]) };
  }).concat(state.custom);
  for (const sex of ['buck', 'doe']) {
    if (byId(state[sex])?.sex !== sex) state[sex] = goats.find(goat => goat.sex === sex && goat.id === (sex === 'buck' ? 'polaris' : 'honey'))?.id ?? goats.find(goat => goat.sex === sex).id;
  }
  buck = byId(state.buck);
  doe = byId(state.doe);
  state.saved = state.saved.filter(pair => Array.isArray(pair) && byId(pair[0])?.sex === 'buck' && byId(pair[1])?.sex === 'doe');
  predictions = predict(buck.options, doe.options);
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    find('#storage').hidden = true;
  } catch { find('#storage').hidden = false; }
}

const fallback = 'assets/mark.svg';
function photo(goat) {
  if (!own(goat) && goat.photo) {
    const [x, y, width] = goat.focus;
    return `<span class="avatar"><img alt="" src="${escape(goat.photo)}" style="width:${10000/width}%;transform:translate(-${x}%,-${y}%)"></span>`;
  }
  const src = /^data:image\/(webp|jpeg|png);base64,[a-z0-9+/=]+$/i.test(goat.photo) ? goat.photo : fallback;
  return `<img class="avatar" alt="" src="${src}">`;
}
document.addEventListener('error', event => {
  const image = event.target;
  if (image instanceof HTMLImageElement && image.getAttribute('src') !== fallback) {
    image.src = fallback;
    image.classList.add('fallback');
  }
}, true);
// Keep faces visible in portrait, square and very wide map rectangles.
const framing = {
  gold: 36, black: 81, buckskin: 87, swiss: 96, 'buckskin+swiss': 88,
  'cou-blanc': 15, chamoisee: 20, 'cou-blanc+swiss': 15, 'buckskin+cou-blanc': 16,
  'buckskin+chamoisee': 89, 'chamoisee+cou-blanc': 90, 'chamoisee+swiss': 94
};
const kid = key => `<img src="assets/kids/${key}.webp" style="--focus:${framing[key]}%;--portrait:${(framing[key]+50)/2}%" alt="">`;
const identity = goat => `<span class="identity"><span class="${goat.sex}">${icon(goat.sex)}${sexName(goat.sex)}</span><strong>${escape(goat.name)}</strong><small>${escape(goat.coat)}</small></span>`;
const parent = goat => `<button class="parent" data-pick="${goat.sex}" aria-haspopup="dialog">${photo(goat)}${identity(goat)}${icon('down')}</button>`;
function isParent(parent, name) {
  const normalize = value => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return Boolean(normalize(name)) && [parent.name, parent.registered, parent.id, parent.reg].some(value => normalize(value) === normalize(name));
}
function layout() {
  const width = results.clientWidth, height = results.clientHeight;
  if (!width || !height || state.view !== 'map') return;
  const boxes = treemap(predictions.map(item => item.probability), width, height);
  boxes.forEach((box, index) => {
    const tile = results.children[index];
    for (const [key, size] of Object.entries(box)) tile.style[key] = `${size}px`;
    const compact = box.width < 110 || box.height < 80;
    tile.querySelector('.caption').textContent = compact ? predictions[index].key.split('+').map(key => labels[key].slice(0, 3)).join('+') : title(predictions[index].key);
  });
}
// Commit tile sizes after the browser finishes measuring the new viewport.
let resizeFrame;
new ResizeObserver(() => {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(layout);
}).observe(results);

function renderPair() {
  find('.parents').innerHTML = `${parent(buck)}<span class="cross">${icon('close')}</span>${parent(doe)}`;
  find('#warning').hidden = !(isParent(buck, doe.sire) || isParent(doe, buck.dam));
  const saved = state.saved.some(pair => matches(pair, buck.id, doe.id));
  const save = find('[data-action="save"]');
  save.setAttribute('aria-pressed', saved);
  save.title = saved ? 'Remove saved pairing' : 'Save pairing';
  save.querySelector('span').textContent = saved ? 'Saved' : 'Save pairing';
  document.querySelectorAll('[data-view]').forEach(button => button.setAttribute('aria-pressed', state.view === button.dataset.view));
  results.className = state.view;
  results.innerHTML = predictions.map(({ key, probability }, index) => {
    const chance = percent(probability);
    const label = title(key);
    const content = state.view === 'map' ? `${kid(key)}${icon('expand')}<span class="overlay"><b>${chance}</b><span class="caption">${label}</span></span>` :
      `${kid(key)}<span class="list-copy"><strong>${label}</strong><small>${describe(key)}</small><span class="track"><span style="width:${chance}"></span></span></span><b>${chance}</b>${icon('arrow')}`;
    return `<button data-result="${index}" aria-label="${chance} ${label}, show inheritance" aria-haspopup="dialog">${content}</button>`;
  }).join('');
  layout();
}

function hideTip() { tip.hidden = true; }
function showTip(button) {
  const item = predictions[button.dataset.result];
  const route = item.paths[0];
  tip.innerHTML = `<strong>${percent(item.probability)} · ${title(item.key)}</strong>${describe(item.key)}<small>${item.paths.length > 1 ? 'Example: ' : ''}${labels[route.paternal]} from ${escape(buck.name)}, ${labels[route.maternal]} from ${escape(doe.name)}.</small>`;
  tip.hidden = false;
  const rect = button.getBoundingClientRect();
  const across = tip.offsetWidth + 12, down = tip.offsetHeight + 12;
  let left = rect.left + (rect.width - tip.offsetWidth) / 2, top = rect.top - down;
  if (rect.right + across < innerWidth) { left = rect.right + 10; top = rect.top + 12; }
  else if (rect.left > across) { left = rect.left - across; top = rect.top + 12; }
  else if (top < 8) top = rect.bottom + 8;
  tip.style.left = `${Math.max(8, Math.min(left, innerWidth - across))}px`;
  tip.style.top = `${Math.max(8, Math.min(top, innerHeight - down))}px`;
}
results.addEventListener('pointerover', event => {
  const button = event.target.closest('button');
  if (button && event.pointerType === 'mouse') showTip(button);
});
results.addEventListener('focusin', event => { if (event.target.matches('button:focus-visible')) showTip(event.target); });
results.addEventListener('focusout', hideTip);
results.addEventListener('pointerleave', hideTip);
window.addEventListener('scroll', hideTip);
window.addEventListener('resize', hideTip);
window.addEventListener('keydown', event => { if (event.key === 'Escape') hideTip(); });

function modal(heading, content) {
  hideTip();
  dialog.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${escape(heading)}</h2><button data-action="close" aria-label="Close">${icon('close')}</button></div><div class="body">${content}</div>`;
  // Let touch users browse the list before they choose to open the keyboard.
  if (matchMedia('(pointer: coarse)').matches) dialog.querySelector('[autofocus]')?.removeAttribute('autofocus');
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  (dialog.querySelector('[autofocus]') || dialog.querySelector('button')).focus();
}
function details(item) {
  modal(`${title(item.key)} · ${percent(item.probability)}`, `<div class="full">${kid(item.key)}</div><p>${describe(item.key)}</p>
    <h3>Inherited alleles</h3><table><thead><tr><th scope="col">${escape(buck.name)} (buck)</th><th scope="col">${escape(doe.name)} (doe)</th><th scope="col">Per kid</th></tr></thead><tbody>
    ${item.paths.map(path => `<tr><td>${labels[path.paternal]}</td><td>${labels[path.maternal]}</td><td>${percent(path.probability)}</td></tr>`).join('')}</tbody></table>
    <p>Each kid has an estimated ${percent(item.probability)} chance of this pattern. A single litter can look quite different. The portrait is an AI example.</p><button class="link" data-action="model">Model details</button>`);
}
function assumptions(goat) {
  return `<h3>${escape(goat.name)} · ${sexName(goat.sex)}</h3><strong>${summary(goat.options)}</strong>
    ${state.overrides[goat.id] ? '<p>You changed the second allele. The family notes below describe the original estimate.</p>' : ''}<p>${escape(goat.note || 'Based on your selected alleles.')}</p>`;
}
function model() {
  modal('How predictions work', `<p>At the Agouti locus, a kid inherits one of each parent’s two copies of the gene. Each copy has a 50% chance of passing on. We give each proposed pair of alleles equal weight. The farm records describe visible coats. The genotypes below are estimates.</p>
    ${[buck, doe].map(goat => `${assumptions(goat)}<button class="link" data-profile="${escape(goat.id)}">View profile and adjust alleles</button>`).join('')}
    <h3>Reading the map</h3><p>Tile area represents probability per kid. In this model, gold masks every other pattern. Black shows only with two black copies. Two different intermediate alleles can show together.</p>
    <p>These estimates cover six base patterns and their combinations. White markings, other modifiers and breeding suitability are outside the model. The AI portraits show examples of each coat.</p>
    <a target="_blank" rel="noopener noreferrer" href="https://aabmgs.org.au/nigerian-dwarf-goat-colour-pattern-genetics/">Nigerian Dwarf colour pattern genetics ↗</a>`);
}

function roster(container, sex, query, picking = false) {
  const filtered = goats.filter(goat => (!sex || goat.sex === sex) &&
    [goat.name, goat.registered, goat.reg, goat.coat].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  container.innerHTML = filtered.map(goat => {
    const id = escape(goat.id);
    return `<div class="row"><button data-${picking ? 'select' : 'profile'}="${id}">${photo(goat)}<span class="copy"><strong>${escape(goat.name)}</strong>
      <small>${sexName(goat.sex)}${goat.reg ? ` · ${escape(goat.reg)}` : ''}</small><small>${escape(goat.coat)}</small></span>
      ${picking ? (goat.id === state[sex] ? icon('check') : '') : icon('arrow')}</button>
      ${picking ? `<button class="link" data-profile="${id}" aria-label="Profile for ${escape(goat.name)}">Profile</button>` : ''}</div>`;
  }).join('') || '<p>No matching goats. Try a different name or number.</p>';
}
function renderHerd() {
  roster(find('#herd .roster'), find('#herd select').value, find('#herd input').value);
}
find('#herd input').oninput = renderHerd;
find('#herd select').onchange = renderHerd;
function picker(sex) {
  modal(`Choose a ${sex}`, `<input type="search" autofocus aria-label="Search ${sex}s" placeholder="Name, coat or ADGA number"><div class="roster"></div>`);
  const input = dialog.querySelector('input');
  input.oninput = () => roster(dialog.querySelector('.roster'), sex, input.value, true);
  input.oninput();
}
const alleleChoices = chosen => Object.entries(labels).map(([key, label]) => `<option value="${key}" ${key === chosen ? 'selected' : ''}>${label}</option>`).join('');
function profile(goat) {
  const id = escape(goat.id);
  const fields = { 'Registered name': goat.registered, ADGA: goat.reg, Born: goat.dob, Sire: goat.sire, Dam: goat.dam, Casein: goat.casein };
  const source = !own(goat) ? `<a target="_blank" rel="noopener noreferrer" href="${escape(goat.source)}">A Little Hill Farm ↗</a>` : '';
  const registry = goat.reg ? `<a target="_blank" rel="noopener noreferrer" href="https://genetics.adga.org/GoatDetail.aspx?RegNumber=${encodeURIComponent(goat.reg)}">ADGA record ↗</a>` : '';
  const original = herd.find(item => item.id === goat.id);
  const portrait = original?.photo ? `<img class="coat-photo" src="${original.id === 'polaris' ? 'assets/herd/polaris.webp' : escape(original.photo)}" alt="${escape(goat.name)} at the farm">` : photo(goat);
  modal(goat.name, `<div class="portrait">${portrait}<div>${sexName(goat.sex)}<strong>${escape(goat.coat)}</strong></div></div>
    <dl>${Object.entries(fields).filter(([, value]) => value).map(([label, value]) => `<dt>${label}</dt><dd>${escape(value)}</dd>`).join('')}</dl>
    <div class="actions">${source}${registry}</div>${assumptions(goat)}
    ${own(goat) ? `<div class="actions"><button class="outline" data-edit="${id}">Edit goat</button><button class="danger" data-remove="${id}">Remove goat</button></div>` :
    `<form id="override"><label>Model a different second allele<select name="second"><option value="">Original: ${summary(original.options)}</option>${alleleChoices(state.overrides[goat.id])}</select></label>
      <p>This changes pairings with ${escape(goat.name)} in this browser. The recorded coat and relatives’ assumptions stay the same.</p><div class="actions"><button class="outline" type="submit">Apply assumption</button><button type="button" class="link" data-reset="${id}">Reset</button></div></form>`}
    <button class="primary use" data-select="${id}">Use as ${goat.sex}</button>`);
  if (original) find('#override').onsubmit = event => {
    event.preventDefault();
    const value = new FormData(event.target).get('second');
    if (value) state.overrides[goat.id] = value;
    else delete state.overrides[goat.id];
    sync();
    renderPair();
    profile(byId(goat.id));
  };
}

async function thumbnail(file) {
  if (file.size > 15 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPEG, PNG or WebP photo up to 15 MB.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', 0.82);
  } finally { bitmap.close(); }
}

function editor(goat) {
  const field = (name, label, attrs = '') => `<label>${label}<input name="${name}" maxlength="90" value="${escape(goat?.[name])}" ${attrs}></label>`;
  const [first, second] = goat?.options[0] ?? ['buckskin', 'black'];
  modal(goat ? 'Edit goat' : 'Add goat', `<form id="editor"><div class="fields">
    ${field('name', 'Short name', 'required autofocus pattern=".*\\S.*"')}
    <label>Sex<select name="sex"><option value="buck">Buck</option><option value="doe" ${goat?.sex === 'doe' ? 'selected' : ''}>Doe</option></select></label>
    ${field('registered', 'Registered name (optional)')}${field('reg', 'ADGA number (optional)', 'pattern="[A-Za-z]{0,4}[0-9]{5,10}[A-Za-z]?" title="Use up to four letters, 5–10 digits and an optional final letter" placeholder="D002464894"')}
    ${field('sire', 'Sire (optional)')}${field('dam', 'Dam (optional)')}
    <label>Base coat allele<select name="first">${alleleChoices(first)}</select></label><label>Second allele<select name="second">${alleleChoices(second)}</select></label></div>
    <div class="preview"><span id="sample"></span><div><small>Example kid coat</small><strong id="preview"></strong></div></div>
    <p>Each copy has a 50% chance of passing on. If you’re unsure, try black as a possible hidden allele. You can change it later.</p>
    <label>${goat?.photo ? 'Replace photo' : 'Photo'} (optional)<input id="upload" type="file" accept="image/jpeg,image/png,image/webp"></label>
    ${goat?.photo ? '<label class="remove-photo"><input type="checkbox" id="clear-photo"> Remove existing photo</label>' : ''}
    <p role="alert" id="upload-error" hidden></p>
    <p>Saved in this browser only. ADGA numbers link to the registry. <a id="lookup" target="_blank" rel="noopener noreferrer" hidden>Check record ↗</a></p>
    <div class="actions"><button class="primary" type="submit">${goat ? 'Save changes' : 'Add goat'}</button><button type="button" data-action="close">Cancel</button></div></form>`);
  const form = find('#editor');
  const preview = () => {
    const key = pattern(form.elements.first.value, form.elements.second.value);
    find('#preview').textContent = title(key);
    find('#sample').innerHTML = key === 'gold' ? '<img src="assets/kids/gold-example.webp" alt="">' : kid(key);
  };
  form.elements.first.onchange = form.elements.second.onchange = preview;
  preview();
  const register = form.elements.reg;
  register.oninput = () => {
    const link = find('#lookup');
    link.hidden = !register.value || !register.validity.valid;
    link.href = 'https://genetics.adga.org/GoatDetail.aspx?RegNumber=' + encodeURIComponent(register.value.toUpperCase());
  };
  register.oninput();
  const upload = find('#upload');
  const clear = find('#clear-photo');
  if (clear) clear.onchange = () => { if (clear.checked) upload.value = ''; };
  upload.onchange = () => {
    if (clear) clear.checked = false;
    find('#upload-error').hidden = true;
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const values = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()]));
    const { first, second, ...fields } = values;
    if (goat && fields.sex !== goat.sex && state.saved.some(pair => pair.includes(goat.id)) && !confirm('Changing sex will remove saved pairings with this goat. Continue?')) return;
    let image = clear?.checked ? '' : goat?.photo;
    if (upload.files.length) {
      const submit = form.querySelector('[type=submit]');
      submit.disabled = true;
      try { image = await thumbnail(upload.files[0]); }
      catch (error) {
        const warning = form.querySelector('#upload-error');
        warning.textContent = error instanceof DOMException ? 'This photo could not be read. Try a JPEG, PNG or WebP.' : error.message;
        warning.hidden = false;
        return;
      } finally { submit.disabled = false; }
      if (!dialog.open || !form.isConnected) return;
    }
    const entry = { ...fields, photo: image, id: goat?.id ?? `own-${crypto.randomUUID()}`, reg: fields.reg.toUpperCase(),
      coat: title(pattern(first, second)), options: [[first, second]], note: 'Assumed allele pair entered locally.' };
    if (goat) state.custom[state.custom.indexOf(goat)] = entry;
    else state.custom.unshift(entry);
    state[entry.sex] = entry.id;
    refresh('pair');
  };
}

function renderSaved() {
  find('#favorites').innerHTML = state.saved.map(([sire, dam], index) => {
    const first = byId(sire), second = byId(dam);
    const names = `${escape(first.name)} × ${escape(second.name)}`;
    return `<div class="row"><button data-open="${index}"><span class="twins">${photo(first)}${photo(second)}</span><span class="copy"><strong>${names}</strong><small>${escape(first.coat)} × ${escape(second.coat)}</small></span>${icon('arrow')}</button><button class="link" data-unsave="${index}" aria-label="Unsave ${names}">Unsave</button></div>`;
  }).join('') || `<p>Save a pairing in the explorer to revisit it here.</p><button class="primary" data-page="pair">Explore pairings</button>`;
}
function refresh(page, focus) {
  if (dialog.open) dialog.close();
  hideTip();
  sync();
  document.querySelectorAll('main section').forEach(section => section.hidden = section.id !== page);
  document.querySelectorAll('nav button').forEach(button => {
    if (button.dataset.page === page) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  if (page === 'pair') renderPair();
  if (page === 'herd') renderHerd();
  if (page === 'saved') renderSaved();
  if (focus) find(focus)?.focus({ preventScroll: true });
  find('#status').textContent = page === 'pair' ? `${buck.name} and ${doe.name}: ${predictions.map(item => `${title(item.key)} ${percent(item.probability)}`).join(', ')}` : find(`#${page} h1`).textContent;
}
function shuffle() {
  const bucks = goats.filter(goat => goat.sex === 'buck');
  const does = goats.filter(goat => goat.sex === 'doe');
  const size = bucks.length * does.length;
  const current = bucks.indexOf(buck) * does.length + does.indexOf(doe);
  const next = (current + 1 + Math.floor(Math.random() * (size - 1))) % size;
  state.buck = bucks[Math.floor(next / does.length)].id;
  state.doe = does[next % does.length].id;
  refresh('pair');
}
document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const data = button.dataset;
  if (data.page) refresh(data.page);
  if (data.pick) picker(data.pick);
  if (data.profile) profile(byId(data.profile));
  if (data.edit) editor(byId(data.edit));
  if (data.remove && confirm('Remove this goat and all its saved pairings from this browser?')) {
    state.custom = state.custom.filter(goat => goat.id !== data.remove);
    refresh(find('#herd').hidden ? 'pair' : 'herd');
  }
  if (data.reset) {
    delete state.overrides[data.reset];
    sync();
    renderPair();
    profile(byId(data.reset));
  }
  if (data.select) {
    const goat = byId(data.select);
    state[goat.sex] = goat.id;
    refresh('pair', `[data-pick="${goat.sex}"]`);
  }
  if (data.view) { state.view = data.view; refresh('pair'); }
  if (data.result !== undefined) details(predictions[data.result]);
  if (data.open !== undefined) {
    [state.buck, state.doe] = state.saved[data.open];
    refresh('pair', '[data-pick="buck"]');
  }
  if (data.unsave !== undefined) { state.saved.splice(Number(data.unsave), 1); refresh('saved', 'nav [data-page="saved"]'); }
  switch (data.action) {
    case 'add': editor(); break;
    case 'close': dialog.close(); break;
    case 'shuffle': shuffle(); break;
    case 'model': model(); break;
    case 'save': {
      const index = state.saved.findIndex(pair => matches(pair, buck.id, doe.id));
      if (index === -1) state.saved.unshift([buck.id, doe.id]);
      else state.saved.splice(index, 1);
      refresh('pair');
    }
  }
});
refresh('pair');
