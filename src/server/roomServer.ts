import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { networkInterfaces } from 'node:os';
import { WebSocketServer, WebSocket } from 'ws';
import { isEmoteId } from '../content/emotes';
import type { ClientMessage, ServerMessage } from '../net/protocol';
import { DEFAULT_P1_SCROLL, DEFAULT_P2_SCROLL, isScrollId } from '../core/scrolls';
import type { ScrollId } from '../core/scrolls';
import type { MatchRule, PlayerSlot } from '../core/types';
import { isStageId, type StageId } from '../render/stages';

import { listNinjas } from '../content/registry';
const roster = new Set(listNinjas().map(c=>c.id));
function validTeam(team:string[]){
  return Array.isArray(team) && (team.length===1 || team.length===3) &&
    new Set(team).size===team.length && team.every(id=>roster.has(id));
}

interface RoomPlayer {
  ws: WebSocket;
  slot: PlayerSlot;
  ninjaId: string;
  team: string[];
  scrollId: ScrollId;
  rematchReady: boolean;
}

interface RoomState {
  code: string;
  players: [RoomPlayer | null, RoomPlayer | null];
  inputDelay: number;
  stageId: StageId;
  matchRule: MatchRule;
  frameInputs: Map<number, [number | undefined, number | undefined]>;
  checksums: Map<number, [number | undefined, number | undefined]>;
}

const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? '0.0.0.0';
const DIST_DIR = resolve(process.cwd(), 'dist');
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
};

const rooms = new Map<string, RoomState>();
const socketToRoom = new Map<WebSocket, { room: RoomState; slot: PlayerSlot }>();

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-6);
}

function sendJson(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function startMatch(room: RoomState): void {
  const [p0, p1] = room.players;
  if (!p0 || !p1) return;

  room.frameInputs.clear();
  room.checksums.clear();
  p0.rematchReady = false;
  p1.rematchReady = false;

  const ninjas: [string, string] = [p0.ninjaId, p1.ninjaId];
  const teams: [string[], string[]] = [p0.team, p1.team];
  const scrolls: [ScrollId, ScrollId] = [p0.scrollId, p1.scrollId];
  sendJson(p0.ws, {
    type: 'MATCH_START',
    roomCode: room.code,
    slot: 0,
    ninjas,
    teams,
    scrolls,
    stageId: room.stageId,
    matchRule: room.matchRule,
    inputDelay: room.inputDelay,
  });
  sendJson(p1.ws, {
    type: 'MATCH_START',
    roomCode: room.code,
    slot: 1,
    ninjas,
    teams,
    scrolls,
    stageId: room.stageId,
    matchRule: room.matchRule,
    inputDelay: room.inputDelay,
  });
}

function cleanupSocket(ws: WebSocket): void {
  const meta = socketToRoom.get(ws);
  if (!meta) return;
  socketToRoom.delete(ws);

  const { room, slot } = meta;
  room.players[slot] = null;
  const other = room.players[slot === 0 ? 1 : 0];
  if (other) {
    sendJson(other.ws, { type: 'OPPONENT_LEFT', reason: '对手已离开房间' });
  }
  if (!room.players[0] && !room.players[1]) {
    rooms.delete(room.code);
  }
}

function serveStatic(req: IncomingMessage, res: ServerResponse): void {
  const rawUrl = (req.url ?? '/').split('?')[0];
  if (rawUrl === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
    return;
  }

  if (!existsSync(DIST_DIR)) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('RoomServer WebSocket is running. Run "npm run build" to serve the web client directly from this port.');
    return;
  }

  const safePath = normalize(rawUrl === '/' ? '/index.html' : rawUrl).replace(/^(\.\.[/\\])+/, '');
  let filePath = join(DIST_DIR, safePath);
  if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
    filePath = join(DIST_DIR, 'index.html');
  }

  try {
    const ext = extname(filePath);
    const content = readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end('Not Found');
  }
}

function listLanAddresses(): string[] {
  const nets = networkInterfaces();
  const ips: string[] = [];
  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const net of entries) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

const httpServer = createServer(serveStatic);
const wss = new WebSocketServer({ noServer: true });

httpServer.on('upgrade', (req, socket, head) => {
  const pathname = (req.url ?? '/').split('?')[0];
  if (pathname === '/' || pathname === '/ws') {
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  } else {
    socket.destroy();
  }
});

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw.toString()) as ClientMessage;
    } catch {
      return;
    }

    switch (msg.type) {
      case 'PING':
        sendJson(ws, { type: 'PONG', sentAt: msg.sentAt });
        break;

      case 'CREATE_ROOM': {
        cleanupSocket(ws);
        const code = generateRoomCode();
        const team = msg.team ?? [msg.ninjaId];
        if(!validTeam(team)){
          sendJson(ws,{type:'ERROR',message:'请选择一名或三名不同的角色'});return;
        }
        const player: RoomPlayer = {
          ws,
          slot: 0,
          ninjaId: team[0],
          team,
          scrollId: isScrollId(msg.scrollId) ? msg.scrollId : DEFAULT_P1_SCROLL,
          rematchReady: false,
        };
        const room: RoomState = {
          code,
          players: [player, null],
          inputDelay: 2,
          stageId: isStageId(msg.stageId) ? msg.stageId : 'MOON_GARDEN',
          matchRule: msg.matchRule === 'URF' ? 'URF' : 'STANDARD',
          frameInputs: new Map(),
          checksums: new Map(),
        };
        rooms.set(code, room);
        socketToRoom.set(ws, { room, slot: 0 });
        sendJson(ws, { type: 'ROOM_CREATED', roomCode: code, slot: 0 });
        console.log(`[RoomServer] 房间 ${code} 已创建`);
        break;
      }

      case 'JOIN_ROOM': {
        cleanupSocket(ws);
        const code = msg.roomCode.trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'ERROR', message: `未找到房间 ${code}` });
          return;
        }
        if (room.players[1]) {
          sendJson(ws, { type: 'ERROR', message: `房间 ${code} 已满` });
          return;
        }
        const guestTeam =
          msg.team ?? [msg.ninjaId];
        if(!validTeam(guestTeam) || guestTeam.length!==room.players[0]?.team.length){
          sendJson(ws,{type:'ERROR',message:'双方赛制不一致，请返回选角切换 1v1 或 3v3'});return;
        }
        const guest: RoomPlayer = {
          ws,
          slot: 1,
          ninjaId: guestTeam[0],
          team: guestTeam,
          scrollId: isScrollId(msg.scrollId) ? msg.scrollId : DEFAULT_P2_SCROLL,
          rematchReady: false,
        };
        room.players[1] = guest;
        socketToRoom.set(ws, { room, slot: 1 });
        console.log(`[RoomServer] 玩家加入房间 ${code}，开始帧同步对战`);
        startMatch(room);
        break;
      }

      case 'INPUT_FRAME': {
        const meta = socketToRoom.get(ws);
        if (!meta) return;
        const { room, slot } = meta;
        const [p0, p1] = room.players;
        if (!p0 || !p1) return;

        if (msg.checksum !== undefined && msg.bits === -1) {
          const entry = room.checksums.get(msg.frame) ?? [undefined, undefined];
          entry[slot] = msg.checksum;
          room.checksums.set(msg.frame, entry);
          if (entry[0] !== undefined && entry[1] !== undefined) {
            if (entry[0] !== entry[1]) {
              sendJson(p0.ws, { type: 'DESYNC_WARNING', frame: msg.frame });
              sendJson(p1.ws, { type: 'DESYNC_WARNING', frame: msg.frame });
              console.warn(`[RoomServer] 房间 ${room.code} 在第 ${msg.frame} 帧检测到不同步`);
            }
            room.checksums.delete(msg.frame);
          }
          return;
        }

        const pair = room.frameInputs.get(msg.frame) ?? [undefined, undefined];
        pair[slot] = msg.bits;
        room.frameInputs.set(msg.frame, pair);

        if (pair[0] !== undefined && pair[1] !== undefined) {
          const bundle: ServerMessage = {
            type: 'FRAME_BUNDLE',
            frame: msg.frame,
            p1: pair[0],
            p2: pair[1],
          };
          sendJson(p0.ws, bundle);
          sendJson(p1.ws, bundle);
          room.frameInputs.delete(msg.frame);
        }
        break;
      }

      case 'EMOTE': {
        const meta = socketToRoom.get(ws);
        if (!meta || !isEmoteId(msg.emoteId)) return;
        const { room, slot } = meta;
        const broadcast: ServerMessage = { type: 'EMOTE_BROADCAST', slot, emoteId: msg.emoteId };
        if (room.players[0]) sendJson(room.players[0].ws, broadcast);
        if (room.players[1]) sendJson(room.players[1].ws, broadcast);
        break;
      }

      case 'REMATCH_REQUEST': {
        const meta = socketToRoom.get(ws);
        if (!meta) return;
        const { room, slot } = meta;
        const me = room.players[slot];
        if (!me) return;
        me.rematchReady = true;
        if (room.players[0]?.rematchReady && room.players[1]?.rematchReady) {
          startMatch(room);
        }
        break;
      }
    }
  });

  ws.on('close', () => cleanupSocket(ws));
});

httpServer.listen(PORT, HOST, () => {
  console.log(`[RoomServer] 一体化即开即玩服务已启动:`);
  console.log(`  本机打开: http://localhost:${PORT}`);
  for (const ip of listLanAddresses()) {
    console.log(`  手机/局域网打开: http://${ip}:${PORT}`);
  }
  console.log(`  WebSocket 同步端点: ws://localhost:${PORT}/ws`);
});
