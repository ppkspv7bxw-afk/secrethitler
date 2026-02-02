// Role distribution based on player count
const ROLE_DISTRIBUTION = {
  5:  { liberals: 3, fascists: 1, hitler: 1 },
  6:  { liberals: 4, fascists: 1, hitler: 1 },
  7:  { liberals: 4, fascists: 2, hitler: 1 },
  8:  { liberals: 5, fascists: 2, hitler: 1 },
  9:  { liberals: 5, fascists: 3, hitler: 1 },
  10: { liberals: 6, fascists: 3, hitler: 1 },
};

// Presidential powers per fascist policy enacted (index = policy number - 1)
// null = no power, string = power name
const PRESIDENTIAL_POWERS = {
  small: [null, null, 'peek', 'execution', 'execution'],       // 5-6 players
  medium: [null, 'investigate', 'special_election', 'execution', 'execution'], // 7-8 players
  large: ['investigate', 'investigate', 'special_election', 'execution', 'execution'],  // 9-10 players
};

const PHASES = {
  LOBBY: 'lobby',
  NIGHT: 'night',
  NOMINATION: 'nomination',
  ELECTION: 'election',
  LEGISLATIVE_PRESIDENT: 'legislative_president',
  LEGISLATIVE_CHANCELLOR: 'legislative_chancellor',
  VETO_REQUEST: 'veto_request',
  EXECUTIVE_ACTION: 'executive_action',
  PEEK: 'peek',
  INVESTIGATE: 'investigate',
  SPECIAL_ELECTION: 'special_election',
  EXECUTION: 'execution',
  GAME_OVER: 'game_over',
};

const TEAMS = {
  LIBERAL: 'liberal',
  FASCIST: 'fascist',
};

const ROLES = {
  LIBERAL: 'liberal',
  FASCIST: 'fascist',
  HITLER: 'hitler',
};

const POLICY_DECK_COMPOSITION = {
  liberal: 6,
  fascist: 11,
};

const LIBERAL_POLICIES_TO_WIN = 5;
const FASCIST_POLICIES_TO_WIN = 6;
const ELECTION_TRACKER_MAX = 3;
const FASCIST_POLICIES_FOR_HITLER_WIN = 3;

module.exports = {
  ROLE_DISTRIBUTION,
  PRESIDENTIAL_POWERS,
  PHASES,
  TEAMS,
  ROLES,
  POLICY_DECK_COMPOSITION,
  LIBERAL_POLICIES_TO_WIN,
  FASCIST_POLICIES_TO_WIN,
  ELECTION_TRACKER_MAX,
  FASCIST_POLICIES_FOR_HITLER_WIN,
};
