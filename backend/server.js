const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const dotenv = require("dotenv");

dotenv.config();

// ── Validate required environment variables ─────────────────────────────────
const REQUIRED_CORE = ["MONGO_URI", "JWT_SECRET"];
const OPTIONAL_WARN = ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"];
const PLACEHOLDER_VALUES = [
  "your_cloud_name", "your_api_key", "your_api_secret",
  "your_super_secret_jwt_key_here_make_it_long", "your_username",
];

const missingCore = REQUIRED_CORE.filter((key) => {
  const val = process.env[key];
  return !val || PLACEHOLDER_VALUES.some((p) => val.includes(p));
});

if (missingCore.length > 0) {
  console.error("\n❌  Missing required environment variables:");
  missingCore.forEach((k) => console.error("   - " + k + " = " + (process.env[k] || "(not set)")));
  console.error("\n👉  Create backend/.env based on backend/.env.example\n");
  process.exit(1);
}

const missingOptional = OPTIONAL_WARN.filter((key) => {
  const val = process.env[key];
  return !val || PLACEHOLDER_VALUES.some((p) => val.includes(p));
});

if (missingOptional.length > 0) {
  console.warn("\n⚠️   Cloudinary not configured — image uploads will be disabled.");
  console.warn("    Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET in .env\n");
}
// ────────────────────────────────────────────────────────────────────────────

const connectDB = require("./config/db");
const { initSocket } = require("./socket/socketHandler");
const errorHandler = require("./middleware/errorMiddleware");

const authRoutes         = require("./routes/authRoutes");
const userRoutes         = require("./routes/userRoutes");
const conversationRoutes = require("./routes/conversationRoutes");
const messageRoutes      = require("./routes/messageRoutes");
const statusRoutes       = require("./routes/statusRoutes");

const app    = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    methods: ["GET", "POST"],
    credentials: true,
  },
  pingInterval: 25000,
  pingTimeout: 20000,
  connectTimeout: 45000,
  allowEIO3: true,
  transports: ["polling", "websocket"],
});

connectDB();

app.use(cors({
  origin: function(origin, callback) {
    const allowed = [
      process.env.CLIENT_URL || "http://localhost:3000",
      "http://localhost:3000",
      "http://localhost:3001",
      "http://127.0.0.1:3000",
    ];
    if (!origin || allowed.includes(origin)) {
      callback(null, true);
    } else {
      callback(null, true); // allow all in dev
    }
  },
  credentials: true,
}));
app.use(express.json({ limit: "25mb" }));
app.use(express.urlencoded({ extended: true, limit: "25mb" }));
app.use(cookieParser());

// Simple in-memory rate limiter
const rateLimitMap = new Map();
const rateLimit = (maxReqs, windowMs) => (req, res, next) => {
  const key = req.ip + (req.path || "");
  const now = Date.now();
  const record = rateLimitMap.get(key) || { count: 0, start: now };
  if (now - record.start > windowMs) { record.count = 0; record.start = now; }
  record.count++;
  rateLimitMap.set(key, record);
  if (record.count > maxReqs) {
    return res.status(429).json({ message: "Too many requests. Please slow down." });
  }
  next();
};
setInterval(() => {
  const now = Date.now();
  for (const [key, val] of rateLimitMap) {
    if (now - val.start > 60000) rateLimitMap.delete(key);
  }
}, 300000);

app.use("/api/auth",          rateLimit(20, 60000), authRoutes);
app.use("/api/users",         userRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/messages",      messageRoutes);
app.use("/api/status",        statusRoutes);

app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "OK", message: "Chatify API is running 🚀" });
});

initSocket(io);
global._io = io;
app.use(errorHandler);


// Keep Render free tier awake — ping every 14 minutes
if (process.env.NODE_ENV === 'production' || process.env.RENDER) {
  const https = require('https');
  setInterval(() => {
    const url = process.env.RENDER_EXTERNAL_URL || 'https://chatify-backend-e58f.onrender.com';
    https.get(url + '/api/health', (res) => {
      console.log('🏓 Keep-alive ping:', res.statusCode);
    }).on('error', (e) => {
      console.warn('Keep-alive ping failed:', e.message);
    });
  }, 14 * 60 * 1000); // every 14 minutes
}

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`\n🚀 Chatify server running on port ${PORT}`);
  console.log(`📡 Socket.io ready`);
  console.log(`🌐 CORS: ${process.env.CLIENT_URL || "http://localhost:3000"}\n`);
});
