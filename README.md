Krikbuzz Live 🏏

AI-Powered Real-Time Cricket Match Centre

Krikbuzz Live is an AI-powered cricket match centre built to deliver live ball-by-ball updates, real-time match experiences, fan predictions, leaderboards, interactive chat, and AI-powered match insights.

The platform combines real-time communication and AI capabilities to make following a cricket match more interactive and engaging.

Key Features

- Live Match Centre: Real-time ball-by-ball updates and live score tracking.
- Live Match Simulation: An always-running demo match that continuously generates cricket events.
- Reconnection Recovery: Retrieves missed ball updates when fans reconnect.
- Fan Authentication: Secure signup and login using JWT authentication and password hashing.
- Role-Based Access: Separate fan and administrator permissions.
- Match Predictions: Fans predict the winning team before the prediction window closes.
- Leaderboard: Automatically awards points based on prediction results.
- Real-Time Fan Chat: Live messaging with persistent chat history.
- AI Chat Moderation: Moderates submitted chat messages.
- AI Match Assistant: Answers match-related questions using current match information.

Technology Stack

Frontend

- React
- Vite
- CSS
- Socket.IO Client

Backend

- Node.js
- Express.js
- Socket.IO

Database and Authentication

- MongoDB
- Mongoose
- JSON Web Tokens (JWT)
- bcryptjs

AI Integration

- OpenAI API
- AI-powered chat moderation
- Grounded match question answering

Project Structure

krikbuzz-live/
├── backend/
│   ├── models/
│   ├── server.js
│   ├── package.json
│   └── .env
├── src/
│   ├── App.jsx
│   ├── App.css
│   └── ...
├── public/
├── package.json
└── README.md

Installation and Setup

1. Clone the repository

git clone YOUR_GITHUB_REPOSITORY_URL
cd krikbuzz-live

2. Install frontend dependencies

npm install

3. Install backend dependencies

cd backend
npm install

4. Configure environment variables

Create a ".env" file inside the "backend" folder.

Configure the following variables using the names expected by the backend:

MONGODB_URI=YOUR_MONGODB_CONNECTION_STRING
JWT_SECRET=YOUR_SECURE_SECRET
OPENAI_API_KEY=YOUR_OPENAI_API_KEY
ADMIN_EMAIL=YOUR_ADMIN_EMAIL
ADMIN_PASSWORD=YOUR_ADMIN_PASSWORD

Also configure the administrator credentials required by the backend.

Never commit your ".env" file or expose API keys and passwords.

5. Start the backend

From the "backend" directory:

npm run dev

6. Start the frontend

Open another terminal in the project root:

npm run dev

Open the local Vite URL displayed in the terminal.

API Endpoints

Method| Endpoint| Purpose
GET| "/api/health"| Backend health check
POST| "/api/auth/signup"| Fan registration
POST| "/api/auth/login"| User login
GET| "/api/matches"| Retrieve matches
GET| "/api/matches/:id/balls?since=<seq>"| Retrieve ball history
POST| "/api/matches/:id/predictions"| Submit prediction
GET| "/api/matches/:id/leaderboard"| Retrieve leaderboard
POST| "/api/matches/:id/chat"| Send chat message
GET| "/api/matches/:id/chat"| Retrieve chat history
POST| "/api/matches/:id/ask"| Ask the AI Match Assistant
POST| "/api/matches/:id/simulate"| Admin-only match simulation

Real-Time Communication

Krikbuzz Live uses Socket.IO to deliver live match events and chat messages.

The platform supports:

- Real-time ball updates.
- Match state updates.
- Live fan chat.
- Reconnection and missed-event recovery using sequence numbers.

Security

- Password hashing.
- JWT-based authentication.
- Server-side role verification.
- Protected administrator operations.
- Prediction validation and duplicate protection.
- Chat message validation and rate limiting.
- AI-powered chat moderation.

Demo Match

The application includes a continuously running demonstration match with the match ID:

demo

This allows users and evaluators to explore the live match experience.

Project Objective

Krikbuzz Live aims to demonstrate how real-time systems, AI integration, secure backend architecture, and interactive user experiences can come together to create an engaging cricket platform.

Built for India AI Open 2026 National AI Hackathon.

## Testing and Verification

### Backend Contract Tests

Run the backend contract tests:

```bash
cd backend
npm test
```

The test suite checks:

- Required API endpoint registration.
- Authentication and administrator access.
- Prediction validation and duplicate protection.
- Chat validation, rate limiting, and AI moderation.
- AI Match Assistant response safeguards.
- Ball-history sequence recovery.
- Leaderboard and Socket.IO event handling.

### Frontend Production Build

From the project root:

```bash
npm run build
```

These checks help verify backend contracts and frontend build readiness.

### Realtime Load Test

A Socket.IO load test was performed against the deployed backend.

Test results:

- 50 simulated clients connected successfully.
- All 50 clients received 10 consecutive ball updates.
- Measured difference between the earliest and latest client receipt times was 11–44 milliseconds across those updates.
- All 50 clients disconnected cleanly after the test.

Note: The test used clients running from one test machine. Receipt-time spread measures fanout consistency, not absolute server-to-client delivery latency. It does not independently prove the one-second delivery requirement across geographically distributed networks.

## AI Walkthrough Preparation

### 1. How does a reconnecting fan receive missed balls?

Each ball update has a sequence number. The frontend tracks the latest received sequence number. When a fan reconnects, it requests ball history using the `since` parameter and applies newer events while ignoring stale updates.

### 2. How does the AI Match Assistant avoid inventing statistics?

The Match Assistant uses current server-side match data to construct answers. It provides grounded responses for supported questions and a fallback response when the requested information is unavailable.

### 3. What would become a bottleneck at 100,000 fans?

The current single-server architecture would face increased Socket.IO connection and event-delivery load, along with database read and write pressure.

Potential scaling improvements include:

- Horizontal backend scaling.
- Redis adapter for Socket.IO.
- Message queues for event distribution.
- Database indexing and caching.
- CDN delivery for static assets.

## AI Usage Log

AI tools were used during development to assist with:
- Planning the application architecture and development workflow.
- Debugging frontend and backend issues.
- Reviewing API contracts, authentication, and authorization.
- Preparing and improving automated tests.
- Designing grounded, match-aware responses for the AI Match Assistant.
- Improving documentation and preparing technical walkthrough explanations.

All generated code and suggestions were reviewed, tested, and integrated by the developer. The final implementation and project decisions were made by the developer.

## Test Login Instructions

### Demo Fan Account

- Website: https://krikbuzz-live-nu-lovat.vercel.app/
- Email: krikbuzzjudge@example.com
- Password: JudgeDemo@2026
- Role: Fan

### Fan Account
1. Open the deployed application.
2. Click Sign In.
3. Create a fan account using the Sign Up option.
4. Log in with the registered email and password.
5. Explore live scores, predictions, leaderboard, chat, and AI Match Assistant.

### Admin Account
An admin account is initialized using the backend environment variables.

Admin access credentials are provided separately for authorized evaluation. Admin users can access administrative match simulation features.

### Security Note
Never publish real passwords, API keys, JWT secrets, or database connection strings in this repository.

Feature Status

Completed

- Fan and admin authentication with role-based access.
- Live cricket score dashboard.
- Automatic ball-by-ball match simulation.
- Real-time updates using Socket.IO.
- Reconnection and missed-ball recovery.
- Fan predictions and leaderboard.
- Real-time fan chat.
- Chat rate limiting and AI moderation.
- Match-aware AI assistant.
- Admin-only manual match simulation.
- Automated backend contract tests.
- Public frontend and backend deployment.

Optional Bonus Features — Implemented

- Browser-based wicket notifications with enable/disable controls.
- Progressive Web App (PWA) with offline app access and last-score restoration.

Optional Bonus Feature — Not Implemented

- Voice-based Ask the Match.
