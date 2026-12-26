# Krikbuzz Live — System Architecture

## 1. Overview

Krikbuzz Live is an AI-powered real-time cricket match centre built with React, Node.js, Express, Socket.IO, and MongoDB.

It supports live ball-by-ball updates, fan predictions, leaderboards, real-time chat, AI moderation, and a match-aware AI assistant.

## 2. System Architecture Diagram

```mermaid
flowchart TD
    A[Fan / Admin Browser] --> B[React Frontend]
    B --> C[Express REST API]
    B <-->|Real-time events| D[Socket.IO Server]
    C --> E[Authentication and Authorization]
    E --> F[MongoDB]
    C --> F
    D --> G[Live Match Simulator]
    G --> D
    C --> H[AI Moderation]
    C --> I[Match-aware AI Assistant]
```

## 3. Main Components

### Frontend
- React application with a live cricket dashboard.
- Connects to backend APIs using HTTP.
- Uses Socket.IO client for real-time match and chat updates.
- Tracks the latest ball sequence to recover missed updates after reconnecting.

### Backend
- Node.js and Express provide REST API endpoints.
- Socket.IO broadcasts live match and chat events.
- JWT authentication protects fan and admin operations.
- Admin-only authorization protects manual match simulation.
- Match simulator generates demo match events.

### Database
MongoDB stores persistent application data.

Main data models:
- User: account information and role.
- Prediction: match, round, user, predicted winner, and points.
- ChatMessage: sender, message, and timestamp.

Live match state and ball history are maintained in backend memory.

## 4. Data Flow

### Live Match Updates
1. The simulator generates a ball update.
2. The backend updates match state and sequence number.
3. Socket.IO broadcasts the update.
4. Connected clients update their dashboards.
5. Reconnecting clients request missed balls using the last received sequence number.

### Predictions
1. Authenticated fans submit a prediction.
2. Backend validates the match, prediction window, and selected team.
3. MongoDB stores the prediction.
4. A unique compound index prevents duplicate predictions per user and round.

### Fan Chat
1. Authenticated fan sends a message.
2. Backend checks message length and rate limits.
3. AI moderation checks the message.
4. Accepted messages are stored and broadcast through Socket.IO.

### AI Match Assistant
The backend uses current match state to construct grounded, rule-based answers. This avoids relying on an unrestricted language model to invent live match statistics.

## 5. Security

- JWT-based authentication.
- Role-based admin authorization.
- Password hashing with bcrypt.
- Prediction uniqueness enforced by MongoDB.
- Chat rate limiting.
- AI moderation for submitted chat messages.
- Environment variables used for secrets and configuration.

## 6. Technical Trade-offs and Limitations

- Live match state and ball history are currently in memory. They can be lost when the backend restarts.
- The current realtime architecture uses a single Socket.IO server.
- The 50-client load test verified event delivery to all 50 connected clients for 10 consecutive ball updates. The measured receipt spread was 11–44 ms on one test machine; this does not establish absolute server-to-client latency across distributed networks.
- At larger scale, horizontal backend scaling, a Socket.IO Redis adapter, message queues, database indexing, and caching would be considered.
- The deployed Render free service may sleep after inactivity.

## 7. Testing

- 37 automated backend source-code contract tests passed.
- Frontend production build completed successfully.
- Public authentication, live updates, chat, moderation, AI assistant, and admin authorization were tested.
- Reconnection recovery was tested.
- A 50-client realtime fanout test was completed.