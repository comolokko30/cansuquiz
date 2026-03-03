import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import multer from "multer";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir);
}

const app = express();
app.use(express.json());
app.use("/uploads", express.static(uploadsDir));

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", env: process.env.NODE_ENV });
});

// Multer configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const charId = req.body.characterId || "unknown";
    const ext = path.extname(file.originalname);
    cb(null, `${charId}-${Date.now()}${ext}`);
  },
});
const upload = multer({ storage });

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: "*",
  },
});

const PORT = 3000;

// Character image overrides
let characterImages: Record<string, string> = {};

// Game State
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

let gameState: GameState | null = null;

// Default questions (User can prepare these)
const defaultQuestions = [
  {
    question: "Cansu’nun en sevdiği hayvan hangisidir?",
    options: ["Penguen", "Köpek", "Aslan", "Maymun"],
    correctAnswer: 0,
  },
  {
    question: "Cansu’nun çocukken istediği meslek hangisidir?",
    options: ["Dansözlük", "Pilot", "Şarkıcı", "Oyuncu"],
    correctAnswer: 0,
  },
  {
    question: "Cansu’nun en sevdiği jelibon hangisidir?",
    options: ["Altın Ayıcık", "Sour Patch", "Kolalı Jelibon", "Solucan Jelibon"],
    correctAnswer: 1,
  },
  {
    question: "Cansu hakkında hangisi doğrudur?",
    options: ["Çok iyi bir sürücü", "Bungee Jumping en sevdiği aktivite", "Deniz anası tarafından ısırıldı", "Köpeği var"],
    correctAnswer: 2,
  },
  {
    question: "Saklambaç oynarken saklandığı yerlerden birisidir?",
    options: ["Bavul", "Koltuğun altı", "Mutfak rafı", "Arabanın altı"],
    correctAnswer: 0,
  },
  {
    question: "Hangisi Cansu’nun çocukken ablasına sitem ettiği davranışlardan birisi değildir?",
    options: ["Ablasının oyunlarda sürekli karakterleri öldürmesi", "Ablasının sürekli ölme taklidi yapması", "Ablasının onu bavula koyması", "Ablasının sürekli başkalarıyla oynaması"],
    correctAnswer: 3,
  },
  {
    question: "Cansu’nun çocukluk lakabı nedir?",
    options: ["BMW", "Mercedes", "Porsche", "Audi"],
    correctAnswer: 1,
  },
  {
    question: "Cansu’nun çocukken roman çocuklara sıktığı şey nedir?",
    options: ["Camsil", "Sinek İlacı", "Parfüm", "Boğaz İlacı"],
    correctAnswer: 1,
  },
  {
    question: "Cansu’nun en sevdiği renk nedir?",
    options: ["Kırmızı", "Pembe", "Yeşil", "Mavi"],
    correctAnswer: 2,
  },
  {
    question: "Cansu’nun en sevdiği fast food zinciri hangisidir?",
    options: ["Burger King", "Popeyes", "KFC", "McDonalds"],
    correctAnswer: 3,
  },
  {
    question: "Cansu’nun en sevdiği Barbie filmi nedir?",
    options: ["Barbie Prenses Okulu", "Barbie ve Üç Silahşörler", "Barbie İyi Noeller", "Barbie Sihirli Balerin"],
    correctAnswer: 0,
  },
  {
    question: "Cansu’nun en sevdiği Disney prensesi hangisidir?",
    options: ["Sindirella", "Ariel", "Bella", "Pamuk Prenses"],
    correctAnswer: 1,
  },
  {
    question: "Cansu'nun taklidini en iyi yaptığı kişi?",
    options: ["Taşacak Bu Deniz Fadime", "Nesly", "DJ Fatoş", "Mihrimah Sultan"],
    correctAnswer: 1,
  },
  {
    question: "Cansu’nun Canavar Okulu’ndan (Monster High) en sevdiği karakter hangisidir?",
    options: ["Draculaura", "Abbey Bominable", "Frankie Stein", "Clawdeen Wolf"],
    correctAnswer: 2,
  },
  {
    question: "Cansu’nun en sevdiği müzik grubu hangisidir?",
    options: ["Adamlar", "Duman", "Büyük Ev Ablukada", "Mor ve Ötesi"],
    correctAnswer: 2,
  },
  {
    question: "Cansu’nun en sevdiği sitcom hangisidir?",
    options: ["Brooklyn Nine-Nine", "Friends", "The Office", "The Big Bang Theory"],
    correctAnswer: 0,
  },
  {
    question: "Cansu’nun en sevdiği çiçek türü nedir?",
    options: ["Gül", "Papatya", "Yasemin", "Lale"],
    correctAnswer: 3,
  },
  {
    question: "Cansu’nun kedisi Reçel’in ilk adı nedir?",
    options: ["Pamuk", "Yuki", "Tofu", "Duman"],
    correctAnswer: 2,
  },
  {
    question: "Cansu’nun Spotify’da bu yıl en çok dinlediği sanatçı hangisidir?",
    options: ["Büyük Ev Ablukada", "Manifest", "Sezen Aksu", "Şam"],
    correctAnswer: 1,
  },
  {
    question: "Cansu’nun en sevdiği komedyen hangisidir?",
    options: ["Ricky Gervais", "Deniz Göktaş", "Murat Cantürk", "Hasan Can Kaya"],
    correctAnswer: 2,
  },
  {
    question: "Cansu’nun küçükken yazdığı iki hayvanın dostluğunu anlattığı eserinin adı nedir?",
    options: ["Maymuncuk ve Aslan Kral", "Aslan Kral ve Minik Tavşan", "Karga ve Karınca", "Gagalı Leylek ve Dev Fil"],
    correctAnswer: 1,
  },
  {
    question: "Cansu’nun çocukken en çok sevdiği bilgisayar oyunu nedir?",
    options: ["Sanalika", "Bizim Çiftlik", "MSP", "Barbie Giydirme"],
    correctAnswer: 2,
  },
  {
    question: "Cansu’nun en sevdiği Osmanlı sultanı kimdir?",
    options: ["Mihrimah Sultan", "Hürrem Sultan", "Kösem Sultan", "Nurbanu Sultan"],
    correctAnswer: 0,
  },
  {
    question: "Cansu hangisini sürmemiştir?",
    options: ["Traktör", "Paten", "Scooter", "Kaykay"],
    correctAnswer: 2,
  },
  {
    question: "Cansu’nun en sevdiği içki hangisidir?",
    options: ["Bira", "Şarap", "Viski", "Gin"],
    correctAnswer: 1,
  },
  {
    question: "Cansu’nun en sevdiği Türk dizisi hangisidir?",
    options: ["Muhteşem Yüzyıl", "Yaprak Dökümü", "Aşk-ı Memnu", "Avrupa Yakası"],
    correctAnswer: 0,
  },
  {
    question: "Cansu çocukken hangi dans kursuna gitmiştir?",
    options: ["Türk Halk Oyunları", "Tango", "Bale", "Oryantal"],
    correctAnswer: 2,
  },
  {
    question: "Cansu küçükken kuşlarını hangi bahaneyle dışarı salmıştır?",
    options: ["Acıkmışlardır diye", "Annelerini özlemişlerdir diye", "Uçabilsinler diye", "Eline gelsin diye"],
    correctAnswer: 1,
  },
  {
    question: "Cansu’nun en sevdiği tatlı hangisidir?",
    options: ["Sütlaç", "Trileçe", "Tiramisu", "Fıstık Sarma"],
    correctAnswer: 3,
  },
  {
    question: "Cansu’nun en sevdiği Winx karakteri hangisidir?",
    options: ["Bloom", "Flora", "Aisha", "Tecna"],
    correctAnswer: 1,
  },
  {
    question: "Cansu’nun en sevdiği çizgi film hangisidir?",
    options: ["Pepe", "Caillou", "Marsupilami", "Cedric"],
    correctAnswer: 2,
  },
  {
    question: "Cansu’nun masaya ayaklarını uzatıp arkadan Müslüm Gürses dinlerken oynadığı oyun türü nedir?",
    options: ["Tır Sürme Simülasyonu", "Araba Park Etme Oyunu", "Doktor Simülasyonu", "Winx Giydirme"],
    correctAnswer: 0,
  },
];

// API for image upload
app.post("/api/upload-character-image", upload.single("image"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded" });
  }
  const charId = req.body.characterId;
  const imageUrl = `/uploads/${req.file.filename}`;
  characterImages[charId] = imageUrl;
  
  // Notify all clients about the new image
  io.emit("character:images:update", characterImages);
  
  res.json({ success: true, imageUrl });
});

// API for question video upload
app.post("/api/upload-question-video", upload.single("video"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded" });
  }
  const videoUrl = `/uploads/${req.file.filename}`;
  res.json({ success: true, videoUrl });
});

io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  // Send current character images on connect
  socket.emit("character:images:update", characterImages);

  // Host creates a game
  socket.on("host:create", () => {
    const pin = Math.floor(100000 + Math.random() * 900000).toString();
    gameState = {
      pin,
      hostId: socket.id,
      players: [],
      status: "lobby",
      currentQuestionIndex: 0,
      questions: defaultQuestions,
    };
    socket.join(pin);
    socket.emit("game:created", gameState);
    console.log("Game created with PIN:", pin);
  });

  // Player checks PIN
  socket.on("player:check:pin", (pin) => {
    if (gameState && gameState.pin === pin) {
      socket.emit("pin:valid", gameState);
    } else {
      socket.emit("pin:invalid", "Geçersiz PIN veya oyun bulunamadı.");
    }
  });

  // Player joins a game
  socket.on("player:join", ({ pin, characterId, name, icon }) => {
    if (gameState && gameState.pin === pin && gameState.status === "lobby") {
      // Check if character is already taken
      const isTaken = gameState.players.some(p => p.characterId === characterId);
      if (isTaken) {
        socket.emit("player:joined", { success: false, message: "Bu karakter zaten seçilmiş!" });
        return;
      }

      const newPlayer: Player = {
        id: socket.id,
        name,
        characterId,
        icon,
        score: 0,
        lastAnswerCorrect: null,
        lastAnswerIndex: null,
      };
      gameState.players.push(newPlayer);
      socket.join(pin);
      socket.emit("player:joined", { success: true, player: newPlayer });
      io.to(gameState.pin).emit("game:update", gameState);
    } else {
      socket.emit("player:joined", { success: false, message: "Geçersiz PIN veya oyun başladı." });
    }
  });

  // Host starts the game
  socket.on("host:start", () => {
    if (gameState && gameState.hostId === socket.id) {
      gameState.status = "question";
      io.to(gameState.pin).emit("game:update", gameState);
    }
  });

  // Player submits an answer
  socket.on("player:answer", ({ answerIndex }) => {
    if (gameState && gameState.status === "question") {
      const player = gameState.players.find((p) => p.id === socket.id);
      if (player) {
        const currentQuestion = gameState.questions[gameState.currentQuestionIndex];
        const isCorrect = answerIndex === currentQuestion.correctAnswer;
        
        if (isCorrect) {
          player.score += 100; // Fixed score as requested
        }
        player.lastAnswerCorrect = isCorrect;
        player.lastAnswerIndex = answerIndex;
        
        socket.emit("answer:confirmed", { isCorrect });

        // Check if all players answered
        const allAnswered = gameState.players.every(p => p.lastAnswerCorrect !== null);
        if (allAnswered) {
          gameState.status = "results";
          io.to(gameState.pin).emit("game:update", gameState);
        }
      }
    }
  });

  // Host moves to next step
  socket.on("host:next", () => {
    if (gameState && gameState.hostId === socket.id) {
      if (gameState.status === "question") {
        gameState.status = "results";
      } else if (gameState.status === "results") {
        gameState.status = "leaderboard";
      } else if (gameState.status === "leaderboard") {
        if (gameState.currentQuestionIndex < gameState.questions.length - 1) {
          gameState.currentQuestionIndex++;
          gameState.status = "question";
          // Reset player feedback for next question
          gameState.players.forEach(p => {
            p.lastAnswerCorrect = null;
            p.lastAnswerIndex = null;
          });
        } else {
          gameState.status = "ended";
        }
      }
      io.to(gameState.pin).emit("game:update", gameState);
    }
  });

  // Host updates questions (e.g. adding a video question)
  socket.on("host:update:questions", (questions) => {
    if (gameState && gameState.hostId === socket.id) {
      gameState.questions = questions;
      io.to(gameState.pin).emit("game:update", gameState);
    }
  });

  socket.on("disconnect", () => {
    if (gameState) {
      if (gameState.hostId === socket.id) {
        // Host disconnected, end game
        io.to(gameState.pin).emit("game:ended", { message: "Host bağlantısı kesildi." });
        gameState = null;
      } else {
        // Player disconnected
        gameState.players = gameState.players.filter((p) => p.id !== socket.id);
        io.to(gameState.pin).emit("game:update", gameState);
      }
    }
  });
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
