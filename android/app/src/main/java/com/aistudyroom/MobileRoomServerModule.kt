package com.aistudyroom

import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.OutputStream
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.Executors
import java.util.regex.Pattern

class MobileRoomServerModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private var serverSocket: ServerSocket? = null
    private var tunnelProcess: Process? = null
    private val executor = Executors.newCachedThreadPool()
    private val rooms = ConcurrentHashMap<String, JSONObject>()
    private val roomPasskeys = ConcurrentHashMap<String, String>()
    private val roomSockets = ConcurrentHashMap<String, CopyOnWriteArrayList<WsClient>>()

    @Volatile
    private var tunnelUrl: String? = null

    @Volatile
    private var lastTunnelError: String? = null

    private class WsClient(val socket: Socket, val out: OutputStream, val participantId: String)

    override fun getName(): String = "MobileRoomServerModule"

    @ReactMethod
    fun startHostServer(port: Int, promise: Promise) {
        try {
            if (serverSocket == null || serverSocket?.isClosed == true) {
                val ss = ServerSocket(port)
                serverSocket = ss
                executor.execute {
                    while (!ss.isClosed) {
                        try {
                            val client = ss.accept()
                            executor.execute { handleClient(client) }
                        } catch (_: Exception) {
                            break
                        }
                    }
                }
            }

            // Check if libcloudflared.so is bundled in jniLibs/<abi>/libcloudflared.so
            val nativeDir = reactContext.applicationInfo.nativeLibraryDir
            val cloudflaredBin = File(nativeDir, "libcloudflared.so")
            if (cloudflaredBin.exists() && cloudflaredBin.canExecute() && tunnelProcess == null) {
                startCloudflaredTunnel(cloudflaredBin, port)
            }

            val localIp = getLocalIpv4Address() ?: "127.0.0.1"
            val result = Arguments.createMap().apply {
                putInt("port", port)
                putString("localUrl", "http://$localIp:$port")
                putString("loopbackUrl", "http://127.0.0.1:$port")
                putBoolean("hasBundledCloudflared", cloudflaredBin.exists())
                putString("tunnelUrl", tunnelUrl)
            }
            promise.resolve(result)
        } catch (e: Exception) {
            promise.reject("HOST_START_ERR", e.message, e)
        }
    }

    @ReactMethod
    fun getHostStatus(promise: Promise) {
        val localIp = getLocalIpv4Address() ?: "127.0.0.1"
        val result = Arguments.createMap().apply {
            putBoolean("running", serverSocket != null && serverSocket?.isClosed == false)
            putString("localUrl", "http://$localIp:${serverSocket?.localPort ?: 8787}")
            putString("tunnelUrl", tunnelUrl)
            putString("tunnelError", lastTunnelError)
        }
        promise.resolve(result)
    }

    @ReactMethod
    fun stopHostServer(promise: Promise) {
        try {
            tunnelProcess?.destroyForcibly()
            tunnelProcess = null
            tunnelUrl = null
            serverSocket?.close()
            serverSocket = null
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("HOST_STOP_ERR", e.message, e)
        }
    }

    private fun startCloudflaredTunnel(bin: File, port: Int) {
        lastTunnelError = null
        executor.execute {
            try {
                val pb = ProcessBuilder(
                    bin.absolutePath,
                    "tunnel",
                    "--no-autoupdate",
                    "--url",
                    "http://127.0.0.1:$port"
                )
                pb.environment()["HOME"] = reactContext.filesDir.absolutePath
                pb.environment()["TMPDIR"] = reactContext.cacheDir.absolutePath
                pb.redirectErrorStream(true)
                val proc = pb.start()
                tunnelProcess = proc
                val pattern = Pattern.compile("https://[a-zA-Z0-9-]+\\.trycloudflare\\.com")
                proc.inputStream.bufferedReader().useLines { lines ->
                    for (line in lines) {
                        val m = pattern.matcher(line)
                        if (m.find()) {
                            val candidate = m.group()
                            if (candidate != "https://api.trycloudflare.com") {
                                tunnelUrl = candidate
                            }
                        }
                    }
                }
            } catch (e: Exception) {
                lastTunnelError = e.message
                tunnelProcess = null
            }
        }
    }

    private fun getLocalIpv4Address(): String? {
        try {
            val interfaces = NetworkInterface.getNetworkInterfaces()
            while (interfaces.hasMoreElements()) {
                val iface = interfaces.nextElement()
                if (!iface.isUp || iface.isLoopback) continue
                val addrs = iface.inetAddresses
                while (addrs.hasMoreElements()) {
                    val addr = addrs.nextElement()
                    if (!addr.isLoopbackAddress && addr is Inet4Address) {
                        return addr.hostAddress
                    }
                }
            }
        } catch (_: Exception) {
        }
        return null
    }

    private fun handleClient(socket: Socket) {
        try {
            val input = BufferedInputStream(socket.getInputStream())
            val out = socket.getOutputStream()
            val headerText = readHeaders(input) ?: return
            val lines = headerText.split("\r\n")
            if (lines.isEmpty()) return

            val requestParts = lines[0].split(" ")
            if (requestParts.size < 2) return
            val method = requestParts[0].uppercase()
            val fullPath = requestParts[1]
            val pathOnly = fullPath.substringBefore("?")
            val query = fullPath.substringAfter("?", "")

            val headers = HashMap<String, String>()
            for (i in 1 until lines.size) {
                val idx = lines[i].indexOf(":")
                if (idx > 0) {
                    headers[lines[i].substring(0, idx).trim().lowercase()] =
                        lines[i].substring(idx + 1).trim()
                }
            }

            if (headers["upgrade"]?.equals("websocket", ignoreCase = true) == true) {
                val wsKey = headers["sec-websocket-key"] ?: return
                val roomId = pathOnly.removePrefix("/api/rooms/").substringBefore("/").uppercase()
                val token = query.split("&")
                    .firstOrNull { it.startsWith("token=") }
                    ?.substringAfter("=") ?: ""
                val participantId = token.removePrefix("mob_tok_")
                performWebSocketHandshake(socket, input, out, wsKey, roomId, participantId)
                return
            }

            val contentLength = headers["content-length"]?.toIntOrNull() ?: 0
            val bodyStr = if (contentLength > 0) {
                val buf = ByteArray(contentLength)
                var readTotal = 0
                while (readTotal < contentLength) {
                    val n = input.read(buf, readTotal, contentLength - readTotal)
                    if (n <= 0) break
                    readTotal += n
                }
                String(buf, 0, readTotal, StandardCharsets.UTF_8)
            } else {
                ""
            }

            val authToken = headers["authorization"]?.removePrefix("Bearer ")?.trim() ?: ""
            val participantId = authToken.removePrefix("mob_tok_")

            val (status, respJson) = routeHttp(method, pathOnly, bodyStr, participantId)
            sendHttpResponse(out, status, respJson)
            socket.close()
        } catch (_: Exception) {
            try {
                socket.close()
            } catch (_: Exception) {
            }
        }
    }

    private fun readHeaders(input: BufferedInputStream): String? {
        val baos = ByteArrayOutputStream()
        var state = 0
        while (true) {
            val b = input.read()
            if (b == -1) return null
            baos.write(b)
            state = when {
                (state == 0 || state == 2) && b == '\r'.code -> state + 1
                state == 1 && b == '\n'.code -> 2
                state == 3 && b == '\n'.code -> break
                else -> 0
            }
        }
        return baos.toString("UTF-8")
    }

    private fun sendHttpResponse(out: OutputStream, status: Int, json: String) {
        val bodyBytes = json.toByteArray(StandardCharsets.UTF_8)
        val statusText = if (status in 200..299) "OK" else "Error"
        val header = "HTTP/1.1 $status $statusText\r\n" +
            "Content-Type: application/json\r\n" +
            "Access-Control-Allow-Origin: *\r\n" +
            "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n" +
            "Access-Control-Allow-Headers: Content-Type, Authorization\r\n" +
            "Content-Length: ${bodyBytes.size}\r\n" +
            "Connection: close\r\n\r\n"
        out.write(header.toByteArray(StandardCharsets.UTF_8))
        out.write(bodyBytes)
        out.flush()
    }

    private fun performWebSocketHandshake(
        socket: Socket,
        input: BufferedInputStream,
        out: OutputStream,
        wsKey: String,
        roomId: String,
        participantId: String
    ) {
        val magic = wsKey + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
        val sha1 = MessageDigest.getInstance("SHA-1").digest(magic.toByteArray(StandardCharsets.UTF_8))
        val acceptKey = Base64.encodeToString(sha1, Base64.NO_WRAP)
        val response = "HTTP/1.1 101 Switching Protocols\r\n" +
            "Upgrade: websocket\r\n" +
            "Connection: Upgrade\r\n" +
            "Sec-WebSocket-Accept: $acceptKey\r\n\r\n"
        out.write(response.toByteArray(StandardCharsets.UTF_8))
        out.flush()

        val client = WsClient(socket, out, participantId)
        val list = roomSockets.getOrPut(roomId) { CopyOnWriteArrayList() }
        list.add(client)

        rooms[roomId]?.let { state ->
            sendWsText(client, JSONObject().apply {
                put("type", "SESSION_RESUMED")
                put("roomId", roomId)
                put("timestamp", System.currentTimeMillis())
                put("payload", JSONObject().put("state", state))
            }.toString())
        }

        try {
            while (!socket.isClosed) {
                val b1 = input.read()
                if (b1 == -1) break
                val b2 = input.read()
                if (b2 == -1) break
                val opcode = b1 and 0x0F
                if (opcode == 0x8) break
                val masked = (b2 and 0x80) != 0
                var len = (b2 and 0x7F).toLong()
                if (len == 126L) {
                    len = ((input.read() shl 8) or input.read()).toLong()
                } else if (len == 127L) {
                    len = 0
                    for (i in 0 until 8) len = (len shl 8) or input.read().toLong()
                }
                val mask = if (masked) ByteArray(4).also { input.read(it) } else null
                val payload = ByteArray(len.toInt())
                var read = 0
                while (read < payload.size) {
                    val n = input.read(payload, read, payload.size - read)
                    if (n <= 0) break
                    read += n
                }
                if (mask != null) {
                    for (i in payload.indices) {
                        payload[i] = (payload[i].toInt() xor mask[i % 4].toInt()).toByte()
                    }
                }
                if (opcode == 0x1) {
                    handleWsFrame(roomId, participantId, String(payload, StandardCharsets.UTF_8))
                }
            }
        } catch (_: Exception) {
        } finally {
            list.remove(client)
            try {
                socket.close()
            } catch (_: Exception) {
            }
        }
    }

    private fun handleWsFrame(roomId: String, participantId: String, msg: String) {
        val state = rooms[roomId] ?: return
        try {
            val data = JSONObject(msg)
            val type = data.optString("type")
            val payload = data.optJSONObject("payload") ?: JSONObject()
            if (type == "PING") {
                roomSockets[roomId]?.filter { it.participantId == participantId }?.forEach {
                    sendWsText(it, JSONObject().put("type", "PONG").put("timestamp", System.currentTimeMillis()).toString())
                }
                return
            }
            if (type == "READY_TOGGLE") {
                val participants = state.getJSONArray("participants")
                for (i in 0 until participants.length()) {
                    val p = participants.getJSONObject(i)
                    if (p.getString("participantId") == participantId) {
                        p.put("isReady", payload.optBoolean("isReady"))
                    }
                }
                broadcastWs(roomId, "PARTICIPANT_READY", JSONObject().put("participants", participants))
            } else if (type == "TYPING_STATUS") {
                val status = payload.optString("answerStatus", "typing")
                val participants = state.getJSONArray("participants")
                for (i in 0 until participants.length()) {
                    val p = participants.getJSONObject(i)
                    if (p.getString("participantId") == participantId && p.optString("answerStatus") != "submitted") {
                        p.put("answerStatus", status)
                    }
                }
                broadcastWs(roomId, "TYPING_STATUS", JSONObject().put("participants", participants))
            }
        } catch (_: Exception) {
        }
    }

    private fun sendWsText(client: WsClient, text: String) {
        try {
            val bytes = text.toByteArray(StandardCharsets.UTF_8)
            val frame = ByteArrayOutputStream()
            frame.write(0x81)
            when {
                bytes.size <= 125 -> frame.write(bytes.size)
                bytes.size <= 65535 -> {
                    frame.write(126)
                    frame.write((bytes.size shr 8) and 0xFF)
                    frame.write(bytes.size and 0xFF)
                }
                else -> {
                    frame.write(127)
                    val len = bytes.size.toLong()
                    for (i in 7 downTo 0) frame.write(((len shr (i * 8)) and 0xFF).toInt())
                }
            }
            frame.write(bytes)
            synchronized(client.out) {
                client.out.write(frame.toByteArray())
                client.out.flush()
            }
        } catch (_: Exception) {
        }
    }

    private fun broadcastWs(roomId: String, type: String, payload: JSONObject) {
        val msg = JSONObject().apply {
            put("type", type)
            put("roomId", roomId)
            put("timestamp", System.currentTimeMillis())
            put("payload", payload)
        }.toString()
        roomSockets[roomId]?.forEach { sendWsText(it, msg) }
    }

    private fun randomCode(len: Int = 6): String {
        val chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
        return (1..len).map { chars.random() }.joinToString("")
    }

    private fun routeHttp(method: String, path: String, bodyStr: String, participantId: String): Pair<Int, String> {
        if (method == "OPTIONS") return 200 to "{}"
        if (path == "/health" && method == "GET") {
            return 200 to JSONObject().put("status", "ok").put("service", "ai-study-room-mobile-host").toString()
        }
        if (path == "/api/ai/capabilities" && method == "GET") {
            return 200 to JSONObject().put("openai", false).put("gemini", false).toString()
        }

        if (path == "/api/rooms" && method == "POST") {
            val req = JSONObject(bodyStr)
            val owner = req.getJSONObject("owner")
            val roomId = randomCode(6)
            val passkey = req.optString("passkey", "").ifBlank { randomCode(6) }.uppercase()
            val now = System.currentTimeMillis()
            val ownerObj = JSONObject().apply {
                put("participantId", owner.getString("participantId"))
                put("displayName", owner.getString("displayName"))
                put("avatar", owner.optString("avatar", "🧑‍💻"))
                put("role", "owner")
                put("isOperator", true)
                put("aiProvider", owner.optString("aiProvider", "chatgpt"))
                put("isReady", true)
                put("isConnected", true)
                put("answerStatus", "not_started")
                put("joinedAt", now)
            }
            val state = JSONObject().apply {
                put("roomId", roomId)
                put("sessionId", "mob_${roomId}_$now")
                put("name", req.getString("name"))
                put("topic", req.getString("topic"))
                put("difficulty", req.optString("difficulty", "intermediate"))
                put("maxParticipants", req.optInt("maxParticipants", 6))
                put("questionTimerSeconds", req.optInt("questionTimerSeconds", 180))
                put("interviewMode", req.optString("interviewMode", "technical"))
                put("allowLateSubmissions", false)
                put("revealAnswersEarly", false)
                put("isLocked", false)
                put("ownerId", owner.getString("participantId"))
                put("activeOperatorId", owner.getString("participantId"))
                put("status", "lobby")
                put("currentQuestionNumber", 0)
                put("participants", JSONArray().put(ownerObj))
                put("questions", JSONArray())
                put("answers", JSONArray())
                put("evaluations", JSONArray())
                put("leaderboard", JSONArray())
                put("weakTopics", JSONArray())
                put("pendingOperatorTransfer", JSONObject.NULL)
                put("createdAt", now)
                put("updatedAt", now)
            }
            rooms[roomId] = state
            roomPasskeys[roomId] = passkey
            return 201 to JSONObject().apply {
                put("roomId", roomId)
                put("passkey", passkey)
                put("token", "mob_tok_${owner.getString("participantId")}")
                put("state", state)
            }.toString()
        }

        if (path == "/api/rooms/join" && method == "POST") {
            val req = JSONObject(bodyStr)
            val roomId = req.getString("roomId").trim().uppercase()
            val passkey = req.getString("passkey").trim().uppercase()
            val state = rooms[roomId] ?: return 404 to JSONObject().put("error", "Room not found.").toString()
            if (roomPasskeys[roomId] != passkey) {
                return 401 to JSONObject().put("error", "Invalid room passkey.").toString()
            }
            if (state.optBoolean("isLocked")) {
                return 403 to JSONObject().put("error", "Room is locked.").toString()
            }
            val p = req.getJSONObject("participant")
            val pid = p.getString("participantId")
            val participants = state.getJSONArray("participants")
            var found = false
            for (i in 0 until participants.length()) {
                val existing = participants.getJSONObject(i)
                if (existing.getString("participantId") == pid) {
                    existing.put("isConnected", true)
                    found = true
                }
            }
            if (!found) {
                participants.put(JSONObject().apply {
                    put("participantId", pid)
                    put("displayName", p.getString("displayName"))
                    put("avatar", p.optString("avatar", "🎓"))
                    put("role", "member")
                    put("isOperator", false)
                    put("aiProvider", p.optString("aiProvider", "chatgpt"))
                    put("isReady", false)
                    put("isConnected", true)
                    put("answerStatus", "not_started")
                    put("joinedAt", System.currentTimeMillis())
                })
            }
            broadcastWs(roomId, "PARTICIPANT_JOINED", JSONObject().put("participants", participants))
            return 200 to JSONObject().apply {
                put("roomId", roomId)
                put("token", "mob_tok_$pid")
                put("state", state)
            }.toString()
        }

        val parts = path.removePrefix("/api/rooms/").split("/")
        val roomId = parts.getOrNull(0)?.uppercase() ?: return 404 to JSONObject().put("error", "Not found").toString()
        val sub = parts.getOrNull(1) ?: ""
        val state = rooms[roomId] ?: return 404 to JSONObject().put("error", "Room not found").toString()

        if (sub.isEmpty() && method == "GET") {
            return 200 to JSONObject().put("state", state).toString()
        }
        if (sub == "start" && method == "POST") {
            if (state.getJSONArray("participants").length() < 2) {
                return 400 to JSONObject().put("error", "At least 2 participants are required.").toString()
            }
            state.put("status", "in_progress")
            broadcastWs(roomId, "ROOM_UPDATED", JSONObject().put("state", state))
            return 200 to JSONObject().put("ok", true).put("state", state).toString()
        }
        if (sub == "question" && method == "POST") {
            val req = JSONObject(bodyStr)
            val now = System.currentTimeMillis()
            val qNum = req.optInt("question_number", state.optInt("currentQuestionNumber") + 1)
            val limit = req.optInt("time_limit_seconds", state.optInt("questionTimerSeconds", 180))
            val qObj = JSONObject().apply {
                put("questionId", "q_${roomId}_${qNum}_$now")
                put("sessionId", state.getString("sessionId"))
                put("roomId", roomId)
                put("questionNumber", qNum)
                put("topic", req.optString("topic", state.getString("topic")))
                put("difficulty", req.optString("difficulty", state.getString("difficulty")))
                put("questionText", req.getString("question"))
                put("expectedConcepts", req.optJSONArray("expected_concepts") ?: JSONArray())
                put("maxMarks", req.optInt("max_marks", 10))
                put("timeLimitSeconds", limit)
                put("publishedBy", participantId)
                put("publishedAt", now)
                put("deadlineAt", now + limit * 1000L)
            }
            state.getJSONArray("questions").put(qObj)
            state.put("currentQuestionNumber", qNum)
            state.put("status", "collecting_answers")
            val participants = state.getJSONArray("participants")
            for (i in 0 until participants.length()) {
                participants.getJSONObject(i).put("answerStatus", "not_started")
            }
            broadcastWs(roomId, "QUESTION_PUBLISHED", JSONObject().put("question", qObj).put("participants", participants))
            return 200 to JSONObject().put("ok", true).put("state", state).toString()
        }
        if (sub == "answer" && method == "POST") {
            val req = JSONObject(bodyStr)
            val qId = req.getString("questionId")
            val ansText = req.getString("answerText")
            val answers = state.getJSONArray("answers")
            for (i in 0 until answers.length()) {
                val a = answers.getJSONObject(i)
                if (a.getString("questionId") == qId && a.getString("participantId") == participantId) {
                    return 409 to JSONObject().put("error", "Duplicate answer submission is not allowed.").toString()
                }
            }
            val now = System.currentTimeMillis()
            answers.put(JSONObject().apply {
                put("answerId", "ans_${qId}_$participantId")
                put("roomId", roomId)
                put("questionId", qId)
                put("participantId", participantId)
                put("answerText", ansText)
                put("submittedAt", now)
                put("isLate", false)
            })
            val participants = state.getJSONArray("participants")
            var allDone = true
            for (i in 0 until participants.length()) {
                val p = participants.getJSONObject(i)
                if (p.getString("participantId") == participantId) {
                    p.put("answerStatus", "submitted")
                }
                if (p.optString("answerStatus") != "submitted") allDone = false
            }
            if (allDone) state.put("status", "evaluating")
            broadcastWs(roomId, "ANSWER_SUBMITTED", JSONObject().put("participants", participants))
            if (allDone) broadcastWs(roomId, "ALL_ANSWERS_RECEIVED", JSONObject().put("questionId", qId))
            return 200 to JSONObject().put("ok", true).put("state", state).toString()
        }
        if (sub == "evaluation" && method == "POST") {
            val req = JSONObject(bodyStr)
            val qId = req.getString("questionId")
            val resultsIn = req.getJSONArray("results")
            val resultsOut = JSONArray()
            for (i in 0 until resultsIn.length()) {
                val r = resultsIn.getJSONObject(i)
                resultsOut.put(JSONObject().apply {
                    put("participantId", r.optString("participant_id", r.optString("participantId")))
                    put("score", r.getDouble("score"))
                    put("maxScore", r.optDouble("max_score", r.optDouble("maxScore", 10.0)))
                    put("correctPoints", r.optJSONArray("correct_points") ?: JSONArray())
                    put("mistakes", r.optJSONArray("mistakes") ?: JSONArray())
                    put("improvements", r.optJSONArray("improvements") ?: JSONArray())
                    put("modelAnswer", r.optString("model_answer", ""))
                    put("feedback", r.optString("feedback", ""))
                })
            }
            val evObj = JSONObject().apply {
                put("evaluationId", "eval_$qId")
                put("roomId", roomId)
                put("questionId", qId)
                put("questionNumber", req.optInt("question_number", state.optInt("currentQuestionNumber")))
                put("results", resultsOut)
                put("nextQuestionSuggestion", req.optString("next_question_suggestion", ""))
                put("approvedBy", participantId)
                put("publishedAt", System.currentTimeMillis())
            }
            state.getJSONArray("evaluations").put(evObj)
            state.put("status", "in_progress")
            broadcastWs(roomId, "EVALUATION_PUBLISHED", JSONObject().apply {
                put("evaluation", evObj)
                put("answers", state.getJSONArray("answers"))
            })
            return 200 to JSONObject().put("ok", true).put("state", state).toString()
        }

        return 404 to JSONObject().put("error", "Unknown route").toString()
    }
}

