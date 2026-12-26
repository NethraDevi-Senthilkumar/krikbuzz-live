import express from 'express';
import cors from 'cors';
import http from 'http';
import { Server } from 'socket.io';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import OpenAI from 'openai';
import mongoose from 'mongoose';
import User from './models/User.js';
import Prediction from './models/Prediction.js';
import ChatMessage from './models/ChatMessage.js';

dotenv.config();

async function connectDB() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('MongoDB connected successfully!');
  } catch (error) {
    console.error('MongoDB connection error:', error.message);
    throw error;
  }
}

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

app.use(cors());
app.use(express.json());

const PORT = 4000;
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error('JWT_SECRET is missing from the environment.');
}

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});
// Temporary in-memory user storage.
// Users will be lost when the server restarts.
const users = [];
const predictions = [];
const chatMessages = [];
const chatRateLimits = new Map();

async function initializeAdmin() {
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminEmail || !adminPassword) {
    throw new Error('Admin credentials are missing from .env');
  }

  if (adminPassword.length < 12) {
    throw new Error('Admin password must be at least 12 characters.');
  }

  let admin = await User.findOne({ email: adminEmail });

  if (!admin) {
    const hashedPassword = await bcrypt.hash(adminPassword, 12);

    admin = await User.create({
      name: 'Krikbuzz Administrator',
      email: adminEmail,
      password: hashedPassword,
      role: 'admin'
    });
  } else if (admin.role !== 'admin') {
    throw new Error('Configured admin email belongs to a non-admin account.');
  }

  users.push({
    id: admin._id.toString(),
    name: admin.name,
    email: admin.email,
    password: admin.password,
    role: admin.role
  });

  console.log('Admin account initialized successfully.');
}

function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;

  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      status: 'error',
      message: 'Authentication required.'
    });
  }

  jwt.verify(token, JWT_SECRET, (error, user) => {
    if (error) {
      return res.status(401).json({
        status: 'error',
        message: 'Invalid or expired token.'
      });
    }

    req.user = user;
    next();
  });
}

function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') {
    return res.status(403).json({
      status: 'error',
      message: 'Admin access required.'
    });
  }

  next();
}

// Health check API
app.get('/api/health', (req, res) => {
  res.json({
    status: 'success',
    message: 'Krikbuzz Live backend is running!',
    timestamp: new Date().toISOString()
  });
});

// Fan signup API
// Fan signup API
app.post('/api/auth/signup', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        status: 'error',
        message: 'Name, email and password are required.'
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({
        status: 'error',
        message: 'Please provide a valid email address.'
      });
    }

    if (String(password).length < 8) {
      return res.status(400).json({
        status: 'error',
        message: 'Password must contain at least 8 characters.'
      });
    }

    const existingUser = await User.findOne({
      email: normalizedEmail
    });

    if (existingUser) {
      return res.status(409).json({
        status: 'error',
        message: 'An account with this email already exists.'
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: 'fan'
    });

    const userId = user._id.toString();

    users.push({
      id: userId,
      name: user.name,
      email: user.email,
      password: user.password,
      role: user.role
    });

    const token = jwt.sign(
      { id: userId, role: user.role },
      JWT_SECRET,
      { expiresIn: '1h' }
    );

    return res.status(201).json({
      status: 'success',
      message: 'Account created successfully!',
      token,
      user: {
        id: userId,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Signup error:', error);

    if (error.code === 11000) {
      return res.status(409).json({
        status: 'error',
        message: 'An account with this email already exists.'
      });
    }

    return res.status(500).json({
      status: 'error',
      message: 'Could not create account.'
    });
  }
});

// Fan login API
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        status: 'error',
        message: 'Email and password are required.'
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();

    const user = await User.findOne({
      email: normalizedEmail
    });

    if (!user) {
      return res.status(401).json({
        status: 'error',
        message: 'Invalid email or password.'
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.password
    );

    if (!passwordMatches) {
      return res.status(401).json({
        status: 'error',
        message: 'Invalid email or password.'
      });
    }

    const userId = user._id.toString();

    const cachedUser = users.find(item => item.id === userId);

    if (!cachedUser) {
      users.push({
        id: userId,
        name: user.name,
        email: user.email,
        password: user.password,
        role: user.role
      });
    }

    const token = jwt.sign(
      { id: userId, role: user.role },
      JWT_SECRET,
      { expiresIn: '1h' }
    );

    return res.json({
      status: 'success',
      message: 'Login successful!',
      token,
      user: {
        id: userId,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Login error:', error);

    return res.status(500).json({
      status: 'error',
      message: 'Could not log in.'
    });
  }
});

app.get(
  '/api/admin/check',
  authenticateToken,
  requireAdmin,
  (req, res) => {
    res.json({
      status: 'success',
      message: 'Admin access verified!'
    });
  }
);

app.post(
  '/api/matches/:id/simulate',
  authenticateToken,
  requireAdmin,
  (req, res) => {
    if (req.params.id !== 'demo') {
      return res.status(404).json({
        status: 'error',
        message: 'Match not found.'
      });
    }

    const runs = [0, 1, 2, 3, 4, 6, 'W'];
    const outcome = runs[Math.floor(Math.random() * runs.length)];

    match.sequence += 1;
    match.balls += 1;

    if (outcome === 'W') {
      match.wickets += 1;
    } else {
      match.runs += outcome;
    }

    const ball = {
      matchId: match.id,
      seq: match.sequence,
      innings: match.innings,
      over: Math.floor((match.balls - 1) / 6),
      ball: ((match.balls - 1) % 6) + 1,
      outcome,
      runs: outcome === 'W' ? 0 : outcome,
      wickets: outcome === 'W' ? 1 : 0,
      totalRuns: match.runs,
      totalWickets: match.wickets,
      timestamp: new Date().toISOString()
    };

    ballHistory.push(ball);
    io.emit('ball_update', ball);

    res.json({
      status: 'success',
      message: 'Simulation ball added.',
      ball,
      match
    });
  }
);

app.get(
  '/api/matches/:id/leaderboard',
  async (req, res) => {
    try {
      const matchId = req.params.id;

      if (matchId !== 'demo') {
        return res.status(404).json({
          status: 'error',
          message: 'Match not found.'
        });
      }

const leaderboard = await Prediction.find({
  matchId,
  roundId: match.roundId
})        .sort({ points: -1, createdAt: 1 })
        .lean();

      const userIds = leaderboard.map(item => item.userId);

      const fanUsers = await User.find({
        _id: { $in: userIds }
      }).select('name').lean();

      const userNames = new Map(
        fanUsers.map(user => [
          user._id.toString(),
          user.name
        ])
      );

      const results = leaderboard.map(prediction => ({
        name: userNames.get(prediction.userId) || 'Unknown Fan',
        predictedWinner: prediction.predictedWinner,
        points: prediction.points
      }));

      return res.status(200).json({
        status: 'success',
        leaderboard: results
      });

    } catch (error) {
      console.error('Leaderboard error:', error);

      return res.status(500).json({
        status: 'error',
        message: 'Could not load leaderboard.'
      });
    }
  }
);

app.post(
  '/api/matches/:id/chat',
  authenticateToken,
  async (req, res) => {
    const matchId = req.params.id;
    const { message } = req.body;
    const now = Date.now();
    const userMessages = chatRateLimits.get(req.user.id) || [];
    console.log('CHAT RATE LIMIT:', {
  userId: req.user.id,
  previousRequests: userMessages.length,
  allRequests: chatRateLimits.size
});

    const recentMessages = userMessages.filter(
      timestamp => now - timestamp < 10000
    );

    if (recentMessages.length >= 5) {
      return res.status(429).json({
        status: 'error',
        message: 'Too many messages. Please wait before sending again.'
      });
    }

    recentMessages.push(now);
    chatRateLimits.set(req.user.id, recentMessages);

    if (matchId !== 'demo') {
      return res.status(404).json({
        status: 'error',
        message: 'Match not found.'
      });
    }

    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({
        status: 'error',
        message: 'Message cannot be empty.'
      });
    }

    if (message.length > 300) {
      return res.status(400).json({
        status: 'error',
        message: 'Message cannot exceed 300 characters.'
      });
    }

    const chatMessage = {
      id: String(Date.now()),
      matchId,
      userId: req.user.id,
      message: message.trim(),
      createdAt: new Date().toISOString()
    };
    try {
      const moderation = await openai.moderations.create({
        model: 'omni-moderation-latest',
        input: message
      });

      if (moderation.results[0].flagged) {
        return res.status(400).json({
          status: 'error',
          message: 'Your message was blocked by AI moderation.'
        });
      }
    } catch (error) {
      console.error('AI moderation error:', error.message);

      return res.status(503).json({
        status: 'error',
        message: 'Chat moderation is temporarily unavailable. Please try again.'
      });
    }

    try {
  const savedMessage = await ChatMessage.create({
    matchId,
    userId: req.user.id,
    message: message.trim()
  });

  const responseMessage = {
    id: savedMessage._id.toString(),
    matchId: savedMessage.matchId,
    userId: savedMessage.userId,
    message: savedMessage.message,
    createdAt: savedMessage.createdAt.toISOString()
  };

  io.emit('chat_message', responseMessage);

  return res.status(201).json({
    status: 'success',
    message: 'Chat message sent!',
    chatMessage: responseMessage
  });
} catch (error) {
  console.error('Chat message save error:', error);

  return res.status(500).json({
    status: 'error',
    message: 'Could not save chat message.'
  });
}
  }
);
app.get(
  '/api/matches/:id/chat',
  authenticateToken,
  async (req, res) => {
    try {
      const matchId = req.params.id;

      if (matchId !== 'demo') {
        return res.status(404).json({
          status: 'error',
          message: 'Match not found.'
        });
      }

      const messages = await ChatMessage.find({ matchId })
        .sort({ createdAt: 1 })
        .limit(100)
        .lean();

      const formattedMessages = messages.map(item => ({
        id: item._id.toString(),
        matchId: item.matchId,
        userId: item.userId,
        message: item.message,
        createdAt: item.createdAt.toISOString()
      }));

      return res.json({ messages: formattedMessages});
    } catch (error) {
      console.error('Chat history error:', error);

      return res.status(500).json({
        status: 'error',
        message: 'Could not load chat history.'
      });
    }
  }
);


app.post('/api/matches/:id/ask', authenticateToken, (req, res) => {
  const { question } = req.body;

  if (req.params.id !== 'demo') {
    return res.status(404).json({
      status: 'error',
      message: 'Match not found.'
    });
  }

  if (
    typeof question !== 'string' ||
    !question.trim() ||
    question.length > 300
  ) {
    return res.status(400).json({
      status: 'error',
      message: 'Please provide a valid question (maximum 300 characters).'
    });
  }

  const q = question.toLowerCase();

  const overs = Math.floor(match.balls / 6);
  const remainingBalls = match.balls % 6;

  let answer;

  if (
  q.includes('india') ||
  q.includes('australia')
) {
  const askedTeam = q.includes('india') ? 'India' : 'Australia';

  if (askedTeam === match.battingTeam) {
    answer = `${askedTeam} are currently batting with ${match.runs}/${match.wickets} after ${overs}.${remainingBalls} overs.`;
  } else {
    answer = `${askedTeam} are not currently batting. The current batting team is ${match.battingTeam}. Their separate innings score is not available in the current demo data.`;
  }
} else if (
  q.includes('score') ||
  q.includes('runs') ||
  q.includes('how many runs')
) {
  answer = `${match.battingTeam} are ${match.runs}/${match.wickets} after ${overs}.${remainingBalls} overs.`;
}
   else if (
    q.includes('wicket') ||
    q.includes('how many out')
  ) {
    answer = `${match.wickets} wickets have fallen.`;
  } else if (
    q.includes('over') ||
    q.includes('ball') ||
    q.includes('how many balls')
  ) {
    answer = `${match.battingTeam} have played ${overs}.${remainingBalls} overs (${match.balls} legal balls).`;
  } else if (
    q.includes('batting')
  ) {
    answer = `${match.battingTeam} are currently batting.`;
  } else if (
    q.includes('bowling')
  ) {
    answer = `${match.bowlingTeam} are currently bowling.`;
  } else if (
    q.includes('team') ||
    q.includes('playing') ||
    q.includes('match')
  ) {
    answer = `Today's demo match is between ${match.team1} and ${match.team2}. Current status: ${match.status}.`;
  } else if (
    q.includes('innings')
  ) {
    answer = `The match is currently in innings ${match.innings}.`;
  } else if (
    q.includes('result') ||
    q.includes('winner')
  ) {
    answer = match.result || 'The match result is not available yet.';
  } else {
    answer = "I don't have enough match information to answer that question yet. Try asking about the score, wickets, overs, batting team, or bowling team.";
  }

  return res.status(200).json({
    status: 'success',
    question: question.trim(),
    answer,
    source: 'live_match_data'
  });
});
                                       
app.post(
  '/api/matches/:id/predictions',
  authenticateToken,
  async (req, res) => {
    try {
      const matchId = req.params.id;
      const { predictedWinner } = req.body;

      if (matchId !== 'demo') {
        return res.status(404).json({
          status: 'error',
          message: 'Match not found.'
        });
      }

      if (
  match.status !== 'live' ||
  match.balls > 0 ||
  Date.now() > predictionDeadline
) {
  return res.status(403).json({
    status: 'error',
    message: 'Predictions are closed for this match.'
  });
}

      if (!['India', 'Australia'].includes(predictedWinner)) {
        return res.status(400).json({
          status: 'error',
          message: 'Choose India or Australia.'
        });
      }

      const prediction = await Prediction.create({
  matchId,
  roundId: match.roundId,
  userId: req.user.id,
  predictedWinner,
  points: 0
});

      predictions.push({
  id: prediction._id.toString(),
  matchId,
  roundId: match.roundId,
  userId: req.user.id,
  predictedWinner,
  points: 0,
  createdAt: prediction.createdAt.toISOString()
});

      return res.status(201).json({
        status: 'success',
        message: 'Prediction submitted successfully!',
        prediction
      });

    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          status: 'error',
          message: 'You have already predicted for this match.'
        });
      }

      console.error('Prediction error:', error);

      return res.status(500).json({
        status: 'error',
        message: 'Could not save prediction.'
      });
    }
  }
);

// Demo match information
const match = {
  id: 'demo',
  roundId: 1,
  team1: 'India',
  team2: 'Australia',
  battingTeam: 'India',
  bowlingTeam: 'Australia',
  status: 'live',
  innings: 1,
  runs: 0,
  wickets: 0,
  balls: 0,
  sequence: 0
};
let predictionDeadline = Date.now()+120000;

const ballHistory = [];

// Get matches
app.get('/api/matches', (req, res) => {
  res.json([match]);
});

// Get ball-by-ball history
app.get('/api/matches/:id/balls', (req, res) => {
  if (req.params.id !== 'demo') {
    return res.status(404).json({
      message: 'Match not found.'
    });
  }

  const since = Number(req.query.since || 0);

  const balls = ballHistory.filter(
    ball => ball.seq > since
  );

  res.json(balls);
});

// Generate demo balls
const outcomes = [0, 1, 2, 3, 4, 6, 'W'];

let firstInningsRuns = 0;
let resetScheduled = false;
predictionDeadline = Date.now()+120000;

function resetMatch() {
  match.roundId += 1;
  match.battingTeam = 'India';
  match.bowlingTeam = 'Australia';
  match.status = 'live';
  match.innings = 1;
  match.runs = 0;
  match.wickets = 0;
  match.balls = 0;
  match.result = null;

  firstInningsRuns = 0;
  resetScheduled = false;
  predictionDeadline = Date.now()+120000;

  io.emit('match_update', { ...match });

  console.log('New demo match started!');
}

setInterval(async () => {
  if (match.status === 'completed') return;
  if (Date.now() < predictionDeadline) return;

  const outcome =
    outcomes[Math.floor(Math.random() * outcomes.length)];

  if (outcome === 'W') {
    match.wickets += 1;
  } else {
    match.runs += outcome;
  }

  match.balls += 1;
  match.sequence += 1;

  const ball = {
    seq: match.sequence,
    outcome,
    runs: match.runs,
    wickets: match.wickets,
    balls: match.balls,
    battingTeam: match.battingTeam,
    bowlingTeam: match.bowlingTeam,
    innings: match.innings,
    status: match.status,
    timestamp: new Date().toISOString()
  };

  ballHistory.push(ball);

  io.emit('ball_update', ball);

  console.log('New demo ball:', ball);

  const inningsFinished =
    match.wickets >= 10 || match.balls >= 120;

  if (match.innings === 2 && match.runs > firstInningsRuns) {
    match.status = 'completed';
    match.result = `${match.battingTeam} won the match`;
  } else if (inningsFinished) {
    if (match.innings === 1) {
      firstInningsRuns = match.runs;

      const previousBattingTeam = match.battingTeam;

      match.battingTeam = match.bowlingTeam;
      match.bowlingTeam = previousBattingTeam;

      match.innings = 2;
      match.runs = 0;
      match.wickets = 0;
      match.balls = 0;

      io.emit('match_update', { ...match });

      console.log('Second innings started!');
    } else {
      match.status = 'completed';

      if (match.runs === firstInningsRuns) {
        match.result = 'Match tied';
      } else {
        match.result = `${match.bowlingTeam} won the match`;
      }

      console.log(match.result);
    }
  }

  if (match.status === 'completed' && !resetScheduled) {
    const winningTeam = match.result.endsWith('won the match')
      ? match.result.replace(' won the match', '')
      : null;
try {
const scoringPredictions = await Prediction.find({
  matchId: match.id,
  roundId: match.roundId
});

  for (const prediction of scoringPredictions) {
    prediction.points =
      prediction.predictedWinner === winningTeam ? 10 : 0;

    await prediction.save();
  }

  console.log('Prediction scoring saved to MongoDB!');
} catch (error) {
  console.error('Prediction scoring error:', error);
}

    console.log('Prediction scoring completed!');
    io.emit('match_update', { ...match });

    resetScheduled = true;

    setTimeout(() => {
      resetMatch();
    }, 10000);
  }
}, 3000);

// Socket connection
io.on('connection', socket => {
  console.log('A fan connected:', socket.id);

  socket.on('disconnect', () => {
    console.log('A fan disconnected:', socket.id);
  });
});

// Start server
async function startServer() {
  try {
    await connectDB();

    await initializeAdmin();

    server.listen(PORT, () => {
      console.log(`Krikbuzz backend running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Server startup failed:', error.message);
    process.exit(1);
  }
}

startServer();