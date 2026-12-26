#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
破壁者 · DVWA 攻防闯关录 —— 局域网联机房间服务器（仅 Python 标准库）

用法：
    python server.py                 # 默认监听 0.0.0.0:8080
    python server.py --port 9000     # 指定端口

启动后：
    - 本机浏览器打开 http://127.0.0.1:8080
    - 同一局域网/Wi-Fi 下的队友打开终端打印的「局域网访问」地址
    - 在游戏顶栏点「组队联机」，创建房间后复制邀请链接发给队友即可

说明：
    - 房间与进度只保存在内存中，停止服务器后清空；游戏单人进度仍保存在各自浏览器。
    - 房间码、玩家令牌、进度校验都在服务端完成；客户端展示时会对文本做 HTML 转义。
"""
import argparse
import json
import os
import secrets
import socket
import sys
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

STAGES = [
    "sqli", "sqli_blind", "exec", "fi", "upload",
    "xss_r", "xss_s", "xss_d", "javascript", "csp",
    "brute", "weak_id", "captcha", "csrf",
    "bac", "authbypass",
    "open_redirect", "api", "cryptography",
]
STEP_KEYS = ["recon", "exploit", "defense"]
STEP_XP = {"recon": 20, "exploit": 50, "defense": 30}
MAX_PLAYERS = 6
ONLINE_WINDOW = 6.0          # 秒：最后一次轮询在此时长内视为在线
ROOM_IDLE_TTL = 6 * 3600     # 秒：无活动 6 小时后清理房间
MAX_EVENTS = 40
MAX_BODY = 64 * 1024
ROOM_CODE_LEN = 6
ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
PLAYER_COLORS = ["#e6b566", "#6fd3b3", "#b49bff", "#f07d6c", "#7fb3ff", "#f2a65a"]

LOCK = threading.RLock()
ROOMS = {}


class ApiError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status
        self.message = message


def now_ts():
    return time.time()


def clean_text(value, max_len=16):
    if not isinstance(value, str):
        return ""
    value = "".join(ch for ch in value if ch >= " " and ch != "\x7f").strip()
    return value[:max_len]


def grade_for(progress):
    n = sum(1 for k in STEP_KEYS if progress.get("hints", {}).get(k))
    return "S" if n == 0 else "A" if n == 1 else "B"


def new_progress():
    return {
        "recon": False,
        "exploit": False,
        "defense": False,
        "hints": {"recon": False, "exploit": False, "defense": False},
        "grade": None,
    }


def ensure_progress(room, stage_id):
    p = room["progress"].get(stage_id)
    if p is None:
        p = new_progress()
        room["progress"][stage_id] = p
    return p


def make_event(room, ev):
    ev = dict(ev)
    ev["id"] = room["nextEventId"]
    ev["ts"] = now_ts()
    room["nextEventId"] += 1
    room["events"].append(ev)
    if len(room["events"]) > MAX_EVENTS:
        room["events"] = room["events"][-MAX_EVENTS:]
    return ev


def new_room_code():
    for _ in range(80):
        code = "".join(secrets.choice(ROOM_ALPHABET) for _ in range(ROOM_CODE_LEN))
        if code not in ROOMS:
            return code
    raise ApiError(503, "房间号暂时分配失败，请稍后重试")


def new_player(name, color_index):
    pid = "p_" + secrets.token_hex(5)
    return {
        "id": pid,
        "name": name,
        "color": PLAYER_COLORS[color_index % len(PLAYER_COLORS)],
        "token": secrets.token_urlsafe(24),
        "joinedAt": now_ts(),
        "lastSeen": now_ts(),
        "steps": 0,
        "xp": 0,
    }


def room_xp(room):
    total = 0
    for p in room["progress"].values():
        for k in STEP_KEYS:
            if p.get(k):
                total += STEP_XP[k]
    return total


def public_room(room):
    now = now_ts()
    players = []
    online = 0
    for pid in room["order"]:
        p = room["players"].get(pid)
        if not p:
            continue
        is_online = (now - p["lastSeen"]) <= ONLINE_WINDOW
        if is_online:
            online += 1
        players.append({
            "id": p["id"],
            "name": p["name"],
            "color": p["color"],
            "isHost": pid == room["hostId"],
            "online": is_online,
            "steps": p["steps"],
            "xp": p["xp"],
        })
    done = sum(1 for p in room["progress"].values() if all(p.get(k) for k in STEP_KEYS))
    return {
        "code": room["code"],
        "teamName": room["teamName"],
        "version": room["version"],
        "maxPlayers": MAX_PLAYERS,
        "hostId": room["hostId"],
        "onlineCount": online,
        "players": players,
        "progress": room["progress"],
        "xp": room_xp(room),
        "doneStages": done,
        "events": room["events"][-30:],
        "stepXp": STEP_XP,
    }


def get_room(code):
    code = (code or "").upper()
    room = ROOMS.get(code)
    if not room:
        raise ApiError(404, "房间不存在，可能已关闭或房间码有误。")
    return room


def auth_player(room, player_id, token):
    p = room["players"].get(str(player_id or ""))
    if not p or not token or not secrets.compare_digest(str(p["token"]), str(token)):
        raise ApiError(403, "队伍身份已失效，请重新加入房间。")
    return p


def bump(room):
    room["version"] += 1
    room["updatedAt"] = now_ts()


def purge_rooms():
    now = now_ts()
    stale = [code for code, room in ROOMS.items() if now - room["updatedAt"] > ROOM_IDLE_TTL]
    for code in stale:
        ROOMS.pop(code, None)


# ---------- 业务操作 ----------

def op_create(data):
    name = clean_text(data.get("playerName"), 16)
    if not name:
        raise ApiError(400, "请先填写你的昵称。")
    team_name = clean_text(data.get("teamName"), 20) or "破壁小队"
    code = new_room_code()
    p = new_player(name, 0)
    room = {
        "code": code,
        "teamName": team_name,
        "createdAt": now_ts(),
        "updatedAt": now_ts(),
        "version": 1,
        "hostId": p["id"],
        "players": {p["id"]: p},
        "order": [p["id"]],
        "progress": {},
        "events": [],
        "nextEventId": 1,
    }
    make_event(room, {"type": "join", "playerId": p["id"], "playerName": p["name"]})
    ROOMS[code] = room
    return {"room": public_room(room), "you": {"id": p["id"], "token": p["token"], "name": p["name"]}}


def op_join(code, data):
    purge_rooms()
    room = get_room(code)
    name = clean_text(data.get("playerName"), 16)
    if not name:
        raise ApiError(400, "请先填写你的昵称。")
    if len(room["order"]) >= MAX_PLAYERS:
        raise ApiError(409, "房间已满（最多 %d 人），请让队长新建一个房间。" % MAX_PLAYERS)
    if any(p["name"].lower() == name.lower() for p in room["players"].values()):
        raise ApiError(409, "这个昵称已被队友使用，请换一个昵称。")
    p = new_player(name, len(room["order"]))
    room["players"][p["id"]] = p
    room["order"].append(p["id"])
    make_event(room, {"type": "join", "playerId": p["id"], "playerName": p["name"]})
    bump(room)
    return {"room": public_room(room), "you": {"id": p["id"], "token": p["token"], "name": p["name"]}}


def op_poll(code, player_id, token):
    room = get_room(code)
    p = auth_player(room, player_id, token)
    p["lastSeen"] = now_ts()
    room["updatedAt"] = now_ts()
    return {"room": public_room(room)}


def op_hint(code, data):
    room = get_room(code)
    player = auth_player(room, data.get("playerId"), data.get("token"))
    stage_id = data.get("stageId")
    step_key = data.get("stepKey")
    if stage_id not in STAGES or step_key not in STEP_KEYS:
        raise ApiError(400, "未知的关卡或步骤。")
    player["lastSeen"] = now_ts()
    p = ensure_progress(room, stage_id)
    if p.get(step_key):
        return {"room": public_room(room), "ignored": True}
    if not p["hints"].get(step_key):
        p["hints"][step_key] = True
        bump(room)
    else:
        room["updatedAt"] = now_ts()
    return {"room": public_room(room)}


def op_complete(code, data):
    room = get_room(code)
    player = auth_player(room, data.get("playerId"), data.get("token"))
    stage_id = data.get("stageId")
    step_key = data.get("stepKey")
    if stage_id not in STAGES or step_key not in STEP_KEYS:
        raise ApiError(400, "未知的关卡或步骤。")
    player["lastSeen"] = now_ts()
    p = ensure_progress(room, stage_id)
    idx = STEP_KEYS.index(step_key)
    if idx > 0 and not p.get(STEP_KEYS[idx - 1]):
        raise ApiError(409, "请先完成上一步试炼。")
    if p.get(step_key):
        room["updatedAt"] = now_ts()
        return {"room": public_room(room), "already": True}
    p[step_key] = True
    if data.get("usedHint"):
        p["hints"][step_key] = True
    gained = STEP_XP[step_key]
    player["steps"] += 1
    player["xp"] += gained
    stage_done = all(p.get(k) for k in STEP_KEYS)
    if stage_done:
        p["grade"] = grade_for(p)
        make_event(room, {
            "type": "stage", "playerId": player["id"], "playerName": player["name"],
            "stageId": stage_id, "stageName": STAGE_NAMES.get(stage_id, stage_id),
            "stepKey": step_key, "xp": gained, "grade": p["grade"],
        })
    else:
        make_event(room, {
            "type": "step", "playerId": player["id"], "playerName": player["name"],
            "stageId": stage_id, "stageName": STAGE_NAMES.get(stage_id, stage_id),
            "stepKey": step_key, "xp": gained,
        })
    bump(room)
    return {"room": public_room(room), "already": False, "stageDone": stage_done}


def op_leave(code, data):
    room = get_room(code)
    player = auth_player(room, data.get("playerId"), data.get("token"))
    pid = player["id"]
    room["players"].pop(pid, None)
    room["order"] = [x for x in room["order"] if x != pid]
    make_event(room, {"type": "leave", "playerId": pid, "playerName": player["name"]})
    if not room["order"]:
        ROOMS.pop(room["code"], None)
        return {"ok": True, "closed": True}
    if room["hostId"] == pid:
        room["hostId"] = room["order"][0]
    bump(room)
    return {"ok": True, "room": public_room(room)}


STAGE_NAMES = {
    "sqli": "SQL 注入", "sqli_blind": "盲注", "exec": "命令注入", "fi": "文件包含", "upload": "文件上传",
    "xss_r": "反射型 XSS", "xss_s": "存储型 XSS", "xss_d": "DOM 型 XSS",
    "javascript": "客户端 JavaScript 校验", "csp": "CSP 绕过",
    "brute": "登录爆破", "weak_id": "弱会话 ID", "captcha": "不安全的验证码", "csrf": "跨站请求伪造",
    "bac": "越权访问", "authbypass": "授权绕过",
    "open_redirect": "开放重定向", "api": "API 安全", "cryptography": "密码学问题",
}


# ---------- HTTP 处理 ----------

class RoomHandler(SimpleHTTPRequestHandler):
    server_version = "DvwaArenaRoom/1.0"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE_DIR, **kwargs)

    def log_message(self, fmt, *args):
        # 轮询日志太吵，仅保留静态页面访问与错误
        path = getattr(self, "path", "")
        if path.startswith("/api/"):
            return
        sys.stderr.write("[%s] %s\n" % (time.strftime("%H:%M:%S"), fmt % args))

    def _send_json(self, status, payload):
        data = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def _read_json(self):
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            raise ApiError(400, "请求长度不合法。")
        if length <= 0:
            return {}
        if length > MAX_BODY:
            raise ApiError(413, "请求体过大。")
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise ApiError(400, "请求体不是合法的 JSON。")
        if not isinstance(data, dict):
            raise ApiError(400, "请求体应为 JSON 对象。")
        return data

    def _api(self, method):
        parsed = urlparse(self.path)
        path = parsed.path.rstrip("/") or "/"
        parts = [p for p in path.split("/") if p]
        try:
            if len(parts) < 2 or parts[0] != "api":
                raise ApiError(404, "接口不存在。")
            if method == "GET":
                if parts == ["api", "health"]:
                    with LOCK:
                        purge_rooms()
                        room_count = len(ROOMS)
                    port = self.server.server_address[1]
                    origins = ["http://%s:%d" % (ip, port) for ip in detect_lan_ips()]
                    self._send_json(200, {
                        "ok": True, "service": "dvwa-room", "rooms": room_count,
                        "time": now_ts(), "lanOrigins": origins
                    })
                    return
                if len(parts) == 3 and parts[1] == "rooms":
                    q = parse_qs(parsed.query)
                    pid = (q.get("playerId") or [""])[0]
                    token = (q.get("token") or [""])[0]
                    with LOCK:
                        result = op_poll(parts[2], pid, token)
                    self._send_json(200, result)
                    return
                raise ApiError(404, "接口不存在。")
            if method == "POST":
                data = self._read_json()
                if parts == ["api", "rooms"]:
                    with LOCK:
                        purge_rooms()
                        result = op_create(data)
                    self._send_json(200, result)
                    return
                if len(parts) == 4 and parts[1] == "rooms":
                    code = parts[2]
                    action = parts[3]
                    with LOCK:
                        if action == "join":
                            result = op_join(code, data)
                        elif action == "hint":
                            result = op_hint(code, data)
                        elif action == "complete":
                            result = op_complete(code, data)
                        elif action == "leave":
                            result = op_leave(code, data)
                        else:
                            raise ApiError(404, "接口不存在。")
                    self._send_json(200, result)
                    return
                raise ApiError(404, "接口不存在。")
            raise ApiError(405, "不支持的请求方法。")
        except ApiError as exc:
            self._send_json(exc.status, {"error": exc.message})
        except Exception as exc:  # pragma: no cover - 防御性兜底
            sys.stderr.write("[error] %r\n" % (exc,))
            self._send_json(500, {"error": "服务器内部错误，请稍后重试。"})

    def do_GET(self):
        if self.path.startswith("/api/"):
            self._api("GET")
            return
        super().do_GET()

    def do_POST(self):
        if self.path.startswith("/api/"):
            self._api("POST")
            return
        self._send_json(404, {"error": "接口不存在。"})


class RoomServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def detect_lan_ips():
    """优先返回默认路由对应的局域网 IP，其余候选 IP 排在其后。"""
    ips = set()
    primary = None
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.connect(("10.255.255.255", 1))
            ip = s.getsockname()[0]
            if ip and not ip.startswith("127.") and not ip.startswith("169.254."):
                primary = ip
                ips.add(ip)
        finally:
            s.close()
    except OSError:
        pass
    try:
        host = socket.gethostname()
        for info in socket.getaddrinfo(host, None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and not ip.startswith("169.254."):
                ips.add(ip)
    except OSError:
        pass
    ordered = sorted(ips)
    if primary and primary in ordered:
        ordered.remove(primary)
        ordered.insert(0, primary)
    return ordered


def main():
    parser = argparse.ArgumentParser(description="破壁者 · DVWA 局域网联机服务器")
    parser.add_argument("--host", default="0.0.0.0", help="监听地址，默认 0.0.0.0（允许局域网访问）")
    parser.add_argument("--port", type=int, default=8080, help="监听端口，默认 8080")
    args = parser.parse_args()

    try:
        server = RoomServer((args.host, args.port), RoomHandler)
    except OSError as exc:
        print("启动失败：%s" % exc)
        print("可能端口 %d 已被占用，请换一个端口：python server.py --port 8090" % args.port)
        sys.exit(1)

    print("=" * 64)
    print("破壁者 · DVWA 攻防闯关录 —— 局域网联机服务器已启动")
    print("  本机访问：  http://127.0.0.1:%d" % args.port)
    lan = detect_lan_ips()
    if lan:
        for ip in lan:
            print("  局域网访问：http://%s:%d" % (ip, args.port))
    else:
        print("  局域网访问：未检测到局域网 IP（请检查网络连接）")
    print("  说明：同一 Wi-Fi/局域网下的队友用浏览器打开「局域网访问」地址，")
    print("        在游戏顶栏点「组队联机」创建/加入房间即可实时同步进度。")
    print("  提示：首次监听局域网时 Windows 防火墙可能弹窗，请点击「允许访问」。")
    print("  房间数据保存在内存中，按 Ctrl+C 停止服务。")
    print("=" * 64, flush=True)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n正在关闭服务器…")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
