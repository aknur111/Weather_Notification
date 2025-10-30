/* ===== app.js ===== */
window.APP_JS_VERSION = '2025-10-30-01';
console.log('[app.js] loaded', window.APP_JS_VERSION);

// Авто-уведомление при заметном изменении погоды
function maybeNotifyOnChange(prevSnap, nextSnap) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;

    const a = prevSnap?.current, b = nextSnap?.current;
    if (!a || !b) return;

    // анти-спам: не чаще раза в 60 секунд
    const nowTs = Date.now();
    if (nowTs - (window.__lastNotifyTs || 0) < 60_000) return;

    const dTemp = Math.abs((b.tempC ?? 0) - (a.tempC ?? 0));
    const condChanged = (a.condition || '') !== (b.condition || '');

    if (dTemp >= 2 || condChanged) {
      const t = Number.isFinite(b.tempC) ? Math.round(b.tempC) + '°C' : '—';
      const title = `${b.locationName || 'Weather'} • ${t} • ${b.condition || ''}`.trim();
      const body = [
        Number.isFinite(b.windKph) ? `Wind ${Math.round(b.windKph)} km/h` : null,
        Number.isFinite(b.uvIndex) ? `UV ${(+b.uvIndex).toFixed(1)}`      : null,
        Number.isFinite(b.visibilityKm) ? `Vis ${Math.round(b.visibilityKm)} km` : null,
      ].filter(Boolean).join(' • ');

      try { new Notification(title, { body, icon: '/favicon.svg', tag: 'weather-change', renotify: true }); }
      catch { /* молча игнорируем если ОС не даёт показывать */ }

      window.__lastNotifyTs = nowTs;
    }
  } catch {}
}

// Поставь это где-нибудь в app.js (после функций), чтобы было доступно в консоли:
window._forceNotifyNow = () => notifyNow();

// Смоделировать «изменение погоды» (подменяем старую сигнатуру):
window._simulateWeatherChange = () => {
  const prev = { temp: 10, feels: 10, cond: 'clear', precip: 0, wind: 5 };
  localStorage.setItem('last_weather_sig', JSON.stringify(prev));
  localStorage.setItem('last_weather_notify_ts', '0'); // снять кулдаун
  console.log('[simulate] prev set, wait next render() tick or call _pokeRender()');
};

// Если хочется прямо сейчас дернуть maybeNotifyOnChange:
window._pokeRender = () => {
  try {
    // предположим, ты только что рендерил снапшот и он лежит в window.__lastSnap
    if(window.__lastSnap){
      const c = (window.__lastSnap.data?.current) || window.__lastSnap.current;
      maybeNotifyOnChange(c);
    } else {
      console.warn('Нет __lastSnap. Сначала дождись любого апдейта.');
    }
  } catch(e){ console.error(e); }
};


/* ---------- tiny helpers ---------- */
const $ = id => document.getElementById(id);
const set = (id, prop, val) => { const el = $(id); if (el) el[prop] = val; };

/* ---------- formatting ---------- */
const fmt   = n => (n==null||isNaN(n)) ? '—' : `${Math.round(n)}°C`;
const km    = n => (n==null||isNaN(n)) ? '—' : `${Math.round(n)} km`;
const kph   = n => (n==null||isNaN(n)) ? '—' : `${Math.round(n)} km/h`;
const hpa   = n => (n==null||isNaN(n)) ? '—' : `${Math.round(n)} hPa`;
const uvTxt = u => (u==null||isNaN(u)) ? '—' : `${(+u).toFixed(1)}`;

const dayName = iso => { try {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'2-digit'});
} catch { return iso||'—'; } };

const tShort = ts => { try {
  return new Date(ts).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
} catch { return '—'; } };

const iconFor = c => {
  if (!c) return '🌥️';
  const s = String(c).toLowerCase();
  if (s.includes('clear')) return '☀️';
  if (s.includes('partly')) return '⛅️';
  if (s.includes('overcast') || s.includes('cloud')) return '☁️';
  if (s.includes('thunder')) return '⛈️';
  if (s.includes('snow')) return '❄️';
  if (s.includes('rain') || s.includes('drizzle')) return '🌧️';
  if (s.includes('fog')) return '🌫️';
  return '🌥️';
};

const visLabel = v =>
  v>=40 ? 'Excellent visibility' :
  v>=20 ? 'Good visibility' :
  v>=10 ? 'Moderate visibility' :
  v>=5  ? 'Poor visibility' : 'Very poor visibility';

/* ---------- map & radar ---------- */
let map, baseLayer, radarLayer, radarFrames=[], radarPos=0, radarTimer=null;

function ensureMap(lat, lon){
  const holder = $('map');
  if (!holder || typeof L==='undefined') return;
  if (!map){
    map = L.map('map',{zoomControl:true, attributionControl:true})
            .setView([lat||0, lon||0], (lat&&lon)?8:2);
    baseLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18});
    baseLayer.addTo(map);
  } else if (lat!=null && lon!=null){
    map.setView([lat, lon], 8);
  }
}

async function loadRadar(){
  if (!map) return;
  try{
    const meta = await fetch('https://api.rainviewer.com/public/weather-maps.json').then(r=>r.json());
    const past = Array.isArray(meta?.radar?.past) ? meta.radar.past : [];
    const now  = meta?.radar?.now ? [meta.radar.now] : [];
    radarFrames = [...past, ...now];

    if (radarTimer){ clearInterval(radarTimer); radarTimer=null; }
    if (!radarFrames.length) return;

    radarPos = Math.max(0, radarFrames.length-4);
    radarTimer = setInterval(()=>{
      const f = radarFrames[radarPos];
      const url = `https://tilecache.rainviewer.com/v2/radar/${f.time}/256/{z}/{x}/{y}/2/1_1.png`;
      if (radarLayer) map.removeLayer(radarLayer);
      radarLayer = L.tileLayer(url,{opacity:0.55});
      radarLayer.addTo(map);
      radarPos=(radarPos+1)%radarFrames.length;
    },800);
  }catch{/* ignore */}
}

/* ---------- geocoding & data load ---------- */
async function geocodeByName(query){
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=ru&format=json`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('geocode_http_'+r.status);
  const j = await r.json();
  const best = j?.results?.[0];
  if (!best) throw new Error('geocode_not_found');
  return {
    lat: best.latitude,
    lon: best.longitude,
    label: [best.name, best.admin1, best.country].filter(Boolean).join(', ')
  };
}

async function loadFor(lat, lon){
  lat = +lat; lon = +lon;
  const r = await fetch(`/api/forecast?lat=${lat}&lon=${lon}`, {headers:{Accept:'application/json'}});
  if (!r.ok) throw new Error('forecast_http_'+r.status);
  const snap = await r.json();
  localStorage.setItem('sel_lat', String(lat));
  localStorage.setItem('sel_lon', String(lon));
  render(snap);
}

/* ---------- dates/Golden Hour ---------- */
function toDate(v) {
  if (v == null) return null;
  if (typeof v === 'number') {
    if (v < 2e10) v = v * 1000; // seconds -> ms
    return new Date(v);
  }
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}
function fmtHm(d){ return !d ? '—' : d.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}); }

function nextGoldenHour(sunriseRaw, sunsetRaw){
  const sr = toDate(sunriseRaw);
  const ss = toDate(sunsetRaw);
  if (!sr || !ss) return null;

  const morningStart = new Date(sr);
  const morningEnd   = new Date(sr.getTime() + 60*60*1000);
  const eveningStart = new Date(ss.getTime() - 60*60*1000);
  const eveningEnd   = new Date(ss);
  const now = new Date();

  if (now >= morningStart && now <= morningEnd) return { label:'Now (morning)', start:morningStart, end:morningEnd };
  if (now >= eveningStart && now <= eveningEnd) return { label:'Now (evening)', start:eveningStart, end:eveningEnd };
  if (now < morningStart) return { label:'Morning', start:morningStart, end:morningEnd };
  if (now < eveningStart) return { label:'Evening', start:eveningStart, end:eveningEnd };

  const t0 = new Date(sr); t0.setDate(sr.getDate()+1);
  return { label:'Tomorrow morning', start:t0, end:new Date(t0.getTime()+60*60*1000) };
}

/* ---------- pick 11-day window (±5 вокруг сегодня) ---------- */
function pick11Days(daily) {
  if (!Array.isArray(daily) || daily.length === 0) return [];
  const todayIso = new Date().toISOString().slice(0, 10);
  let idx = daily.findIndex(d => String(d.date || '').startsWith(todayIso));
  if (idx < 0) idx = Math.min(5, daily.length - 1);
  let start = Math.max(0, idx - 5);
  let end = Math.min(daily.length, start + 11);
  if (end - start < 11 && start > 0) start = Math.max(0, end - 11);
  return daily.slice(start, end);
}
function dayNum(iso) { try { return new Date(iso).getDate(); } catch { return ""; } }

/* ---------- chart (подписи дней и температур) ---------- */
function chart(days) {
  const c = $("stat");
  if (!c) return;

  c.width = Math.max(720, c.clientWidth || 1000);
  c.height = 280;

  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, c.width, c.height);

  if (!days || !days.length) return;

  const ys = days.map(d => {
    const min = (d.minC ?? d.min);
    const max = (d.maxC ?? d.max);
    if (Number.isFinite(min) && Number.isFinite(max)) return (min + max) / 2;
    if (Number.isFinite(max)) return max;
    if (Number.isFinite(min)) return min;
    return null;
  });
  const xs = days.map(d => d.date);

  const ysClean = ys.filter(v => Number.isFinite(v));
  const minY = Math.min(...ysClean);
  const maxY = Math.max(...ysClean);
  const padY = Math.max(1, (maxY - minY) * 0.15);
  const yMin = Math.floor(minY - padY);
  const yMax = Math.ceil(maxY + padY);

  const padL = 48, padR = 16, padT = 24, padB = 44;
  const W = c.width - padL - padR;
  const H = c.height - padT - padB;

  // frame
  ctx.strokeStyle = "rgba(255,255,255,.15)";
  ctx.lineWidth = 1;
  ctx.strokeRect(padL, padT, W, H);

  // grid + y labels (step 5°)
  const step = 5;
  ctx.font = "12px Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.fillStyle = "rgba(255,255,255,.6)";
  for (let y = Math.ceil(yMin / step) * step; y <= yMax; y += step) {
    const yy = padT + (yMax - y) * (H / (yMax - yMin || 1));
    ctx.beginPath();
    ctx.moveTo(padL, yy);
    ctx.lineTo(padL + W, yy);
    ctx.strokeStyle = "rgba(255,255,255,.10)";
    ctx.stroke();
    ctx.fillText(`${y}°`, 8, yy + 4);
  }

  // line
  ctx.beginPath();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(128,179,255,.95)";
  const n = xs.length;
  const xFor = i => padL + (n === 1 ? W / 2 : (i * W / (n - 1)));
  const yFor = v => padT + (yMax - v) * (H / (yMax - yMin || 1));

  ys.forEach((v, i) => {
    if (!Number.isFinite(v)) return;
    const x = xFor(i), y = yFor(v);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // points + labels
  ctx.textAlign = "center";
  ys.forEach((v, i) => {
    const x = xFor(i);
    ctx.fillStyle = "rgba(255,255,255,.8)";
    ctx.fillText(String(dayNum(xs[i])), x, padT + H + 18);
    if (!Number.isFinite(v)) return;
    const y = yFor(v);
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(128,179,255,1)";
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.85)";
    ctx.fillText(`${Math.round(v)}°C`, x, y - 8);
  });
}

/* ---------- shaping ---------- */
function normalizeSnapshot(raw){
  const root = raw?.data?.current ? raw.data : raw;
  const current = root?.current || {};
  const hourly  = root?.hourly  || [];
  const daily   = root?.daily   || [];
  return { current, hourly, daily };
}

function dailyHiLo(d){
  if(!d?.length) return {hi:'—', lo:'—'};
  return {
    hi: Math.round(d[0].maxC ?? d[0].max ?? d[0].maxTemp ?? d[0].max_temp ?? d[0].max_c ?? d[0].max) || '—',
    lo: Math.round(d[0].minC ?? d[0].min ?? d[0].minTemp ?? d[0].min_temp ?? d[0].min_c ?? d[0].min) || '—'
  };
}

function notesOf(s){
  const c=s.current||{};
  const gust=(c.windGustKph??0)>0?`💨 Gusts up to ${kph(c.windGustKph)}.`:'';
  const uv=(c.uvIndex??0)>=6?'🧢 High UV.':(c.uvIndex??0)>=3?'🕶️ Moderate UV.':'🌥️ Low UV.';
  const vis=visLabel(c.visibilityKm??0);
  const rainSoon=(s.hourly||[]).slice(0,6).some(h=>(h.precipitationMm||0)>0.1);
  const trend=rainSoon?'🌧️ Intermittent precipitation expected.':'✅ Dry for the next hours.';
  return `${gust} ${uv} ${vis}. ${trend}`.trim();
}

/* ---------- render ---------- */
function render(raw){
  const snap = normalizeSnapshot(raw);
  const c = snap.current||{};

  set('loc','innerText', c.locationName || 'Selected Location');
  set('temp','innerText', fmt(c.tempC));
  set('bigIcon','innerText', iconFor(c.condition));
  set('cond','innerHTML', `<span class="icon">${iconFor(c.condition)}</span> ${c.condition||'—'}`);

  const hilo = dailyHiLo(snap.daily);
  set('hiLo','innerHTML', `<span class="icon">🌡️</span> H ${hilo.hi}° L ${hilo.lo}°`);

  set('feels','innerText', fmt(c.feelsLikeC));
  set('humidity','innerText', c.humidity==null?'—':`${Math.round(c.humidity)}%`);
  set('pressure','innerText', hpa(c.pressureHpa));
  set('wind','innerText', kph(c.windKph));
  set('vis','innerText', km(c.visibilityKm));
  set('uv','innerText', uvTxt(c.uvIndex));
  set('sunrise','innerText', c.sunrise ? tShort(c.sunrise) : '—');
  set('sunset','innerText',  c.sunset  ? tShort(c.sunset)  : '—');

  // --- Golden Hour with fallback to daily[0]/today ---
  try{
    let sr = c.sunrise, ss = c.sunset;

    if (!sr || !ss) {
      const todayIso = new Date().toISOString().slice(0,10);
      const d0 = (snap.daily||[]).find(d => String(d.date||'').startsWith(todayIso)) || (snap.daily||[])[0];
      if (d0) {
        sr = sr || d0.sunrise || d0.sunriseTime || d0.sunrise_iso;
        ss = ss || d0.sunset  || d0.sunsetTime  || d0.sunset_iso;
      }
    }

    window.lastSunrise = sr; window.lastSunset = ss; // для отладки
    const gh = nextGoldenHour(sr, ss);

    if(gh){
      const now = new Date();
      const inNow = now >= gh.start && now <= gh.end;
      set('ghStatus', 'innerText', inNow ? 'Happening now' : `Next: ${gh.label}`);
      set('ghWindow', 'innerText', `${fmtHm(gh.start)} – ${fmtHm(gh.end)}`);

      clearInterval(window.__ghTimer);
      const tick = ()=>{
        const tnow = new Date();
        const toStart = gh.start - tnow;
        const toEnd   = gh.end - tnow;
        const running = (toStart <= 0 && toEnd > 0);
        set('ghCountdown', 'innerText',
          running ? ('Ends in ' + humanCountdown(toEnd))
                  : ('Starts in ' + humanCountdown(toStart))
        );
      };
      tick();
      window.__ghTimer = setInterval(tick, 1000);
    }else{
      set('ghStatus','innerText','—');
      set('ghWindow','innerText','—');
      set('ghCountdown','innerText','—');
    }
  }catch(e){
    console.warn('[GH] error', e);
    set('ghStatus','innerText','—');
    set('ghWindow','innerText','—');
    set('ghCountdown','innerText','—');
  }

  set('moon','innerText', `${c.moonPhase || 'Unknown'} ${c.moonIllumination==null?'':(Math.round(c.moonIllumination)+'%')}`);
  set('notes','innerText', notesOf(snap));
  set('prec','innerText', `Precipitation now: ${((c.precipitationMm ?? c.precipitation) || 0).toFixed(1)} mm`);

  maybeNotifyOnChange(c).catch(()=>{});

  if (typeof c.latitude==='number' && typeof c.longitude==='number') {
    window._lastCoords = { lat:c.latitude, lon:c.longitude };
  }

  ensureMap(c.latitude, c.longitude);
  loadRadar();

  const h = $('hourly');
  if (h){
    h.innerHTML='';
    (snap.hourly||[]).slice(0,24).forEach(p=>{
      const div=document.createElement('div'); div.className='hour';
      div.innerHTML =
        `<div class="muted">${tShort(p.time)}</div>
         <div class="big">${fmt(p.tempC)}</div>
         <div class="badge"><span class="icon">${iconFor(p.condition)}</span><span class="muted">${p.condition||''}</span></div>`;
      h.appendChild(div);
    });
  }

  const d = $('daily');
  if (d){
    d.innerHTML='';
    (snap.daily||[]).slice(0,10).forEach(p=>{
      const row=document.createElement('div'); row.className='row';
      row.innerHTML =
        `<div>${dayName(p.date)}</div>
         <div><span class="icon">${iconFor(p.condition)}</span> ${p.condition||''}</div>
         <div><strong>${fmt(p.minC)}</strong> / <strong>${fmt(p.maxC)}</strong></div>`;
      d.appendChild(row);
    });
  }

  // 11-дневное окно вокруг сегодня
  chart(pick11Days(snap.daily || []));
 maybeNotifyOnChange(window.__lastSnapshot, snap);
   window.__lastSnapshot = snap;
}

function humanCountdown(ms){
  if(!isFinite(ms) || ms < 0) return '—';
  const totalSec = Math.round(ms/1000);
  const h = Math.floor(totalSec/3600);
  const m = Math.floor((totalSec%3600)/60);
  const s = totalSec%60;
  if(h>0) return `${h}h ${m}m ${s}s`;
  if(m>0) return `${m}m ${s}s`;
  return `${s}s`;
}

/* ---------- backend fetch & SSE ---------- */
async function getLast(){
  const r = await fetch('/api/last', {headers:{Accept:'application/json'}});
  if(!r.ok) throw new Error('http '+r.status);
  return r.json();
}

let es = null;
function startSSE() {
  try{
    if (es) { try { es.close(); } catch {} es = null; }
    es = new EventSource('/events');
    es.addEventListener('open', () => console.log('[SSE] open'));
    es.addEventListener('update', (e) => { try { render(JSON.parse(e.data)); } catch {} });
    es.onmessage = (e) => { try { render(JSON.parse(e.data)); } catch {} };
    es.addEventListener('error', (e) => {
      console.warn('[SSE] error', e, 'readyState=', es.readyState);
      if (es.readyState === EventSource.CLOSED) setTimeout(startSSE, 5000);
    });
  }catch{
    poll(); // no EventSource — fallback
  }
}

async function poll(){
  try{ const snap=await getLast(); render(snap); }catch{}
  setTimeout(poll, 30000);
}

/* ---------- local “Notify now” ---------- */
function showInlineToast(msg){
  try{
    let el=$('inline-toast');
    if(!el){
      el=document.createElement('div'); el.id='inline-toast';
      el.style.cssText='position:fixed;left:50%;bottom:24px;transform:translateX(-50%);max-width:90vw;background:rgba(20,24,40,.95);color:#fff;padding:12px 16px;border-radius:12px;border:1px solid rgba(255,255,255,.12);z-index:9999;white-space:pre-line;backdrop-filter:saturate(140%) blur(6px);transition:opacity .2s;';
      document.body.appendChild(el);
    }
    el.textContent=msg; el.style.opacity='1';
    clearTimeout(el._t); el._t=setTimeout(()=>{ el.style.opacity='0'; }, 3500);
  }catch{ alert(msg); }
}

async function notifyNow(){
  try{
    if(!('Notification' in window)){
      showInlineToast('Ваш браузер не поддерживает веб-уведомления.'); return;
    }
    let perm = Notification.permission;
    if (perm==='default') perm = await Notification.requestPermission();
    if (perm!=='granted'){ showInlineToast('Notifications are blocked. Enable them in the browser/OS.'); return; }

    let coords = window._lastCoords;
    if(!coords){
      const slat=parseFloat(localStorage.getItem('sel_lat'));
      const slon=parseFloat(localStorage.getItem('sel_lon'));
      if(!Number.isNaN(slat) && !Number.isNaN(slon)) coords={lat:slat, lon:slon};
    }
    if(!coords) coords={lat:43.2567, lon:76.9286};

    const r = await fetch(`/api/forecast?lat=${coords.lat}&lon=${coords.lon}`, {headers:{Accept:'application/json'}});
    if(!r.ok) throw new Error('forecast_http_'+r.status);
    const data = await r.json();
    const {current:c} = normalizeSnapshot(data);

    const t = Number.isFinite(c.tempC)? Math.round(c.tempC)+'°C':'—';
    const title = `${c.locationName||'Weather'} • ${t} • ${c.condition||''}`.trim();
    const body  = [
      Number.isFinite(c.windKph)? `Wind ${Math.round(c.windKph)} km/h`: null,
      Number.isFinite(c.uvIndex)? `UV ${( +c.uvIndex).toFixed(1)}`    : null,
      Number.isFinite(c.visibilityKm)? `Vis ${Math.round(c.visibilityKm)} km`: null
    ].filter(Boolean).join(' • ') || 'Stay tuned';

    try { new Notification(title, { body, icon:'/favicon.svg', tag:'weather-now', renotify:true }); return; }
    catch(e){ showInlineToast(`${title}\n${body}`); }
  }catch(e){
    console.error('[notifyNow] error:', e);
    showInlineToast('Notification error: ' + (e?.message || e));
  }
}

// ===== Авто-уведомления при изменении погоды =====

// какие поля считаем «сигнатурой» погоды
function buildWeatherSignature(c){
  if(!c) return null;
  return {
    // округляем, чтобы мелкие колебания не спамили
    temp: Number.isFinite(c.tempC) ? Math.round(c.tempC) : null,
    feels: Number.isFinite(c.feelsLikeC) ? Math.round(c.feelsLikeC) : null,
    cond: (c.condition||'').toLowerCase(),
    precip: Number.isFinite(c.precipitationMm) ? Math.round(c.precipitationMm*10)/10 : 0,
    wind: Number.isFinite(c.windKph) ? Math.round(c.windKph) : null
  };
}

// объяснение изменения (для текста уведомления)
function diffReason(prev, now){
  if(!prev) return 'New data';
  if(prev.cond !== now.cond) return `Condition: ${prev.cond||'—'} → ${now.cond||'—'}`;
  if(prev.precip === 0 && now.precip > 0) return `It started to rain (${now.precip} mm)`;
  if(prev.temp != null && now.temp != null){
    const d = now.temp - prev.temp;
    if(Math.abs(d) >= 2) return `Temp ${d>0?'+':''}${d}°C`;
  }
  if(prev.wind != null && now.wind != null){
    const d = now.wind - prev.wind;
    if(Math.abs(d) >= 10) return `Wind ${d>0?'+':''}${d} km/h`;
  }
  return null;
}

function loadPrevSig(){
  try{ return JSON.parse(localStorage.getItem('last_weather_sig')||'null'); }catch{ return null; }
}
function savePrevSig(sig){
  try{ localStorage.setItem('last_weather_sig', JSON.stringify(sig)); }catch{}
}
function canNotifyAgain(){
  const COOLDOWN_MIN = 30; // не чаще, чем раз в 30 минут
  const last = Number(localStorage.getItem('last_weather_notify_ts')||'0');
  return (Date.now() - last) >= COOLDOWN_MIN*60*1000;
}
function rememberNotifyMoment(){
  localStorage.setItem('last_weather_notify_ts', String(Date.now()));
}

// показать локальное уведомление (как Notify now)
async function notifyChange(reason, c){
  try{
    if(!('Notification' in window)) return;
    let perm = Notification.permission;
    if (perm==='default') perm = await Notification.requestPermission();
    if (perm!=='granted') return;

    const t = Number.isFinite(c?.tempC)? Math.round(c.tempC)+'°C':'—';
    const title = `${c?.locationName||'Weather'} • ${t} • ${c?.condition||''}`.trim();
    const body  = [
      reason,
      Number.isFinite(c?.windKph)? `Wind ${Math.round(c.windKph)} km/h`: null,
      Number.isFinite(c?.uvIndex)? `UV ${( +c.uvIndex).toFixed(1)}`    : null,
      Number.isFinite(c?.visibilityKm)? `Vis ${Math.round(c.visibilityKm)} km`: null
    ].filter(Boolean).join(' • ');

    new Notification(title, { body, icon:'/favicon.svg', tag:'weather-auto', renotify:true });
  }catch{}
}

// основная логика: вызвать из render()
async function maybeNotifyOnChange(current){
  // необязательно шуметь, если вкладка активна и пользователь видит экран
  const pageHidden = document.hidden === true;

  const nowSig = buildWeatherSignature(current);
  if(!nowSig) return;

  const prevSig = loadPrevSig();
  const reason = diffReason(prevSig, nowSig);

  savePrevSig(nowSig);

  if(!reason) return;              // изменений нет/незначимые
  if(!canNotifyAgain()) return;    // кулдаун
  if(!pageHidden) return;          // пользователь и так видит

  await notifyChange(reason, current);
  rememberNotifyMoment();
}


document.addEventListener('click', e=>{
  const btn = e.target.closest('#notifyNow,[data-action="notify-now"]');
  if(!btn) return;
  e.preventDefault();
  notifyNow().catch(err=>{
    console.error('[notifyNow] failed:', err);
    showInlineToast('Notification error: ' + (err?.message || err));
  });
});

/* ---------- optional push (требует сервер) ---------- */
async function setupPush() {
  const btn = $('enablePush');
  if (!btn) return;

  const toBuf = (b64url) => {
    const p = "=".repeat((4 - (b64url.length % 4)) % 4);
    const s = (b64url + p).replace(/-/g, "+").replace(/_/g, "/");
    const r = atob(s);
    const u = new Uint8Array(r.length);
    for (let i = 0; i < r.length; i++) u[i] = r.charCodeAt(i);
    return u;
  };
  const toB64 = (buf) => {
    const bytes = new Uint8Array(buf);
    let bin = "";
    for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  };

  btn.addEventListener("click", async () => {
    try {
      if (!("serviceWorker" in navigator)) { alert("Push not supported"); return; }
      let perm = Notification.permission;
      if (perm === "default") perm = await Notification.requestPermission();
      if (perm !== "granted") { alert("Allow notifications to enable push"); return; }

      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      const pubKey = (window.VAPID_PUBLIC || "").trim();
      if (!pubKey) { alert("Missing VAPID public key (window.VAPID_PUBLIC)"); return; }

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBuf(pubKey) });
      }

      const coords = window._lastCoords || {
        lat: parseFloat(localStorage.getItem("sel_lat")) || 43.2567,
        lon: parseFloat(localStorage.getItem("sel_lon")) || 76.9286,
      };

      const payload = {
        endpoint: sub.endpoint,
        keys: { p256dh: toB64(sub.getKey("p256dh")), auth: toB64(sub.getKey("auth")) },
        lat: coords.lat, lon: coords.lon
      };

      const resp = await fetch("/push/subscribe", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      if (!resp.ok) throw new Error(`/push/subscribe ${resp.status} ${await resp.text().catch(()=> '')}`);

      try {
        if (reg.showNotification) {
          await reg.showNotification("✅ Daily push enabled", {
            body: "Вы получите погоду завтра в 09:00 (Asia/Almaty).",
            icon: "/favicon.svg", badge: "/favicon.svg", tag: "weather-daily-hello", renotify: true
          });
        } else {
          new Notification("✅ Daily push enabled", { body: "Готово!" });
        }
      } catch {}
      alert("Daily push enabled");
    } catch (e) {
      console.error("[push] failed:", e);
      alert("Push failed: " + (e?.message || e));
    }
  });
}

/* ---------- location UI ---------- */
function setupLocationUI(){
  const input = $('cityInput');
  const btnFind = $('findCity');
  const btnGPS  = $('useGPS');

  if(btnFind){
    btnFind.addEventListener('click', async ()=>{
      const q=(input?.value||'').trim(); if(!q) return;
      btnFind.disabled=true;
      try{
        const g = await geocodeByName(q);
        await loadFor(g.lat, g.lon);
        const el=$('loc'); if(el) el.textContent=g.label;
      }catch(e){ alert('City not found'); console.error(e); }
      finally{ btnFind.disabled=false; }
    });
  }

  if(btnGPS && 'geolocation' in navigator){
    btnGPS.addEventListener('click', ()=>{
      btnGPS.disabled=true;
      navigator.geolocation.getCurrentPosition(async pos=>{
        try{
          const {latitude, longitude}=pos.coords;
          await loadFor(latitude, longitude);
        }catch(e){ alert('Failed to load by GPS: '+(e?.message||e)); }
        finally{ btnGPS.disabled=false; }
      }, err=>{
        alert(`Geolocation error (${err.code}): ${err.message}`);
        btnGPS.disabled=false;
      }, {enableHighAccuracy:true, timeout:8000});
    });
  }

  const slat=parseFloat(localStorage.getItem('sel_lat'));
  const slon=parseFloat(localStorage.getItem('sel_lon'));
  if(!Number.isNaN(slat) && !Number.isNaN(slon)){
    loadFor(slat, slon).catch(()=>{});
  }
}


/* ---------- boot ---------- */
document.addEventListener('DOMContentLoaded', async ()=>{
  try{ const snap=await getLast(); render(snap); }catch{}
  startSSE();
  setupPush(); // если на странице нет кнопки enablePush — ничего не произойдёт
  setupLocationUI();

  const nb = $('notifyNow');
  if (nb) nb.addEventListener('click', e=>{ e.preventDefault(); notifyNow(); });
});


// Универсальная копия снапшота (без ссылок)
function deepClone(o){ return JSON.parse(JSON.stringify(o)); }

// Принудительно перерисовать последний снапшот (на всякий)
window.pokeRender = () => { if (window.__lastSnapshot) render(window.__lastSnapshot); };

// Симулировать изменение погоды (поднимем температуру и поменяем condition)
window._simulateWeatherChange = () => {
  if (!window.__lastSnapshot) { console.warn('No snapshot yet'); return; }
  const s = deepClone(window.__lastSnapshot);
  const c = s.current || (s.current = {});
  c.tempC = (c.tempC ?? 10) + (2 + Math.random() * 3); // +2..+5°C
  const conds = ['Clear', 'Overcast', 'Rain', 'Partly Cloudy'];
  c.condition = conds[Math.floor(Math.random()*conds.length)];
  render(s);
  console.log('[dev] simulated weather change');
};
