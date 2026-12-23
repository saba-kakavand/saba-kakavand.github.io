// A small stand-in for the dashboard runtime, so the report runs as a plain web page.
// calcs.js and views.js call these functions: dash.calc, dash.draw, dash.data, dash.params ...
(function () {
  const files = ['zones', 'sensors', 'sensor_daily', 'alarms', 'energy'];
  const data = {};      // dataset or calculation id -> rows
  const calcs = {};     // calculation id -> {inputs, fn}
  const draws = [];     // [name, function(element)]
  const listeners = [];
  let params = {};
  let ready = false;

  // Turn "12.5" into 12.5 and "" into null; leave dates and names as text.
  const clean = row => {
    for (const k in row) {
      const v = row[k];
      if (v === '') row[k] = null;
      else if (/^-?\d+(\.\d+)?$/.test(v)) row[k] = +v;
    }
    return row;
  };

  function render() {
    if (!ready) return;
    for (const [name, fn] of draws) {
      document.querySelectorAll('[data-draw="' + name + '"]').forEach(el => fn(el));
    }
    listeners.forEach(fn => fn());
  }

  window.dash = {
    colors: ['#1d2b4a', '#c8553d', '#e9a23b', '#6a9fb5', '#8aa17a', '#8c6d9e'],
    calc(id, def) { calcs[id] = def; },
    draw(name, fn) { draws.push([name, fn]); },
    onData(fn) { listeners.push(fn); },
    data(id) { return id in data ? {status: 'ok', data: data[id]} : {status: 'loading', data: []}; },
    params() { return {...params}; },
    setParams(p) { params = {...params, ...p}; render(); },
    resetParams() { params = {}; render(); },
    setLink(tab) { history.replaceState(null, '', '#' + tab); }
  };

  // Load the CSV files, run every calculation once, then draw.
  Promise.all(files.map(f => d3.csv('data/' + f + '.csv', clean))).then(tables => {
    files.forEach((f, i) => { data[f] = tables[i]; });
    for (const [id, def] of Object.entries(calcs)) {
      data[id] = def.fn(...def.inputs.map(i => data[i]));
    }
    ready = true;
    render();
  });

  let timer;
  window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(render, 150); });
})();
