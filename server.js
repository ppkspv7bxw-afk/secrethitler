const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const gameManager = require('./game/GameManager');
const { PHASES } = require('./game/constants');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Broadcast game state to all players in a room
function broadcastGameState(game) {
  game.players.forEach(player => {
    const state = game.getStateForPlayer(player.id);
    io.to(player.id).emit('gameState', state);
  });
}

io.on('connection', (socket) => {
  console.log(`Player connected: ${socket.id}`);

  // Create a new game room
  socket.on('createGame', (playerName, callback) => {
    const game = gameManager.createGame(socket.id);
    const result = game.addPlayer(socket.id, playerName);
    if (result.error) {
      callback({ error: result.error });
      return;
    }
    gameManager.playerToGame.set(socket.id, game.roomCode);
    socket.join(game.roomCode);
    callback({ success: true, roomCode: game.roomCode });
    broadcastGameState(game);
  });

  // Join an existing game room
  socket.on('joinGame', (roomCode, playerName, callback) => {
    const result = gameManager.joinGame(roomCode, socket.id, playerName);
    if (result.error) {
      callback({ error: result.error });
      return;
    }
    socket.join(roomCode.toUpperCase());
    callback({ success: true, roomCode: roomCode.toUpperCase() });
    broadcastGameState(result.game);
  });

  // Start the game (host only)
  socket.on('startGame', (callback) => {
    const game = gameManager.getGameByPlayer(socket.id);
    if (!game) return callback({ error: 'مو في غرفة' });
    if (game.hostId !== socket.id) return callback({ error: 'بس الهوست يقدر يبدأ' });

    const result = game.startGame();
    if (result.error) return callback({ error: result.error });

    callback({ success: true });
    broadcastGameState(game);
  });

  // End night phase
  socket.on('endNight', (callback) => {
    const game = gameManager.getGameByPlayer(socket.id);
    if (!game) return callback({ error: 'مو في غرفة' });
    if (game.phase !== PHASES.NIGHT) return callback({ error: 'مو الوقت المناسب' });

    game.endNightPhase();
    callback({ success: true });
    broadcastGameState(game);
  });

  // Nominate chancellor
  socket.on('nominateChancellor', (chancellorId, callback) => {
    const game = gameManager.getGameByPlayer(socket.id);
    if (!game) return callback({ error: 'مو في غرفة' });

    const result = game.nominateChancellor(socket.id, chancellorId);
    if (result.error) return callback({ error: result.error });

    callback({ success: true });
    broadcastGameState(game);
  });

  // Cast vote
  socket.on('vote', (vote, callback) => {
    const game = gameManager.getGameByPlayer(socket.id);
    if (!game) return callback({ error: 'مو في غرفة' });

    const result = game.castVote(socket.id, vote);
    if (result.error) return callback({ error: result.error });

    callback({ success: true });

    if (result.voteResults) {
      // Election resolved - send vote results to all
      io.to(game.roomCode).emit('voteResults', {
        results: result.voteResults,
        passed: result.electionResult === 'passed',
        chaos: result.chaos || false,
        chaosPolicy: result.chaosPolicy || null,
      });
    }

    broadcastGameState(game);
  });

  // President discards policy
  socket.on('presidentDiscard', (policyIndex, callback) => {
    const game = gameManager.getGameByPlayer(socket.id);
    if (!game) return callback({ error: 'مو في غرفة' });

    const result = game.presidentDiscardPolicy(socket.id, policyIndex);
    if (result.error) return callback({ error: result.error });

    callback({ success: true });
    broadcastGameState(game);
  });

  // Chancellor enacts policy
  socket.on('chancellorEnact', (policyIndex, callback) => {
    const game = gameManager.getGameByPlayer(socket.id);
    if (!game) return callback({ error: 'مو في غرفة' });

    const result = game.chancellorEnactPolicy(socket.id, policyIndex);
    if (result.error) return callback({ error: result.error });

    callback({ success: true, policy: result.policy });

    if (result.policy) {
      io.to(game.roomCode).emit('policyEnacted', { policy: result.policy, power: result.power || null });
    }

    broadcastGameState(game);
  });

  // Chancellor requests veto
  socket.on('requestVeto', (callback) => {
    const game = gameManager.getGameByPlayer(socket.id);
    if (!game) return callback({ error: 'مو في غرفة' });

    const result = game.chancellorRequestVeto(socket.id);
    if (result.error) return callback({ error: result.error });

    callback({ success: true });
    broadcastGameState(game);
  });

  // President responds to veto
  socket.on('respondVeto', (approve, callback) => {
    const game = gameManager.getGameByPlayer(socket.id);
    if (!game) return callback({ error: 'مو في غرفة' });

    const result = game.presidentRespondVeto(socket.id, approve);
    if (result.error) return callback({ error: result.error });

    callback({ success: true });
    broadcastGameState(game);
  });

  // Peek at policies
  socket.on('peekPolicies', (callback) => {
    const game = gameManager.getGameByPlayer(socket.id);
    if (!game) return callback({ error: 'مو في غرفة' });

    const result = game.peekPolicies(socket.id);
    if (result.error) return callback({ error: result.error });

    callback({ success: true, policies: result.policies });
  });

  // End peek
  socket.on('endPeek', (callback) => {
    const game = gameManager.getGameByPlayer(socket.id);
    if (!game) return callback({ error: 'مو في غرفة' });

    const result = game.endPeek(socket.id);
    if (result.error) return callback({ error: result.error });

    callback({ success: true });
    broadcastGameState(game);
  });

  // Investigate player
  socket.on('investigatePlayer', (targetId, callback) => {
    const game = gameManager.getGameByPlayer(socket.id);
    if (!game) return callback({ error: 'مو في غرفة' });

    const result = game.investigatePlayer(socket.id, targetId);
    if (result.error) return callback({ error: result.error });

    callback({ success: true, targetName: result.targetName, party: result.party });
    broadcastGameState(game);
  });

  // Special election
  socket.on('specialElection', (targetId, callback) => {
    const game = gameManager.getGameByPlayer(socket.id);
    if (!game) return callback({ error: 'مو في غرفة' });

    const result = game.callSpecialElection(socket.id, targetId);
    if (result.error) return callback({ error: result.error });

    callback({ success: true });
    broadcastGameState(game);
  });

  // Execute player
  socket.on('executePlayer', (targetId, callback) => {
    const game = gameManager.getGameByPlayer(socket.id);
    if (!game) return callback({ error: 'مو في غرفة' });

    const result = game.executePlayer(socket.id, targetId);
    if (result.error) return callback({ error: result.error });

    callback({ success: true, gameOver: result.gameOver, killedHitler: result.killedHitler });
    broadcastGameState(game);
  });

  // Disconnect
  socket.on('disconnect', () => {
    console.log(`Player disconnected: ${socket.id}`);
    const game = gameManager.leaveGame(socket.id);
    if (game) {
      broadcastGameState(game);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Secret Hitler server running on port ${PORT}`);
});
