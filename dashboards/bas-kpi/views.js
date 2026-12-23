// ================= header, cards, narrative =================
(() => {
  const dates = () => { const d = dash.data('sensor_daily'); return d.status === 'ok' && d.data.length ? [...new Set(d.data.map(r => r.date))].sort() : null; };
  dash.draw('asof', el => { const ds = dates(); el.textContent = ds ? 'Data to ' + d3.utcFormat('%b %-d, %Y')(PB.parseDay(ds[ds.length - 1])) : '—'; });
  dash.draw('compare', el => {
    const ds = dates(); if (!ds) { el.textContent = '—'; return; }
    const w = +PB.sel().win; const prev = ds.slice(-2 * w, -w);
    el.textContent = PB.fmtDay(PB.parseDay(prev[0])) + ' – ' + PB.fmtDay(PB.parseDay(prev[prev.length - 1]));
  });
  const k = (part) => { const s = PB.sel(); return s.zone + '-' + s.ind + '-' + s.win + '-' + part; };

  const card = (name, field, fmt) => dash.draw(name, el => {
    const key = k('cur'); const r = PB.row('kpi', key);
    if (!r) { el.textContent = '—'; return; }
    PB.mark(el, 'kpi', field, key, r[field] == null ? '—' : fmt(r[field]));
  });
  const delta = (name, field, unit, digits, goodWhenUp) => dash.draw(name, el => {
    const key = k('change'); const r = PB.row('kpi', key);
    if (!r || r[field] == null) { el.textContent = '—'; el.className = 'cd'; return; }
    const v = r[field];
    el.replaceChildren(document.createTextNode(v > 0 ? '▲ ' : v < 0 ? '▼ ' : '● '),
      PB.markEl('span', 'kpi', field, key, (v > 0 ? '+' : '') + v.toFixed(digits)),
      document.createTextNode(unit + ' vs prior ' + PB.sel().win + ' days'));
    el.className = 'cd' + (v === 0 ? '' : (v > 0) === goodWhenUp ? ' is-good' : ' is-bad');
  });

  card('v_inrange', 'in_range_pct', v => v.toFixed(1) + '%');
  card('v_high', 'alarms_high', v => String(v));
  card('v_avail', 'availability_pct', v => v.toFixed(1) + '%');
  card('v_kwh', 'kwh_per_m2_day', v => v.toFixed(3));
  dash.draw('v_sensors', el => {
    const key = k('cur'); const r = PB.row('kpi', key);
    if (!r || r.sensors_total == null) { el.textContent = '—'; return; }
    el.replaceChildren(PB.markEl('span', 'kpi', 'sensors_reporting', key, String(r.sensors_reporting)),
      document.createTextNode(' / '), PB.markEl('span', 'kpi', 'sensors_total', key, String(r.sensors_total)));
  });
  delta('d_inrange', 'in_range_pct', ' pts', 1, true);
  delta('d_high', 'alarms_high', '', 0, false);
  delta('d_avail', 'availability_pct', ' pts', 1, true);
  delta('d_sensors', 'sensors_reporting', ' sensors', 0, true);
  delta('d_kwh', 'kwh_change_pct', '%', 1, false);

  dash.draw('n_scope', el => { const s = PB.sel(); el.textContent = PB.zoneName(s.zone) + ', ' + PB.indName(s.ind); });
  dash.draw('n_win', el => { el.textContent = 'last ' + PB.sel().win + ' days'; });
  dash.draw('n_inrange', el => {
    const key = k('cur'); const r = PB.row('kpi', key);
    if (!r || r.in_range_pct == null) { el.textContent = '—'; return; } PB.mark(el, 'kpi', 'in_range_pct', key, r.in_range_pct.toFixed(1) + '%');
  });
  dash.draw('n_avail', el => {
    const key = k('cur'); const r = PB.row('kpi', key);
    if (!r || r.availability_pct == null) { el.textContent = '—'; return; } PB.mark(el, 'kpi', 'availability_pct', key, r.availability_pct.toFixed(1) + '%');
  });
  dash.draw('n_alarms', el => {
    const key = k('cur'); const r = PB.row('kpi', key);
    if (!r || r.alarms_total == null) { el.textContent = ''; return; }
    el.replaceChildren(PB.markEl('b', 'kpi', 'alarms_total', key, String(r.alarms_total)),
      document.createTextNode(r.alarms_total === 1 ? ' alarm was raised, ' : ' alarms were raised, '),
      PB.markEl('b', 'kpi', 'alarms_high', key, String(r.alarms_high)), document.createTextNode(' of them high severity.'));
  });
  dash.draw('n_first', el => {
    const s = PB.sel(); const z = dash.data('zone_summary');
    if (z.status !== 'ok' || !z.data) { el.textContent = ''; return; }
    const rows = z.data.filter(r => String(r.window_days) === s.win);
    const r = s.zone === 'ALL' ? rows[0] : rows.find(x => x.zone === s.zone);
    if (!r) { el.textContent = ''; return; }
    el.replaceChildren(document.createTextNode(s.zone === 'ALL' ? 'First in line for attention: ' : 'This zone is rated '),
      PB.markEl('b', 'zone_summary', s.zone === 'ALL' ? 'zone_name' : 'status', r.key, s.zone === 'ALL' ? r.zone_name : r.status),
      document.createTextNode(', and its weakest indicator is '),
      PB.markEl('b', 'zone_summary', 'worst_indicator', r.key, PB.indName(r.worst_indicator)), document.createTextNode('.'));
  });
})();

// ================= tables =================
dash.draw('zonetable', tb => {
  const z = dash.data('zone_summary');
  if (z.status !== 'ok' || !z.data) { tb.replaceChildren(); return; }
  const s = PB.sel();
  const rows = z.data.filter(r => String(r.window_days) === s.win);
  const maxP = d3.max(rows, r => r.priority) || 1;
  tb.replaceChildren(...rows.map(r => {
    const tr = document.createElement('tr'); tr.dataset.key = r.key;
    if (s.zone !== 'ALL') tr.className = r.zone === s.zone ? 'sel' : 'dim';
    tr.addEventListener('click', () => PB.toggleZone(r.zone));
    const cell = (v, cls) => { const td = document.createElement('td'); td.textContent = v; if (cls) td.className = cls; tr.append(td); return td; };
    cell(r.zone_name);
    const tier = cell(r.risk_tier); if (r.risk_tier !== 'Low') tier.classList.add(r.risk_tier === 'High' ? 'is-bad' : 'is-warn');
    cell(r.in_range_pct.toFixed(1), 'n ' + PB.band(r.in_range_pct, 95, 85));
    cell(PB.indName(r.worst_indicator).replace(/^./, c => c.toUpperCase()) + ' (' + r.worst_in_range_pct.toFixed(1) + '%)');
    cell(String(r.alarms_high), 'n' + (r.alarms_high > 0 ? ' cf-bad' : ''));
    cell(r.availability_pct.toFixed(1), 'n ' + PB.band(r.availability_pct, 95, 85));
    cell(r.sensors_reporting + ' / ' + r.sensors_total, 'n' + (r.sensors_reporting < r.sensors_total ? ' cf-warn' : ''));
    cell(r.kwh_per_m2_day.toFixed(3), 'n');
    const p = document.createElement('td'); p.className = 'n';
    const wrap = document.createElement('span'); wrap.className = 'dbar';
    const bar = document.createElement('i'); bar.style.width = Math.round(40 * r.priority / maxP) + 'px';
    wrap.append(bar, document.createTextNode(r.priority.toFixed(1))); p.append(wrap); tr.append(p);
    const st = document.createElement('td'); const pill = document.createElement('span');
    pill.className = 'pill ' + (r.status === 'Act now' ? 'is-bad' : r.status === 'Watch' ? 'is-warn' : 'is-good');
    pill.textContent = r.status; st.append(pill); tr.append(st);
    return tr;
  }));
});

dash.draw('indtable', tb => {
  const m = dash.data('ind_matrix'), zs = dash.data('zones');
  if (m.status !== 'ok' || !m.data || zs.status !== 'ok') { tb.replaceChildren(); return; }
  const s = PB.sel();
  const inds = ['Temperature', 'Airflow', 'Pressure', 'CO2'];
  const zones = [...zs.data.map(z => [z.zone, z.zone_name]), ['ALL', 'All zones']];
  tb.replaceChildren(...zones.map(([zone, name]) => {
    const tr = document.createElement('tr');
    if (s.zone !== 'ALL' && zone !== 'ALL') tr.className = zone === s.zone ? 'sel' : 'dim';
    const th = document.createElement('td'); th.textContent = name; if (zone === 'ALL') th.style.fontWeight = '600'; tr.append(th);
    for (const ind of inds) {
      const key = zone + '-' + ind + '-' + s.win; const r = m.data.find(x => x.key === key);
      const td = document.createElement('td'); td.className = 'n';
      if (r && r.in_range_pct != null) {
        td.classList.add(PB.band(r.in_range_pct, 95, 85));
        if (s.ind !== 'ALL' && s.ind !== ind) td.style.opacity = '.4';
        td.append(PB.markEl('span', 'ind_matrix', 'in_range_pct', key, r.in_range_pct.toFixed(1)));
      }
      tr.append(td);
    }
    return tr;
  }));
});

dash.draw('sevtable', tb => {
  const d = dash.data('alarm_sev');
  if (d.status !== 'ok' || !d.data) { tb.replaceChildren(); return; }
  const s = PB.sel();
  const rows = d.data.filter(r => r.zone === s.zone && r.indicator === s.ind && String(r.window_days) === s.win);
  tb.replaceChildren(...rows.map(r => {
    const tr = document.createElement('tr'); tr.dataset.key = r.key;
    const add = (v, cls) => { const td = document.createElement('td'); td.textContent = v; if (cls) td.className = cls; tr.append(td); return td; };
    const sv = add(''); const sw = document.createElement('i'); sw.className = 'sw'; sw.style.background = PB.sev[r.severity]; sw.style.marginRight = '6px';
    sv.append(sw, document.createTextNode(r.severity));
    add(String(r.alarms), 'n'); add(String(r.open), 'n' + (r.open > 0 ? ' cf-bad' : ''));
    add(r.median_hours == null ? '—' : r.median_hours.toFixed(1), 'n' + (r.median_hours != null && r.median_hours > r.target_hours ? ' cf-bad' : ''));
    add(String(r.target_hours), 'n');
    add(r.within_target_pct == null ? '—' : String(r.within_target_pct), 'n' + (r.within_target_pct == null ? '' : r.within_target_pct < 80 ? ' cf-bad' : ' cf-ok'));
    return tr;
  }));
});

dash.draw('sensortable', tb => {
  const d = dash.data('sensor_summary');
  if (d.status !== 'ok' || !d.data) { tb.replaceChildren(); return; }
  const s = PB.sel();
  const rows = d.data.filter(r => String(r.window_days) === s.win && (s.zone === 'ALL' || r.zone === s.zone) && (s.ind === 'ALL' || r.indicator === s.ind));
  tb.replaceChildren(...rows.map(r => {
    const tr = document.createElement('tr'); tr.dataset.key = r.key;
    const add = (v, cls) => { const td = document.createElement('td'); td.textContent = v; if (cls) td.className = cls; tr.append(td); return td; };
    add(r.sensor_id); add(r.indicator === 'CO2' ? 'CO₂' : r.indicator);
    add(r.availability_pct.toFixed(1), 'n ' + PB.band(r.availability_pct, 95, 50));
    add(r.in_range_pct == null ? '—' : r.in_range_pct.toFixed(1), 'n ' + PB.band(r.in_range_pct, 95, 85));
    const st = document.createElement('td'); const pill = document.createElement('span');
    pill.className = 'pill ' + (r.status === 'Not reporting' ? 'is-bad' : r.status === 'Partial' ? 'is-warn' : 'is-good');
    pill.textContent = r.status; st.append(pill); tr.append(st);
    return tr;
  }));
});

// ================= indicator bars =================
dash.draw('indbar', el => {
  if (!PB.gate(el, ['ind_matrix'])) return;
  const s = PB.sel();
  const inds = ['Temperature', 'Airflow', 'Pressure', 'CO2'];
  const rows = inds.map(i => dash.data('ind_matrix').data.find(r => r.key === s.zone + '-' + i + '-' + s.win)).filter(r => r && r.in_range_pct != null);
  el.replaceChildren();
  const W = Math.max(220, el.clientWidth), bh = 24, gap = 10, H = rows.length * (bh + gap) + 20;
  const svg = d3.select(el).append('svg').attr('width', '100%').attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
    .attr('role', 'img').attr('aria-label', 'Bar chart of in-range percentage by indicator for the selected zone');
  const label = i => i === 'CO2' ? 'CO₂' : i;
  const ml = PB.measure(svg, rows.map(r => label(r.indicator))) + 10;
  const endW = PB.measure(svg, ['100.0%']) + 8;
  const lo = Math.min(70, Math.floor((d3.min(rows, r => r.in_range_pct) || 70) / 10) * 10);
  const x = d3.scaleLinear().domain([lo, 100]).range([ml, W - endW]);
  const col = v => v >= 95 ? 'var(--color-ok)' : v >= 85 ? 'var(--color-warn)' : 'var(--color-bad)';
  const tip = PB.tip(el);
  const g = svg.selectAll('g.row').data(rows).join('g').attr('transform', (r, i) => `translate(0,${i * (bh + gap)})`)
    .attr('opacity', r => s.ind === 'ALL' || r.indicator === s.ind ? 1 : 0.3).style('cursor', 'pointer');
  g.append('text').attr('x', ml - 8).attr('y', bh / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text(r => label(r.indicator));
  g.append('rect').attr('x', ml).attr('height', bh).attr('width', r => Math.max(0, x(r.in_range_pct) - ml)).style('fill', r => col(r.in_range_pct)).attr('opacity', 0.85);
  g.append('text').attr('x', r => x(r.in_range_pct) + 5).attr('y', bh / 2).attr('dy', '0.35em').text(r => r.in_range_pct.toFixed(1) + '%');
  g.append('rect').attr('x', 0).attr('y', -gap / 2).attr('width', W).attr('height', bh + gap).attr('fill', 'transparent')
    .on('click', (ev, r) => PB.toggleInd(r.indicator))
    .on('pointermove', (ev, r) => { const [cx, cy] = d3.pointer(ev, el); tip.show(cx, cy, label(r.indicator) + ' · ' + PB.zoneName(s.zone), [
      [col(r.in_range_pct), 'In range', r.in_range_pct.toFixed(1) + '%'], [null, 'Data availability', r.availability_pct.toFixed(1) + '%'], [null, 'Alarms', String(r.alarms)]]); })
    .on('pointerleave', () => tip.hide());
  const t95 = x(95);
  svg.append('line').attr('x1', t95).attr('x2', t95).attr('y1', -4).attr('y2', H - 18).style('stroke', 'var(--cds-chart-reference)').attr('stroke-dasharray', '3,3');
  svg.append('text').attr('x', t95).attr('y', H - 4).attr('text-anchor', 'middle').text('95% target');
});

// ================= donut =================
dash.draw('donut', el => {
  if (!PB.gate(el, ['alarm_sev'])) return;
  const s = PB.sel();
  const rows = dash.data('alarm_sev').data.filter(r => r.zone === s.zone && r.indicator === s.ind && String(r.window_days) === s.win);
  el.replaceChildren();
  el.append(PB.legend(rows.map(r => [PB.sev[r.severity], r.severity])));
  const W = Math.max(200, el.clientWidth), H = 190, R = Math.min(W, H) / 2 - 6;
  const svg = d3.select(el).append('svg').attr('width', '100%').attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
    .attr('role', 'img').attr('aria-label', 'Donut chart of alarms by severity');
  const g = svg.append('g').attr('transform', `translate(${W / 2},${H / 2})`);
  const total = d3.sum(rows, r => r.alarms);
  const tip = PB.tip(el);
  if (total > 0) {
    const arcs = d3.pie().sort(null).value(r => r.alarms)(rows);
    const arc = d3.arc().innerRadius(R * 0.62).outerRadius(R).padAngle(0.015);
    g.selectAll('path').data(arcs).join('path').attr('d', arc).style('fill', a => PB.sev[a.data.severity])
      .on('pointermove', (ev, a) => { const [cx, cy] = d3.pointer(ev, el); tip.show(cx, cy, a.data.severity, [[PB.sev[a.data.severity], 'Alarms', a.data.alarms + ' (' + Math.round(100 * a.data.alarms / total) + '%)']]); })
      .on('pointerleave', () => tip.hide());
    const lab = d3.arc().innerRadius(R * 0.81).outerRadius(R * 0.81);
    g.selectAll('text.v').data(arcs.filter(a => a.endAngle - a.startAngle > 0.35)).join('text').attr('class', 'v')
      .attr('transform', a => `translate(${lab.centroid(a)})`).attr('text-anchor', 'middle').attr('dy', '0.35em')
      .style('fill', '#fff').style('font-weight', 600).text(a => a.data.alarms);
  } else {
    g.append('circle').attr('r', R * 0.81).style('fill', 'none').style('stroke', 'var(--cds-chart-grid)').attr('stroke-width', R * 0.38);
  }
  g.append('text').attr('text-anchor', 'middle').attr('dy', '-0.1em').style('font-size', '24px').style('font-weight', 600).style('fill', 'var(--color-fg)').text(total);
  g.append('text').attr('text-anchor', 'middle').attr('dy', '1.5em').text('alarms');
});

// ================= weekly stacked columns =================
dash.draw('weekly', el => {
  if (!PB.gate(el, ['alarm_weekly'])) return;
  const s = PB.sel();
  const rows = dash.data('alarm_weekly').data.filter(r => r.zone === s.zone && r.indicator === s.ind);
  el.replaceChildren();
  const sevs = ['High', 'Medium', 'Low'];
  el.append(PB.legend(sevs.map(v => [PB.sev[v], v])));
  const W = Math.max(220, el.clientWidth), H = 190, mb = 24;
  const svg = d3.select(el).append('svg').attr('width', '100%').attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
    .attr('role', 'img').attr('aria-label', 'Stacked column chart of alarms per week by severity');
  const label = r => PB.fmtDay(PB.parseDay(r.week_start)) + '–' + d3.utcFormat(r.week_start.slice(5, 7) === r.week_end.slice(5, 7) ? '%-d' : '%b %-d')(PB.parseDay(r.week_end));
  const y = d3.scaleLinear().domain([0, (d3.max(rows, r => r.total) || 1) * 1.15]).nice().range([H - mb, 6]);
  const ml = PB.measure(svg, y.ticks(4).map(String)) + 10;
  const x = d3.scaleBand().domain(rows.map(r => r.week_start)).range([ml, W - 4]).padding(0.3);
  svg.append('g').attr('class', 'grid').attr('transform', `translate(${ml},0)`)
    .call(d3.axisLeft(y).ticks(4).tickSize(-(W - 4 - ml)).tickFormat(d3.format('d')))
    .call(g => g.select('.domain').remove()).call(g => g.selectAll('.tick line').style('stroke', 'var(--cds-chart-grid)'));
  const short = W < 330;
  svg.append('g').attr('transform', `translate(0,${H - mb})`)
    .call(d3.axisBottom(x).tickFormat(ws => short ? PB.fmtDay(PB.parseDay(ws)) : label(rows.find(r => r.week_start === ws))).tickSizeOuter(0));
  svg.append('g').selectAll('g').data(d3.stack().keys(sevs)(rows)).join('g').style('fill', k => PB.sev[k.key])
    .selectAll('rect').data(k => k).join('rect')
    .attr('x', d => x(d.data.week_start)).attr('width', x.bandwidth())
    .attr('y', d => y(d[1])).attr('height', d => Math.max(0, y(d[0]) - y(d[1])));
  svg.append('g').selectAll('text').data(rows).join('text')
    .attr('x', r => x(r.week_start) + x.bandwidth() / 2).attr('y', r => y(r.total) - 5).attr('text-anchor', 'middle').text(r => r.total);
  const tip = PB.tip(el);
  svg.append('g').selectAll('rect').data(rows).join('rect')
    .attr('x', r => x(r.week_start)).attr('width', x.bandwidth()).attr('y', 0).attr('height', H - mb).attr('fill', 'transparent')
    .on('pointermove', (ev, r) => { const [cx, cy] = d3.pointer(ev, el); tip.show(cx, cy, 'Week of ' + label(r), sevs.map(v => [PB.sev[v], v, String(r[v])])); })
    .on('pointerleave', () => tip.hide());
});

// ================= availability heatmap =================
dash.draw('heat', el => {
  if (!PB.gate(el, ['avail_daily', 'zones'])) return;
  const s = PB.sel(); const zones = dash.data('zones').data;
  const rows = dash.data('avail_daily').data.filter(r => r.indicator === s.ind);
  el.replaceChildren();
  const bin = v => v >= 95 ? 'var(--color-ok)' : v >= 50 ? 'var(--color-warn)' : 'var(--color-bad)';
  el.append(PB.legend([['var(--color-ok)', '95% or more'], ['var(--color-warn)', '50 to 95%'], ['var(--color-bad)', 'under 50%']]));
  const W = Math.max(260, el.clientWidth);
  const dates = [...new Set(rows.map(r => r.date))].sort();
  const shown = zones.filter(z => rows.some(r => r.zone === z.zone));
  const rh = 24, H = shown.length * rh + 22;
  const svg = d3.select(el).append('svg').attr('width', '100%').attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
    .attr('role', 'img').attr('aria-label', 'Heatmap of daily data availability by zone');
  const ml = PB.measure(svg, shown.map(z => z.zone_name)) + 10;
  const x = d3.scaleBand().domain(dates).range([ml, W - 4]).paddingInner(0.08);
  const y = d3.scaleBand().domain(shown.map(z => z.zone)).range([0, shown.length * rh]).paddingInner(0.12);
  const on = z => s.zone === 'ALL' || z === s.zone;
  svg.append('g').selectAll('text').data(shown).join('text').attr('x', ml - 8).attr('y', z => y(z.zone) + y.bandwidth() / 2)
    .attr('dy', '0.35em').attr('text-anchor', 'end').attr('opacity', z => on(z.zone) ? 1 : 0.4).text(z => z.zone_name);
  const tip = PB.tip(el);
  const name = Object.fromEntries(zones.map(z => [z.zone, z.zone_name]));
  svg.append('g').selectAll('rect').data(rows.filter(r => y(r.zone) != null)).join('rect')
    .attr('x', r => x(r.date)).attr('y', r => y(r.zone)).attr('width', x.bandwidth()).attr('height', y.bandwidth()).attr('rx', 2)
    .style('fill', r => bin(r.availability_pct)).attr('opacity', r => on(r.zone) ? 0.85 : 0.15)
    .on('pointermove', (ev, r) => { const [cx, cy] = d3.pointer(ev, el); tip.show(cx, cy, name[r.zone] + ' · ' + d3.utcFormat('%a %b %-d')(PB.parseDay(r.date)), [[bin(r.availability_pct), 'Readings received', r.availability_pct.toFixed(1) + '%']]); })
    .on('pointerleave', () => tip.hide());
  const step = Math.ceil(dates.length / Math.max(2, Math.floor((W - ml) / 60)));
  svg.append('g').selectAll('text').data(dates.filter((d, i) => i % step === 0)).join('text')
    .attr('x', d => x(d) + x.bandwidth() / 2).attr('y', shown.length * rh + 14).attr('text-anchor', 'middle').text(d => PB.fmtDay(PB.parseDay(d)));
});

// ================= energy =================
dash.draw('energy', el => {
  if (!PB.gate(el, ['zone_summary'])) return;
  const s = PB.sel();
  const rows = dash.data('zone_summary').data.filter(r => String(r.window_days) === s.win).sort((a, b) => b.kwh_per_day - a.kwh_per_day);
  el.replaceChildren();
  const cS = dash.colors[0], cA = dash.colors[1];
  el.append(PB.legend([[cS, 'Scheduled hours'], [cA, 'After hours']]));
  const W = Math.max(240, el.clientWidth), bh = 22, gap = 9, H = rows.length * (bh + gap);
  const svg = d3.select(el).append('svg').attr('width', '100%').attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
    .attr('role', 'img').attr('aria-label', 'Bar chart of average daily energy by zone, scheduled and after hours');
  const ml = PB.measure(svg, rows.map(r => r.zone_name)) + 10;
  const endW = PB.measure(svg, rows.map(r => r.kwh_per_day + ' kWh')) + 8;
  const x = d3.scaleLinear().domain([0, d3.max(rows, r => r.kwh_per_day)]).range([ml, W - endW]);
  const tip = PB.tip(el);
  const g = svg.selectAll('g.row').data(rows).join('g').attr('transform', (r, i) => `translate(0,${i * (bh + gap)})`)
    .attr('opacity', r => s.zone === 'ALL' || r.zone === s.zone ? 1 : 0.3).style('cursor', 'pointer');
  g.append('text').attr('x', ml - 8).attr('y', bh / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text(r => r.zone_name);
  g.append('rect').attr('x', ml).attr('height', bh).attr('width', r => Math.max(0, x(r.kwh_per_day - r.after_hours_kwh_per_day) - ml)).style('fill', cS);
  g.append('rect').attr('x', r => x(r.kwh_per_day - r.after_hours_kwh_per_day)).attr('height', bh)
    .attr('width', r => Math.max(0, x(r.kwh_per_day) - x(r.kwh_per_day - r.after_hours_kwh_per_day))).style('fill', cA);
  g.append('text').attr('x', r => x(r.kwh_per_day) + 5).attr('y', bh / 2).attr('dy', '0.35em').text(r => r.kwh_per_day + ' kWh');
  g.append('rect').attr('x', 0).attr('y', -gap / 2).attr('width', W).attr('height', bh + gap).attr('fill', 'transparent')
    .on('click', (ev, r) => PB.toggleZone(r.zone))
    .on('pointermove', (ev, r) => { const [cx, cy] = d3.pointer(ev, el); tip.show(cx, cy, r.zone_name + ' · kWh per day', [
      [cS, 'Scheduled', String(r.kwh_per_day - r.after_hours_kwh_per_day)],
      [cA, 'After hours', r.after_hours_kwh_per_day + ' (' + r.after_hours_pct.toFixed(1) + '%)'],
      [null, 'Per m²', r.kwh_per_m2_day.toFixed(3)]]); })
    .on('pointerleave', () => tip.hide());
});

dash.draw('etrend', el => {
  if (!PB.gate(el, ['energy', 'zones'])) return;
  const s = PB.sel(); const zones = dash.data('zones').data, en = dash.data('energy').data;
  el.replaceChildren();
  const area = Object.fromEntries(zones.map(z => [z.zone, +z.area_m2]));
  const color = z => dash.colors[zones.findIndex(r => r.zone === z) % dash.colors.length];
  el.append(PB.legend(zones.map(z => [color(z.zone), z.zone_name])));
  const W = Math.max(260, el.clientWidth), H = 210, mb = 24;
  const svg = d3.select(el).append('svg').attr('width', '100%').attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
    .attr('role', 'img').attr('aria-label', 'Line chart of daily kWh per square metre by zone, log scale');
  const val = r => +r.kwh / area[r.zone];
  const y = d3.scaleLog().domain([d3.min(en, val) * 0.8, d3.max(en, val) * 1.2]).range([H - mb, 6]);
  const yTicks = [0.05, 0.1, 0.2, 0.5, 1, 2, 5].filter(t => t >= y.domain()[0] && t <= y.domain()[1]);
  const ml = PB.measure(svg, yTicks.map(String)) + 10;
  const ds = [...new Set(en.map(r => r.date))].sort(); const dates = ds.map(PB.parseDay);
  const x = d3.scaleUtc().domain(d3.extent(dates)).range([ml, W - 8]);
  const winStart = PB.parseDay(ds[ds.length - +s.win]);
  svg.append('rect').attr('x', x(winStart) - 3).attr('y', 6).attr('width', W - 8 - x(winStart) + 3).attr('height', H - mb - 6).style('fill', 'var(--cds-chart-grid)').attr('opacity', 0.5);
  svg.append('g').attr('class', 'grid').attr('transform', `translate(${ml},0)`)
    .call(d3.axisLeft(y).tickValues(yTicks).tickSize(-(W - 8 - ml)).tickFormat(d => String(d)))
    .call(g => g.select('.domain').remove()).call(g => g.selectAll('.tick line').style('stroke', 'var(--cds-chart-grid)'));
  svg.append('g').attr('transform', `translate(0,${H - mb})`)
    .call(d3.axisBottom(x).ticks(Math.max(2, Math.floor((W - ml) / 80))).tickFormat(PB.fmtDay).tickSizeOuter(0));
  const line = d3.line().x(r => x(PB.parseDay(r.date))).y(r => y(val(r)));
  const by = d3.group(en, r => r.zone);
  svg.append('g').selectAll('path').data(zones).join('path').attr('fill', 'none').style('stroke', z => color(z.zone))
    .attr('stroke-width', z => z.zone === s.zone ? 3 : 2).attr('opacity', z => s.zone === 'ALL' || z.zone === s.zone ? 1 : 0.15)
    .attr('d', z => line((by.get(z.zone) || []).slice().sort((a, b) => a.date < b.date ? -1 : 1)));
  const rule = svg.append('line').attr('y1', 6).attr('y2', H - mb).style('stroke', 'var(--cds-chart-reference)').attr('opacity', 0);
  const tip = PB.tip(el);
  svg.append('rect').attr('x', ml).attr('y', 0).attr('width', W - 8 - ml).attr('height', H - mb).attr('fill', 'transparent')
    .on('pointermove', ev => {
      const [px] = d3.pointer(ev); const d0 = x.invert(px);
      const nearest = dates.reduce((a, b) => Math.abs(b - d0) < Math.abs(a - d0) ? b : a);
      const key = d3.utcFormat('%Y-%m-%d')(nearest);
      rule.attr('x1', x(nearest)).attr('x2', x(nearest)).attr('opacity', 1);
      const list = (s.zone === 'ALL' ? zones : zones.filter(z => z.zone === s.zone)).map(z => {
        const r = en.find(d => d.zone === z.zone && d.date === key); return [color(z.zone), z.zone_name, r ? val(r).toFixed(3) : '—']; });
      const [cx, cy] = d3.pointer(ev, el); tip.show(cx, cy, d3.utcFormat('%a %b %-d')(nearest) + ' · kWh/m²', list);
    })
    .on('pointerleave', () => { tip.hide(); rule.attr('opacity', 0); });
  svg.append('text').attr('x', ml).attr('y', 2).attr('dy', '0.7em').attr('dx', 4).text('log scale');
});
