const Game = require('./Game');

class GameManager {
  constructor() {
    this.games = new Map();
    this.playerToGame = new Map(); // maps socket id -> roomCode
  }

  generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code;
    do {
      code = '';
      for (let i = 0; i < 5; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
      }
    } while (this.games.has(code));
    return code;
  }

  createGame(hostId) {
    const roomCode = this.generateRoomCode();
    const game = new Game(roomCode, hostId);
    this.games.set(roomCode, game);
    return game;
  }

  getGame(roomCode) {
    return this.games.get(roomCode?.toUpperCase());
  }

  getGameByPlayer(playerId) {
    const roomCode = this.playerToGame.get(playerId);
    if (roomCode) return this.games.get(roomCode);
    return null;
  }

  joinGame(roomCode, playerId, playerName) {
    const game = this.getGame(roomCode);
    if (!game) return { error: 'الغرفة غير موجودة' };

    const result = game.addPlayer(playerId, playerName);
    if (result.success) {
      this.playerToGame.set(playerId, roomCode.toUpperCase());
    }
    return { ...result, game };
  }

  leaveGame(playerId) {
    const game = this.getGameByPlayer(playerId);
    if (!game) return;

    game.removePlayer(playerId);
    this.playerToGame.delete(playerId);

    // Clean up empty lobbies
    if (game.players.length === 0) {
      this.games.delete(game.roomCode);
    }

    return game;
  }

  reconnectPlayer(oldId, newId, roomCode) {
    const game = this.getGame(roomCode);
    if (!game) return null;

    const player = game.players.find(p => p.name && !p.isConnected);
    if (player) {
      player.id = newId;
      player.isConnected = true;
      this.playerToGame.set(newId, roomCode.toUpperCase());
      return { game, player };
    }
    return null;
  }
}

module.exports = new GameManager();
