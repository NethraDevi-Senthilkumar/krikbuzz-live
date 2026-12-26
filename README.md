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
GET| "/api/matches/:id/balls?since=:seq"| Retrieve ball history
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