const {
  ROLE_DISTRIBUTION,
  PRESIDENTIAL_POWERS,
  PHASES,
  ROLES,
  POLICY_DECK_COMPOSITION,
  LIBERAL_POLICIES_TO_WIN,
  FASCIST_POLICIES_TO_WIN,
  ELECTION_TRACKER_MAX,
  FASCIST_POLICIES_FOR_HITLER_WIN,
} = require('./constants');

class Game {
  constructor(roomCode, hostId) {
    this.roomCode = roomCode;
    this.hostId = hostId;
    this.players = [];
    this.phase = PHASES.LOBBY;

    // Game state
    this.liberalPolicies = 0;
    this.fascistPolicies = 0;
    this.electionTracker = 0;
    this.policyDeck = [];
    this.discardPile = [];
    this.vetoUnlocked = false;

    // Election state
    this.presidentIndex = -1;
    this.president = null;
    this.chancellor = null;
    this.nominatedChancellor = null;
    this.votes = {};
    this.lastPresident = null;
    this.lastChancellor = null;
    this.specialElectionPresident = null;
    this.specialElectionReturnIndex = null;

    // Legislative state
    this.presidentHand = [];
    this.chancellorHand = [];

    // Executive action state
    this.investigatedPlayers = [];

    // Game result
    this.winner = null;
    this.winReason = null;

    // Logs
    this.logs = [];
  }

  addPlayer(id, name) {
    if (this.phase !== PHASES.LOBBY) return { error: 'اللعبة بدأت بالفعل' };
    if (this.players.length >= 10) return { error: 'الغرفة ممتلئة (10 لاعبين كحد أقصى)' };
    if (this.players.find(p => p.id === id)) return { error: 'أنت موجود بالفعل' };
    if (this.players.find(p => p.name === name)) return { error: 'الاسم مستخدم، اختر اسم ثاني' };

    this.players.push({
      id,
      name,
      role: null,
      team: null,
      isAlive: true,
      isConnected: true,
    });
    return { success: true };
  }

  removePlayer(id) {
    if (this.phase !== PHASES.LOBBY) {
      const player = this.players.find(p => p.id === id);
      if (player) player.isConnected = false;
      return;
    }
    this.players = this.players.filter(p => p.id !== id);
    if (this.players.length > 0 && this.hostId === id) {
      this.hostId = this.players[0].id;
    }
  }

  startGame() {
    if (this.players.length < 5) return { error: 'تحتاج 5 لاعبين على الأقل' };
    if (this.players.length > 10) return { error: 'الحد الأقصى 10 لاعبين' };

    this.assignRoles();
    this.createPolicyDeck();
    this.phase = PHASES.NIGHT;
    this.addLog('بدأت اللعبة! الفاشيون يتعرفون على بعض...');
    return { success: true };
  }

  assignRoles() {
    const count = this.players.length;
    const dist = ROLE_DISTRIBUTION[count];
    const roles = [];

    for (let i = 0; i < dist.liberals; i++) roles.push(ROLES.LIBERAL);
    for (let i = 0; i < dist.fascists; i++) roles.push(ROLES.FASCIST);
    roles.push(ROLES.HITLER);

    // Shuffle roles
    for (let i = roles.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [roles[i], roles[j]] = [roles[j], roles[i]];
    }

    this.players.forEach((player, index) => {
      player.role = roles[index];
      player.team = roles[index] === ROLES.LIBERAL ? 'liberal' : 'fascist';
    });
  }

  createPolicyDeck() {
    this.policyDeck = [];
    for (let i = 0; i < POLICY_DECK_COMPOSITION.liberal; i++) {
      this.policyDeck.push('liberal');
    }
    for (let i = 0; i < POLICY_DECK_COMPOSITION.fascist; i++) {
      this.policyDeck.push('fascist');
    }
    this.shuffleDeck();
  }

  shuffleDeck() {
    for (let i = this.policyDeck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.policyDeck[i], this.policyDeck[j]] = [this.policyDeck[j], this.policyDeck[i]];
    }
  }

  ensureDeckHasCards(count) {
    if (this.policyDeck.length < count) {
      this.policyDeck = this.policyDeck.concat(this.discardPile);
      this.discardPile = [];
      this.shuffleDeck();
    }
  }

  // Move from night phase to first nomination
  endNightPhase() {
    this.presidentIndex = Math.floor(Math.random() * this.players.length);
    this.president = this.players[this.presidentIndex];
    this.phase = PHASES.NOMINATION;
    this.addLog(`${this.president.name} هو الرئيس. يختار المستشار...`);
  }

  // Advance to next president
  advancePresident() {
    if (this.specialElectionReturnIndex !== null) {
      this.presidentIndex = this.specialElectionReturnIndex;
      this.specialElectionReturnIndex = null;
    }

    let nextIndex = (this.presidentIndex + 1) % this.players.length;
    while (!this.players[nextIndex].isAlive) {
      nextIndex = (nextIndex + 1) % this.players.length;
    }

    this.presidentIndex = nextIndex;
    this.president = this.players[this.presidentIndex];
    this.nominatedChancellor = null;
    this.votes = {};
    this.phase = PHASES.NOMINATION;
    this.addLog(`${this.president.name} هو الرئيس الجديد. يختار المستشار...`);
  }

  getEligibleChancellors() {
    const alivePlayers = this.players.filter(p => p.isAlive);
    return alivePlayers.filter(p => {
      if (p.id === this.president.id) return false;
      // Term limits
      if (this.lastChancellor && p.id === this.lastChancellor.id) return false;
      // Only apply president term limit if more than 5 alive players
      if (alivePlayers.length > 5 && this.lastPresident && p.id === this.lastPresident.id) return false;
      return true;
    });
  }

  nominateChancellor(playerId, chancellorId) {
    if (this.phase !== PHASES.NOMINATION) return { error: 'مو وقت الترشيح' };
    if (playerId !== this.president.id) return { error: 'أنت مو الرئيس' };

    const eligible = this.getEligibleChancellors();
    const nominee = eligible.find(p => p.id === chancellorId);
    if (!nominee) return { error: 'هذا اللاعب مو مؤهل' };

    this.nominatedChancellor = nominee;
    this.votes = {};
    this.phase = PHASES.ELECTION;
    this.addLog(`${this.president.name} رشّح ${nominee.name} كمستشار. صوّتوا!`);
    return { success: true };
  }

  castVote(playerId, vote) {
    if (this.phase !== PHASES.ELECTION) return { error: 'مو وقت التصويت' };
    const player = this.players.find(p => p.id === playerId);
    if (!player || !player.isAlive) return { error: 'ما تقدر تصوّت' };

    this.votes[playerId] = vote; // true = ja (نعم), false = nein (لا)

    // Check if all alive players voted
    const alivePlayers = this.players.filter(p => p.isAlive);
    const allVoted = alivePlayers.every(p => this.votes[p.id] !== undefined);

    if (allVoted) {
      return this.resolveElection();
    }
    return { success: true, waiting: true };
  }

  resolveElection() {
    const alivePlayers = this.players.filter(p => p.isAlive);
    const jaVotes = alivePlayers.filter(p => this.votes[p.id] === true).length;
    const neinVotes = alivePlayers.length - jaVotes;
    const passed = jaVotes > neinVotes;

    const voteResults = {};
    alivePlayers.forEach(p => {
      voteResults[p.id] = this.votes[p.id];
    });

    if (passed) {
      this.chancellor = this.nominatedChancellor;
      this.addLog(`التصويت نجح (${jaVotes} نعم - ${neinVotes} لا). ${this.chancellor.name} هو المستشار!`);

      // Check Hitler chancellor win
      if (this.fascistPolicies >= FASCIST_POLICIES_FOR_HITLER_WIN && this.chancellor.role === ROLES.HITLER) {
        this.phase = PHASES.GAME_OVER;
        this.winner = 'fascist';
        this.winReason = 'hitler_elected';
        this.addLog('هتلر انتخب مستشار! الفاشيون فازوا!');
        return { success: true, electionResult: 'passed', voteResults, gameOver: true };
      }

      this.electionTracker = 0;
      this.startLegislativeSession();
      return { success: true, electionResult: 'passed', voteResults };
    } else {
      this.addLog(`التصويت فشل (${jaVotes} نعم - ${neinVotes} لا).`);
      this.electionTracker++;

      if (this.electionTracker >= ELECTION_TRACKER_MAX) {
        return this.enactChaosPolicy(voteResults);
      }

      this.advancePresident();
      return { success: true, electionResult: 'failed', voteResults };
    }
  }

  enactChaosPolicy(voteResults) {
    this.ensureDeckHasCards(1);
    const policy = this.policyDeck.pop();
    this.addLog(`فشل التصويت 3 مرات! تم تمرير سياسة عشوائية: ${policy === 'liberal' ? 'ليبرالية' : 'فاشية'}`);

    this.electionTracker = 0;
    this.lastPresident = null;
    this.lastChancellor = null;

    const result = this.enactPolicy(policy);
    if (result.gameOver) {
      return { success: true, electionResult: 'failed', voteResults, chaos: true, chaosPolicy: policy, gameOver: true };
    }

    this.advancePresident();
    return { success: true, electionResult: 'failed', voteResults, chaos: true, chaosPolicy: policy };
  }

  startLegislativeSession() {
    this.ensureDeckHasCards(3);
    this.presidentHand = [this.policyDeck.pop(), this.policyDeck.pop(), this.policyDeck.pop()];
    this.phase = PHASES.LEGISLATIVE_PRESIDENT;
    this.addLog(`${this.president.name} يراجع 3 سياسات...`);
  }

  presidentDiscardPolicy(playerId, policyIndex) {
    if (this.phase !== PHASES.LEGISLATIVE_PRESIDENT) return { error: 'مو دورك' };
    if (playerId !== this.president.id) return { error: 'أنت مو الرئيس' };
    if (policyIndex < 0 || policyIndex >= this.presidentHand.length) return { error: 'اختيار غير صحيح' };

    const discarded = this.presidentHand.splice(policyIndex, 1)[0];
    this.discardPile.push(discarded);
    this.chancellorHand = [...this.presidentHand];
    this.presidentHand = [];
    this.phase = PHASES.LEGISLATIVE_CHANCELLOR;
    this.addLog(`${this.president.name} مرّر سياستين للمستشار ${this.chancellor.name}...`);
    return { success: true };
  }

  chancellorEnactPolicy(playerId, policyIndex) {
    if (this.phase !== PHASES.LEGISLATIVE_CHANCELLOR) return { error: 'مو دورك' };
    if (playerId !== this.chancellor.id) return { error: 'أنت مو المستشار' };
    if (policyIndex < 0 || policyIndex >= this.chancellorHand.length) return { error: 'اختيار غير صحيح' };

    const enacted = this.chancellorHand.splice(policyIndex, 1)[0];
    const discarded = this.chancellorHand[0];
    this.discardPile.push(discarded);
    this.chancellorHand = [];

    this.addLog(`المستشار ${this.chancellor.name} مرّر سياسة ${enacted === 'liberal' ? 'ليبرالية' : 'فاشية'}!`);

    this.lastPresident = this.president;
    this.lastChancellor = this.chancellor;

    const result = this.enactPolicy(enacted);
    if (result.gameOver) {
      return { success: true, policy: enacted, gameOver: true };
    }

    // Check for executive action (only on fascist policies)
    if (enacted === 'fascist') {
      const power = this.getPresidentialPower();
      if (power) {
        return this.startExecutiveAction(power, enacted);
      }
    }

    this.advancePresident();
    return { success: true, policy: enacted };
  }

  chancellorRequestVeto(playerId) {
    if (this.phase !== PHASES.LEGISLATIVE_CHANCELLOR) return { error: 'مو دورك' };
    if (playerId !== this.chancellor.id) return { error: 'أنت مو المستشار' };
    if (!this.vetoUnlocked) return { error: 'الفيتو مو متاح بعد' };

    this.phase = PHASES.VETO_REQUEST;
    this.addLog(`المستشار ${this.chancellor.name} طلب فيتو!`);
    return { success: true };
  }

  presidentRespondVeto(playerId, approve) {
    if (this.phase !== PHASES.VETO_REQUEST) return { error: 'مو وقت الفيتو' };
    if (playerId !== this.president.id) return { error: 'أنت مو الرئيس' };

    if (approve) {
      // Discard both policies
      this.discardPile.push(...this.chancellorHand);
      this.chancellorHand = [];
      this.electionTracker++;
      this.addLog(`الرئيس وافق على الفيتو!`);

      this.lastPresident = this.president;
      this.lastChancellor = this.chancellor;

      if (this.electionTracker >= ELECTION_TRACKER_MAX) {
        return this.enactChaosPolicy({});
      }

      this.advancePresident();
      return { success: true, vetoed: true };
    } else {
      this.phase = PHASES.LEGISLATIVE_CHANCELLOR;
      this.addLog(`الرئيس رفض الفيتو! المستشار لازم يختار سياسة.`);
      return { success: true, vetoed: false };
    }
  }

  enactPolicy(policy) {
    if (policy === 'liberal') {
      this.liberalPolicies++;
      if (this.liberalPolicies >= LIBERAL_POLICIES_TO_WIN) {
        this.phase = PHASES.GAME_OVER;
        this.winner = 'liberal';
        this.winReason = 'policies';
        this.addLog('تم تمرير 5 سياسات ليبرالية! الليبراليون فازوا!');
        return { gameOver: true };
      }
    } else {
      this.fascistPolicies++;
      if (this.fascistPolicies >= FASCIST_POLICIES_TO_WIN) {
        this.phase = PHASES.GAME_OVER;
        this.winner = 'fascist';
        this.winReason = 'policies';
        this.addLog('تم تمرير 6 سياسات فاشية! الفاشيون فازوا!');
        return { gameOver: true };
      }
      // Unlock veto after 5th fascist policy
      if (this.fascistPolicies >= 5) {
        this.vetoUnlocked = true;
      }
    }
    return { gameOver: false };
  }

  getPresidentialPower() {
    const count = this.players.length;
    let bracket;
    if (count <= 6) bracket = 'small';
    else if (count <= 8) bracket = 'medium';
    else bracket = 'large';

    const powerIndex = this.fascistPolicies - 1;
    if (powerIndex < 0 || powerIndex >= PRESIDENTIAL_POWERS[bracket].length) return null;
    return PRESIDENTIAL_POWERS[bracket][powerIndex];
  }

  startExecutiveAction(power, enactedPolicy) {
    switch (power) {
      case 'peek':
        this.phase = PHASES.PEEK;
        this.addLog(`الرئيس ${this.president.name} يطّلع على أول 3 سياسات في الكومة...`);
        return { success: true, policy: enactedPolicy, power: 'peek' };

      case 'investigate':
        this.phase = PHASES.INVESTIGATE;
        this.addLog(`الرئيس ${this.president.name} يحقق في ولاء لاعب...`);
        return { success: true, policy: enactedPolicy, power: 'investigate' };

      case 'special_election':
        this.phase = PHASES.SPECIAL_ELECTION;
        this.addLog(`الرئيس ${this.president.name} يختار الرئيس القادم...`);
        return { success: true, policy: enactedPolicy, power: 'special_election' };

      case 'execution':
        this.phase = PHASES.EXECUTION;
        this.addLog(`الرئيس ${this.president.name} لازم يعدم لاعب...`);
        return { success: true, policy: enactedPolicy, power: 'execution' };

      default:
        this.advancePresident();
        return { success: true, policy: enactedPolicy };
    }
  }

  // Executive actions
  peekPolicies(playerId) {
    if (this.phase !== PHASES.PEEK) return { error: 'مو وقت الاطلاع' };
    if (playerId !== this.president.id) return { error: 'أنت مو الرئيس' };

    this.ensureDeckHasCards(3);
    const topThree = this.policyDeck.slice(-3).reverse();
    return { success: true, policies: topThree };
  }

  endPeek(playerId) {
    if (this.phase !== PHASES.PEEK) return { error: 'مو وقت الاطلاع' };
    if (playerId !== this.president.id) return { error: 'أنت مو الرئيس' };

    this.addLog(`الرئيس ${this.president.name} اطّلع على السياسات القادمة.`);
    this.advancePresident();
    return { success: true };
  }

  investigatePlayer(playerId, targetId) {
    if (this.phase !== PHASES.INVESTIGATE) return { error: 'مو وقت التحقيق' };
    if (playerId !== this.president.id) return { error: 'أنت مو الرئيس' };

    const target = this.players.find(p => p.id === targetId);
    if (!target || !target.isAlive) return { error: 'لاعب غير صحيح' };
    if (target.id === this.president.id) return { error: 'ما تقدر تحقق مع نفسك' };
    if (this.investigatedPlayers.includes(targetId)) return { error: 'هذا اللاعب انحقق معه قبل' };

    this.investigatedPlayers.push(targetId);
    // Show party membership (not role) - Hitler shows as fascist
    const party = target.team;
    this.addLog(`الرئيس ${this.president.name} حقق مع ${target.name}.`);
    this.advancePresident();
    return { success: true, targetName: target.name, party };
  }

  callSpecialElection(playerId, targetId) {
    if (this.phase !== PHASES.SPECIAL_ELECTION) return { error: 'مو وقت الانتخاب الخاص' };
    if (playerId !== this.president.id) return { error: 'أنت مو الرئيس' };

    const target = this.players.find(p => p.id === targetId);
    if (!target || !target.isAlive) return { error: 'لاعب غير صحيح' };
    if (target.id === this.president.id) return { error: 'ما تقدر تختار نفسك' };

    this.specialElectionReturnIndex = this.presidentIndex;
    this.presidentIndex = this.players.indexOf(target);
    this.president = target;
    this.nominatedChancellor = null;
    this.votes = {};
    this.phase = PHASES.NOMINATION;
    this.addLog(`${target.name} تم اختياره كرئيس في انتخاب خاص!`);
    return { success: true };
  }

  executePlayer(playerId, targetId) {
    if (this.phase !== PHASES.EXECUTION) return { error: 'مو وقت الإعدام' };
    if (playerId !== this.president.id) return { error: 'أنت مو الرئيس' };

    const target = this.players.find(p => p.id === targetId);
    if (!target || !target.isAlive) return { error: 'لاعب غير صحيح' };
    if (target.id === this.president.id) return { error: 'ما تقدر تعدم نفسك' };

    target.isAlive = false;
    this.addLog(`الرئيس ${this.president.name} أعدم ${target.name}!`);

    // Check if Hitler was killed
    if (target.role === ROLES.HITLER) {
      this.phase = PHASES.GAME_OVER;
      this.winner = 'liberal';
      this.winReason = 'hitler_killed';
      this.addLog('هتلر انقتل! الليبراليون فازوا!');
      return { success: true, gameOver: true, killedHitler: true };
    }

    this.advancePresident();
    return { success: true, gameOver: false };
  }

  addLog(message) {
    this.logs.push({
      message,
      timestamp: Date.now(),
    });
  }

  // Get game state for a specific player (hides secret info)
  getStateForPlayer(playerId) {
    const player = this.players.find(p => p.id === playerId);
    const isAlive = player ? player.isAlive : false;

    const state = {
      roomCode: this.roomCode,
      phase: this.phase,
      players: this.players.map(p => ({
        id: p.id,
        name: p.name,
        isAlive: p.isAlive,
        isConnected: p.isConnected,
      })),
      liberalPolicies: this.liberalPolicies,
      fascistPolicies: this.fascistPolicies,
      electionTracker: this.electionTracker,
      president: this.president ? { id: this.president.id, name: this.president.name } : null,
      chancellor: this.chancellor ? { id: this.chancellor.id, name: this.chancellor.name } : null,
      nominatedChancellor: this.nominatedChancellor ? { id: this.nominatedChancellor.id, name: this.nominatedChancellor.name } : null,
      lastPresident: this.lastPresident ? { id: this.lastPresident.id, name: this.lastPresident.name } : null,
      lastChancellor: this.lastChancellor ? { id: this.lastChancellor.id, name: this.lastChancellor.name } : null,
      vetoUnlocked: this.vetoUnlocked,
      hostId: this.hostId,
      logs: this.logs.slice(-20),
      winner: this.winner,
      winReason: this.winReason,
      deckSize: this.policyDeck.length,
      discardSize: this.discardPile.length,
      votesCount: Object.keys(this.votes).length,
      aliveCount: this.players.filter(p => p.isAlive).length,
    };

    // Add player's own role info
    if (player && this.phase !== PHASES.LOBBY) {
      state.myRole = player.role;
      state.myTeam = player.team;
      state.myId = player.id;

      // Night phase info - fascists see each other
      if (player.role === ROLES.FASCIST || player.role === ROLES.HITLER) {
        state.fascistTeam = this.players
          .filter(p => p.team === 'fascist')
          .map(p => ({ id: p.id, name: p.name, role: p.role }));

        // In 5-6 player games, Hitler knows who the fascist is
        // In 7+ player games, Hitler doesn't know
        if (player.role === ROLES.HITLER && this.players.length > 6) {
          state.fascistTeam = null;
        }
      }
    }

    // Election: show who already voted (but not how)
    if (this.phase === PHASES.ELECTION) {
      state.hasVoted = {};
      this.players.filter(p => p.isAlive).forEach(p => {
        state.hasVoted[p.id] = this.votes[p.id] !== undefined;
      });
      state.myVote = this.votes[playerId];
      state.eligibleChancellors = [];
    }

    // Nomination: show eligible chancellors
    if (this.phase === PHASES.NOMINATION && playerId === this.president?.id) {
      state.eligibleChancellors = this.getEligibleChancellors().map(p => ({ id: p.id, name: p.name }));
    }

    // Legislative: show hand to appropriate player
    if (this.phase === PHASES.LEGISLATIVE_PRESIDENT && playerId === this.president?.id) {
      state.hand = this.presidentHand;
    }
    if ((this.phase === PHASES.LEGISLATIVE_CHANCELLOR || this.phase === PHASES.VETO_REQUEST) && playerId === this.chancellor?.id) {
      state.hand = this.chancellorHand;
    }

    // Executive actions: show relevant info
    if (this.phase === PHASES.INVESTIGATE && playerId === this.president?.id) {
      state.investigablePlayers = this.players
        .filter(p => p.isAlive && p.id !== this.president.id && !this.investigatedPlayers.includes(p.id))
        .map(p => ({ id: p.id, name: p.name }));
    }
    if (this.phase === PHASES.SPECIAL_ELECTION && playerId === this.president?.id) {
      state.eligiblePresidents = this.players
        .filter(p => p.isAlive && p.id !== this.president.id)
        .map(p => ({ id: p.id, name: p.name }));
    }
    if (this.phase === PHASES.EXECUTION && playerId === this.president?.id) {
      state.executablePlayers = this.players
        .filter(p => p.isAlive && p.id !== this.president.id)
        .map(p => ({ id: p.id, name: p.name }));
    }

    // Game over: reveal all roles
    if (this.phase === PHASES.GAME_OVER) {
      state.players = this.players.map(p => ({
        id: p.id,
        name: p.name,
        isAlive: p.isAlive,
        isConnected: p.isConnected,
        role: p.role,
        team: p.team,
      }));
    }

    return state;
  }
}

module.exports = Game;
