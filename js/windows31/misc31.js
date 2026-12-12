'use strict';
/* Desktop extras: Task Manager, Weather, Run */

/* ======================= TASK MANAGER ======================= */
(() => {
  const hash = s => { let x = 0; for (const c of String(s)) x = (x * 31 + c.charCodeAt(0)) | 0; return Math.abs(x); };
  const BG = [['Windows Explorer', 'winlogo', 2.4], ['Desktop Window Manager', 'app', 1.6], ['Windows Audio', 'cpSound', .3], ['Print Spooler', 'printman', .2],
    ['Service Host: Local System', 'cp386', .5], ['Program Manager Compatibility Host', 'progman', .2], ['COMMAND.COM', 'dos', .1], ['Typematic Service', 'cpKeyboard', .1]];

  Sys.registerApp('taskmgr', {
    name: 'Task Manager', icon: 'taskmgr', single: true,
    run() {
      const tabs = ['Processes', 'Performance', 'Startup'];
      let tab = 0, sel = null, lastDown = 0;
      const hist = { cpu: Array(60).fill(0), mem: Array(60).fill(0) };
      const tabbar = h('div', { class: 'w31-tabs' });
      const pane = h('div', { class: 'w31-tabpane sunken' });
      const foot = h('div', { class: 'w31-tmfoot' });
      const endBtn = UI.button('&End task', { onClick: async () => { const t = sel && sel.win; if (t && !t.closed && await t.close()) { sel = null; sample(); } } });
      const same = (a, b) => !!a && !!b && (a.win ? a.win === b.win : a.name === b.name);
      foot.appendChild(endBtn);
      const w = new Win({ title: 'Task Manager', icon: 'taskmgr', w: 520, h: 460, persist: 'taskmgr',
        menu: [
          { label: '&File', items: [{ label: '&Run new task', action: () => Sys.launch('RUN') }, '-', { label: 'E&xit', action: () => w.close() }] },
          { label: '&Options', items: [{ label: '&Always on top', checked: () => !!w.o.topmost, action: () => { w.o.topmost = !w.o.topmost; w.activate(); } }] },
          { label: '&View', items: [{ label: '&Refresh now', key: 'F5', action: () => sample() }, ...tabs.map((t, i) => ({ label: '&' + t, checked: () => tab === i, action: () => { tab = i; draw(); } }))] }
        ] });
      w.body.classList.add('w31-taskmgr');
      w.body.append(tabbar, pane, foot);
      const renderTabs = () => {
        tabbar.innerHTML = '';
        tabs.forEach((t, i) => { const b = h('div', { class: 'w31-tab' + (i === tab ? ' on' : ''), text: t }); b.addEventListener('pointerdown', () => { tab = i; draw(); }); tabbar.appendChild(b); });
      };
      let procs = [];
      const sample = () => {
        const t = Date.now() / 1000, apps = Sys.desktop.wins.filter(x => !x.closed && !x.o.dialog && !x.o.hideFromTasks);
        procs = [
          ...apps.map(x => { const k = hash(x.title); return { name: x.title, icon: x.o.icon || 'app', win: x, app: true, cpu: Math.max(0, (x === Sys.desktop.active ? 3 : .4) + Math.sin(t * (1 + k % 5) / 3) * 1.5 + (k % 7) / 10), mem: 0.12 + (k % 40) / 100 }; }),
          ...BG.map(([n, icon, base]) => { const k = hash(n); return { name: n, icon, cpu: Math.max(0, base + Math.sin(t * (1 + k % 3) / 2) * base * .6), mem: .05 + (k % 30) / 100 }; })
        ];
        const cpu = Math.min(100, procs.reduce((a, p) => a + p.cpu, 0));
        const mem = Math.min(8, 2.1 + procs.reduce((a, p) => a + p.mem, 0));
        hist.cpu.push(cpu); hist.cpu.shift(); hist.mem.push(mem / 8 * 100); hist.mem.shift();
        hist.cpuNow = cpu; hist.memNow = mem;
        if (Date.now() - lastDown > 700) draw();
      };
      const graph = (data, color) => {
        const c = h('canvas', { width: 300, height: 120, class: 'w31-graph' });
        const x = c.getContext('2d');
        x.fillStyle = '#000'; x.fillRect(0, 0, 300, 120);
        x.fillStyle = '#008000';
        for (let gx = 0; gx < 300; gx += 25) x.fillRect(gx, 0, 1, 120);
        for (let gy = 0; gy < 120; gy += 20) x.fillRect(0, gy, 300, 1);
        x.fillStyle = color;
        for (let i = 1; i < data.length; i++) Raster.line(x, (i - 1) * 300 / 59, 119 - data[i - 1] * 1.18, i * 300 / 59, 119 - data[i] * 1.18, 1);
        return c;
      };
      const draw = () => {
        if (w.closed) return;
        renderTabs();
        const keepScroll = pane.scrollTop;
        pane.innerHTML = '';
        foot.style.display = tab === 0 ? '' : 'none';
        if (tab === 0) {
          const head = h('div', { class: 'w31-xhead' }, ...[['Name', 250], [`${Math.round(hist.cpuNow || 0)}%\nCPU`, 70], [`${Math.round((hist.memNow || 0) / 8 * 100)}%\nMemory`, 80], ['0%\nDisk', 60]].map(([t, wd]) => h('div', { class: 'w31-xcol raised', style: { width: wd + 'px', whiteSpace: 'pre', lineHeight: '14px' }, text: t })));
          pane.appendChild(head);
          const section = (label, list) => {
            pane.appendChild(h('div', { class: 'w31-applabel', text: `${label} (${list.length})` }));
            for (const p of list) {
              if (same(sel, p)) sel = p;
              const r = h('div', { class: 'it w31-xrow' + (same(sel, p) ? ' sel' : ''), role: 'row', 'aria-selected': String(same(sel, p)) },
                h('span', { style: { width: '250px' } }, iconImg(p.icon, 16), h('span', { class: 'w31-xname', text: p.name })),
                h('span', { style: { width: '70px', textAlign: 'right' }, text: p.cpu.toFixed(1) + '%' }), h('span', { style: { width: '80px', textAlign: 'right' }, text: (p.mem * 1024).toFixed(0) + ' KB' }), h('span', { style: { width: '60px', textAlign: 'right' }, text: '0 MB/s' }));
              // select in place: rebuilding the rows mid-click would swallow the double-click
              r.addEventListener('pointerdown', () => { sel = p; lastDown = Date.now(); pane.querySelectorAll('.w31-xrow.sel').forEach(x => { x.classList.remove('sel'); x.setAttribute('aria-selected', 'false'); }); r.classList.add('sel'); r.setAttribute('aria-selected', 'true'); endBtn.disabled = !p.win; });
              r.addEventListener('dblclick', () => { if (p.win) { p.win.isMin ? p.win.restore() : p.win.activate(); } });
              pane.appendChild(r);
            }
          };
          section('Apps', procs.filter(p => p.app));
          section('Background processes', procs.filter(p => !p.app));
          endBtn.disabled = !(sel && sel.win && !sel.win.closed);
        } else if (tab === 1) {
          pane.append(h('div', { class: 'w31-h2', text: 'CPU' }), h('div', { class: 'w31-kind', text: 'Intel 80486DX2 @ 66 MHz' }), graph(hist.cpu, '#00ff00'),
            SP.info([['Utilization', Math.round(hist.cpuNow || 0) + '%'], ['Speed', '0.07 GHz'], ['Processes', String(procs.length)], ['Up time', (() => { const s = Math.floor(performance.now() / 1000); return `0:${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; })()]]),
            h('div', { class: 'w31-h2', text: 'Memory' }), h('div', { class: 'w31-kind', text: '8.0 MB' }), graph(hist.mem, '#ffff00'),
            SP.info([['In use', (hist.memNow || 0).toFixed(1) + ' MB'], ['Available', (8 - (hist.memNow || 0)).toFixed(1) + ' MB'], ['System resources', sysResources() + '% free']]));
        } else {
          const groups = Store.get('pm.groups') || PM.defaults();
          const su = (groups.find(g => g.name.toLowerCase() === 'startup') || { items: [] }).items;
          const off = Store.get('startup.off', []);
          if (!su.length) pane.appendChild(h('div', { class: 'w31-xempty', text: 'There are no startup items to display. Add some in Settings > Apps > Startup.' }));
          for (const it of su) {
            const dis = off.includes(it.name);
            const r = h('div', { class: 'it w31-xrow' }, h('span', { style: { width: '250px' }, text: it.name }), h('span', { style: { width: '100px' }, text: dis ? 'Disabled' : 'Enabled' }), h('span', { text: 'Low' }));
            r.addEventListener('dblclick', () => { Store.set('startup.off', dis ? off.filter(x => x !== it.name) : [...off, it.name]); draw(); });
            pane.appendChild(r);
          }
          if (su.length) pane.appendChild(SP.p('Double-click an item to enable or disable it.'));
        }
        pane.scrollTop = keepScroll;
      };
      const iv = setInterval(sample, 1000);
      w.on('closed', () => clearInterval(iv));
      sample();
      return w;
    }
  });
})();

/* ======================= WEATHER ======================= */
const Weather = {
  /* [name, mean high °F, seasonal swing, chance of rain by month, wind mph] */
  CITIES: [
    ['Shiratori District', 66, 19, [.10, .15, .25, .25, .25, .50, .40, .20, .40, .30, .20, .10], 7],
    ['Abydos', 88, 16, [.05, .05, .04, .03, .02, .01, .01, .01, .02, .03, .04, .05], 12],
    ['Gehenna', 78, 12, [.20, .20, .25, .30, .35, .45, .45, .40, .35, .30, .25, .20], 9],
    ['Trinity', 62, 15, [.35, .30, .30, .30, .30, .30, .25, .25, .30, .35, .40, .40], 8],
    ['Millennium', 68, 17, [.15, .15, .20, .25, .25, .40, .35, .25, .35, .25, .20, .15], 6],
    ['Red Winter', 34, 24, [.45, .40, .35, .30, .30, .30, .30, .30, .35, .40, .45, .45], 14]
  ],
  CONDS: [['Sunny', 'wxSunny'], ['Partly cloudy', 'wxPartly'], ['Cloudy', 'wxCloudy'], ['Rain showers', 'wxRain']],
  get city() { const c = Store.get('weather.city', this.CITIES[0][0]); return this.CITIES.some(x => x[0] === c) ? c : this.CITIES[0][0]; },
  set city(v) { Store.set('weather.city', v); Sys.emit('settings'); },
  rng(seed) { let s = seed; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; },
  day(d, city = this.city) {
    const ci = Math.max(0, this.CITIES.findIndex(x => x[0] === city)), [, mean, swing, wetBy, windBase] = this.CITIES[ci];
    const seed = d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate() + ci * 7919;
    const r = this.rng(seed); r(); r();
    // Shiratori District follows Tokyo's climate: highs ~50°F in January, ~88°F in early August; tsuyu rains in June–July.
    const m = d.getMonth(), season = Math.cos((m + d.getDate() / 31 - 7.2) / 12 * Math.PI * 2);
    const hi = Math.round(mean + season * swing + r() * 6), lo = hi - 8 - Math.round(r() * 6);
    const wet = wetBy[m];
    const ci2 = r() < wet ? 3 : Math.floor(r() * 3), c = this.CONDS[ci2];
    const rain = clamp(Math.round((ci2 === 3 ? 55 + r() * 40 : wet * 60 * (ci2 + 1) / 3 * r()) / 5) * 5, 0, 100);
    const wind = Math.max(1, Math.round(windBase * (.5 + r())));
    const humidity = clamp(Math.round(38 + wet * 60 + (ci2 === 3 ? 18 : ci2 * 4) + r() * 10), 10, 100);
    const doy = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5), light = 12 + 2.4 * Math.cos((doy - 172) / 365 * Math.PI * 2);
    const clock = hrs => { const t = new Date(d); t.setHours(Math.floor(hrs), Math.round(hrs % 1 * 60), 0, 0); return t; };
    return { hi, lo, cond: c[0], icon: c[1], rain, wind, dir: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.floor(r() * 8)], humidity, sunrise: clock(11.75 - light / 2), sunset: clock(11.75 + light / 2) };
  },
  /* temperature (°F) at an hour of a day: coolest near 5 AM, warmest near 2 PM */
  at(d, hr, city) { const f = this.day(d, city); return Math.round(f.lo + (f.hi - f.lo) * (1 - Math.cos((hr - 5) / 24 * Math.PI * 2 + (hr > 14 ? .35 : 0))) / 2); },
  hours(d, city, from = 0, n = 24) {
    return Array.from({ length: n }, (_, i) => { const t = new Date(d); t.setHours(from + i, 0, 0, 0); const f = this.day(t, city), night = t < f.sunrise || t > f.sunset; return { t, temp: this.at(t, t.getHours(), city), icon: f.icon === 'wxSunny' && night ? 'wxNight' : f.icon, rain: f.rain }; });
  },
  metric() { return Intl31.get().iMeasure === 0; },
  unit(f) { return this.metric() ? Math.round((f - 32) * 5 / 9) : f; },
  speed(mph) { return this.metric() ? `${Math.round(mph * 1.609)} km/h` : `${mph} mph`; },
  today(city) {
    const n = Sys.now(), d = this.day(n, city), t = this.at(n, n.getHours() + n.getMinutes() / 60, city);
    const night = n < d.sunrise || n > d.sunset;
    const feels = Math.round(t - (t < 55 ? d.wind * .5 : 0) + (t > 78 ? (d.humidity - 40) * .12 : 0));
    return Object.assign({}, d, { temp: this.unit(t), feels: this.unit(feels), icon: d.icon === 'wxSunny' && night ? 'wxNight' : d.icon, cond: d.cond === 'Sunny' && night ? 'Clear' : d.cond });
  }
};
Sys.registerApp('weather', {
  name: 'Weather', icon: 'weather', single: true,
  run() {
    const w = new Win({ title: 'Weather', icon: 'weather', w: 560, h: 470, minW: 420, minH: 300, persist: 'weather',
      menu: [
        { label: '&File', items: [{ label: '&Refresh', key: 'F5', action: () => draw() }, '-', { label: 'E&xit', action: () => w.close() }] },
        { label: '&Places', items: Weather.CITIES.map(([c]) => ({ label: c, checked: () => Weather.city === c, action: () => { Weather.city = c; sel = 0; draw(); } })) },
        { label: '&View', items: [
          { label: '&Fahrenheit', checked: () => !Weather.metric(), action: () => setUnits(1) },
          { label: '&Celsius', checked: () => Weather.metric(), action: () => setUnits(0) }] }
      ] });
    w.body.classList.add('w31-weather');
    let sel = 0;
    const setUnits = v => { Store.set('intl', Object.assign({}, Store.get('intl', {}), { iMeasure: v })); Sys.emit('settings'); };
    const chart = hrs => {
      const W = 504, H = 92, c = h('canvas', { width: W, height: H, class: 'w31-wxchart' }), x = c.getContext('2d');
      const temps = hrs.map(v => v.temp), lo = Math.min(...temps), hi = Math.max(...temps), span = Math.max(1, hi - lo), step = W / hrs.length;
      const y = t => 22 + Math.round((hi - t) / span * 34);
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);
      hrs.forEach((v, i) => { if (v.rain >= 50) { x.fillStyle = '#00ffff'; x.fillRect(Math.round(i * step), 60, Math.ceil(step), 4); } });
      x.fillStyle = '#c0c0c0'; x.fillRect(0, 64, W, 1);
      x.fillStyle = '#ff0000';
      hrs.forEach((v, i) => { if (i) Raster.line(x, (i - .5) * step, y(temps[i - 1]), (i + .5) * step, y(v.temp), 2); });
      x.fillStyle = '#000000'; x.font = '13px "W31 MS Sans Serif"'; x.textAlign = 'center';
      hrs.forEach((v, i) => {
        if (i % 3) return;
        const cx = Math.round((i + .5) * step);
        x.fillRect(cx - 1, y(v.temp) - 1, 4, 4);
        x.fillText(Weather.unit(v.temp) + '°', cx, y(v.temp) - 7);
        x.fillText(Intl31.time(v.t).replace(/:00/, '').replace(/ /, ''), cx, 82);
      });
      return c;
    };
    const draw = () => {
      if (w.closed) return;
      w.body.innerHTML = '';
      const city = Weather.city, now = Weather.today(city), unit = Weather.metric() ? 'C' : 'F';
      const big = iconImg(now.icon); big.style.width = big.style.height = '96px';
      const d = new Date(Sys.now()); d.setDate(d.getDate() + sel);
      const f = sel ? Weather.day(d, city) : now;
      w.body.append(
        h('div', { class: 'w31-h2', style: { marginTop: '4px' }, text: city }),
        h('div', { class: 'w31-wxnow' }, big,
          h('div', {}, h('div', { class: 'w31-wxtemp', text: `${now.temp}°${unit}` }), h('div', { class: 'w31-slabel', text: now.cond }), h('div', { class: 'w31-kind', text: `Feels like ${now.feels}°  ·  Updated ${Intl31.time(Sys.now())}` })),
          h('div', { class: 'w31-wxfacts' }, ...[['Chance of rain', f.rain + '%'], ['Humidity', f.humidity + '%'], ['Wind', `${f.dir} ${Weather.speed(f.wind)}`], ['Sunrise', Intl31.time(f.sunrise)], ['Sunset', Intl31.time(f.sunset)]]
            .map(([k, v]) => h('div', {}, h('span', { text: k }), h('b', { text: v }))))));
      const days = h('div', { class: 'w31-wxdays' });
      for (let i = 0; i < 5; i++) {
        const dd = new Date(Sys.now()); dd.setDate(dd.getDate() + i);
        const fd = Weather.day(dd, city);
        const card = h('div', { class: 'w31-wxday raised' + (i === sel ? ' on' : ''), role: 'button', tabindex: '0', title: `${fd.cond}, ${fd.rain}% chance of rain` },
          h('div', { class: 'w31-slabel', text: i ? Intl31.DAYS[dd.getDay()].slice(0, 3) + ' ' + dd.getDate() : 'Today' }), iconImg(fd.icon), h('div', { text: `${Weather.unit(fd.hi)}° / ${Weather.unit(fd.lo)}°` }), h('div', { class: 'w31-kind', text: fd.cond }));
        const pick = () => { sel = i; draw(); };
        card.addEventListener('pointerup', pick);
        card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
        days.appendChild(card);
      }
      w.body.append(days,
        h('div', { class: 'w31-slabel', text: sel ? `Hourly — ${Intl31.DAYS[d.getDay()]}` : 'Hourly — next 24 hours' }),
        chart(sel ? Weather.hours(d, city, 0, 24) : Weather.hours(Sys.now(), city, Sys.now().getHours(), 24)),
        h('div', { class: 'w31-kind', text: 'Blue bars mark hours with rain likely. Pick a day for its details; choose a place from the Places menu.' }));
    };
    draw();
    const off = Sys.on('settings', draw), iv = setInterval(draw, 60000);
    w.on('closed', () => { off(); clearInterval(iv); });
    return w;
  }
});

/* ======================= RUN ======================= */
Sys.registerApp('run10', {
  name: 'Run', icon: 'runbox',
  run() {
    const hist = Store.get('run.hist', []);
    const d = dialog({
      title: 'Run', w: 330, h: 110,
      build(d) {
        d.add(iconImg('runbox'), 10, 10);
        d.add(h('div', { class: 'txt', style: { width: '260px', whiteSpace: 'normal' }, text: 'Type the name of a program, folder, document, or Internet resource, and Windows will open it for you.' }), 56, 8);
        const t = UI.text(hist[0] || '');
        t.setAttribute('list', 'runhist');
        const dl = h('datalist', { id: 'runhist' }, ...hist.map(x => h('option', { value: x })));
        d.add(UI.label('&Open:', t), 10, 56); d.add(t, 56, 52, 266); d.body.appendChild(dl);
        const ok = () => {
          const v = t.value.trim(); if (!v) return;
          Store.set('run.hist', [v, ...hist.filter(x => x !== v)].slice(0, 10));
          d.close();
          Sys.launch(v, { caller: 'Run' });
        };
        d.add(UI.button('OK', { default: true, onClick: ok }), 70, 82, 76, 25);
        d.add(UI.button('Cancel', { cancel: true, onClick: () => d.close() }), 154, 82, 76, 25);
        d.add(UI.button('&Browse...', { onClick: async () => { const p = await fileDialog({ title: 'Browse', owner: d.win, filters: [['Programs', '*.EXE;*.COM;*.BAT;*.PIF'], ['All Files (*.*)', '*.*']] }); if (p) t.value = p; } }), 238, 82, 84, 25);
      }
    });
    d.win.move(8, Sys.desktop.H - d.win.h - 8);
    return null;
  }
});
