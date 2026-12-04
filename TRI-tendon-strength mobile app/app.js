(function () {
  'use strict';

  var STORAGE_KEY = 'triTendonStrength.progress.v1';
  var SESSIONS_KEY = 'triTendonStrength.sessionsCompleted.v1';
  var DEFAULT_SETS = 3;

  var VIDEO_URL = 'https://www.youtube.com/watch?v=KqpAYTFsAxs';

  var mainCircuit = [
    { id: 'e1', sets: 3, t: 200, name: 'Slow Single-Leg Heel Drop', dose: '3 sets of 15 each way', cue: 'Achilles. Stand on the edge of a step, both feet on, then shift onto one leg and lower your heel for 4 seconds — well below the step. Do a straight-knee set (top of the calf) and a bent-knee set (soleus, deeper down). Start 2-up / 2-down, progress to 2-up / 1-down, then add a loaded backpack. Don’t cut the bottom short — that’s where the tendon works hardest.' },
    { id: 'e2', sets: 5, t: 260, name: 'Wall Sit → Deep Split Squat Hold', dose: '5 max holds, 45s+', cue: 'Knees. Wall sit with thighs parallel and hold 45 seconds — by the end it should be a real fight; a high, easy sit does nothing. Then a split squat hold with the front knee well over the toe, adding load or taking 5 seconds to lower into the bottom. Holds build strength at that exact angle and can calm a sore knee instead of flaring it.' },
    { id: 'e3', sets: 3, t: 317, name: 'Nordic Negatives + Hamstring Bounce', dose: '3 sets of 5 negatives', cue: 'Hamstrings. Kneel with your ankles anchored, one straight line from knees to head. Lower forward as slowly as you can, fight every inch, catch yourself with your hands at the bottom, then push back up. Hips locked, glutes squeezed — the second your hips fold, the hamstring is out of it. Not there yet? Start with heels on a bench, a hip lift, slider curls, or a band-assisted Nordic. Finish with heel-up bounces on a bar: small rhythmic pulses, only where you can already sit still.' },
    { id: 'e4', sets: 3, t: 427, name: 'Chin-Up Negatives, Eccentric Curls & Rope Press-Downs', dose: '3 × 5 negatives; 3 × 10–15 curls/press-downs', cue: 'Elbows. Jump or step to the top of a chin-up, chin over the bar, then lower for 5–6 seconds fighting all the way to straight arms. On the cable: curl up with two hands, lower with one for 5 seconds (front of the elbow); rope press-downs push down fast and return slow (back of the elbow). If you can’t control the lowering, the weight is too heavy. Hang from a bar daily to feed the elbow long, constant load.' },
    { id: 'e5', sets: 3, t: 517, name: 'Wrist Conditioning', dose: '2–3 rounds, daily', cue: 'Wrists. On all fours, rock forward and back over flat palms with fingers pointing forward, then onto the backs of your hands, then fists. Keep your knees down and most of your weight in your legs at first, shifting more into the arms as they adapt. Progress to slow wrist push-ups, a plank on the backs of your hands, then a handstand. Train them every session as a warm-up and cool-down — they respond fast to volume.' }
  ];

  function videoLink(ex) {
    if (!ex.t) return '';
    var label = Math.floor(ex.t / 60) + ':' + ('0' + (ex.t % 60)).slice(-2);
    return '<a class="exercise-video" href="' + VIDEO_URL + '&t=' + ex.t + 's" target="_blank" rel="noopener" aria-label="Watch ' + ex.name + ' in the source video at ' + label + ' (opens YouTube)">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>' +
      'Watch · ' + label + '</a>';
  }

  function setsFor(ex) { return ex.sets || DEFAULT_SETS; }

  function totalItems() {
    return mainCircuit.reduce(function (sum, ex) { return sum + setsFor(ex); }, 0);
  }

  var rowsById = {};
  var sessionLogged = false;

  var state = loadState();

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function getSessionsCompleted() {
    var raw = localStorage.getItem(SESSIONS_KEY);
    var n = parseInt(raw, 10);
    return isNaN(n) ? 0 : n;
  }

  function setSessionsCompleted(n) {
    try {
      localStorage.setItem(SESSIONS_KEY, String(n));
    } catch (e) {}
  }

  function setRange(count) {
    var rs = [];
    for (var r = 1; r <= count; r++) { rs.push(r); }
    return rs;
  }

  function renderSetsPhase(listEl, exercises) {
    listEl.innerHTML = '';
    rowsById = {};
    exercises.forEach(function (ex, exIndex) {
      var row = document.createElement('div');
      row.className = 'exercise-row';
      row.dataset.id = ex.id;
      rowsById[ex.id] = row;

      var body = document.createElement('div');
      body.className = 'exercise-body';
      body.innerHTML =
        '<div class="exercise-top"><h3 class="exercise-name">' + ex.name + '</h3><span class="exercise-dose">' + ex.dose + '</span></div>' +
        '<p class="exercise-cue">' + ex.cue + '</p>' +
        videoLink(ex);

      var sets = document.createElement('div');
      sets.className = 'round-checks';

      var count = setsFor(ex);
      var setBtns = setRange(count).map(function (s) {
        var key = ex.id + '-s' + s;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'round-btn';
        btn.textContent = 'S' + s;
        btn.setAttribute('aria-pressed', 'false');
        btn.setAttribute('aria-label', ex.name + ' set ' + s);
        btn.addEventListener('click', function () {
          var justChecked = !state[key];
          state[key] = justChecked;
          saveState();
          btn.classList.toggle('checked', !!state[key]);
          btn.setAttribute('aria-pressed', state[key] ? 'true' : 'false');
          row.classList.toggle('checked', setRange(count).every(function (n) { return state[ex.id + '-s' + n]; }));
          refreshProgress();

          if (justChecked) {
            if (countDone(mainCircuit) === totalItems()) {
              handleAllComplete();
            } else {
              advanceToExercise(exIndex);
            }
          }
        });
        sets.appendChild(btn);
        return { btn: btn, key: key };
      });

      body.appendChild(sets);
      row.appendChild(body);
      listEl.appendChild(row);

      setBtns.forEach(function (sb) {
        var checked = !!state[sb.key];
        sb.btn.classList.toggle('checked', checked);
        sb.btn.setAttribute('aria-pressed', checked ? 'true' : 'false');
      });
      row.classList.toggle('checked', setRange(count).every(function (n) { return state[ex.id + '-s' + n]; }));
    });
  }

  function countDone(exercises) {
    var done = 0;
    exercises.forEach(function (ex) {
      setRange(setsFor(ex)).forEach(function (s) { if (state[ex.id + '-s' + s]) done++; });
    });
    return done;
  }

  function refreshProgress() {
    var done = countDone(mainCircuit);
    var total = totalItems();

    setPhaseProgress('phaseMainProgress', done, total);

    document.getElementById('progressDone').textContent = done;
    document.getElementById('progressTotal').textContent = total;
    var pct = total ? Math.round((done / total) * 100) : 0;
    document.getElementById('progressPct').textContent = pct + '%';
    document.getElementById('progressFill').style.width = pct + '%';

  }

  function setPhaseProgress(elId, done, total) {
    var el = document.getElementById(elId);
    el.textContent = done + '/' + total;
    el.classList.toggle('all-done', done === total);
  }

  function renderSessionsCompleted() {
    document.getElementById('sessionsCompleted').textContent = getSessionsCompleted();
  }

  function clearActiveRows() {
    Object.keys(rowsById).forEach(function (id) { rowsById[id].classList.remove('active'); });
  }

  function advanceToExercise(currentIndex) {
    var nextIndex = (currentIndex + 1) % mainCircuit.length;
    var nextRow = rowsById[mainCircuit[nextIndex].id];
    clearActiveRows();
    if (nextRow) {
      nextRow.classList.add('active');
      nextRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function handleAllComplete() {
    clearActiveRows();
    if (!sessionLogged) {
      sessionLogged = true;
      var next = getSessionsCompleted() + 1;
      setSessionsCompleted(next);
      renderSessionsCompleted();
      document.getElementById('completionCount').textContent = next;
    }
    document.getElementById('completionBanner').classList.remove('hidden');
    window.scrollTo(0, 0);
  }

  function resetChecklist() {
    state = {};
    sessionLogged = false;
    saveState();
    document.getElementById('completionBanner').classList.add('hidden');
    renderAll();
  }

  function renderAll() {
    renderSetsPhase(document.getElementById('phaseMainList'), mainCircuit);
    refreshProgress();
    renderSessionsCompleted();
  }

  document.getElementById('resetButton').addEventListener('click', function () {
    if (confirm('Reset all checkmarks for this session?')) {
      resetChecklist();
    }
  });

  document.getElementById('completionResetButton').addEventListener('click', function () {
    resetChecklist();
  });

  renderAll();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
})();
