import React, { useState, useEffect, useRef } from "react";
import { db } from "./firebase";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import {
  MessageSquare,
  Video,
  Users,
  Trophy,
  Copy,
  Check,
  ArrowRight,
  Crown,
  Sparkles,
  LogOut,
} from "lucide-react";

const CHOICES = [
  {
    name: "Миро",
    color: "bg-blue-500",
    hover: "hover:bg-blue-400",
    border: "border-blue-800",
    text: "text-blue-950",
    badge: "bg-blue-100 text-blue-700",
    emoji: "🧢",
  },
  {
    name: "Неви",
    color: "bg-pink-500",
    hover: "hover:bg-pink-400",
    border: "border-pink-800",
    text: "text-pink-950",
    badge: "bg-pink-100 text-pink-700",
    emoji: "💖",
  },
  {
    name: "Ели",
    color: "bg-amber-400",
    hover: "hover:bg-amber-300",
    border: "border-amber-700",
    text: "text-amber-950",
    badge: "bg-amber-100 text-amber-800",
    emoji: "✨",
  },
  {
    name: "Живо",
    color: "bg-emerald-500",
    hover: "hover:bg-emerald-400",
    border: "border-emerald-800",
    text: "text-emerald-950",
    badge: "bg-emerald-100 text-emerald-800",
    emoji: "🐸",
  },
];

const AVATARS = ["😎", "🤪", "🔥", "🦊", "🐼", "🚀", "👾", "🦄", "🐸", "🍕"];

function getOrCreatePlayerId() {
  let id = localStorage.getItem("who_was_it_player_id");
  if (!id) {
    id = "p_" + Math.random().toString(36).substring(2, 10);
    localStorage.setItem("who_was_it_player_id", id);
  }
  return id;
}

function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export default function App() {
  const [screen, setScreen] = useState("home"); // home | pick-category | join-code | join-name | host | player
  const [roomCode, setRoomCode] = useState("");
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [playerName, setPlayerName] = useState("");
  const [roomData, setRoomData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const playerId = useRef(getOrCreatePlayerId()).current;

  // Listen to active room changes in real time
  useEffect(() => {
    if (!roomCode || (screen !== "host" && screen !== "player")) return;
    const roomRef = doc(db, "rooms", roomCode);
    const unsub = onSnapshot(roomRef, (snap) => {
      if (snap.exists()) {
        setRoomData(snap.data());
      }
    });
    return () => unsub();
  }, [roomCode, screen]);

  // Host auto-reveals when everyone in the room has answered
  useEffect(() => {
    if (screen !== "host" || !roomData || roomData.status !== "question") return;
    const playersObj = roomData.players || {};
    const playerIds = Object.keys(playersObj);
    if (playerIds.length === 0) return;

    const allAnswered = playerIds.every(
      (id) => playersObj[id].currentAnswer && playersObj[id].currentAnswer !== ""
    );

    if (allAnswered) {
      revealRound();
    }
  }, [roomData, screen]);

  async function createGame(category) {
    setError("");
    setLoading(true);
    try {
      const q = query(
        collection(db, "questions"),
        where("category", "==", category)
      );
      const snapshot = await getDocs(q);
      const fetched = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));

      if (fetched.length === 0) {
        setError(
          `No "${category}" questions found in Firestore yet. Add some to your "questions" collection first!`
        );
        setLoading(false);
        return;
      }

      // Shuffle and take up to 10 questions
      const shuffled = [...fetched].sort(() => Math.random() - 0.5).slice(0, 10);
      const code = generateRoomCode();

      const newRoom = {
        code,
        category,
        status: "lobby", // lobby | question | reveal | finished
        currentRound: 0,
        questions: shuffled,
        players: {},
        createdAt: Date.now(),
      };

      await setDoc(doc(db, "rooms", code), newRoom);
      setRoomCode(code);
      setRoomData(newRoom);
      setScreen("host");
    } catch (err) {
      console.error(err);
      setError("Failed to create game: " + err.message);
    } finally {
      setLoading(false);
    }
  }

  async function verifyCode(e) {
    e.preventDefault();
    setError("");
    const code = joinCodeInput.trim().toUpperCase();
    if (!code) return;
    setLoading(true);
    try {
      const snap = await getDoc(doc(db, "rooms", code));
      if (!snap.exists()) {
        setError("Room not found! Double-check the 4-letter code.");
        setLoading(false);
        return;
      }
      setRoomCode(code);
      setScreen("join-name");
    } catch (err) {
      setError("Error checking room: " + err.message);
    } finally {
      setLoading(false);
    }
  }

  async function joinRoomWithName(e) {
    e.preventDefault();
    const cleanName = playerName.trim();
    if (!cleanName) return;
    setError("");
    setLoading(true);
    try {
      const avatar = AVATARS[Math.floor(Math.random() * AVATARS.length)];
      const roomRef = doc(db, "rooms", roomCode);
      await updateDoc(roomRef, {
        [`players.${playerId}`]: {
          name: cleanName,
          avatar,
          score: 0,
          currentAnswer: "",
        },
      });
      setScreen("player");
    } catch (err) {
      setError("Could not join room: " + err.message);
    } finally {
      setLoading(false);
    }
  }

  async function startGame() {
    if (!roomData) return;
    await updateDoc(doc(db, "rooms", roomCode), {
      status: "question",
      currentRound: 0,
    });
  }

  async function submitAnswer(choiceName) {
    if (!roomData || roomData.status !== "question") return;
    const me = roomData.players?.[playerId];
    if (!me || me.currentAnswer) return;

    await updateDoc(doc(db, "rooms", roomCode), {
      [`players.${playerId}.currentAnswer`]: choiceName,
    });
  }

  async function revealRound() {
    const currentQ = roomData.questions[roomData.currentRound];
    const updatedPlayers = { ...(roomData.players || {}) };

    Object.keys(updatedPlayers).forEach((id) => {
      if (updatedPlayers[id].currentAnswer === currentQ.answer) {
        updatedPlayers[id] = {
          ...updatedPlayers[id],
          score: (updatedPlayers[id].score || 0) + 10,
        };
      }
    });

    await updateDoc(doc(db, "rooms", roomCode), {
      status: "reveal",
      players: updatedPlayers,
    });
  }

  async function nextRound() {
    const nextIdx = roomData.currentRound + 1;
    if (nextIdx >= roomData.questions.length) {
      await updateDoc(doc(db, "rooms", roomCode), { status: "finished" });
      return;
    }

    const clearedPlayers = { ...(roomData.players || {}) };
    Object.keys(clearedPlayers).forEach((id) => {
      clearedPlayers[id] = { ...clearedPlayers[id], currentAnswer: "" };
    });

    await updateDoc(doc(db, "rooms", roomCode), {
      status: "question",
      currentRound: nextIdx,
      players: clearedPlayers,
    });
  }

  function leaveToHome() {
    setRoomCode("");
    setRoomData(null);
    setJoinCodeInput("");
    setError("");
    setScreen("home");
  }

  function copyCode() {
    navigator.clipboard.writeText(roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const playersList = Object.entries(roomData?.players || {}).map(
    ([id, p]) => ({ id, ...p })
  );
  const leaderboard = [...playersList].sort((a, b) => b.score - a.score);
  const currentQuestion = roomData?.questions?.[roomData.currentRound];
  const answeredCount = playersList.filter((p) => p.currentAnswer).length;

  return (
    <div className="min-h-screen bg-[#120b29] text-white font-sans relative overflow-x-hidden selection:bg-pink-500 selection:text-white">
      {/* Decorative glowing blobs */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-fuchsia-600/30 rounded-full blur-3xl" />
        <div className="absolute top-1/3 -right-24 w-96 h-96 bg-cyan-500/25 rounded-full blur-3xl" />
        <div className="absolute -bottom-24 left-1/3 w-96 h-96 bg-amber-500/20 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 max-w-6xl mx-auto px-4 py-8 min-h-screen flex flex-col">
        {/* Top bar */}
        <header className="flex items-center justify-between mb-8">
          <button
            onClick={leaveToHome}
            className="flex items-center gap-2 text-2xl font-black tracking-tight hover:scale-105 transition"
          >
            <span className="bg-gradient-to-r from-pink-400 via-amber-300 to-cyan-300 bg-clip-text text-transparent">
              WHO WAS IT?
            </span>
            <Sparkles className="w-6 h-6 text-amber-300" />
          </button>

          {roomCode && (screen === "host" || screen === "player") && (
            <button
              onClick={leaveToHome}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-sm font-bold border border-white/20 transition"
            >
              <LogOut className="w-4 h-4" /> Leave
            </button>
          )}
        </header>

        {error && (
          <div className="mb-6 p-4 rounded-2xl bg-red-500/20 border-2 border-red-400 text-red-100 font-bold text-center">
            {error}
          </div>
        )}

        {/* HOME SCREEN */}
        {screen === "home" && (
          <main className="flex-1 flex flex-col items-center justify-center text-center">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 border border-white/20 text-amber-300 font-bold text-sm mb-6">
              🎉 Friends Edition • 10 Rounds • No Timer
            </div>
            <h1 className="text-5xl sm:text-6xl font-black tracking-tight mb-4 leading-tight">
              Кой го каза? <br />
              <span className="text-pink-400">Миро</span>,{" "}
              <span className="text-amber-300">Неви</span>,{" "}
              <span className="text-cyan-300">Ели</span> или{" "}
              <span className="text-emerald-400">Живо</span>?
            </h1>
            <p className="text-purple-200/80 text-lg max-w-md mb-10">
              Create a room on the main screen or join with a code from your
              phone. No login needed!
            </p>

            <div className="grid sm:grid-cols-2 gap-5 w-full max-w-lg">
              <button
                onClick={() => {
                  setError("");
                  setScreen("pick-category");
                }}
                className="p-6 rounded-3xl bg-pink-500 hover:bg-pink-400 border-b-8 border-pink-800 active:border-b-0 active:translate-y-2 transition font-black text-2xl flex flex-col items-center gap-3 shadow-2xl"
              >
                <Crown className="w-10 h-10" />
                Create a Game
              </button>

              <button
                onClick={() => {
                  setError("");
                  setScreen("join-code");
                }}
                className="p-6 rounded-3xl bg-cyan-500 hover:bg-cyan-400 border-b-8 border-cyan-800 active:border-b-0 active:translate-y-2 transition font-black text-2xl flex flex-col items-center gap-3 shadow-2xl"
              >
                <Users className="w-10 h-10" />
                Join a Game
              </button>
            </div>
          </main>
        )}

        {/* PICK CATEGORY */}
        {screen === "pick-category" && (
          <main className="flex-1 flex flex-col items-center justify-center text-center">
            <h2 className="text-4xl font-black mb-8">Pick a Category</h2>
            <div className="grid sm:grid-cols-2 gap-6 w-full max-w-xl">
              <button
                disabled={loading}
                onClick={() => createGame("text")}
                className="p-8 rounded-3xl bg-amber-400 hover:bg-amber-300 text-amber-950 border-b-8 border-amber-700 active:border-b-0 active:translate-y-2 transition flex flex-col items-center gap-4 font-black text-2xl disabled:opacity-60"
              >
                <MessageSquare className="w-12 h-12" />
                Who sent the text?
              </button>

              <button
                disabled={loading}
                onClick={() => createGame("video")}
                className="p-8 rounded-3xl bg-emerald-400 hover:bg-emerald-300 text-emerald-950 border-b-8 border-emerald-700 active:border-b-0 active:translate-y-2 transition flex flex-col items-center gap-4 font-black text-2xl disabled:opacity-60"
              >
                <Video className="w-12 h-12" />
                Who reposted the video?
              </button>
            </div>
            <button
              onClick={leaveToHome}
              className="mt-8 text-purple-200 hover:text-white font-bold underline"
            >
              ← Back
            </button>
          </main>
        )}

        {/* JOIN CODE */}
        {screen === "join-code" && (
          <main className="flex-1 flex flex-col items-center justify-center">
            <form
              onSubmit={verifyCode}
              className="w-full max-w-md bg-white/10 backdrop-blur-md p-8 rounded-3xl border-2 border-white/20 text-center"
            >
              <h2 className="text-3xl font-black mb-2">Enter Game Code</h2>
              <p className="text-purple-200 mb-6">
                Type the 4-letter code on the host's screen
              </p>
              <input
                type="text"
                maxLength={6}
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="ABCD"
                className="w-full text-center text-4xl font-black tracking-widest uppercase py-4 rounded-2xl bg-black/40 border-2 border-cyan-400 focus:outline-none focus:ring-4 focus:ring-cyan-400/40 mb-6"
              />
              <button
                type="submit"
                disabled={loading || !joinCodeInput.trim()}
                className="w-full py-4 rounded-2xl bg-cyan-500 hover:bg-cyan-400 border-b-4 border-cyan-800 font-black text-xl transition disabled:opacity-50"
              >
                {loading ? "Checking..." : "Next →"}
              </button>
            </form>
          </main>
        )}

        {/* JOIN NAME */}
        {screen === "join-name" && (
          <main className="flex-1 flex flex-col items-center justify-center">
            <form
              onSubmit={joinRoomWithName}
              className="w-full max-w-md bg-white/10 backdrop-blur-md p-8 rounded-3xl border-2 border-white/20 text-center"
            >
              <div className="inline-block px-4 py-1 rounded-full bg-cyan-500/20 border border-cyan-400 text-cyan-200 font-black mb-4">
                ROOM: {roomCode}
              </div>
              <h2 className="text-3xl font-black mb-6">What's your name?</h2>
              <input
                type="text"
                maxLength={20}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Your nickname..."
                className="w-full text-center text-2xl font-bold py-4 rounded-2xl bg-black/40 border-2 border-pink-400 focus:outline-none focus:ring-4 focus:ring-pink-400/40 mb-6"
              />
              <button
                type="submit"
                disabled={loading || !playerName.trim()}
                className="w-full py-4 rounded-2xl bg-pink-500 hover:bg-pink-400 border-b-4 border-pink-800 font-black text-xl transition disabled:opacity-50"
              >
                {loading ? "Joining..." : "Join Game! 🚀"}
              </button>
            </form>
          </main>
        )}

        {/* HOST VIEW */}
        {screen === "host" && roomData && (
          <main className="flex-1 flex flex-col">
            {roomData.status === "lobby" && (
              <div className="flex-1 flex flex-col items-center justify-center text-center">
                <p className="text-purple-200 font-bold uppercase tracking-wider mb-2">
                  Join with code:
                </p>
                <div className="flex items-center gap-3 bg-white text-[#120b29] px-8 py-4 rounded-3xl border-b-8 border-purple-300 shadow-2xl mb-8">
                  <span className="text-6xl font-black tracking-[0.2em]">
                    {roomCode}
                  </span>
                  <button
                    onClick={copyCode}
                    className="p-2 rounded-xl bg-purple-100 hover:bg-purple-200 transition"
                    title="Copy code"
                  >
                    {copied ? (
                      <Check className="w-6 h-6 text-emerald-600" />
                    ) : (
                      <Copy className="w-6 h-6 text-purple-700" />
                    )}
                  </button>
                </div>

                <div className="w-full max-w-xl bg-white/10 rounded-3xl p-6 border-2 border-white/15 mb-8">
                  <div className="flex items-center justify-center gap-2 font-bold text-lg mb-4 text-amber-300">
                    <Users className="w-5 h-5" />
                    Players ({playersList.length})
                  </div>
                  {playersList.length === 0 ? (
                    <p className="text-purple-200/70">
                      Waiting for friends to join...
                    </p>
                  ) : (
                    <div className="flex flex-wrap justify-center gap-3">
                      {playersList.map((p) => (
                        <div
                          key={p.id}
                          className="px-4 py-2 rounded-2xl bg-white/15 border border-white/25 font-bold text-lg flex items-center gap-2"
                        >
                          <span>{p.avatar}</span>
                          <span>{p.name}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  disabled={playersList.length === 0}
                  onClick={startGame}
                  className="px-10 py-4 rounded-3xl bg-emerald-500 hover:bg-emerald-400 border-b-8 border-emerald-800 active:border-b-0 active:translate-y-2 transition font-black text-2xl disabled:opacity-40"
                >
                  Start Game ({roomData.questions.length} Rounds)
                </button>
              </div>
            )}

           {(roomData.status === "question" || roomData.status === "reveal") &&
              currentQuestion && (
                <div className="flex-1 flex flex-col">
                  <div className="w-full flex items-center justify-between mb-4">
                    <span className="px-4 py-1.5 rounded-full bg-white/15 font-black text-amber-300">
                      Round {roomData.currentRound + 1} /{" "}
                      {roomData.questions.length}
                    </span>
                    <span className="px-4 py-1.5 rounded-full bg-white/15 font-bold">
                      Answered: {answeredCount} / {playersList.length}
                    </span>
                  </div>

                  {/* Side-by-side layout on large screens, stacked on small screens */}
                  <div
                    className={`flex-1 flex gap-8 items-center justify-center ${
                      currentQuestion.category === "video"
                        ? "flex-col lg:flex-row"
                        : "flex-col"
                    }`}
                  >
                    {/* LEFT: Content card — hugs the video tightly */}
                    <div
                      className={`bg-white/10 backdrop-blur-md border-2 border-white/20 rounded-3xl p-3 sm:p-4 text-center flex flex-col items-center justify-center ${
                        currentQuestion.category === "video"
                          ? "w-fit max-w-full"
                          : "w-full"
                      }`}
                    >
                      {currentQuestion.category === "text" ? (
                        <p className="text-3xl sm:text-4xl font-black whitespace-pre-wrap leading-snug py-6 px-4">
                          “{currentQuestion.content}”
                        </p>
                      ) : (
                        <div className="flex flex-col items-center">
                          <video
                            key={currentQuestion.content}
                            src={currentQuestion.content}
                            controls
                            playsInline
                            style={{
                              maxHeight: "72vh",
                              maxWidth: "100%",
                              width: "auto",
                              height: "auto",
                            }}
                            className="object-contain rounded-2xl border-4 border-white/20 shadow-2xl bg-black"
                          />
                          <p className="text-sm text-purple-200 mt-2">
                            Press Play to watch with audio (you can replay anytime)
                          </p>
                        </div>
                      )}
                    </div>

                    {/* RIGHT: Answers / Reveal panel */}
                    <div className="w-full lg:w-auto flex flex-col items-center justify-center">
                      {roomData.status === "reveal" ? (
                        <div className="w-full flex flex-col items-center">
                          <div className="w-full max-w-md mb-5 px-8 py-4 rounded-3xl bg-emerald-500 border-b-4 border-emerald-800 text-center">
                            <p className="text-sm uppercase font-bold tracking-wider text-emerald-950">
                              Correct Answer
                            </p>
                            <p className="text-4xl font-black text-white">
                              {currentQuestion.answer}
                            </p>
                          </div>

                          <div className="flex flex-wrap justify-center gap-3 mb-6">
                            {playersList.map((p) => {
                              const right =
                                p.currentAnswer === currentQuestion.answer;
                              return (
                                <div
                                  key={p.id}
                                  className={`px-4 py-2 rounded-2xl font-bold border-2 ${
                                    right
                                      ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                                      : "bg-red-500/20 border-red-400 text-red-200"
                                  }`}
                                >
                                  {p.avatar} {p.name}:{" "}
                                  {right ? "+10 pts!" : p.currentAnswer || "—"}
                                </div>
                              );
                            })}
                          </div>

                          <button
                            onClick={nextRound}
                            className="px-8 py-4 rounded-2xl bg-amber-400 hover:bg-amber-300 text-amber-950 border-b-4 border-amber-700 font-black text-xl flex items-center gap-2 transition"
                          >
                            {roomData.currentRound + 1 >=
                            roomData.questions.length
                              ? "See Final Results"
                              : "Next Round"}
                            <ArrowRight className="w-6 h-6" />
                          </button>
                        </div>
                      ) : (
                        <div
                          className={`grid gap-4 w-full ${
                            currentQuestion.category === "video"
                              ? "grid-cols-1 sm:min-w-[260px]"
                              : "grid-cols-2 max-w-2xl"
                          }`}
                        >
                          {CHOICES.map((c) => (
                            <div
                              key={c.name}
                              className={`p-5 rounded-2xl ${c.color} border-b-4 ${c.border} font-black text-2xl text-center flex items-center justify-center gap-2`}
                            >
                              <span>{c.emoji}</span>
                              <span>{c.name}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

            {roomData.status === "finished" && (
              <div className="flex-1 flex flex-col items-center justify-center text-center">
                <Trophy className="w-20 h-20 text-amber-300 mb-4" />
                <h2 className="text-5xl font-black mb-8">Final Leaderboard</h2>
                <div className="w-full max-w-md space-y-3 mb-8">
                  {leaderboard.map((p, idx) => (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between p-4 rounded-2xl font-black text-xl border-2 ${
                        idx === 0
                          ? "bg-amber-400 text-amber-950 border-amber-600 scale-105"
                          : "bg-white/10 border-white/20"
                      }`}
                    >
                      <span>
                        #{idx + 1} {p.avatar} {p.name}
                      </span>
                      <span>{p.score} pts</span>
                    </div>
                  ))}
                </div>
                <button
                  onClick={leaveToHome}
                  className="px-8 py-4 rounded-2xl bg-pink-500 hover:bg-pink-400 border-b-4 border-pink-800 font-black text-xl"
                >
                  Play Again
                </button>
              </div>
            )}
          </main>
        )}

        {/* PLAYER VIEW */}
        {screen === "player" && roomData && (
          <main className="flex-1 flex flex-col items-center justify-center text-center">
            {roomData.status === "lobby" && (
              <div>
                <div className="text-6xl mb-4">
                  {roomData.players?.[playerId]?.avatar || "🎉"}
                </div>
                <h2 className="text-4xl font-black mb-2">You're in!</h2>
                <p className="text-purple-200 text-lg">
                  Look at the host's screen and wait for the game to start.
                </p>
              </div>
            )}

            {roomData.status === "question" && (
              <div className="w-full max-w-md">
                <p className="text-amber-300 font-black mb-2">
                  Round {roomData.currentRound + 1} /{" "}
                  {roomData.questions.length}
                </p>
                {roomData.players?.[playerId]?.currentAnswer ? (
                  <div className="p-8 rounded-3xl bg-white/10 border-2 border-white/20">
                    <div className="text-5xl mb-3">⏳</div>
                    <h2 className="text-3xl font-black mb-2">Answer Locked!</h2>
                    <p className="text-purple-200">
                      You picked:{" "}
                      <span className="text-white font-black">
                        {roomData.players[playerId].currentAnswer}
                      </span>
                    </p>
                    <p className="text-sm text-purple-300 mt-4">
                      Waiting for everyone else...
                    </p>
                  </div>
                ) : (
                  <>
                    <h2 className="text-3xl font-black mb-6">Who was it?</h2>
                    <div className="grid grid-cols-1 gap-4">
                      {CHOICES.map((c) => (
                        <button
                          key={c.name}
                          onClick={() => submitAnswer(c.name)}
                          className={`p-5 rounded-3xl ${c.color} ${c.hover} border-b-8 ${c.border} active:border-b-0 active:translate-y-2 transition font-black text-3xl flex items-center justify-center gap-3`}
                        >
                          <span>{c.emoji}</span>
                          <span>{c.name}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {roomData.status === "reveal" && currentQuestion && (
              <div className="p-8 rounded-3xl bg-white/10 border-2 border-white/20 w-full max-w-md">
                {roomData.players?.[playerId]?.currentAnswer ===
                currentQuestion.answer ? (
                  <>
                    <div className="text-6xl mb-3">🎉</div>
                    <h2 className="text-4xl font-black text-emerald-400 mb-2">
                      +10 Points!
                    </h2>
                    <p className="text-purple-100 font-bold">
                      Total score: {roomData.players?.[playerId]?.score || 0} pts
                    </p>
                  </>
                ) : (
                  <>
                    <div className="text-6xl mb-3">😅</div>
                    <h2 className="text-3xl font-black text-pink-400 mb-2">
                      Nope! It was {currentQuestion.answer}
                    </h2>
                    <p className="text-purple-100 font-bold">
                      Total score: {roomData.players?.[playerId]?.score || 0} pts
                    </p>
                  </>
                )}
              </div>
            )}

            {roomData.status === "finished" && (
              <div className="p-8 rounded-3xl bg-white/10 border-2 border-white/20 w-full max-w-md">
                <Trophy className="w-16 h-16 text-amber-300 mx-auto mb-3" />
                <h2 className="text-4xl font-black mb-2">Game Over!</h2>
                <p className="text-2xl font-black text-amber-300 mb-6">
                  Your Score: {roomData.players?.[playerId]?.score || 0} pts
                </p>
                <button
                  onClick={leaveToHome}
                  className="w-full py-4 rounded-2xl bg-cyan-500 hover:bg-cyan-400 border-b-4 border-cyan-800 font-black text-xl"
                >
                  Back to Home
                </button>
              </div>
            )}
          </main>
        )}
      </div>
    </div>
  );
}
