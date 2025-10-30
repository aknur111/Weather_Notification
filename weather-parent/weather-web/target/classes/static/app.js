/* ===== app.js ===== */
window.APP_JS_VERSION = '2025-10-29-02';
console.log('[app.js] loaded', APP_JS_VERSION);

/* ---------- small helpers ---------- */
const $ = id => document.getElementById(id);
const set = (id, prop, val) => { const el = $(id); if (el) el[prop] = val; };

/* ---------- formatting ---------- */
const fmt  = n => (n==null||isNaN(n)) ? '—' : `${Math.round(n)}°C`;
const km   = n => (n==null||isNaN(n)) ? '—' : `${Math.round(n)} km`;
const kph  = n => (n==null||isNaN(n)) ? '—' : `${Math.round(n)} km/h`;
const hpa  = n => (n==null||isNaN(n)) ? '—' : `${Math.round(n)} hPa`;
const uvTxt= u => (u==null||isNaN(u)) ? '—' : `${(+u).toFixed(1)}`;

const dayName = iso => { try {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'2-digit'});
} catch { return iso||'—'; }};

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
  }catch{/* ignore radar errors */}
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

/* ---------- simple chart ---------- */
// ===== better chart (canvas) =====
function chart(days) {
  const c = $("stat");
  if (!c) return;

  c.width = Math.max(720, c.clientWidth || 1000);
  c.height = 280;

  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, c.width, c.height);

  if (!days || !days.length) return;

  // соберём значения — возьмём среднюю из min/max (или что есть)
  const ys = days.map(d => {
    const min = (d.minC ?? d.min);
    const max = (d.maxC ?? d.max);
    if (Number.isFinite(min) && Number.isFinite(max)) return (min + max) / 2;
    if (Number.isFinite(max)) return max;
    if (Number.isFinite(min)) return min;
    return null;
  });

  const xs = days.map(d => d.date);

  // границы с небольшим отступом
  const ysClean = ys.filter(v => Number.isFinite(v));
  const minY = Math.min(...ysClean);
  const maxY = Math.max(...ysClean);
  const padY = Math.max(1, (maxY - minY) * 0.15);
  const yMin = Math.floor(minY - padY);
  const yMax = Math.ceil(maxY + padY);

  // область рисования
  const padL = 48, padR = 16, padT = 24, padB = 44;
  const W = c.width - padL - padR;
  const H = c.height - padT - padB;

  // оси и сетка
  ctx.strokeStyle = "rgba(255,255,255,.15)";
  ctx.lineWidth = 1;
  ctx.strokeRect(padL, padT, W, H);

  // горизонтальная сетка по шагу 5°C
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

  // линия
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

  // точки + подписи
  ctx.textAlign = "center";
  ys.forEach((v, i) => {
    const x = xFor(i);
    // подпись дня (число) по оси X
    ctx.fillStyle = "rgba(255,255,255,.8)";
    ctx.fillText(String(dayNum(xs[i])), x, padT + H + 18);

    if (!Number.isFinite(v)) return;

    const y = yFor(v);
    // маркер
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(128,179,255,1)";
    ctx.fill();

    // подпись температуры над точкой
    ctx.fillStyle = "rgba(255,255,255,.85)";
    ctx.fillText(`${Math.round(v)}°C`, x, y - 8);
  });
}


/* ---------- shaping & render ---------- */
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

function render(raw){
  const snap = normalizeSnapshot(raw);
  const c = snap.current||{};

  set('loc','innerText', c.locationName || 'Current Location');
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
  set('sunset','innerText', c.sunset ? tShort(c.sunset) : '—');
  set('moon','innerText', `${c.moonPhase || 'Unknown'} ${c.moonIllumination==null?'':(Math.round(c.moonIllumination)+'%')}`);

  set('notes','innerText', notesOf(snap));
  set('prec','innerText', `Precipitation now: ${((c.precipitationMm ?? c.precipitation) || 0).toFixed(1)} mm`);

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

  const xs=(snap.daily||[]).slice(0,10).map(x=>x.date);
  const ys=(snap.daily||[]).slice(0,10).map(x=>{
    const min=x.minC??x.min, max=x.maxC??x.max;
    if(min==null||max==null) return null;
    return (min+max)/2;
  }).filter(v=>v!=null);
//  chart(xs,ys);
   const window11 = pick11Days(snap.daily || []);
   chart(window11);
}

/* ---------- backend fetch & SSE ---------- */
async function getLast(){
  const r = await fetch('/api/last', {headers:{Accept:'application/json'}});
  if(!r.ok) throw new Error('http '+r.status);
  return r.json();
}

let es = null;

function startSSE(lat, lon) {
  // закрываем старый канал, если был
  if (es) { try { es.close(); } catch {} es = null; }

  const url = `/events${(lat!=null && lon!=null) ? `?lat=${lat}&lon=${lon}` : ''}`;
  es = new EventSource(url);

  es.addEventListener('open', () => {
    console.log('[SSE] open:', url);
  });

  // сервер шлёт event:update с JSON снапшотом
  es.addEventListener('update', (e) => {
    try { render(JSON.parse(e.data)); } catch (err) {
      console.warn('[SSE] bad payload', err);
    }
  });

  // если вдруг придут без имени — тоже обработаем
  es.onmessage = (e) => {
    try { render(JSON.parse(e.data)); } catch {}
  };

  es.addEventListener('error', (e) => {
    console.warn('[SSE] error:', e, 'readyState=', es.readyState);
    // Браузер сам пробует переподключаться. Если канал реально закрыт — пересоздадим.
    if (es.readyState === EventSource.CLOSED) {
      setTimeout(() => startSSE(lat, lon), 5000);
    }
  });
}


async function poll(){
  try{ const snap=await getLast(); render(snap); }catch{}
  setTimeout(poll, 30000);
}
/* ---------- push (optional) ---------- */
async function setupPush() {
  const btn = document.getElementById("enablePush");
  if (!btn) return;

  // helper: base64url -> Uint8Array (для VAPID public)
  const toBuf = (b64url) => {
    const p = "=".repeat((4 - (b64url.length % 4)) % 4);
    const s = (b64url + p).replace(/-/g, "+").replace(/_/g, "/");
    const r = atob(s);
    const u = new Uint8Array(r.length);
    for (let i = 0; i < r.length; i++) u[i] = r.charCodeAt(i);
    return u;
  };

  // helper: ArrayBuffer -> base64 (для p256dh/auth)
  const toB64 = (buf) => {
    const bytes = new Uint8Array(buf);
    let bin = "";
    for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  };

  btn.addEventListener("click", async () => {
    try {
      if (!("serviceWorker" in navigator)) {
        alert("Push not supported in this browser");
        return;
      }

      // 1) Разрешение на нотификации (Chrome требует заранее)
      let perm = Notification.permission;
      if (perm === "default") perm = await Notification.requestPermission();
      if (perm !== "granted") {
        alert("Allow notifications to enable push");
        return;
      }

      // 2) Регистрация SW
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      // 3) VAPID public key (обязательно объявить в index.html: window.VAPID_PUBLIC="…")
      const pubKey = (window.VAPID_PUBLIC || "").trim();
      if (!pubKey) {
        alert("Missing VAPID public key on page (window.VAPID_PUBLIC)");
        return;
      }

      // 4) Получаем/создаем подписку
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: toBuf(pubKey),
        });
      }

      // 5) Отправляем подписку на бэкенд (ОДИН раз)
      const coords = window._lastCoords || {
        lat: parseFloat(localStorage.getItem("sel_lat")) || 43.2567,
        lon: parseFloat(localStorage.getItem("sel_lon")) || 76.9286,
      };

      const payload = {
        endpoint: sub.endpoint,
        keys: {
          p256dh: toB64(sub.getKey("p256dh")),
          auth: toB64(sub.getKey("auth")),
        },
        lat: coords.lat,
        lon: coords.lon,
      };

      const resp = await fetch("/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!resp.ok) {
        const t = await resp.text().catch(() => "");
        throw new Error(`/push/subscribe ${resp.status} ${t}`);
      }

      // Можно показать тестовое локальное уведомление, чтобы видеть, что всё ок
      try {
        if (reg.showNotification) {
          await reg.showNotification("✅ Daily push enabled", {
            body: "Вы получите погоду завтра в 09:00 (Asia/Almaty).",
            icon: "/favicon.svg",
            badge: "/favicon.svg",
            tag: "weather-daily-hello",
            renotify: true,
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

/* ---------- notifications ---------- */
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

    // координаты: последние → localStorage → дефолт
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

    // прямой показ
    try { new Notification(title, { body, icon:'/favicon.svg', tag:'weather-now', renotify:true }); return; }
    catch(e){ /* возможно, OS запретила — упадём в тост */ }

    showInlineToast(`${title}\n${body}`);
  }catch(e){
    console.error('[notifyNow] error:', e);
    showInlineToast('Notification error: ' + (e?.message || e));
  }
}

/* делегирование клика по кнопке уведомления */
document.addEventListener('click', e=>{
  const btn = e.target.closest('#notifyNow,[data-action="notify-now"]');
  if(!btn) return;
  e.preventDefault();
  notifyNow().catch(err=>{
    console.error('[notifyNow] failed:', err);
    showInlineToast('Notification error: ' + (err?.message || err));
  });
});


function pick11Days(daily) {
  // daily[i].date — ISO-дата (например "2025-11-02")
  if (!Array.isArray(daily) || daily.length === 0) return [];

  const todayIso = new Date().toISOString().slice(0, 10);
  let idx = daily.findIndex(d => String(d.date || '').startsWith(todayIso));
  if (idx < 0) idx = Math.min(5, daily.length - 1); // на случай, если «сегодня» нет точного совпадения

  let start = Math.max(0, idx - 5);
  let end = Math.min(daily.length, start + 11);
  // если упёрлись в конец и не набрали 11 — подвинем старт
  if (end - start < 11 && start > 0) {
    start = Math.max(0, end - 11);
  }
  return daily.slice(start, end);
}

function dayNum(iso) {
  try { return new Date(iso).getDate(); } catch { return ""; }
}



/* ---------- boot ---------- */
document.addEventListener('DOMContentLoaded', async ()=>{
  try{ const snap=await getLast(); render(snap); }catch{}
  startSSE();
  setupPush();
  setupLocationUI();

  // на случай если кнопка есть и ты хочешь прямое навешивание
  const nb = $('notifyNow');
  if (nb) {
    nb.addEventListener('click', e=>{ e.preventDefault(); notifyNow(); });
    console.log('[boot] notify button wired');
  }
});
