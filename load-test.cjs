const { io } = require("socket.io-client");

const SERVER_URL = "https://krikbuzz-live-wtod.onrender.com";
const CLIENT_COUNT = 50;
const TARGET_BALLS = 10;
const TIME_LIMIT = 180000;

const sockets = [];
const connected = new Set();
const results = new Map();

let measuring = false;
let finished = false;

function finish() {
  if (finished) return;
  finished = true;

  console.log("\n========== 50-CLIENT TEST ==========");

  console.log(`Connected at finish: ${connected.size}/50`);

  const balls = [...results.values()].sort(
    (a, b) => a.seq - b.seq
  );

  let passed = 0;

  for (const ball of balls) {
    const count = ball.received.size;
    const spread = ball.lastAt - ball.firstAt;
    const success = count === CLIENT_COUNT && spread <= 1000;

    if (success) passed++;

    console.log(
      `Ball ${ball.seq}: ${count}/50 clients, ` +
      `${spread} ms fanout spread — ${success ? "PASS" : "REVIEW"}`
    );
  }

  console.log(`\nBalls measured: ${balls.length}`);
  console.log(`Balls meeting 50-client / 1-second target: ${passed}`);

  if (balls.length >= TARGET_BALLS && passed >= TARGET_BALLS) {
    console.log("RESULT: PASS for this 10-ball test.");
  } else {
    console.log("RESULT: INCOMPLETE or TARGET NOT MET.");
  }

  sockets.forEach(socket => socket.disconnect());
  process.exit(0);
}

function startMeasuring() {
  if (measuring || connected.size !== CLIENT_COUNT) return;

  measuring = true;
  console.log("\nAll 50 clients connected. Measuring the next 10 balls...");
}

for (let i = 0; i < CLIENT_COUNT; i++) {
  const socket = io(SERVER_URL, {
    reconnection: false,
    timeout: 20000
  });

  sockets.push(socket);

  socket.on("connect", () => {
    connected.add(i);
    console.log(`Connected: ${connected.size}/50`);
    startMeasuring();
  });

  socket.on("connect_error", error => {
    console.log(`Client ${i + 1} error: ${error.message}`);
  });

  socket.on("disconnect", reason => {
    connected.delete(i);
    console.log(`Client ${i + 1} disconnected: ${reason}`);
  });

  socket.on("ball_update", ball => {
    if (!measuring || finished) return;

    if (!results.has(ball.seq)) {
      results.set(ball.seq, {
        seq: ball.seq,
        received: new Set(),
        firstAt: Date.now(),
        lastAt: Date.now()
      });
    }

    const result = results.get(ball.seq);

    if (result.received.has(i)) return;

    const now = Date.now();
    result.received.add(i);
    result.lastAt = now;

    if (result.received.size === CLIENT_COUNT) {
      console.log(`Ball ${ball.seq}: received by all 50 clients.`);
    }

    const completedBalls = [...results.values()].filter(
  item => item.received.size === CLIENT_COUNT
).length;

if (completedBalls >= TARGET_BALLS) {
  finish();
}
  });
}

setTimeout(() => {
  console.log("\nTime limit reached.");
  finish();
}, TIME_LIMIT);