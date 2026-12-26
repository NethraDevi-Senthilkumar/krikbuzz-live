import express from 'express';
import cors from 'cors';
import http from 'http';
import { Server } from 'socket.io';
import { WebSocketServer } from 'ws';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import OpenAI from 'openai';
import mongoose from 'mongoose';
import User from './models/User.js';
import Prediction from './models/Prediction.js';
import ChatMessage from './models/ChatMessage.js';

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});
const wss = new WebSocketServer({ server, path: '/ws' });

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error('JWT_SECRET is missing from the environment.');
}

const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

const users = [];
const chatRateLimits = new Map();
const ballHistory = [];
const outcomes = [0, 1, 2, 3, 4, 6, 'W'];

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
  sequence: 0,
  result: null
};

let firstInningsRuns = 0;
let resetScheduled = false;
let predictionDeadline = Date.now() + 120000;

async function connectDB() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('MongoDB connected successfully!');
}

async function initializeAdmin() {
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminEmail || !adminPassword) {
    throw new Error('Admin credentials are missing from environment variables.');
  }
  if (adminPassword.length < 12) {
    throw new Error('Admin password must be at least 12 characters.');
  }

  let admin = await User.findOne({ email: adminEmail });
  if (!admin) {
    admin = await User.create({
      name: 'Krikbuzz Administrator',
      email: adminEmail,
      password: await bcrypt.hash(adminPassword, 12),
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
  const token = authHeader?.split(' ')[1];

  if (!token) {
    return res.status(401).json({ status: 'error', message: 'Authentication required.' });
  }

  jwt.verify(token, JWT_SECRET, (error, user) => {
    if (error) {
      return res.status(401).json({ status: 'error', message: 'Invalid or expired token.' });
    }
    req.user = user;
    next();
  });
}

function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ status: 'error', message: 'Admin access required.' });
  }
  next();
}

function broadcastBall(ball) {
  io.emit('ball_update', ball);
  const payload = JSON.stringify({ type: 'ball', ...ball });
  wss.clients.forEach(client => {
    if (client.readyState === 1) client.send(payload);
  });
}

async function scoreCompletedOver(innings, over, roundId) {
  const overBalls = ballHistory.filter(
    ball => ball.roundId === roundId && ball.innings === innings && ball.over === over
  );
  const runsInOver = overBalls.reduce(
    (total, ball) => total + (typeof ball.outcome === 'number' ? ball.outcome : 0),
    0
  );

  const bucket = runsInOver <= 5 ? '0-5' : runsInOver <= 10 ? '6-10' : '11+';

  const overPredictions = await Prediction.find({
    matchId: 'demo',
    roundId,
    innings,
    over
  });

  for (const prediction of overPredictions) {
    prediction.points = prediction.bucket === bucket ? 10 : 0;
    await prediction.save();
  }

  console.log(`Scored innings ${innings}, over ${over}: ${runsInOver} runs (${bucket}).`);
}

async function generateBall() {
  if (match.status === 'completed') return null;

  const outcome = outcomes[Math.floor(Math.random() * outcomes.length)];
  const inningsBeforeBall = match.innings;

  if (outcome === 'W') match.wickets += 1;
  else match.runs += outcome;

  match.balls += 1;
  match.sequence += 1;

  const overNumber = Math.floor((match.balls - 1) / 6) + 1;
  const ball = {
    matchId: match.id,
    roundId: match.roundId,
    seq: match.sequence,
    innings: inningsBeforeBall,
    over: overNumber,
    ball: ((match.balls - 1) % 6) + 1,
    outcome,
    runs: match.runs,
    wickets: match.wickets,
    balls: match.balls,
    battingTeam: match.battingTeam,
    bowlingTeam: match.bowlingTeam,
    status: match.status,
    timestamp: new Date().toISOString()
  };

  ballHistory.push(ball);
  broadcastBall(ball);
  console.log('New demo ball:', ball);

  const inningsFinished = match.wickets >= 10 || match.balls >= 120;
  const chaseWon = inningsBeforeBall === 2 && match.runs > firstInningsRuns;
  const overFinished = match.balls % 6 === 0;

  if (overFinished || inningsFinished || chaseWon) {
    await scoreCompletedOver(
      inningsBeforeBall,
      overNumber,
      match.roundId
    );
  }

  if (chaseWon) {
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
      match.result = match.runs === firstInningsRuns
        ? 'Match tied'
        : `${match.bowlingTeam} won the match`;
    }
  }

  if (match.status === 'completed' && !resetScheduled) {
    io.emit('match_update', { ...match });
    resetScheduled = true;
    setTimeout(resetMatch, 10000);
  }

  return ball;
}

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
  predictionDeadline = Date.now() + 120000;
  io.emit('match_update', { ...match });
  console.log('New demo match started!');
}

// Required health endpoint.
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.post('/api/auth/signup', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ status: 'error', message: 'Name, email and password are required.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({ status: 'error', message: 'Please provide a valid email address.' });
    }
    if (String(password).length < 8) {
      return res.status(400).json({ status: 'error', message: 'Password must contain at least 8 characters.' });
    }

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({ status: 'error', message: 'An account with this email already exists.' });
    }

    const user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      password: await bcrypt.hash(password, 12),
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

    const token = jwt.sign({ id: userId, role: user.role }, JWT_SECRET, { expiresIn: '1h' });
    return res.status(201).json({
      status: 'success',
      message: 'Account created successfully!',
      token,
      user: { id: userId, name: user.name, email: user.email, role: user.role }
    });
  } catch (error) {
    console.error('Signup error:', error);
    if (error.code === 11000) {
      return res.status(409).json({ status: 'error', message: 'An account with this email already exists.' });
    }
    return res.status(500).json({ status: 'error', message: 'Could not create account.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ status: 'error', message: 'Email and password are required.' });
    }

    const user = await User.findOne({ email: String(email).trim().toLowerCase() });
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ status: 'error', message: 'Invalid email or password.' });
    }

    const userId = user._id.toString();
    if (!users.some(item => item.id === userId)) {
      users.push({
        id: userId,
        name: user.name,
        email: user.email,
        password: user.password,
        role: user.role
      });
    }

    const token = jwt.sign({ id: userId, role: user.role }, JWT_SECRET, { expiresIn: '1h' });
    return res.json({
      status: 'success',
      message: 'Login successful!',
      token,
      user: { id: userId, name: user.name, email: user.email, role: user.role }
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ status: 'error', message: 'Could not log in.' });
  }
});

app.get('/api/admin/check', authenticateToken, requireAdmin, (req, res) => {
  res.json({ status: 'success', message: 'Admin access verified!' });
});

app.get('/api/matches', (req, res) => {
  res.json([{ ...match }]);
});

app.get('/api/matches/:id/balls', (req, res) => {
  if (req.params.id !== 'demo') {
    return res.status(404).json({ status: 'error', message: 'Match not found.' });
  }
  const since = Number(req.query.since || 0);
  if (!Number.isInteger(since) || since < 0) {
    return res.status(400).json({ status: 'error', message: 'since must be a non-negative integer.' });
  }
  res.json({ balls: ballHistory.filter(ball => ball.seq > since) });
});

// Required over prediction contract: { innings, over, bucket }.
app.post('/api/matches/:id/predictions', authenticateToken, async (req, res) => {
  try {
    const matchId = req.params.id;
    const { innings, over, bucket } = req.body;

    if (matchId !== 'demo') {
      return res.status(404).json({ status: 'error', message: 'Match not found.' });
    }

    if (![1, 2].includes(Number(innings)) ||
        !Number.isInteger(Number(over)) ||
        Number(over) < 1 || Number(over) > 20 ||
        !['0-5', '6-10', '11+'].includes(bucket)) {
      return res.status(400).json({
        status: 'error',
        message: 'Provide innings (1 or 2), over (1-20), and bucket (0-5, 6-10, or 11+).'
      });
    }

    const requestedInnings = Number(innings);
    const requestedOver = Number(over);
    const expectedOver = Math.floor(match.balls / 6) + 1;

    console.log("PREDICTION DEBUG:", {
  status: match.status,
  requestedInnings,
  actualInnings: match.innings,
  actualInningsType: typeof match.innings,
  requestedOver,
  expectedOver,
  balls: match.balls
});

    if (
      match.status !== 'live' ||
      requestedInnings !== match.innings ||
      requestedOver !== expectedOver ||
      match.balls % 6 !== 0
    ) {
      return res.status(403).json({
        status: 'error',
        message: 'Predictions are closed for this over.'
      });
    }

    const prediction = await Prediction.create({
      matchId,
      roundId: match.roundId,
      innings: requestedInnings,
      over: requestedOver,
      userId: req.user.id,
      bucket,
      points: 0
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
        message: 'You have already predicted for this over.'
      });
    }
    console.error('Prediction error:', error);
    return res.status(500).json({ status: 'error', message: 'Could not save prediction.' });
  }
});

app.get('/api/matches/:id/leaderboard', async (req, res) => {
  try {
    if (req.params.id !== 'demo') {
      return res.status(404).json({ status: 'error', message: 'Match not found.' });
    }

    const entries = await Prediction.find({
      matchId: 'demo',
      roundId: match.roundId
    }).sort({ points: -1, createdAt: 1 }).lean();

    const userIds = entries.map(item => item.userId);
    const fanUsers = await User.find({ _id: { $in: userIds } }).select('name').lean();
    const names = new Map(fanUsers.map(user => [user._id.toString(), user.name]));

    const leaderboard = entries.map(item => ({
      id: item._id.toString(),
      userId: item.userId,
      name: names.get(item.userId) || 'Unknown Fan',
      innings: item.innings,
      over: item.over,
      bucket: item.bucket,
      points: item.points
    }));

    res.json({ status: 'success', leaderboard });
  } catch (error) {
    console.error('Leaderboard error:', error);
    res.status(500).json({ status: 'error', message: 'Could not load leaderboard.' });
  }
});

app.post('/api/matches/:id/chat', authenticateToken, async (req, res) => {
  const matchId = req.params.id;
  const message = req.body.text ?? req.body.message;

  if (matchId !== 'demo') {
    return res.status(404).json({ status: 'error', message: 'Match not found.' });
  }
  if (typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ status: 'error', message: 'Message cannot be empty.' });
  }
  if (message.length > 300) {
    return res.status(400).json({ status: 'error', message: 'Message cannot exceed 300 characters.' });
  }

  const now = Date.now();
  const recent = (chatRateLimits.get(req.user.id) || []).filter(time => now - time < 10000);
  if (recent.length >= 5) {
    return res.status(429).json({ status: 'error', message: 'Too many messages. Please wait before sending again.' });
  }
  recent.push(now);
  chatRateLimits.set(req.user.id, recent);

  if (!openai) {
    return res.status(503).json({ status: 'error', message: 'Chat moderation is not configured.' });
  }

  try {
    const moderation = await openai.moderations.create({
      model: 'omni-moderation-latest',
      input: message
    });
    if (moderation.results[0].flagged) {
      return res.status(400).json({ status: 'error', message: 'Your message was blocked by AI moderation.' });
    }

    const saved = await ChatMessage.create({
      matchId,
      userId: req.user.id,
      message: message.trim()
    });

    const responseMessage = {
      id: saved._id.toString(),
      matchId: saved.matchId,
      userId: saved.userId,
      message: saved.message,
      createdAt: saved.createdAt.toISOString()
    };

    io.emit('chat_message', responseMessage);
    return res.status(201).json({
      status: 'success',
      message: 'Chat message sent!',
      chatMessage: responseMessage
    });
  } catch (error) {
    console.error('Chat message/moderation error:', error);
    return res.status(503).json({
      status: 'error',
      message: 'Chat moderation or message saving is temporarily unavailable.'
    });
  }
});

app.get('/api/matches/:id/chat', authenticateToken, async (req, res) => {
  try {
    if (req.params.id !== 'demo') {
      return res.status(404).json({ status: 'error', message: 'Match not found.' });
    }
    const messages = await ChatMessage.find({ matchId: 'demo' })
      .sort({ createdAt: 1 }).limit(100).lean();

    res.json({
      messages: messages.map(item => ({
        id: item._id.toString(),
        matchId: item.matchId,
        userId: item.userId,
        message: item.message,
        createdAt: item.createdAt.toISOString()
      }))
    });
  } catch (error) {
    console.error('Chat history error:', error);
    res.status(500).json({ status: 'error', message: 'Could not load chat history.' });
  }
});

app.post('/api/matches/:id/ask', authenticateToken, (req, res) => {
  const { question } = req.body;
  if (req.params.id !== 'demo') {
    return res.status(404).json({ status: 'error', message: 'Match not found.' });
  }
  if (typeof question !== 'string' || !question.trim() || question.length > 300) {
    return res.status(400).json({
      status: 'error',
      message: 'Please provide a valid question (maximum 300 characters).'
    });
  }

  const q = question.toLowerCase();
  const overs = Math.floor(match.balls / 6);
  const remainingBalls = match.balls % 6;
  let answer;

  if (q.includes('india') || q.includes('australia')) {
    const askedTeam = q.includes('india') ? 'India' : 'Australia';
    answer = askedTeam === match.battingTeam
      ? `${askedTeam} are currently batting with ${match.runs}/${match.wickets} after ${overs}.${remainingBalls} overs.`
      : `${askedTeam} are not currently batting. The current batting team is ${match.battingTeam}. Their separate innings score is not available in the current demo data.`;
  } else if (q.includes('score') || q.includes('runs')) {
    answer = `${match.battingTeam} are ${match.runs}/${match.wickets} after ${overs}.${remainingBalls} overs.`;
  } else if (q.includes('wicket') || q.includes('out')) {
    answer = `${match.wickets} wickets have fallen.`;
  } else if (q.includes('over') || q.includes('ball')) {
    answer = `${match.battingTeam} have played ${overs}.${remainingBalls} overs (${match.balls} legal balls).`;
  } else if (q.includes('batting')) {
    answer = `${match.battingTeam} are currently batting.`;
  } else if (q.includes('bowling')) {
    answer = `${match.bowlingTeam} are currently bowling.`;
  } else if (q.includes('team') || q.includes('playing') || q.includes('match')) {
    answer = `Today's demo match is between ${match.team1} and ${match.team2}. Current status: ${match.status}.`;
  } else if (q.includes('innings')) {
    answer = `The match is currently in innings ${match.innings}.`;
  } else if (q.includes('result') || q.includes('winner')) {
    answer = match.result || 'The match result is not available yet.';
  } else {
    answer = "I don't have enough match information to answer that question yet. Try asking about the score, wickets, overs, batting team, or bowling team.";
  }

  res.json({
    status: 'success',
    question: question.trim(),
    answer,
    source: 'live_match_data'
  });
});

app.post('/api/matches/:id/simulate', authenticateToken, requireAdmin, async (req, res) => {
  if (req.params.id !== 'demo') {
    return res.status(404).json({ status: 'error', message: 'Match not found.' });
  }
  try {
    const ball = await generateBall();
    if (!ball) {
      return res.status(409).json({ status: 'error', message: 'The match is completed.' });
    }
    return res.json({ status: 'success', message: 'Simulation ball added.', ball, match: { ...match } });
  } catch (error) {
    console.error('Manual simulation error:', error);
    return res.status(500).json({ status: 'error', message: 'Could not simulate a ball.' });
  }
});

// Standard WebSocket contract: /ws?matchId=demo&since=<seq>
wss.on('connection', (ws, req) => {
  const url = new URL(req.url, 'http://localhost');
  const matchId = url.searchParams.get('matchId');
  const since = Number(url.searchParams.get('since') || 0);

  if (matchId !== 'demo' || !Number.isInteger(since) || since < 0) {
    ws.close(1008, 'Invalid matchId or sequence');
    return;
  }

  const missedBalls = ballHistory.filter(ball => ball.seq > since);
  missedBalls.forEach(ball => {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify({ type: 'ball', ...ball }));
    }
  });

  console.log('WebSocket fan connected:', matchId, 'since:', since);
});

io.on('connection', socket => {
  console.log('A fan connected:', socket.id);
  socket.on('disconnect', () => {
    console.log('A fan disconnected:', socket.id);
  });
});

async function startServer() {
  try {
    await connectDB();
    await Prediction.createIndexes();
    await initializeAdmin();
    server.listen(PORT, () => {
      console.log(`Krikbuzz backend running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Server startup failed:', error.message);
    process.exit(1);
  }
}

setInterval(async () => {
  if (match.status !== 'live') return;
  if (Date.now() < predictionDeadline) return;

  try {
    await generateBall();
  } catch (error) {
    console.error('Automatic ball generation error:', error);
  }
}, 3000);

startServer();