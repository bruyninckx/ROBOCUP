(function(){
  var load = document.getElementById('load');
  var L = window.DamageLab, LU = window.Lineup, VW = window.RobocusView;
  if (!window.planck || !L || !LU || !VW) { load.className = 'lede err'; load.textContent = 'The fight engine could not load (it needs the internet for one file). Reload the page; if it stays like this, tell Claude.'; return; }
  try { LU.usePK(); } catch (e) {}
  VW.V.ng = true;
  VW.mount(document.getElementById('fightView'));
  var DATA = JSON.parse(document.getElementById('data').textContent);
  var esc = function(s){ return String(s).replace(/&/g,'&amp;').replace(/\u003c/g,'&lt;').replace(/"/g,'&quot;'); };
  var mmss = function(t){ t = Math.max(0, Math.round(t)); return Math.floor(t/60) + ':' + (t%60 < 10 ? '0' : '') + (t%60); };
  function start(a, b, seed, arena, on, from){
    var S = L.create({ a: LU.build(a), b: LU.build(b), seed: seed, arena: arena || 'open', flyoff: on, countdown: from > 0 ? 0 : 2.99 });
    if (from > 0) { var guard = 0; while (S.t < from && !S.over && guard++ < 40000) { L.step(S); S.fx.length = 0; } }
    VW.play(S, { title: a + ' vs ' + b + ' \u00b7 fight ' + seed + (on ? ' \u00b7 next gen' : ' \u00b7 as today') });
  }
  var hl = document.getElementById('hl'), h = '';
  DATA.forEach(function(d, i){
    var tags = '';
    if (d.sa) tags += '<span class="tag">' + esc(d.a) + ': ' + d.sa + '</span>';
    if (d.sb) tags += '<span class="tag">' + esc(d.b) + ': ' + d.sb + '</span>';
    tags += '<span class="tag len">' + d.len + ' s</span>';
    h += '<section class="card"><div class="vs"><canvas width="168" height="168" data-p="' + esc(d.a) + '" role="img" aria-label="' + esc(d.a) + '"></canvas><div class="mid"><div class="names">' + esc(d.a) + ' <span>vs</span> ' + esc(d.b) + '</div><div class="tags">' + tags + '</div></div><canvas width="168" height="168" data-p="' + esc(d.b) + '" role="img" aria-label="' + esc(d.b) + '"></canvas></div>'
      + '<h3>' + esc(d.title) + '</h3><p>' + esc(d.text) + '</p><div class="moments"><button type="button" class="go" data-i="' + i + '" data-t="0">Watch from the start</button>';
    d.ev.forEach(function(e){ if (/dented/.test(e.txt)) return; h += '<button type="button" data-i="' + i + '" data-t="' + e.t + '"><span class="t">' + mmss(e.t) + '</span>' + esc(e.txt) + '</button>'; });
    h += '</div></section>';
  });
  hl.innerHTML = h;
  Array.prototype.forEach.call(hl.querySelectorAll('canvas[data-p]'), function(c){
    try { var p = VW.portrait(LU.build(c.getAttribute('data-p')), 168); c.getContext('2d').drawImage(p, 0, 0); } catch (e) {}
  });
  hl.addEventListener('click', function(e){
    var b = e.target.closest ? e.target.closest('button[data-i]') : null; if (!b) return;
    var d = DATA[+b.getAttribute('data-i')], t = +b.getAttribute('data-t');
    b.disabled = true; setTimeout(function(){ try { start(d.a, d.b, d.seed, 'open', true, t > 0 ? Math.max(0, t - 4) : 0); } finally { b.disabled = false; } }, 30);
  });
  var names = Object.keys(LU.ROBOTS).concat(Object.keys(LU.ROBOTS4 || {})).filter(function(n){ return L.PRESETS[n]; }).sort();
  var oa = document.getElementById('oa'), ob = document.getElementById('ob'), oar = document.getElementById('oar'), os = document.getElementById('os');
  names.forEach(function(n){ oa.add(new Option(n, n)); ob.add(new Option(n, n)); });
  oa.value = 'Snapjaw'; ob.value = 'Buzzkill';
  Object.keys(L.ARENAS).forEach(function(a){ oar.add(new Option(L.ARENAS[a].label || a, a)); }); oar.value = 'open';
  function own(){ if (oa.value === ob.value) { ob.selectedIndex = (ob.selectedIndex + 1) % ob.options.length; } start(oa.value, ob.value, Math.max(1, +os.value || 1), oar.value, document.getElementById('oon').checked, 0); }
  document.getElementById('ogo').addEventListener('click', own);
  document.getElementById('onext').addEventListener('click', function(){ os.value = Math.max(1, +os.value || 1) + 1; own(); });
  load.textContent = 'Ready. Files ' + ((window.ROBOCUS_VERSION && window.ROBOCUS_VERSION.files) || '9c7c8261') + ' (next gen).';
})();
