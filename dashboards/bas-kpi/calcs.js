// ================= calculations (open them in Sources) =================
dash.calc('kpi', {
  title: 'KPI cards by zone, indicator and period',
  description: 'One row per zone (or ALL) × indicator (or ALL) × period (7 or 14 days) × part: current period, prior period, and the change.',
  inputs: ['sensor_daily', 'sensors', 'energy', 'zones', 'alarms'],
  fn: (sensor_daily, sensors, energy, zones, alarms) => {
    if (!sensor_daily.length || !zones.length || !energy.length) return [];
    const dates = [...new Set(sensor_daily.map(r => r.date))].sort();
    const area = {ALL: d3.sum(zones, z => +z.area_m2)};
    zones.forEach(z => { area[z.zone] = +z.area_m2; });
    const inZone = (r, zone) => zone === 'ALL' || r.zone === zone;
    const inInd = (r, ind) => ind === 'ALL' || r.indicator === ind;
    const out = [];
    for (const zone of ['ALL', ...zones.map(z => z.zone)]) {
      for (const ind of ['ALL', 'Temperature', 'Airflow', 'Pressure', 'CO2']) {
        const total = sensors.filter(s => inZone(s, zone) && inInd(s, ind)).length;
        for (const win of [7, 14]) {
          const parts = {cur: new Set(dates.slice(-win)), prev: new Set(dates.slice(-2 * win, -win))};
          const res = {};
          for (const [part, days] of Object.entries(parts)) {
            const d = sensor_daily.filter(r => days.has(r.date) && inZone(r, zone) && inInd(r, ind));
            const exp = d3.sum(d, r => +r.readings_expected), rec = d3.sum(d, r => +r.readings_received), ok = d3.sum(d, r => +r.readings_in_range);
            const perSensor = d3.rollup(d, v => d3.sum(v, r => +r.readings_received) / d3.sum(v, r => +r.readings_expected), r => r.sensor_id);
            const reporting = [...perSensor.values()].filter(a => a >= 0.95).length;
            const e = energy.filter(r => days.has(r.date) && inZone(r, zone));
            const kwh = d3.sum(e, r => +r.kwh), ah = d3.sum(e, r => +r.after_hours_kwh);
            const a = alarms.filter(x => days.has(String(x.raised_at).slice(0, 10)) && inZone(x, zone) && inInd(x, ind));
            res[part] = {
              in_range_pct: rec ? +(100 * ok / rec).toFixed(1) : null,
              availability_pct: exp ? +(100 * rec / exp).toFixed(1) : null,
              sensors_reporting: total ? reporting : null,
              sensors_total: total || null,
              kwh_per_m2_day: +(kwh / area[zone] / days.size).toFixed(3),
              after_hours_pct: kwh ? +(100 * ah / kwh).toFixed(1) : 0,
              alarms_total: total ? a.length : null,
              alarms_high: total ? a.filter(x => x.severity === 'High').length : null
            };
          }
          const change = {};
          for (const k of Object.keys(res.cur)) {
            change[k] = (res.cur[k] == null || res.prev[k] == null) ? null : +(res.cur[k] - res.prev[k]).toFixed(k === 'kwh_per_m2_day' ? 3 : 1);
          }
          change.kwh_change_pct = res.prev.kwh_per_m2_day ? +(100 * (res.cur.kwh_per_m2_day - res.prev.kwh_per_m2_day) / res.prev.kwh_per_m2_day).toFixed(1) : null;
          for (const part of ['cur', 'prev', 'change']) {
            out.push({key: zone + '-' + ind + '-' + win + '-' + part, zone, indicator: ind, window_days: win, part, ...(part === 'change' ? change : res[part])});
          }
        }
      }
    }
    return out;
  }
});

dash.calc('zone_summary', {
  title: 'Zone scorecard by period',
  description: 'Per zone, all indicators: in range %, weakest indicator, alarms, data availability, energy and a risk-weighted priority score.',
  inputs: ['sensor_daily', 'sensors', 'energy', 'zones', 'alarms'],
  fn: (sensor_daily, sensors, energy, zones, alarms) => {
    if (!sensor_daily.length || !zones.length || !energy.length) return [];
    const dates = [...new Set(sensor_daily.map(r => r.date))].sort();
    const tierWeight = {High: 3, Medium: 2, Low: 1};
    const out = [];
    for (const win of [7, 14]) {
      const days = new Set(dates.slice(-win));
      const rows = zones.map(z => {
        const d = sensor_daily.filter(r => r.zone === z.zone && days.has(r.date));
        const exp = d3.sum(d, r => +r.readings_expected), rec = d3.sum(d, r => +r.readings_received), ok = d3.sum(d, r => +r.readings_in_range);
        const byInd = d3.rollups(d, v => d3.sum(v, r => +r.readings_in_range) / d3.sum(v, r => +r.readings_received), r => r.indicator)
          .sort((a, b) => a[1] - b[1]);
        const perSensor = d3.rollup(d, v => d3.sum(v, r => +r.readings_received) / d3.sum(v, r => +r.readings_expected), r => r.sensor_id);
        const e = energy.filter(r => r.zone === z.zone && days.has(r.date));
        const kwh = d3.sum(e, r => +r.kwh), ah = d3.sum(e, r => +r.after_hours_kwh);
        const a = alarms.filter(x => x.zone === z.zone && days.has(String(x.raised_at).slice(0, 10)));
        const inRange = 100 * ok / rec, avail = 100 * rec / exp;
        const high = a.filter(x => x.severity === 'High').length;
        const priority = +((Math.max(0, 95 - inRange) + Math.max(0, 95 - avail)) * tierWeight[z.risk_tier] + 2 * high).toFixed(1);
        return {
          key: z.zone + '-' + win, zone: z.zone, window_days: win, zone_name: z.zone_name, risk_tier: z.risk_tier,
          in_range_pct: +inRange.toFixed(1),
          worst_indicator: byInd.length ? byInd[0][0] : null,
          worst_in_range_pct: byInd.length ? +(100 * byInd[0][1]).toFixed(1) : null,
          alarms_high: high,
          alarms_medium: a.filter(x => x.severity === 'Medium').length,
          alarms_low: a.filter(x => x.severity === 'Low').length,
          availability_pct: +avail.toFixed(1),
          sensors_reporting: [...perSensor.values()].filter(v => v >= 0.95).length,
          sensors_total: sensors.filter(s => s.zone === z.zone).length,
          kwh_per_m2_day: +(kwh / +z.area_m2 / e.length).toFixed(3),
          kwh_per_day: +(kwh / e.length).toFixed(0),
          after_hours_kwh_per_day: +(ah / e.length).toFixed(0),
          after_hours_pct: kwh ? +(100 * ah / kwh).toFixed(1) : 0,
          priority, status: priority >= 15 ? 'Act now' : priority > 0 ? 'Watch' : 'OK'
        };
      }).sort((a, b) => b.priority - a.priority);
      out.push(...rows);
    }
    return out;
  }
});

dash.calc('ind_matrix', {
  title: 'In range % by zone and indicator',
  description: 'Per zone (or ALL), indicator and period: share of readings within threshold, data availability and alarm count.',
  inputs: ['sensor_daily', 'zones', 'alarms'],
  fn: (sensor_daily, zones, alarms) => {
    if (!sensor_daily.length || !zones.length) return [];
    const dates = [...new Set(sensor_daily.map(r => r.date))].sort();
    const out = [];
    for (const zone of ['ALL', ...zones.map(z => z.zone)]) {
      for (const ind of ['Temperature', 'Airflow', 'Pressure', 'CO2']) {
        for (const win of [7, 14]) {
          const days = new Set(dates.slice(-win));
          const d = sensor_daily.filter(r => days.has(r.date) && r.indicator === ind && (zone === 'ALL' || r.zone === zone));
          const exp = d3.sum(d, r => +r.readings_expected), rec = d3.sum(d, r => +r.readings_received), ok = d3.sum(d, r => +r.readings_in_range);
          out.push({key: zone + '-' + ind + '-' + win, zone, indicator: ind, window_days: win,
            in_range_pct: rec ? +(100 * ok / rec).toFixed(1) : null,
            availability_pct: exp ? +(100 * rec / exp).toFixed(1) : null,
            alarms: d.length ? alarms.filter(x => x.indicator === ind && (zone === 'ALL' || x.zone === zone) && days.has(String(x.raised_at).slice(0, 10))).length : null});
        }
      }
    }
    return out;
  }
});

dash.calc('avail_daily', {
  title: 'Data availability by day, zone and indicator',
  description: 'Readings received ÷ expected per day, zone and indicator (or ALL indicators).',
  inputs: ['sensor_daily'],
  fn: (sensor_daily) => {
    const g = d3.rollups(sensor_daily, v => {
      const exp = d3.sum(v, r => +r.readings_expected), rec = d3.sum(v, r => +r.readings_received);
      return exp ? +(100 * rec / exp).toFixed(1) : null;
    }, r => r.date, r => r.zone, r => r.indicator);
    const all = d3.rollups(sensor_daily, v => +(100 * d3.sum(v, r => +r.readings_received) / d3.sum(v, r => +r.readings_expected)).toFixed(1), r => r.date, r => r.zone);
    const out = [];
    for (const [date, zs] of g) for (const [zone, inds] of zs) for (const [ind, v] of inds) out.push({key: date + '-' + zone + '-' + ind, date, zone, indicator: ind, availability_pct: v});
    for (const [date, zs] of all) for (const [zone, v] of zs) out.push({key: date + '-' + zone + '-ALL', date, zone, indicator: 'ALL', availability_pct: v});
    return out;
  }
});

dash.calc('sensor_summary', {
  title: 'Sensor availability by period',
  description: 'Per sensor and period: data availability, in range % and a reporting status (≥ 95% reporting, 50–95% partial, under 50% not reporting).',
  inputs: ['sensor_daily', 'sensors'],
  fn: (sensor_daily, sensors) => {
    if (!sensor_daily.length) return [];
    const dates = [...new Set(sensor_daily.map(r => r.date))].sort();
    const out = [];
    for (const win of [7, 14]) {
      const days = new Set(dates.slice(-win));
      for (const s of sensors) {
        const d = sensor_daily.filter(r => r.sensor_id === s.sensor_id && days.has(r.date));
        const exp = d3.sum(d, r => +r.readings_expected), rec = d3.sum(d, r => +r.readings_received), ok = d3.sum(d, r => +r.readings_in_range);
        const avail = exp ? 100 * rec / exp : 0;
        out.push({key: s.sensor_id + '-' + win, sensor_id: s.sensor_id, zone: s.zone, indicator: s.indicator, window_days: win,
          availability_pct: +avail.toFixed(1), in_range_pct: rec ? +(100 * ok / rec).toFixed(1) : null,
          status: avail >= 95 ? 'Reporting' : avail >= 50 ? 'Partial' : 'Not reporting'});
      }
    }
    return out.sort((a, b) => a.availability_pct - b.availability_pct);
  }
});

dash.calc('alarm_sev', {
  title: 'Alarm response by severity',
  description: 'Per zone (or ALL), indicator (or ALL), period and severity: count, still open, median hours to fix and share fixed within target.',
  inputs: ['alarms', 'sensor_daily', 'zones'],
  fn: (alarms, sensor_daily, zones) => {
    if (!sensor_daily.length || !zones.length) return [];
    const dates = [...new Set(sensor_daily.map(r => r.date))].sort();
    const targetHours = {High: 2, Medium: 24, Low: 72};
    const out = [];
    for (const zone of ['ALL', ...zones.map(z => z.zone)]) {
      for (const ind of ['ALL', 'Temperature', 'Airflow', 'Pressure', 'CO2']) {
        for (const win of [7, 14]) {
          const days = new Set(dates.slice(-win));
          for (const s of ['High', 'Medium', 'Low']) {
            const a = alarms.filter(x => x.severity === s && days.has(String(x.raised_at).slice(0, 10)) && (zone === 'ALL' || x.zone === zone) && (ind === 'ALL' || x.indicator === ind));
            const fixed = a.filter(x => x.hours_to_resolve != null && x.hours_to_resolve !== '').map(x => +x.hours_to_resolve);
            out.push({key: zone + '-' + ind + '-' + win + '-' + s, zone, indicator: ind, window_days: win, severity: s, alarms: a.length, open: a.length - fixed.length,
              median_hours: fixed.length ? +d3.median(fixed).toFixed(1) : null, target_hours: targetHours[s],
              within_target_pct: fixed.length ? +(100 * fixed.filter(h => h <= targetHours[s]).length / fixed.length).toFixed(0) : null});
          }
        }
      }
    }
    return out;
  }
});

dash.calc('alarm_weekly', {
  title: 'Alarms per week by severity',
  description: 'Alarm count by week raised (weeks start on the first day of data), per zone (or ALL) and indicator (or ALL).',
  inputs: ['alarms', 'sensor_daily', 'zones'],
  fn: (alarms, sensor_daily, zones) => {
    if (!sensor_daily.length || !zones.length) return [];
    const dates = [...new Set(sensor_daily.map(r => r.date))].sort();
    const weeks = [];
    for (let i = 0; i < dates.length; i += 7) weeks.push(dates.slice(i, i + 7));
    const out = [];
    for (const zone of ['ALL', ...zones.map(z => z.zone)]) {
      for (const ind of ['ALL', 'Temperature', 'Airflow', 'Pressure', 'CO2']) {
        for (const w of weeks) {
          const days = new Set(w);
          const a = alarms.filter(x => days.has(String(x.raised_at).slice(0, 10)) && (zone === 'ALL' || x.zone === zone) && (ind === 'ALL' || x.indicator === ind));
          out.push({key: w[0] + '-' + zone + '-' + ind, zone, indicator: ind, week_start: w[0], week_end: w[w.length - 1],
            High: a.filter(x => x.severity === 'High').length, Medium: a.filter(x => x.severity === 'Medium').length,
            Low: a.filter(x => x.severity === 'Low').length, total: a.length});
        }
      }
    }
    return out;
  }
});

// ================= helpers =================
window.PB = {
  sel() { const p = dash.params(); return {zone: p.zone || 'ALL', ind: p.ind || 'ALL', win: String(p.win || '7')}; },
  row(id, key) { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data.find(r => r.key === key) || null : null; },
  zoneName(z) {
    if (z === 'ALL') return 'all zones';
    const d = dash.data('zones'); const r = d.status === 'ok' ? d.data.find(x => x.zone === z) : null;
    return r ? r.zone_name : z;
  },
  indName(i) { return i === 'ALL' ? 'all indicators' : i === 'CO2' ? 'CO₂' : i.toLowerCase(); },
  mark(el, source, field, key, text) {
    const s = document.createElement('span');
    s.dataset.source = source; s.dataset.field = field; s.dataset.where = 'key=' + key;
    s.textContent = text; el.replaceChildren(s); return s;
  },
  markEl(tag, source, field, key, text) {
    const s = document.createElement(tag);
    s.dataset.source = source; s.dataset.field = field; s.dataset.where = 'key=' + key; s.textContent = text; return s;
  },
  gate(el, ids) {
    const st = ids.map(id => dash.data(id).status);
    if (st.every(s => s === 'ok')) { el.classList.remove('dash-skeleton'); return true; }
    if (st.some(s => s === 'loading' || s === 'connect')) { el.classList.add('dash-skeleton'); el.replaceChildren(); return false; }
    el.classList.remove('dash-skeleton');
    const p = document.createElement('p'); p.className = 'fail'; p.textContent = 'Failed to load';
    el.replaceChildren(p); return false;
  },
  tip(el) {
    const t = document.createElement('div'); t.className = 'tip'; t.hidden = true; el.appendChild(t);
    return {
      show(x, y, title, lines) {
        const h = document.createElement('div'); h.className = 't'; h.textContent = title;
        const kids = [h];
        for (const [color, label, value] of lines) {
          const r = document.createElement('div'); r.className = 'r';
          const l = document.createElement('span'); l.style.display = 'inline-flex'; l.style.alignItems = 'center'; l.style.gap = '5px';
          if (color) { const s = document.createElement('i'); s.className = 'sw'; s.style.background = color; l.append(s); }
          l.append(document.createTextNode(label));
          const v = document.createElement('b'); v.textContent = value;
          r.append(l, v); kids.push(r);
        }
        t.replaceChildren(...kids); t.hidden = false;
        t.style.left = Math.max(0, Math.min(el.clientWidth - t.offsetWidth, x + 12)) + 'px';
        t.style.top = Math.max(0, y - t.offsetHeight - 8) + 'px';
      },
      hide() { t.hidden = true; }
    };
  },
  legend(items) {
    const d = document.createElement('div'); d.className = 'legend';
    for (const [color, label] of items) {
      const s = document.createElement('span'); const sw = document.createElement('i'); sw.className = 'sw'; sw.style.background = color;
      s.append(sw, document.createTextNode(label)); d.append(s);
    }
    return d;
  },
  measure(svg, texts) {
    const t = svg.append('text').attr('opacity', 0);
    let w = 0; for (const s of texts) { t.text(s); w = Math.max(w, t.node().getComputedTextLength()); }
    t.remove(); return w;
  },
  sev: {High: 'var(--cds-chart-status-critical)', Medium: 'var(--color-warn)', Low: 'var(--cds-chart-muted)'},
  band(v, good, warn) { return v == null ? '' : v >= good ? 'cf-ok' : v >= warn ? 'cf-warn' : 'cf-bad'; },
  parseDay: d3.utcParse('%Y-%m-%d'),
  fmtDay: d3.utcFormat('%b %-d'),
  toggleZone(z) { dash.setParams({zone: PB.sel().zone === z ? 'ALL' : z}); },
  toggleInd(i) { dash.setParams({ind: PB.sel().ind === i ? 'ALL' : i}); }
};

// ================= controls =================
document.querySelectorAll('[data-zone]').forEach(b => b.addEventListener('click', () => dash.setParams({zone: b.dataset.zone})));
document.querySelectorAll('[data-ind]').forEach(b => b.addEventListener('click', () => dash.setParams({ind: b.dataset.ind})));
document.querySelectorAll('[data-win]').forEach(b => b.addEventListener('click', () => dash.setParams({win: b.dataset.win})));
document.querySelectorAll('#reset').forEach(b => b.addEventListener('click', () => dash.resetParams()));

function pbShowTab(id) {
  document.querySelectorAll('.pb .page').forEach(p => { p.hidden = p.id !== id; });
  document.querySelectorAll('[data-tab]').forEach(t => {
    const on = t.dataset.tab === id; t.classList.toggle('on', on); t.setAttribute('aria-selected', on ? 'true' : 'false');
  });
}
document.querySelectorAll('[data-tab]').forEach(t => t.addEventListener('click', () => { pbShowTab(t.dataset.tab); dash.setLink(t.dataset.tab); }));
{
  const h = (location.hash || '').slice(1);
  if (['overview', 'about'].includes(h)) pbShowTab(h);
}

dash.onData(() => {
  const s = PB.sel();
  const press = (attr, val) => document.querySelectorAll('[' + attr + ']').forEach(b => {
    const on = b.getAttribute(attr) === val; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  press('data-zone', s.zone); press('data-ind', s.ind); press('data-win', s.win);
  document.querySelectorAll('#titlebar').forEach(el => { el.style.background = dash.colors[0]; el.style.color = '#fff'; });
});
