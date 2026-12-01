/* =====================================================
   CONFIG – saare timings yahan se control hote hain
   (values seconds mein hain)
   ===================================================== */
const CONFIG = {
  truckArrive: 4,    // truck right se left aane ka time
  driverExit:  1.5,  // driver ko utar kar aage khara hone ka time
  loading:     5,    // saari boxes truck mein daalne ka total time
  driverThink: 5,    // driver ki thinking
  mapHold:     5,    // map haath mein aane ke baad animation khatam hone tak
  driverReturn: 1.5, // driver ka truck mein wapas aane ka time
  truckDepart: 4,     // truck ka starting position par wapas jaane ka time
  boxCount:    3     // truck mein kitne boxes jayenge (1-4)
};

const TL = 420, GX = 215, BOX_TOP = 282, TRUCK_TOP = 230;
const $ = s => document.querySelector(s);
const stage = $('#stage'), wrap = $('#wrap');
let run = 0, timers = [];
let activeAnimation;
window.waitForProcessingAnimation = () => activeAnimation;

const setStatus = text => { $('#st').textContent = text; };

function fit() {
  const topbar = document.querySelector('.topbar');
  const availableHeight = Math.max(420, window.innerHeight - document.querySelector('header').offsetHeight - (topbar ? topbar.offsetHeight : 0) - 48);
  const s = Math.min(1.5, wrap.clientWidth / 1000, availableHeight / 420);
  stage.style.left = Math.max(0, (wrap.clientWidth - 1000 * s) / 2) + 'px';
  stage.style.transform = `scale(${s})`;
  wrap.style.height = 420 * s + 'px';
}
addEventListener('resize', fit);

/* ---------- drawing helpers ---------- */
function person(id, shirt, hair) {
  const arm = c => `<g class="arm arm${c}"><line x1="30" y1="46" x2="30" y2="68" stroke="${shirt}" stroke-width="7" stroke-linecap="round"/><circle cx="30" cy="71" r="4" fill="#f4c7a1"/></g>`;
  return `<div class="p" id="${id}"><div class="flip"><svg class="body" viewBox="0 0 60 120" width="60" height="120">
  <g class="leg legB"><line x1="30" y1="72" x2="30" y2="112"/></g><g class="leg legF"><line x1="30" y1="72" x2="30" y2="112"/></g>
  <rect x="19" y="40" width="22" height="36" rx="9" fill="${shirt}"/>${arm('B')}
  <circle cx="30" cy="26" r="12" fill="#f4c7a1"/>
  <path d="M18 25Q17 10 30 10Q43 10 42 25Q36 17 30 18Q23 18 18 25Z" fill="${hair}"/>
  <circle class="eye" cx="36" cy="27" r="1.7" fill="#1e293b"/><path d="M34 33Q37 35 40 33" stroke="#9a5b3c" stroke-width="1.4" fill="none" stroke-linecap="round"/>${arm('F')}
  </svg><span class="map" aria-hidden="true"></span></div><div class="bub"><i></i><i></i><i></i></div></div>`;
}
const wheel = x => `<g transform="translate(${x} 102)"><g class="wheel"><circle r="18" fill="#0B1118" stroke="#4A5B72" stroke-width="2.5"/><circle r="9" fill="#94a3b8"/><path d="M-9 0H9M0-9V9" stroke="#475569" stroke-width="2"/></g></g>`;
const truckHTML = `<div id="truck">
<svg class="tb" viewBox="0 0 280 130" width="280" height="130"><rect x="95" y="40" width="182" height="52" rx="5" fill="#94a3b8"/></svg>
<div id="tl"></div>
<svg class="tf" viewBox="0 0 280 130" width="280" height="130">
<rect x="95" y="70" width="182" height="22" rx="4" fill="#3b82f6"/><rect x="95" y="66" width="182" height="6" rx="3" fill="#2563eb"/>
<rect x="8" y="90" width="270" height="12" rx="4" fill="#334155"/>
<rect x="80" y="24" width="8" height="44" rx="2" fill="#475569"/>
<path d="M10 90V52Q10 42 20 38L56 30Q66 28 72 38L92 66V90Z" fill="#f97316"/>
<path d="M26 50L56 44L74 64H26Z" fill="#bae6fd"/><path d="M52 66V88" stroke="#c2410c" stroke-width="2"/>
<rect x="8" y="72" width="7" height="10" rx="2" fill="#fde047"/>${wheel(52)}${wheel(225)}</svg></div>`;
const PILE = [[102,142],[81,106],[123,106],[60,70],[102,70],[144,70]];

function puff(x, y, size, dx, dy) {
  const p = document.createElement('div');
  p.className = 'puff';
  p.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;--dx:${dx}px;--dy:${dy}px`;
  stage.appendChild(p); setTimeout(() => p.remove(), 1400);
}

function build() {
  timers.forEach(clearInterval); timers = [];
  stage.innerHTML = `<div class="road"></div><div class="ground"></div>
    <div class="cloud" style="top:30px;animation-duration:70s;animation-delay:-20s"></div>
    <div class="cloud" style="top:80px;animation-duration:95s;animation-delay:-60s;opacity:.7"></div>
    <div class="tag">Products</div>` +
    PILE.map(([l, b], i) => `<div class="box" id="pb${i}" style="left:${l}px;bottom:${b}px"></div>`).join('') +
    truckHTML + person('A', '#3b82f6', '#94a3b8') + person('B', '#22c55e', '#b45309');
  $('#A').style.left = GX + 'px';
  $('#B').style.left = (TL + 10) + 'px'; $('#B').style.opacity = 0;
}

/* ---------- main timeline ---------- */
async function start() {
  const id = ++run, c = CONFIG;
  const sl = ms => new Promise((res, rej) => setTimeout(() => id === run ? res() : rej('cancelled'), ms * 1000));
  const N = Math.min(4, Math.max(1, Math.round(c.boxCount)));
  build(); fit(); setStatus('Truck arriving…');
  $('#title').classList.remove('done', 'error'); $('#tt').textContent = 'Processing';
  const A = $('#A'), B = $('#B'), truck = $('#truck');

  const walk = async (p, x, b, t) => {
    p.classList.add('walk');
    p.style.transition = `left ${t}s ease-in-out, bottom ${t}s ease-in-out, opacity .3s`;
    p.style.left = x + 'px'; p.style.bottom = b + 'px';
    await sl(t); p.classList.remove('walk');
  };
  const think = p => {
    p.classList.add('think');
    return () => p.classList.remove('think');
  };

  try {
    // 1) truck right -> left
    await sl(0.05); // allow the starting truck position to paint before moving it
    truck.classList.add('rolling');
    const smoke = setInterval(() => puff(truck.offsetLeft + 84, TRUCK_TOP + 18, 14, 40, -26), 220); timers.push(smoke);
    truck.style.transition = `left ${c.truckArrive}s cubic-bezier(.2,.7,.25,1)`;
    truck.style.left = TL + 'px';
    await sl(c.truckArrive * 0.7); truck.style.setProperty('--ws', '1s');
    await sl(c.truckArrive * 0.3);
    clearInterval(smoke); truck.classList.remove('rolling'); truck.classList.add('bump');
    for (let i = 0; i < 6; i++) puff(TL + 30 + i * 8, 332, 16, -20 - i * 6, -10 - i * 3);
    await sl(0.6); truck.classList.remove('bump');

    // 2) driver steps out, stands ahead (left)
    setStatus('Driver steps out…');
    B.classList.add('left'); B.style.opacity = 1;
    await sl(0.3);
    await walk(B, TL - 60, 70, c.driverExit);

    // 3) worker thinks
    setStatus('Worker thinking…');
    let stop = think(A);
    const apiResponse = new Promise(resolve => {
      document.addEventListener('processing:api-response', resolve, { once: true });
    });
    document.dispatchEvent(new Event('processing:api-request'));
    await apiResponse; stop();
    await sl(0.4);

    // 4) worker loads boxes
    setStatus('Loading products…');
    const trip = Math.max(0.6, c.loading / N), w = trip * 0.35, g = trip * 0.15;
    for (let i = 0; i < N; i++) {
      A.classList.add('left');
      $('#pb' + i).remove();
      const cb = document.createElement('div'); cb.className = 'box cbox'; A.appendChild(cb);
      A.classList.add('carry'); await sl(g);
      A.classList.remove('left');
      const slotX = TL + 108 + i * 40;
      await walk(A, slotX - 10, 52, w);
      const sx = A.offsetLeft + 10, sy = A.offsetTop - 36;
      cb.remove(); A.classList.remove('carry');
      const fb = document.createElement('div'); fb.className = 'box';
      fb.style.cssText = `left:${sx}px;top:${sy}px;z-index:6`; stage.appendChild(fb);
      const dx = slotX - sx, dy = BOX_TOP - sy;
      const an = fb.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${dx / 2}px,-60px)`, offset: .5 }, { transform: `translate(${dx}px,${dy}px)` }],
        { duration: g * 1000 + 250, easing: 'ease-in-out', fill: 'forwards' });
      await an.finished; await sl(0);
      fb.remove();
      const tb = document.createElement('div'); tb.className = 'box';
      tb.style.cssText = `left:${slotX - TL}px;top:${BOX_TOP - TRUCK_TOP}px`; $('#tl').appendChild(tb);
      truck.classList.remove('bump'); void truck.offsetWidth; truck.classList.add('bump');
      A.classList.add('left');
      await walk(A, GX, 70, w);
    }
    A.classList.remove('left'); await sl(0.3);

    // 5) driver thinks
    setStatus('Driver thinking…');
    stop = think(B);
    await sl(c.driverThink); stop();
    await sl(0.3);

    // 6) map in hand, then finish
    setStatus('Map ready…');
    B.classList.add('holdmap');
    await sl(c.mapHold);

    // 7) driver returns to the cab, then the truck leaves to the right
    setStatus('');
    B.classList.remove('holdmap', 'left');
    await walk(B, TL + 42, 70, c.driverReturn);
    B.style.opacity = 0;

    truck.classList.add('rolling');
    const departureSmoke = setInterval(() => puff(truck.offsetLeft + 84, TRUCK_TOP + 18, 14, 40, -26), 220);
    timers.push(departureSmoke);
    truck.style.transition = `left ${c.truckDepart}s cubic-bezier(.2,.7,.25,1)`;
    truck.style.left = '1100px';
    await sl(c.truckDepart);
    clearInterval(departureSmoke);
    truck.classList.remove('rolling');
  } catch (e) { /* stop an interrupted animation run */ }
}

activeAnimation = start();