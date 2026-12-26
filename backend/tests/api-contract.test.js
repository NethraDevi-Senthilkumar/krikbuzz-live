import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const serverPath = fileURLToPath(
  new URL('../server.js', import.meta.url)
);

const server = readFileSync(serverPath, 'utf8');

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

test('Admin simulation requires authentication and admin role', () => {
  const pattern =
    /app\.post\(\s*['"]\/api\/matches\/:id\/simulate['"]\s*,\s*authenticateToken\s*,\s*requireAdmin/;

  assert.match(server, pattern);
});