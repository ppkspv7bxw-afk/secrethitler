// ====== SOCKET CONNECTION ======
const socket = io();

// ====== STATE ======
let currentState = null;
let myId = null;
let myRoomCode = null;
let logCollapsed = false;

// ====== DOM ELEMENTS ======
const screens = {
  lobby: document.getElementById('lobby-screen'),
  night: document.getElementById('night-screen'),
  game: document.getElementById('game-screen'),
  gameover: document.getElementById('gameover-screen'),
};

// ====== UTILITY ======
function showScreen(name) {
  Object.values(screens).forEach(s => s.classList.remove('active'));
  if (screens[name]) screens[name].classList.add('active');
}

function showError(msg) {
  alert(msg);
}

function getRoleArabic(role) {
  switch (role) {
    case 'liberal': return 'ليبرالي';
    case 'fascist': return 'فاشي';
    case 'hitler': return 'هتلر';
    default: return role;
  }
}

function getTeamArabic(team) {
  return team === 'liberal' ? 'ليبرالي' : 'فاشي';
}

function getPowerArabic(power) {
  switch (power) {
    case 'peek': return 'الاطلاع على السياسات';
    case 'investigate': return 'التحقيق في ولاء لاعب';
    case 'special_election': return 'انتخاب خاص';
    case 'execution': return 'إعدام لاعب';
    default: return '';
  }
}

// ====== LOBBY ======
document.getElementById('btn-create').addEventListener('click', () => {
  const name = document.getElementById('player-name').value.trim();
  if (!name) return showError('اكتب اسمك');

  socket.emit('createGame', name, (res) => {
    if (res.error) return showError(res.error);
    myRoomCode = res.roomCode;
    myId = socket.id;
    showWaitingRoom();
  });
});

document.getElementById('btn-join').addEventListener('click', () => {
  const name = document.getElementById('player-name').value.trim();
  const code = document.getElementById('room-code-input').value.trim().toUpperCase();
  if (!name) return showError('اكتب اسمك');
  if (!code) return showError('اكتب كود الغرفة');

  socket.emit('joinGame', code, name, (res) => {
    if (res.error) return showError(res.error);
    myRoomCode = res.roomCode;
    myId = socket.id;
    showWaitingRoom();
  });
});

// Allow enter key to join
document.getElementById('room-code-input').addEventListener('keyup', (e) => {
  if (e.key === 'Enter') document.getElementById('btn-join').click();
});
document.getElementById('player-name').addEventListener('keyup', (e) => {
  if (e.key === 'Enter') {
    const code = document.getElementById('room-code-input').value.trim();
    if (code) {
      document.getElementById('btn-join').click();
    }
  }
});

function showWaitingRoom() {
  document.getElementById('name-section').classList.add('hidden');
  document.getElementById('waiting-room').classList.remove('hidden');
  document.getElementById('display-room-code').textContent = myRoomCode;
}

document.getElementById('btn-copy-code').addEventListener('click', () => {
  navigator.clipboard.writeText(myRoomCode).then(() => {
    const btn = document.getElementById('btn-copy-code');
    btn.textContent = 'تم!';
    setTimeout(() => btn.textContent = 'نسخ', 1500);
  });
});

document.getElementById('btn-start').addEventListener('click', () => {
  socket.emit('startGame', (res) => {
    if (res.error) return showError(res.error);
  });
});

// ====== NIGHT PHASE ======
document.getElementById('btn-end-night').addEventListener('click', () => {
  socket.emit('endNight', (res) => {
    if (res.error) return showError(res.error);
  });
});

// ====== GAME STATE HANDLER ======
socket.on('gameState', (state) => {
  currentState = state;
  myId = socket.id;

  switch (state.phase) {
    case 'lobby':
      renderLobby(state);
      break;
    case 'night':
      renderNight(state);
      break;
    case 'game_over':
      renderGameOver(state);
      break;
    default:
      renderGame(state);
      break;
  }
});

// ====== RENDER LOBBY ======
function renderLobby(state) {
  showScreen('lobby');
  if (myRoomCode) {
    document.getElementById('name-section').classList.add('hidden');
    document.getElementById('waiting-room').classList.remove('hidden');
  }

  const list = document.getElementById('players-list');
  list.innerHTML = state.players.map(p =>
    `<div class="player-chip ${p.id === state.hostId ? 'host' : ''}">${p.name}</div>`
  ).join('');

  document.getElementById('player-count').textContent = state.players.length;

  const startBtn = document.getElementById('btn-start');
  const waitMsg = document.getElementById('waiting-msg');

  if (myId === state.hostId) {
    startBtn.classList.remove('hidden');
    waitMsg.classList.add('hidden');
    startBtn.disabled = state.players.length < 5;
  } else {
    startBtn.classList.add('hidden');
    waitMsg.classList.remove('hidden');
  }
}

// ====== RENDER NIGHT ======
function renderNight(state) {
  showScreen('night');

  const roleCard = document.getElementById('night-role-info');
  const teamInfo = document.getElementById('night-team-info');

  roleCard.className = `role-card ${state.myRole}`;

  let roleTitle = '';
  let roleDesc = '';

  switch (state.myRole) {
    case 'liberal':
      roleTitle = 'ليبرالي';
      roleDesc = 'هدفك: مرّر 5 سياسات ليبرالية أو اقتل هتلر.<br>ما تعرف مين الفاشيون!';
      break;
    case 'fascist':
      roleTitle = 'فاشي';
      roleDesc = 'هدفك: مرّر 6 سياسات فاشية أو انتخب هتلر مستشار بعد 3 سياسات فاشية.<br>تعرف مين هتلر والفاشيون!';
      break;
    case 'hitler':
      roleTitle = 'هتلر';
      roleDesc = 'هدفك: مرّر 6 سياسات فاشية أو انتخب نفسك مستشار بعد 3 سياسات فاشية.<br>تصرّف عادي وخلّ الناس يثقون فيك!';
      break;
  }

  roleCard.innerHTML = `
    <div class="role-title">${roleTitle}</div>
    <div class="role-desc">${roleDesc}</div>
  `;

  // Show fascist team info
  if (state.fascistTeam) {
    teamInfo.classList.remove('hidden');
    teamInfo.innerHTML = `
      <h3>فريقك الفاشي:</h3>
      ${state.fascistTeam.map(p => `
        <div class="team-member">
          ${p.name} ${p.role === 'hitler' ? '<span class="hitler-tag">(هتلر)</span>' : '(فاشي)'}
        </div>
      `).join('')}
    `;
  } else if (state.myRole === 'hitler') {
    teamInfo.classList.remove('hidden');
    teamInfo.innerHTML = `<h3>أنت هتلر ولا تعرف مين الفاشيون (7+ لاعبين)</h3>`;
  } else {
    teamInfo.classList.add('hidden');
  }

  // Only host/first player can advance
  const endNightBtn = document.getElementById('btn-end-night');
  endNightBtn.style.display = 'block';
}

// ====== RENDER GAME ======
function renderGame(state) {
  showScreen('game');

  // Role badge
  const badge = document.getElementById('my-role-badge');
  badge.className = `my-role-badge ${state.myRole}`;
  badge.textContent = getRoleArabic(state.myRole);

  // Info bar
  document.getElementById('deck-count').textContent = state.deckSize;
  document.getElementById('discard-count').textContent = state.discardSize;
  document.getElementById('election-tracker').textContent = state.electionTracker;

  // Policy boards
  renderPolicyBoard('liberal-slots', state.liberalPolicies, 5, 'liberal');
  renderPolicyBoard('fascist-slots', state.fascistPolicies, 6, 'fascist');

  // Players
  renderGamePlayers(state);

  // Action area
  renderActionArea(state);

  // Log
  renderLog(state.logs);
}

function renderPolicyBoard(containerId, count, total, type) {
  const container = document.getElementById(containerId);
  const slots = container.children;
  for (let i = 0; i < total; i++) {
    slots[i].className = `policy-slot ${i < count ? `filled-${type}` : ''}`;
  }
}

function renderGamePlayers(state) {
  const container = document.getElementById('game-players');
  container.innerHTML = state.players.map(p => {
    let classes = ['player-card'];
    let tags = [];

    if (!p.isAlive) classes.push('dead');
    if (!p.isConnected) classes.push('disconnected');
    if (state.president && p.id === state.president.id) {
      classes.push('president');
      tags.push('الرئيس');
    }
    if (state.chancellor && p.id === state.chancellor.id) {
      classes.push('chancellor');
      tags.push('المستشار');
    }
    if (state.nominatedChancellor && p.id === state.nominatedChancellor.id && state.phase === 'election') {
      classes.push('nominated');
      tags.push('مرشّح');
    }
    if (state.hasVoted && state.hasVoted[p.id]) {
      classes.push('voted');
    }
    if (p.id === myId) {
      tags.push('أنت');
    }

    // Game over role reveal
    let roleReveal = '';
    if (p.role) {
      roleReveal = `<div class="role-reveal ${p.role}">${getRoleArabic(p.role)}</div>`;
    }

    return `
      <div class="${classes.join(' ')}" data-player-id="${p.id}">
        <div class="player-name">${p.name}</div>
        <div class="player-tag">${tags.join(' | ')}</div>
        ${roleReveal}
      </div>
    `;
  }).join('');
}

function renderActionArea(state) {
  const area = document.getElementById('action-area');

  switch (state.phase) {
    case 'nomination':
      renderNomination(area, state);
      break;
    case 'election':
      renderElection(area, state);
      break;
    case 'legislative_president':
      renderLegislativePresident(area, state);
      break;
    case 'legislative_chancellor':
      renderLegislativeChancellor(area, state);
      break;
    case 'veto_request':
      renderVetoRequest(area, state);
      break;
    case 'peek':
      renderPeek(area, state);
      break;
    case 'investigate':
      renderInvestigate(area, state);
      break;
    case 'special_election':
      renderSpecialElection(area, state);
      break;
    case 'execution':
      renderExecution(area, state);
      break;
    default:
      area.innerHTML = '<p>بانتظار...</p>';
  }
}

// ====== ACTION RENDERERS ======

function renderNomination(area, state) {
  if (myId === state.president?.id) {
    area.innerHTML = `
      <h3>اختر المستشار</h3>
      <p>أنت الرئيس. اختر مرشحك للمستشار.</p>
      <div class="action-buttons">
        ${(state.eligibleChancellors || []).map(p =>
          `<button class="btn btn-secondary" onclick="nominateChancellor('${p.id}')">${p.name}</button>`
        ).join('')}
      </div>
    `;
  } else {
    area.innerHTML = `
      <h3>ترشيح المستشار</h3>
      <p>الرئيس ${state.president?.name} يختار المستشار...</p>
    `;
  }
}

function renderElection(area, state) {
  const hasVoted = state.myVote !== undefined;
  if (hasVoted) {
    area.innerHTML = `
      <h3>التصويت</h3>
      <p>صوّتت ${state.myVote ? 'نعم ✓' : 'لا ✗'}. بانتظار باقي اللاعبين... (${state.votesCount}/${state.aliveCount})</p>
    `;
  } else {
    const player = state.players.find(p => p.id === myId);
    if (!player || !player.isAlive) {
      area.innerHTML = `<h3>التصويت</h3><p>أنت ميت ما تقدر تصوّت</p>`;
      return;
    }
    area.innerHTML = `
      <h3>صوّت على الحكومة</h3>
      <p>الرئيس: <strong>${state.president?.name}</strong> | المستشار: <strong>${state.nominatedChancellor?.name}</strong></p>
      <div class="vote-buttons">
        <button class="btn vote-btn ja" onclick="castVote(true)">نعم (Ja)</button>
        <button class="btn vote-btn nein" onclick="castVote(false)">لا (Nein)</button>
      </div>
    `;
  }
}

function renderLegislativePresident(area, state) {
  if (myId === state.president?.id && state.hand) {
    area.innerHTML = `
      <h3>مرحلة التشريع - الرئيس</h3>
      <p>اختر سياسة واحدة <strong>ترميها</strong>، والباقي يروح للمستشار.</p>
      <div class="policy-hand">
        ${state.hand.map((p, i) =>
          `<div class="policy-card ${p}" onclick="presidentDiscard(${i})">${p === 'liberal' ? 'ليبرالي' : 'فاشي'}</div>`
        ).join('')}
      </div>
    `;
  } else {
    area.innerHTML = `
      <h3>مرحلة التشريع</h3>
      <p>الرئيس ${state.president?.name} يراجع السياسات...</p>
    `;
  }
}

function renderLegislativeChancellor(area, state) {
  if (myId === state.chancellor?.id && state.hand) {
    let vetoBtn = '';
    if (state.vetoUnlocked) {
      vetoBtn = `<button class="btn btn-danger" onclick="requestVeto()" style="margin-top:12px;">طلب فيتو</button>`;
    }
    area.innerHTML = `
      <h3>مرحلة التشريع - المستشار</h3>
      <p>اختر سياسة واحدة <strong>تمرّرها</strong>.</p>
      <div class="policy-hand">
        ${state.hand.map((p, i) =>
          `<div class="policy-card ${p}" onclick="chancellorEnact(${i})">${p === 'liberal' ? 'ليبرالي' : 'فاشي'}</div>`
        ).join('')}
      </div>
      ${vetoBtn}
    `;
  } else {
    area.innerHTML = `
      <h3>مرحلة التشريع</h3>
      <p>المستشار ${state.chancellor?.name} يختار السياسة...</p>
    `;
  }
}

function renderVetoRequest(area, state) {
  if (myId === state.president?.id) {
    area.innerHTML = `
      <h3>طلب فيتو!</h3>
      <p>المستشار ${state.chancellor?.name} طلب فيتو. توافق؟</p>
      <div class="action-buttons">
        <button class="btn btn-success" onclick="respondVeto(true)">موافق</button>
        <button class="btn btn-danger" onclick="respondVeto(false)">مرفوض</button>
      </div>
    `;
  } else {
    area.innerHTML = `
      <h3>طلب فيتو</h3>
      <p>المستشار طلب فيتو. الرئيس يقرر...</p>
    `;
  }
}

function renderPeek(area, state) {
  if (myId === state.president?.id) {
    area.innerHTML = `
      <h3>الاطلاع على السياسات</h3>
      <p>اضغط لتشوف أول 3 سياسات في الكومة.</p>
      <button class="btn btn-primary" onclick="peekPolicies()">اطّلع</button>
    `;
  } else {
    area.innerHTML = `
      <h3>صلاحية الرئيس</h3>
      <p>الرئيس ${state.president?.name} يطّلع على السياسات القادمة...</p>
    `;
  }
}

function renderInvestigate(area, state) {
  if (myId === state.president?.id) {
    area.innerHTML = `
      <h3>التحقيق في ولاء لاعب</h3>
      <p>اختر لاعب تحقق في ولائه.</p>
      <div class="action-buttons">
        ${(state.investigablePlayers || []).map(p =>
          `<button class="btn btn-secondary" onclick="investigatePlayer('${p.id}')">${p.name}</button>`
        ).join('')}
      </div>
    `;
  } else {
    area.innerHTML = `
      <h3>صلاحية الرئيس</h3>
      <p>الرئيس ${state.president?.name} يحقق في ولاء لاعب...</p>
    `;
  }
}

function renderSpecialElection(area, state) {
  if (myId === state.president?.id) {
    area.innerHTML = `
      <h3>انتخاب خاص</h3>
      <p>اختر الرئيس القادم.</p>
      <div class="action-buttons">
        ${(state.eligiblePresidents || []).map(p =>
          `<button class="btn btn-secondary" onclick="specialElection('${p.id}')">${p.name}</button>`
        ).join('')}
      </div>
    `;
  } else {
    area.innerHTML = `
      <h3>صلاحية الرئيس</h3>
      <p>الرئيس ${state.president?.name} يختار الرئيس القادم...</p>
    `;
  }
}

function renderExecution(area, state) {
  if (myId === state.president?.id) {
    area.innerHTML = `
      <h3>الإعدام</h3>
      <p>اختر لاعب تعدمه.</p>
      <div class="action-buttons">
        ${(state.executablePlayers || []).map(p =>
          `<button class="btn btn-danger" onclick="executePlayer('${p.id}')">${p.name}</button>`
        ).join('')}
      </div>
    `;
  } else {
    area.innerHTML = `
      <h3>صلاحية الرئيس</h3>
      <p>الرئيس ${state.president?.name} يختار لاعب يعدمه...</p>
    `;
  }
}

function renderLog(logs) {
  const container = document.getElementById('log-entries');
  container.innerHTML = (logs || []).map(l =>
    `<div class="log-entry">${l.message}</div>`
  ).join('');
  container.scrollTop = container.scrollHeight;
}

// ====== GAME OVER ======
function renderGameOver(state) {
  showScreen('gameover');

  const title = document.getElementById('gameover-title');
  if (state.winner === 'liberal') {
    title.textContent = 'الليبراليون فازوا!';
    title.className = 'liberal-win';
  } else {
    title.textContent = 'الفاشيون فازوا!';
    title.className = 'fascist-win';
  }

  const reason = document.getElementById('gameover-reason');
  switch (state.winReason) {
    case 'policies':
      reason.textContent = state.winner === 'liberal'
        ? 'تم تمرير 5 سياسات ليبرالية'
        : 'تم تمرير 6 سياسات فاشية';
      break;
    case 'hitler_killed':
      reason.textContent = 'تم إعدام هتلر!';
      break;
    case 'hitler_elected':
      reason.textContent = 'هتلر انتخب مستشار!';
      break;
  }

  const roles = document.getElementById('gameover-roles');
  roles.innerHTML = state.players.map(p => `
    <div class="gameover-player ${p.role}">
      <div class="gp-name">${p.name} ${!p.isAlive ? '☠️' : ''}</div>
      <div class="gp-role">${getRoleArabic(p.role)}</div>
    </div>
  `).join('');
}

document.getElementById('btn-new-game').addEventListener('click', () => {
  window.location.reload();
});

// ====== SOCKET EVENT HANDLERS ======

socket.on('voteResults', (data) => {
  const overlay = document.getElementById('vote-overlay');
  const title = document.getElementById('vote-result-title');
  const list = document.getElementById('vote-results-list');
  const chaosInfo = document.getElementById('chaos-info');

  title.textContent = data.passed ? 'التصويت نجح!' : 'التصويت فشل!';
  title.style.color = data.passed ? 'var(--success)' : 'var(--fascist-color)';

  if (currentState) {
    list.innerHTML = currentState.players.filter(p => p.isAlive).map(p => {
      const vote = data.results[p.id];
      return `
        <div class="vote-result-entry ${vote ? 'ja' : 'nein'}">
          <span>${p.name}</span>
          <span class="vote-label ${vote ? 'ja' : 'nein'}">${vote ? 'نعم' : 'لا'}</span>
        </div>
      `;
    }).join('');
  }

  if (data.chaos) {
    chaosInfo.classList.remove('hidden');
    chaosInfo.innerHTML = `<p style="color: var(--warning); margin-top: 12px; font-weight: bold;">
      فوضى! تم تمرير سياسة عشوائية: ${data.chaosPolicy === 'liberal' ? 'ليبرالية' : 'فاشية'}
    </p>`;
  } else {
    chaosInfo.classList.add('hidden');
  }

  overlay.classList.remove('hidden');
});

document.getElementById('btn-close-votes').addEventListener('click', () => {
  document.getElementById('vote-overlay').classList.add('hidden');
});

socket.on('policyEnacted', (data) => {
  const overlay = document.getElementById('policy-overlay');
  const card = document.getElementById('enacted-policy-card');
  const powerAnnounce = document.getElementById('power-announcement');

  card.className = `policy-card-large ${data.policy}`;
  card.textContent = data.policy === 'liberal' ? 'ليبرالي' : 'فاشي';

  if (data.power) {
    powerAnnounce.classList.remove('hidden');
    powerAnnounce.textContent = `صلاحية الرئيس: ${getPowerArabic(data.power)}`;
  } else {
    powerAnnounce.classList.add('hidden');
  }

  overlay.classList.remove('hidden');
});

document.getElementById('btn-close-policy').addEventListener('click', () => {
  document.getElementById('policy-overlay').classList.add('hidden');
});

document.getElementById('btn-close-investigate').addEventListener('click', () => {
  document.getElementById('investigate-overlay').classList.add('hidden');
});

document.getElementById('btn-close-peek').addEventListener('click', () => {
  document.getElementById('peek-overlay').classList.add('hidden');
  // Tell server we're done peeking
  socket.emit('endPeek', (res) => {
    if (res.error) showError(res.error);
  });
});

// ====== GAME ACTIONS ======

function nominateChancellor(playerId) {
  socket.emit('nominateChancellor', playerId, (res) => {
    if (res.error) showError(res.error);
  });
}

function castVote(vote) {
  socket.emit('vote', vote, (res) => {
    if (res.error) showError(res.error);
  });
}

function presidentDiscard(index) {
  socket.emit('presidentDiscard', index, (res) => {
    if (res.error) showError(res.error);
  });
}

function chancellorEnact(index) {
  socket.emit('chancellorEnact', index, (res) => {
    if (res.error) showError(res.error);
  });
}

function requestVeto() {
  socket.emit('requestVeto', (res) => {
    if (res.error) showError(res.error);
  });
}

function respondVeto(approve) {
  socket.emit('respondVeto', approve, (res) => {
    if (res.error) showError(res.error);
  });
}

function peekPolicies() {
  socket.emit('peekPolicies', (res) => {
    if (res.error) return showError(res.error);

    const overlay = document.getElementById('peek-overlay');
    const container = document.getElementById('peek-policies');
    container.innerHTML = res.policies.map(p =>
      `<div class="peek-card ${p}">${p === 'liberal' ? 'ليبرالي' : 'فاشي'}</div>`
    ).join('');
    overlay.classList.remove('hidden');
  });
}

function investigatePlayer(targetId) {
  socket.emit('investigatePlayer', targetId, (res) => {
    if (res.error) return showError(res.error);

    const overlay = document.getElementById('investigate-overlay');
    const result = document.getElementById('investigate-result');
    const color = res.party === 'liberal' ? 'var(--liberal-color)' : 'var(--fascist-color)';
    result.innerHTML = `
      <strong>${res.targetName}</strong> هو
      <span style="color: ${color}; font-weight: bold; font-size: 1.3em;">
        ${getTeamArabic(res.party)}
      </span>
    `;
    overlay.classList.remove('hidden');
  });
}

function specialElection(targetId) {
  socket.emit('specialElection', targetId, (res) => {
    if (res.error) showError(res.error);
  });
}

function executePlayer(targetId) {
  if (!confirm('متأكد تبي تعدم هذا اللاعب؟')) return;
  socket.emit('executePlayer', targetId, (res) => {
    if (res.error) showError(res.error);
  });
}

// ====== LOG TOGGLE ======
function toggleLog() {
  const entries = document.getElementById('log-entries');
  logCollapsed = !logCollapsed;
  entries.classList.toggle('collapsed', logCollapsed);
  const header = document.querySelector('.log-header');
  header.textContent = logCollapsed ? 'سجل الأحداث ▼' : 'سجل الأحداث ▲';
}

// ====== CONNECTION STATUS ======
socket.on('disconnect', () => {
  console.log('Disconnected from server');
});

socket.on('connect', () => {
  console.log('Connected to server');
});
