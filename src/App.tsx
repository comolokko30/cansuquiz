import { useState, useEffect } from "react";
import { io, Socket } from "socket.io-client";
import { QRCodeSVG } from "qrcode.react";
import { motion, AnimatePresence } from "motion/react";
import { Trophy, Users, Play, ArrowRight, CheckCircle2, XCircle, LogIn, Sparkles, Timer } from "lucide-react";
import confetti from "canvas-confetti";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Types
interface Player {
  id: string;
  name: string;
  characterId: string;
  icon: string;
  score: number;
  lastAnswerCorrect: boolean | null;
  lastAnswerIndex: number | null;
}

interface Question {
  question: string;
  options: string[];
  correctAnswer: number;
  video?: string;
  image?: string;
}

interface GameState {
  pin: string;
  hostId: string;
  players: Player[];
  status: "lobby" | "question" | "results" | "leaderboard" | "ended";
  currentQuestionIndex: number;
  questions: Question[];
}

export default function App() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [role, setRole] = useState<"host" | "player" | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [pinInput, setPinInput] = useState("");
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null);
  const [isCharPickerOpen, setIsCharPickerOpen] = useState(false);
  const [joined, setJoined] = useState(false);
  const [answerSubmitted, setAnswerSubmitted] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ isCorrect: boolean } | null>(null);
  const [isQrEnlarged, setIsQrEnlarged] = useState(false);
  const [characterOverrides, setCharacterOverrides] = useState<Record<string, string>>({});
  const [uploadingCharId, setUploadingCharId] = useState<string | null>(null);
  const [isAddingVideoQuestion, setIsAddingVideoQuestion] = useState(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState(false);

  useEffect(() => {
    const newSocket = io();
    setSocket(newSocket);

    newSocket.on("character:images:update", (overrides: Record<string, string>) => {
      setCharacterOverrides(overrides);
    });

    newSocket.on("game:created", (state: GameState) => {
      setGameState(state);
      setRole("host");
    });

    newSocket.on("game:update", (state: GameState) => {
      setGameState(state);
      // Reset player local state on question change
      if (state.status === "question") {
        setAnswerSubmitted(null);
        setFeedback(null);
      }
    });

    newSocket.on("player:joined", (res: { success: boolean; message?: string }) => {
      if (res.success) {
        setJoined(true);
      } else {
        alert(res.message);
      }
    });

    newSocket.on("answer:confirmed", (res: { isCorrect: boolean }) => {
      setFeedback(res);
    });

    newSocket.on("game:ended", (res: { message: string }) => {
      confetti({
        particleCount: 150,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#10b981', '#34d399', '#6ee7b7']
      });
      alert(res.message);
      window.location.reload();
    });

    return () => {
      newSocket.close();
    };
  }, []);

  const createGame = () => {
    socket?.emit("host:create");
  };

  const joinGame = () => {
    if (!pinInput || !selectedCharacterId) return;
    const char = CHARACTERS.find(c => c.id === selectedCharacterId);
    if (!char) return;
    socket?.emit("player:join", { 
      pin: pinInput, 
      characterId: char.id, 
      name: char.name
    });
    setRole("player");
  };

  const startGame = () => {
    socket?.emit("host:start");
  };

  const nextStep = () => {
    socket?.emit("host:next");
  };

  const submitAnswer = (index: number) => {
    if (answerSubmitted !== null) return;
    setAnswerSubmitted(index);
    socket?.emit("player:answer", { answerIndex: index });
  };

  const CHARACTERS = [
    { id: "eda", name: "Eda", image: "/characters/eda.jpg" },
    { id: "havvanur", name: "Havva Nur", image: "/characters/havvanur.jpg" },
    { id: "yigitalp", name: "Yiğit Alp", image: "/characters/yigitalp.jpg" },
    { id: "cem", name: "Cem", image: "/characters/cem.jpg" },
    { id: "burak", name: "Burak", image: "/characters/burak.jpg" },
    { id: "beyza", name: "Beyza", image: "/characters/beyza.jpg" },
    { id: "bartug", name: "Bartuğ", image: "/characters/bartug.jpg" },
    { id: "ismet", name: "İsmet", image: "/characters/ismet.jpg" },
    { id: "elifnur", name: "Elif Nur", image: "/characters/elifnur.jpg" },
    { id: "cemal", name: "Cemal", image: "/characters/cemal.jpg" },
    { id: "esin", name: "Esin", image: "/characters/esin.jpg" },
  ].map(char => ({
    ...char,
    // Fallback to picsum if local image doesn't exist (optional, but good for dev)
    image: characterOverrides[char.id] || char.image
  }));

  const handleVideoUpload = async (file: File) => {
    setVideoUploadProgress(true);
    const formData = new FormData();
    formData.append("video", file);

    try {
      const res = await fetch("/api/upload-question-video", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) throw new Error("Video upload failed");
      const data = await res.json();
      if (data.success && gameState) {
        const newQuestion: Question = {
          question: "Cansu'nun videoda söylediği şarkı nedir?",
          options: [
            "Atiye ft. Teoman - Kal",
            "Sertab Erener - Bu Böyle",
            "Sertab Erener - Açık Adres",
            "Atiye - Sorma Halimi"
          ],
          correctAnswer: 2,
          video: data.videoUrl
        };
        const updatedQuestions = [...gameState.questions, newQuestion];
        socket?.emit("host:update:questions", updatedQuestions);
        alert("Video soru başarıyla eklendi! Yarışmanın sonuna eklendi.");
      }
    } catch (err) {
      console.error("Video upload failed", err);
      alert("Video yüklenirken bir hata oluştu.");
    } finally {
      setVideoUploadProgress(false);
    }
  };

  if (!role) {
    return (
      <div className="min-h-screen bg-emerald-600 flex flex-col items-center justify-center p-4 sm:p-6 text-white font-sans relative overflow-hidden">
        {/* Decorative elements */}
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-emerald-400/20 rounded-full blur-3xl" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-emerald-800/20 rounded-full blur-3xl" />

        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md z-10"
        >
          <div className="text-center mb-6 sm:mb-10">
            <motion.div 
              initial={{ scale: 0.8 }}
              animate={{ scale: 1 }}
              className="inline-block bg-white/20 backdrop-blur-lg p-3 sm:p-4 rounded-3xl mb-4 sm:mb-6 shadow-2xl border border-white/30 animate-float"
            >
              <Sparkles className="text-emerald-200" size={40} />
            </motion.div>
            <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight mb-2">Cansu's Quiz</h1>
            <p className="text-emerald-100 font-medium text-base sm:text-lg opacity-90 px-4">Eğlenceli bir yarışmaya hazır mısın?</p>
          </div>

          <div className="bg-white rounded-[2rem] sm:rounded-[2.5rem] p-6 sm:p-10 shadow-[0_20px_50px_rgba(0,0,0,0.2)] text-slate-800 space-y-6 sm:space-y-8">
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-widest ml-1">Oyun Kodu</label>
                <input
                  type="text"
                  placeholder="000 000"
                  className="w-full px-4 py-4 sm:px-6 sm:py-5 bg-slate-50 border-2 border-slate-100 rounded-2xl font-black text-center text-2xl sm:text-3xl focus:border-emerald-500 focus:bg-white outline-none transition-all placeholder:text-slate-200"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-widest ml-1">Karakterini Seç</label>
                <button
                  onClick={() => setIsCharPickerOpen(true)}
                  className={cn(
                    "w-full p-4 rounded-2xl border-2 transition-all flex items-center justify-between",
                    selectedCharacterId 
                      ? "bg-emerald-50 border-emerald-500" 
                      : "bg-slate-50 border-slate-100 text-slate-400"
                  )}
                >
                  {selectedCharacterId ? (
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-lg overflow-hidden border-2 border-emerald-500 shadow-sm">
                        <img 
                          src={CHARACTERS.find(c => c.id === selectedCharacterId)?.image} 
                          className="w-full h-full object-cover"
                          alt="selected"
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <span className="font-bold text-slate-800 font-serif text-xl">{CHARACTERS.find(c => c.id === selectedCharacterId)?.name}</span>
                    </div>
                  ) : (
                    <span className="font-medium">Bir karakter seçmek için dokun</span>
                  )}
                  <ArrowRight size={20} className={cn(selectedCharacterId ? "text-emerald-500" : "text-slate-300")} />
                </button>
              </div>

              <button
                onClick={joinGame}
                disabled={!pinInput || !selectedCharacterId}
                className="w-full bg-slate-900 text-white py-4 sm:py-5 rounded-2xl font-bold text-lg sm:text-xl hover:bg-black shadow-xl active:scale-[0.98] transition-all flex items-center justify-center gap-3 mt-4 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <LogIn size={24} /> Oyuna Katıl
              </button>
            </div>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-slate-100"></span>
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white px-4 text-slate-400 font-bold tracking-widest">Veya</span>
              </div>
            </div>

            <button
              onClick={createGame}
              className="w-full bg-emerald-600 text-white py-4 sm:py-5 rounded-2xl font-bold text-lg sm:text-xl hover:bg-emerald-700 shadow-lg shadow-emerald-200 active:scale-[0.98] transition-all flex items-center justify-center gap-3"
            >
              <Play size={24} /> Yeni Oyun Kur
            </button>
          </div>
        </motion.div>

        {/* Character Picker Modal */}
        <AnimatePresence>
          {isCharPickerOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-10"
              onClick={() => setIsCharPickerOpen(false)}
            >
              <motion.div
                initial={{ scale: 0.9, y: 20, opacity: 0 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                exit={{ scale: 0.9, y: 20, opacity: 0 }}
                className="bg-white w-full max-w-2xl rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="p-4 sm:p-8 border-b border-slate-100 flex justify-between items-center bg-[#f5f2ed]">
                  <div className="pr-4">
                    <h2 className="text-2xl sm:text-4xl font-serif font-bold text-[#4a4a3a] leading-tight">Karakterini Seç</h2>
                    <p className="text-[#8a8a7a] font-medium text-xs sm:text-sm italic">Seni en iyi temsil eden portreyi bul!</p>
                  </div>
                  <button 
                    onClick={() => setIsCharPickerOpen(false)}
                    className="w-8 h-8 sm:w-10 sm:h-10 bg-white rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 shadow-sm border border-slate-100 transition-colors shrink-0"
                  >
                    ✕
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 sm:p-8 custom-scrollbar bg-[#fdfcfb]">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-6">
                    {CHARACTERS.map(char => {
                      const isTaken = gameState?.players.some(p => p.characterId === char.id);
                      return (
                        <button
                          key={char.id}
                          disabled={isTaken}
                          onClick={() => {
                            setSelectedCharacterId(char.id);
                            setIsCharPickerOpen(false);
                          }}
                          className={cn(
                            "flex flex-col items-center p-1.5 sm:p-2 rounded-xl border-4 sm:border-[6px] transition-all relative group overflow-hidden",
                            selectedCharacterId === char.id 
                              ? "bg-emerald-50 border-[#d4a373] shadow-xl scale-[1.05] z-10" 
                              : "bg-white border-[#e5e5e5] hover:border-[#d4a373]/50 hover:shadow-md",
                            isTaken && "opacity-40 grayscale cursor-not-allowed"
                          )}
                        >
                          <div className="w-full aspect-[3/4] overflow-hidden rounded-sm mb-2 sm:mb-3 relative">
                            <img 
                              src={char.image} 
                              alt={char.name}
                              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                              referrerPolicy="no-referrer"
                            />
                            {/* Wooden frame inner shadow effect */}
                            <div className="absolute inset-0 shadow-[inset_0_0_20px_rgba(0,0,0,0.2)] pointer-events-none" />
                          </div>
                          <span className="text-base sm:text-lg font-serif font-bold text-[#4a4a3a] mb-1">{char.name}</span>
                          {isTaken && (
                            <div className="absolute inset-0 flex items-center justify-center bg-black/20 backdrop-blur-[1px]">
                              <div className="bg-[#4a4a3a] text-white text-[10px] font-bold px-3 py-1 rounded-full shadow-lg uppercase tracking-widest">Dolu</div>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-4 sm:p-8 bg-slate-50 border-t border-slate-100">
                  <button
                    onClick={() => setIsCharPickerOpen(false)}
                    className="w-full bg-emerald-600 text-white py-3 sm:py-4 rounded-2xl font-bold text-base sm:text-lg hover:bg-emerald-700 shadow-lg shadow-emerald-100 transition-all"
                  >
                    Tamam
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // HOST VIEW
  if (role === "host" && gameState) {
    return (
      <div className="min-h-screen bg-emerald-900 font-sans flex flex-col relative overflow-hidden">
        {/* Immersive Background */}
        <div className="absolute inset-0 z-0">
          <img 
            src="https://picsum.photos/seed/quiz/1920/1080?blur=10" 
            className="w-full h-full object-cover opacity-30"
            referrerPolicy="no-referrer"
            alt="background"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-emerald-900/80 to-emerald-950/90"></div>
        </div>

        {/* Top Bar (Kahoot Style) - Only in Lobby */}
        {gameState.status === "lobby" && (
          <div className="z-20 p-2 sm:p-6 flex justify-center">
            <div className="bg-white rounded-xl shadow-2xl flex flex-col sm:flex-row items-stretch overflow-hidden max-w-5xl w-full sm:h-24">
              <div className="flex-1 flex flex-col justify-center px-4 sm:px-8 py-3 sm:py-0 border-b sm:border-b-0 sm:border-r border-slate-100">
                <p className="text-slate-500 text-xs sm:text-sm font-bold leading-tight text-center sm:text-left">
                  <span className="text-emerald-600 font-black">Cansu's Quiz</span> adresinden <br className="hidden sm:block" />
                  veya QR kodu taratarak katıl
                </p>
              </div>
              <div className="flex-[1.5] flex flex-col justify-center items-center px-4 sm:px-8 py-3 sm:py-0 bg-slate-50/50">
                <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest mb-1">Oyun PIN'i:</p>
                <p className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tighter leading-none">
                  {gameState.pin.slice(0, 3)} {gameState.pin.slice(3)}
                </p>
              </div>
              <div 
                className="p-2 bg-white flex items-center justify-center cursor-pointer hover:bg-slate-50 transition-colors"
                onClick={() => setIsQrEnlarged(true)}
              >
                <QRCodeSVG value={`${window.location.origin}?pin=${gameState.pin}`} size={60} className="sm:w-20 sm:h-20" />
              </div>
            </div>
          </div>
        )}

        {/* Main Content */}
        <main className="flex-1 z-10 flex flex-col items-center justify-center p-4 sm:p-10 relative">
          <AnimatePresence mode="wait">
            {gameState.status === "lobby" && (
              <motion.div
                key="lobby"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="w-full h-full flex flex-col items-center justify-center"
              >
                {/* Central Logo */}
                <motion.div 
                  initial={{ y: -20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  className="mb-6 sm:mb-12 text-center flex flex-col items-center gap-4"
                >
                  <h1 className="text-5xl sm:text-8xl font-black text-white tracking-tighter drop-shadow-2xl">
                    Cansu's Quiz<span className="text-emerald-400">!</span>
                  </h1>
                </motion.div>

                {/* Waiting Banner */}
                <motion.div
                  animate={{ scale: [1, 1.02, 1] }}
                  transition={{ repeat: Infinity, duration: 3 }}
                  className="bg-emerald-600/90 backdrop-blur-md px-6 sm:px-12 py-3 sm:py-4 rounded-xl shadow-2xl border border-emerald-400/30 mb-8 sm:mb-12"
                >
                  <p className="text-white text-xl sm:text-3xl font-black tracking-tight">
                    {gameState.players.length === 0 ? "Katılımcılar bekleniyor" : "Yarışma Başlıyor!"}
                  </p>
                </motion.div>

                {/* Participants Grid */}
                <div className="w-full max-w-6xl flex flex-wrap justify-center gap-3 sm:gap-6 overflow-y-auto max-h-[30vh] sm:max-h-[40vh] p-4 custom-scrollbar">
                  {gameState.players.map((p, i) => (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.8, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        transition={{ delay: i * 0.05 }}
                        key={p.id}
                        className="bg-white/10 backdrop-blur-md px-4 py-2 sm:px-6 sm:py-3 rounded-2xl font-serif italic text-lg sm:text-2xl text-white border border-white/20 shadow-lg flex items-center gap-3 sm:gap-4"
                      >
                        <div className="w-10 h-10 sm:w-14 sm:h-14 rounded-lg overflow-hidden border-2 border-white/30">
                          <img 
                            src={CHARACTERS.find(c => c.id === p.characterId)?.image} 
                            className="w-full h-full object-cover"
                            alt="player"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                        {p.name}
                      </motion.div>
                  ))}
                </div>

                {/* Start Button (Floating Right on Desktop, Bottom on Mobile) */}
                <div className="mt-8 sm:mt-0 sm:absolute sm:right-12 sm:top-1/2 sm:-translate-y-1/2 flex flex-col items-center gap-4">
                  <label className="bg-white/10 backdrop-blur-md text-white px-6 py-3 rounded-xl font-bold text-sm hover:bg-white/20 transition-all flex items-center gap-2 border border-white/20 cursor-pointer">
                    <Play size={18} className="text-blue-400" />
                    {videoUploadProgress ? "Yükleniyor..." : "Video Soru Ekle"}
                    <input 
                      type="file" 
                      accept="video/*" 
                      className="hidden" 
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleVideoUpload(file);
                      }}
                      disabled={videoUploadProgress}
                    />
                  </label>
                  <button
                    onClick={startGame}
                    disabled={gameState.players.length === 0}
                    className="bg-white text-emerald-900 px-8 py-3 sm:px-10 sm:py-4 rounded-xl font-black text-xl sm:text-2xl shadow-2xl hover:bg-emerald-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-95 flex items-center gap-3"
                  >
                    <Play size={24} fill="currentColor" className="sm:w-7 sm:h-7" /> Başlat
                  </button>
                </div>
              </motion.div>
            )}

            {gameState.status === "question" && (
              <motion.div
                key="question"
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                className="w-full max-w-6xl space-y-6 sm:space-y-10"
              >
                <div className="bg-white p-8 sm:p-16 rounded-[2rem] sm:rounded-[3rem] shadow-2xl text-center border border-slate-100 relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-full h-2 bg-emerald-500" />
                  <div className="mb-4 sm:mb-6">
                    <span className="bg-emerald-100 text-emerald-700 px-4 py-1.5 sm:px-6 sm:py-2 rounded-full text-xs sm:text-sm font-black uppercase tracking-widest">
                      Soru {gameState.currentQuestionIndex + 1} / {gameState.questions.length}
                    </span>
                  </div>
                  
                  {gameState.questions[gameState.currentQuestionIndex].video && (
                    <div className="mb-8 rounded-2xl overflow-hidden shadow-xl border-4 border-slate-100 aspect-video bg-black">
                      <video 
                        src={gameState.questions[gameState.currentQuestionIndex].video} 
                        className="w-full h-full object-contain"
                        autoPlay
                        controls
                      />
                    </div>
                  )}

                  <h2 className="text-2xl sm:text-5xl font-extrabold text-slate-800 leading-tight">
                    {gameState.questions[gameState.currentQuestionIndex].question}
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                  {gameState.questions[gameState.currentQuestionIndex].options.map((opt, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, x: i % 2 === 0 ? -20 : 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.1 }}
                      className={cn(
                        "p-6 sm:p-10 rounded-[1.5rem] sm:rounded-[2rem] text-white font-extrabold text-xl sm:text-3xl flex items-center gap-4 sm:gap-8 shadow-xl",
                        i === 0 && "bg-rose-500",
                        i === 1 && "bg-blue-500",
                        i === 2 && "bg-amber-500",
                        i === 3 && "bg-emerald-500"
                      )}
                    >
                      <div className="w-12 h-12 sm:w-16 sm:h-16 bg-white/20 rounded-xl sm:rounded-2xl flex items-center justify-center text-2xl sm:text-3xl shrink-0">
                        {i === 0 && "▲"}
                        {i === 1 && "◆"}
                        {i === 2 && "●"}
                        {i === 3 && "■"}
                      </div>
                      {opt}
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            )}

            {gameState.status === "results" && (
              <motion.div
                key="results"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="w-full max-w-6xl space-y-8 sm:space-y-12"
              >
                <div className="text-center space-y-2 sm:space-y-4">
                  <h2 className="text-3xl sm:text-5xl font-black text-white drop-shadow-lg">Cevaplar Geldi!</h2>
                  <p className="text-emerald-200 text-lg sm:text-xl font-bold">Bakalım kimler ne demiş?</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
                  {gameState.questions[gameState.currentQuestionIndex].options.map((opt, i) => {
                    const count = gameState.players.filter(p => p.lastAnswerIndex === i).length;
                    const isCorrect = i === gameState.questions[gameState.currentQuestionIndex].correctAnswer;
                    const pickedBy = gameState.players.filter(p => p.lastAnswerIndex === i);
                    
                    return (
                      <div key={i} className="flex flex-col gap-3 sm:gap-4">
                        <div className={cn(
                          "relative h-40 sm:h-64 rounded-2xl sm:rounded-3xl flex flex-col items-center justify-end p-4 sm:p-6 overflow-hidden shadow-2xl transition-all duration-500",
                          i === 0 && "bg-rose-500",
                          i === 1 && "bg-blue-500",
                          i === 2 && "bg-amber-500",
                          i === 3 && "bg-emerald-500",
                          !isCorrect && "opacity-30 grayscale-[0.5]"
                        )}>
                          {isCorrect && (
                            <motion.div 
                              initial={{ scale: 0 }}
                              animate={{ scale: 1 }}
                              className="absolute top-2 right-2 sm:top-4 sm:right-4 bg-white text-emerald-600 rounded-full p-1.5 sm:p-2 shadow-lg"
                            >
                              <CheckCircle2 size={20} className="sm:w-6 sm:h-6" />
                            </motion.div>
                          )}
                          <motion.div 
                            initial={{ height: 0 }}
                            animate={{ height: `${(count / (gameState.players.length || 1)) * 100}%` }}
                            className="absolute bottom-0 left-0 w-full bg-white/20"
                          />
                          <span className="z-10 text-4xl sm:text-6xl font-black text-white drop-shadow-md">{count}</span>
                          <span className="z-10 text-xs sm:text-sm font-black text-white/90 uppercase tracking-widest truncate w-full text-center mt-1 sm:mt-2">
                            {opt}
                          </span>
                        </div>
                        
                        <div className="flex flex-wrap gap-2 justify-center">
                          {pickedBy.map(p => (
                            <motion.span 
                              initial={{ opacity: 0, scale: 0.5 }}
                              animate={{ opacity: 1, scale: 1 }}
                              key={p.id} 
                              className="text-[10px] sm:text-[11px] font-serif italic bg-white/20 text-white px-3 py-1 sm:px-4 sm:py-1.5 rounded-full backdrop-blur-sm border border-white/10 flex items-center gap-2"
                            >
                              <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full overflow-hidden border border-white/30">
                                <img 
                                  src={CHARACTERS.find(c => c.id === p.characterId)?.image} 
                                  className="w-full h-full object-cover"
                                  alt="p"
                                  referrerPolicy="no-referrer"
                                />
                              </div>
                              {p.name}
                            </motion.span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="bg-white/10 backdrop-blur-md p-6 sm:p-8 rounded-[2rem] sm:rounded-[2.5rem] text-center border border-white/20 max-w-2xl mx-auto">
                  <p className="text-emerald-400 font-black uppercase tracking-[0.4em] text-[10px] sm:text-xs mb-2 sm:mb-3">Doğru Yanıt</p>
                  <h3 className="text-xl sm:text-3xl font-black text-white">
                    {gameState.questions[gameState.currentQuestionIndex].options[gameState.questions[gameState.currentQuestionIndex].correctAnswer]}
                  </h3>
                </div>
              </motion.div>
            )}

            {gameState.status === "leaderboard" && (
              <motion.div
                key="leaderboard"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="w-full max-w-2xl space-y-4"
              >
                <div className="text-center space-y-1">
                  <h2 className="text-4xl font-black text-white drop-shadow-2xl flex items-center justify-center gap-3">
                    <Trophy className="text-amber-400" size={36} /> Sıralama
                  </h2>
                  <p className="text-emerald-200 text-base font-bold">Zirve yarışı kızışıyor!</p>
                </div>
                
                <div className="space-y-2 max-h-[70vh] overflow-y-auto custom-scrollbar pr-2">
                  {gameState.players
                    .sort((a, b) => b.score - a.score)
                    .map((p, i) => (
                      <motion.div
                        initial={{ x: -20, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        transition={{ delay: i * 0.05 }}
                        key={p.id}
                        className={cn(
                          "p-3 rounded-xl flex justify-between items-center border transition-all duration-300",
                          i === 0 
                            ? "bg-amber-400/20 border-amber-400/50 shadow-[0_0_15px_rgba(251,191,36,0.1)]" 
                            : "bg-white/10 border-white/10 backdrop-blur-md"
                        )}
                      >
                        <div className="flex items-center gap-4">
                          <span className={cn(
                            "text-lg font-black w-10 h-10 rounded-lg flex items-center justify-center shadow-md",
                            i === 0 ? "bg-amber-400 text-amber-950" : 
                            i === 1 ? "bg-slate-300 text-slate-800" :
                            i === 2 ? "bg-orange-400 text-orange-950" :
                            "bg-white/10 text-white/50"
                          )}>
                            {i + 1}
                          </span>
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-lg overflow-hidden border-2 border-white/20">
                              <img 
                                src={CHARACTERS.find(c => c.id === p.characterId)?.image} 
                                className="w-full h-full object-cover"
                                alt="p"
                                referrerPolicy="no-referrer"
                              />
                            </div>
                            <span className="text-xl font-serif italic text-white">{p.name}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className={cn(
                            "text-2xl font-black",
                            i === 0 ? "text-amber-400" : "text-emerald-400"
                          )}>{p.score}</span>
                          <span className="text-white/30 font-black uppercase tracking-widest text-[10px]">Puan</span>
                        </div>
                      </motion.div>
                    ))}
                </div>
              </motion.div>
            )}

            {gameState.status === "ended" && (
              <motion.div
                key="ended"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                onViewportEnter={() => {
                  confetti({
                    particleCount: 200,
                    spread: 100,
                    origin: { y: 0.6 },
                    colors: ['#10b981', '#fbbf24', '#f59e0b']
                  });
                }}
                className="text-center space-y-6 sm:space-y-10 py-4 sm:py-6"
              >
                <div className="space-y-1 sm:space-y-2">
                  <h2 className="text-4xl sm:text-6xl font-black text-white tracking-tighter drop-shadow-2xl">ŞAMPİYONLAR!</h2>
                  <p className="text-lg sm:text-xl text-emerald-100 font-bold">Harika bir performans sergilediniz.</p>
                </div>
                
                <div className="flex justify-center items-end gap-2 sm:gap-4 h-[350px] sm:h-[450px] mt-4 sm:mt-6">
                  {gameState.players
                    .sort((a, b) => b.score - a.score)
                    .slice(0, 3)
                    .map((p, i) => {
                      const rank = i + 1;
                      const delay = rank === 3 ? 1 : rank === 2 ? 3 : 5;
                      
                      return (
                        <motion.div 
                          key={p.id} 
                          initial={{ opacity: 0, y: 50 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay, duration: 0.8, type: "spring" }}
                          className={cn(
                            "flex flex-col items-center gap-3 sm:gap-6 relative",
                            i === 0 ? "order-2" : i === 1 ? "order-1" : "order-3"
                          )}
                        >
                          {/* Spotlight effect for 1st place */}
                          {i === 0 && (
                            <motion.div 
                              initial={{ opacity: 0, scale: 0 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ delay: delay + 0.5, duration: 1 }}
                              className="absolute -top-40 left-1/2 -translate-x-1/2 w-[300px] h-[600px] bg-amber-400/20 blur-[100px] rounded-full -z-10 pointer-events-none"
                            />
                          )}
                          
                          <div className="flex flex-col items-center relative z-10">
                            <motion.div 
                              initial={{ scale: 0, y: 20 }}
                              animate={{ scale: 1, y: 0 }}
                              transition={{ delay: delay + 0.6, type: "spring" }}
                              className="text-3xl sm:text-5xl mb-1 drop-shadow-xl z-20"
                            >
                              {i === 0 && "👑"}
                              {i === 1 && "🥈"}
                              {i === 2 && "🥉"}
                            </motion.div>
                            <motion.div 
                              initial={{ scale: 0 }}
                              animate={{ scale: 1 }}
                              transition={{ delay: delay + 0.3, type: "spring" }}
                              className={cn(
                                "w-16 h-20 sm:w-24 sm:h-32 rounded-xl overflow-hidden border-4 shadow-2xl mb-2 relative",
                                i === 0 ? "border-amber-400 ring-6 ring-amber-400/20" : i === 1 ? "border-slate-300" : "border-orange-500"
                              )}
                            >
                              <img 
                                src={CHARACTERS.find(c => c.id === p.characterId)?.image} 
                                className="w-full h-full object-cover"
                                alt="p"
                                referrerPolicy="no-referrer"
                              />
                              {i === 0 && (
                                <motion.div 
                                  animate={{ opacity: [0.4, 0.8, 0.4] }}
                                  transition={{ repeat: Infinity, duration: 2 }}
                                  className="absolute inset-0 bg-gradient-to-t from-amber-500/20 to-transparent"
                                />
                              )}
                            </motion.div>
                            <span className={cn(
                              "font-serif font-black text-lg sm:text-2xl text-white drop-shadow-lg",
                              i === 0 && "text-amber-300"
                            )}>
                              {p.name}
                            </span>
                          </div>

                          <motion.div 
                            initial={{ height: 0 }}
                            animate={{ height: i === 0 ? (window.innerWidth < 640 ? 150 : 250) : i === 1 ? (window.innerWidth < 640 ? 110 : 180) : (window.innerWidth < 640 ? 80 : 120) }}
                            transition={{ delay: delay + 0.1, duration: 1, ease: "easeOut" }}
                            className={cn(
                              "w-20 sm:w-40 rounded-t-[1.5rem] sm:rounded-t-[2rem] flex flex-col items-center justify-center text-white font-black text-3xl sm:text-5xl shadow-2xl relative border-t-4 border-white/20",
                              i === 0 && "bg-gradient-to-b from-amber-400 to-amber-600",
                              i === 1 && "bg-gradient-to-b from-slate-300 to-slate-500",
                              i === 2 && "bg-gradient-to-b from-orange-500 to-orange-700"
                            )}
                          >
                            <div className="flex flex-col items-center">
                              <span className="leading-none">{i + 1}</span>
                              <span className="text-xs sm:text-base mt-2 sm:mt-4 opacity-90 font-bold tracking-widest uppercase">
                                {p.score} Puan
                              </span>
                            </div>
                          </motion.div>
                        </motion.div>
                      );
                    })}
                </div>

                <button
                  onClick={() => window.location.reload()}
                  className="bg-white text-emerald-900 px-8 py-3 sm:px-12 sm:py-4 rounded-xl sm:rounded-2xl font-black text-lg sm:text-xl hover:bg-emerald-50 transition-all shadow-2xl active:scale-95"
                >
                  YENİDEN BAŞLAT
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Bottom Bar */}
        <div className="z-20 p-4 sm:p-6 flex justify-between items-center bg-black/20 backdrop-blur-md border-t border-white/10">
          <div className="flex items-center gap-4 text-white">
            <div className="bg-white/20 p-2 rounded-lg flex items-center gap-2 px-3 sm:px-4">
              <Users size={18} className="sm:w-5 sm:h-5" />
              <span className="font-black text-lg sm:text-xl">{gameState.players.length}</span>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {(gameState.status === "question" || gameState.status === "results" || gameState.status === "leaderboard") && (
              <button
                onClick={nextStep}
                className="bg-emerald-600 text-white px-4 py-2 sm:px-8 sm:py-3 rounded-xl font-bold hover:bg-emerald-700 transition-all flex items-center gap-2 sm:gap-3 shadow-xl text-sm sm:text-base"
              >
                <span className="hidden sm:inline">
                  {gameState.status === "question" ? "Sonuçları Gör" : 
                   gameState.status === "results" ? "Sıralamayı Gör" : "Sıradaki Soru"}
                </span>
                <span className="sm:hidden">
                  {gameState.status === "question" ? "Sonuçlar" : 
                   gameState.status === "results" ? "Sıralama" : "Sıradaki"}
                </span>
                <ArrowRight size={18} className="sm:w-5 sm:h-5" />
              </button>
            )}
          </div>
        </div>

        {/* QR Modal */}
        <AnimatePresence>
          {isQrEnlarged && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsQrEnlarged(false)}
              className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-10"
            >
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.8, opacity: 0 }}
                className="bg-white p-12 rounded-[3rem] shadow-2xl relative"
                onClick={(e) => e.stopPropagation()}
              >
                <button 
                  onClick={() => setIsQrEnlarged(false)}
                  className="absolute top-6 right-6 w-10 h-10 bg-slate-100 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-200 transition-colors"
                >
                  ✕
                </button>
                <div className="text-center space-y-8">
                  <h2 className="text-4xl font-black text-slate-800">Hemen Katıl!</h2>
                  <div className="p-8 bg-slate-50 rounded-[2rem] inline-block">
                    <QRCodeSVG value={`${window.location.origin}?pin=${gameState.pin}`} size={450} />
                  </div>
                  <p className="text-2xl font-bold text-slate-500">Oyun Kodu: <span className="text-emerald-600 font-black">{gameState.pin}</span></p>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // PLAYER VIEW
  if (role === "player" && joined && gameState) {
    return (
      <div className="min-h-screen bg-slate-50 font-sans flex flex-col">
        <header className="bg-white p-4 sm:p-5 flex justify-between items-center shadow-sm border-b border-slate-100">
          <div className="font-black text-xl sm:text-2xl text-emerald-600">CQ</div>
          <div className="bg-emerald-50 px-3 py-1.5 sm:px-5 sm:py-2 rounded-2xl font-serif italic text-emerald-700 border border-emerald-100 flex items-center gap-3">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg overflow-hidden border-2 border-emerald-500 shadow-sm">
              <img 
                src={CHARACTERS.find(c => c.id === gameState.players.find(p => p.id === socket?.id)?.characterId)?.image} 
                className="w-full h-full object-cover"
                alt="me"
                referrerPolicy="no-referrer"
              />
            </div>
            <span className="text-sm sm:text-lg">{gameState.players.find(p => p.id === socket?.id)?.name}</span>
          </div>
          <div className="font-black text-lg sm:text-xl text-slate-800">
            {gameState.players.find(p => p.id === socket?.id)?.score || 0}
          </div>
        </header>

        <main className="flex-1 flex flex-col items-center justify-center p-6">
          <AnimatePresence mode="wait">
            {gameState.status === "lobby" && (
              <motion.div
                key="p-lobby"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-center space-y-8"
              >
                <div className="w-32 h-32 bg-emerald-100 text-emerald-600 rounded-[2.5rem] flex items-center justify-center mx-auto shadow-xl shadow-emerald-100 animate-pulse">
                  <Users size={64} />
                </div>
                <div className="space-y-2">
                  <h2 className="text-4xl font-black text-slate-800">Hazırsın!</h2>
                  <p className="text-xl text-slate-500 font-bold">Ekranda ismini görüyor musun? Beklemede kal...</p>
                </div>
              </motion.div>
            )}

            {gameState.status === "question" && (
              <motion.div
                key="p-question"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="w-full max-w-md"
              >
                {answerSubmitted === null ? (
                  <div className="grid grid-cols-2 gap-4">
                    <button
                      onClick={() => submitAnswer(0)}
                      className="bg-rose-500 rounded-3xl flex items-center justify-center text-white shadow-xl shadow-rose-100 active:scale-90 transition-all aspect-square"
                    >
                      <span className="text-5xl sm:text-7xl">▲</span>
                    </button>
                    <button
                      onClick={() => submitAnswer(1)}
                      className="bg-blue-500 rounded-3xl flex items-center justify-center text-white shadow-xl shadow-blue-100 active:scale-90 transition-all aspect-square"
                    >
                      <span className="text-5xl sm:text-7xl">◆</span>
                    </button>
                    <button
                      onClick={() => submitAnswer(2)}
                      className="bg-amber-500 rounded-3xl flex items-center justify-center text-white shadow-xl shadow-amber-100 active:scale-90 transition-all aspect-square"
                    >
                      <span className="text-5xl sm:text-7xl">●</span>
                    </button>
                    <button
                      onClick={() => submitAnswer(3)}
                      className="bg-emerald-500 rounded-3xl flex items-center justify-center text-white shadow-xl shadow-emerald-100 active:scale-90 transition-all aspect-square"
                    >
                      <span className="text-5xl sm:text-7xl">■</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center space-y-8 py-10 bg-white rounded-[2.5rem] shadow-xl border border-slate-100 p-8">
                    <div className="relative">
                      <div className="w-24 h-24 sm:w-32 sm:h-32 border-[8px] sm:border-[12px] border-emerald-100 rounded-full"></div>
                      <div className="absolute top-0 left-0 w-24 h-24 sm:w-32 sm:h-32 border-[8px] sm:border-[12px] border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
                    </div>
                    <div className="text-center space-y-3">
                      <h2 className="text-2xl sm:text-3xl font-black text-slate-800">Cevabın Alındı!</h2>
                      <p className="text-base sm:text-lg text-slate-400 font-bold leading-tight">Diğer oyuncuların yanıtlaması bekleniyor...</p>
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {gameState.status === "results" && (
              <motion.div
                key="p-results"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="w-full max-w-md flex flex-col items-center justify-center space-y-8 py-10 bg-white rounded-[2.5rem] shadow-xl border border-slate-100 p-8"
              >
                <div className="w-24 h-24 bg-blue-100 text-blue-600 rounded-3xl flex items-center justify-center shadow-lg animate-bounce">
                  <Timer size={48} />
                </div>
                <div className="text-center space-y-3">
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-800">Sonuçlar Açıklanıyor</h2>
                  <p className="text-base sm:text-lg text-slate-400 font-bold leading-tight">Ekrana bak, doğru cevabı gör!</p>
                </div>
              </motion.div>
            )}

            {gameState.status === "leaderboard" && (
              <motion.div
                key="p-feedback"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className={cn(
                  "w-full max-w-sm p-10 sm:p-16 rounded-[2.5rem] sm:rounded-[3rem] text-white text-center shadow-2xl",
                  feedback?.isCorrect ? "bg-emerald-500 shadow-emerald-200" : "bg-rose-500 shadow-rose-200"
                )}
              >
                {feedback?.isCorrect ? (
                  <>
                    <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring" }}>
                      <CheckCircle2 size={100} className="mx-auto mb-6 sm:mb-8 sm:w-[140px] sm:h-[140px]" />
                    </motion.div>
                    <h2 className="text-3xl sm:text-5xl font-black mb-2 sm:mb-4 tracking-tight">MÜKEMMEL!</h2>
                    <p className="text-xl sm:text-2xl font-bold opacity-90">Doğru Cevap</p>
                  </>
                ) : (
                  <>
                    <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring" }}>
                      <XCircle size={100} className="mx-auto mb-6 sm:mb-8 sm:w-[140px] sm:h-[140px]" />
                    </motion.div>
                    <h2 className="text-3xl sm:text-5xl font-black mb-2 sm:mb-4 tracking-tight">ÜZGÜNÜM!</h2>
                    <p className="text-xl sm:text-2xl font-bold opacity-90">Yanlış Cevap</p>
                  </>
                )}
              </motion.div>
            )}

            {gameState.status === "ended" && (
              <motion.div
                key="p-ended"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-center space-y-10"
              >
                <div className="w-32 h-32 bg-amber-100 text-amber-500 rounded-[2.5rem] flex items-center justify-center mx-auto shadow-xl shadow-amber-50">
                  <Trophy size={72} />
                </div>
                <div className="space-y-6">
                  <h2 className="text-4xl font-black text-slate-800">Yarışma Bitti!</h2>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-white p-6 rounded-[2rem] shadow-xl border border-slate-100">
                      <p className="text-slate-400 font-black uppercase tracking-widest text-[10px] mb-2">Sıralaman</p>
                      <p className="text-4xl font-black text-amber-500">
                        #{gameState.players.sort((a, b) => b.score - a.score).findIndex(p => p.id === socket?.id) + 1}
                      </p>
                    </div>
                    <div className="bg-white p-6 rounded-[2rem] shadow-xl border border-slate-100">
                      <p className="text-slate-400 font-black uppercase tracking-widest text-[10px] mb-2">Toplam Puan</p>
                      <p className="text-4xl font-black text-emerald-600">
                        {gameState.players.find(p => p.id === socket?.id)?.score || 0}
                      </p>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </div>
    );
  }

  return null;
}
