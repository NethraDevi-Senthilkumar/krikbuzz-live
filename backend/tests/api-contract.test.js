import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const serverPath = fileURLToPath(
  new URL('../server.js', import.meta.url)
);

const server = readFileSync(serverPath, 'utf8');

// 1–10: Required API endpoints
const requiredEndpoints = [
  ['GET', '/api/health'],
  ['POST', '/api/auth/signup'],
  ['POST', '/api/auth/login'],
  ['GET', '/api/matches'],
  ['GET', '/api/matches/:id/balls'],
  ['POST', '/api/matches/:id/predictions'],
  ['GET', '/api/matches/:id/leaderboard'],
  ['POST', '/api/matches/:id/chat'],
  ['POST', '/api/matches/:id/ask'],
  ['POST', '/api/matches/:id/simulate']
];

for (const [method, endpoint] of requiredEndpoints) {
  test(`${method} ${endpoint} is registered`, () => {
    const escapedEndpoint = endpoint.replace(
      /[.*+?^${}()|[\]\\]/g,
      '\\$&'
    );

    const pattern = new RegExp(
      `app\\.${method.toLowerCase()}\\(\\s*['"]${escapedEndpoint}['"]`
    );

    assert.match(server, pattern);
  });
}

// 11: Admin security
test('Admin simulation requires authentication and admin role', () => {
  assert.match(
    server,
    /app\.post\(\s*['"]\/api\/matches\/:id\/simulate['"]\s*,\s*authenticateToken\s*,\s*requireAdmin/
  );
});

// 12–15: Prediction protections
test('Predictions are locked after the match starts', () => {
  assert.match(server, /match\.status !== 'live'/);
  assert.match(server, /match\.balls > 0/);
  assert.match(server, /Date\.now\(\) > predictionDeadline/);
});

test('Predictions only accept India or Australia', () => {
  assert.match(
    server,
    /!\['India', 'Australia'\]\.includes\(predictedWinner\)/
  );
});

test('Predictions are saved to MongoDB', () => {
  assert.match(server, /Prediction\.create\(/);
});

test('Duplicate predictions return HTTP 409', () => {
  assert.match(server, /error\.code === 11000/);
  assert.match(server, /res\.status\(409\)/);
});

// 16–19: Chat protections
test('Chat requires authentication', () => {
  assert.match(
    server,
    /app\.post\(\s*['"]\/api\/matches\/:id\/chat['"]\s*,\s*authenticateToken/
  );
});

test('Chat messages are limited to 300 characters', () => {
  assert.match(server, /message\.length > 300/);
});

test('Chat has a five-message limit within ten seconds', () => {
  assert.match(server, /recentMessages\.length >= 5/);
  assert.match(server, /now - timestamp < 10000/);
});

test('Chat messages are checked by AI moderation', () => {
  assert.match(server, /openai\.moderations\.create\(/);
  assert.match(server, /moderation\.results\[0\]\.flagged/);
});

// 20–23: AI Match Assistant
test('AI Match Assistant requires authentication', () => {
  assert.match(
    server,
    /app\.post\(\s*['"]\/api\/matches\/:id\/ask['"]\s*,\s*authenticateToken/
  );
});

test('AI Match Assistant validates question length', () => {
  assert.match(server, /question\.length > 300/);
});

test('AI Match Assistant uses live match data', () => {
  assert.match(server, /source: 'live_match_data'/);
  assert.match(server, /match\.runs/);
  assert.match(server, /match\.wickets/);
});

test('AI Match Assistant has a safe fallback response', () => {
  assert.match(
    server,
    /I don't have enough match information to answer that question yet/
  );
});

// 24–27: Ball history and reconnect recovery
test('Ball history rejects unknown matches', () => {
  assert.match(
    server,
    /app\.get\(\s*['"]\/api\/matches\/:id\/balls['"][\s\S]*?req\.params\.id !== 'demo'/
  );
});

test('Ball history reads the since sequence parameter', () => {
  assert.match(
    server,
    /const since = Number\(req\.query\.since \|\| 0\)/
  );
});

test('Ball history returns only newer sequence numbers', () => {
  assert.match(server, /ball\.seq > since/);
});

test('Ball history returns the filtered balls', () => {
  assert.match(server, /res\.json\(balls\)/);
});

// 28–32: Leaderboard
test('Leaderboard reads predictions from MongoDB', () => {
  assert.match(server, /Prediction\.find\(/);
});

test('Leaderboard uses the current match round', () => {
  assert.match(server, /roundId: match\.roundId/);
});

test('Leaderboard sorts by points and creation time', () => {
  assert.match(
    server,
    /\.sort\(\{\s*points:\s*-1,\s*createdAt:\s*1\s*\}\)/
  );
});

test('Leaderboard retrieves fan names', () => {
  assert.match(server, /User\.find\(/);
  assert.match(server, /\.select\('name'\)/);
});

test('Leaderboard returns its results', () => {
  assert.match(server, /leaderboard: results/);
});

// 33: Match listing
test('Match listing returns the current match', () => {
  assert.match(
    server,
    /app\.get\(\s*['"]\/api\/matches['"]\s*,[\s\S]*?res\.json\(\[match\]\)/
  );
});

// 34–35: Socket.IO connection handling
test('Socket.IO handles fan connections', () => {
  assert.match(server, /io\.on\('connection'/);
});

test('Socket.IO handles fan disconnections', () => {
  assert.match(server, /socket\.on\('disconnect'/);
});

// 36: Realtime ball broadcasting
test('Ball updates are broadcast through Socket.IO', () => {
  assert.match(server, /io\.emit\('ball_update',\s*ball\)/);
});

// 37: Manual admin simulation
test('Admin simulation records and broadcasts generated balls', () => {
  assert.match(server, /ballHistory\.push\(ball\)/);
  assert.match(server, /io\.emit\('ball_update',\s*ball\)/);
});