import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import './App.css';

const API_URL = import.meta.env.VITE_API_URL;

function App() {
  const [score, setScore] = useState({
    runs: 0,
    wickets: 0,
    balls: 0,
    battingTeam: 'India',
    bowlingTeam: 'Australia',
    status: 'live',
    innings: 1,
    sequence: 0,
    result: null
  });

  const lastSequenceRef = useRef(0);
  const [showLogin, setShowLogin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginMessage, setLoginMessage] = useState('');
  const [token, setToken] = useState(
    localStorage.getItem('token') || ''
);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState('');
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatError, setChatError] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [predictedWinner, setPredictedWinner] = useState('');
  const [predictionMessage, setPredictionMessage] = useState('');
  const [predictionError, setPredictionError] = useState('');
  const [leaderboard, setLeaderboard] = useState([]);
  

  useEffect(() => {
    let active = true;

    const socket = io(API_URL);

    // Apply a ball only if it is newer than the last received ball.
    const applyBall = (ball) => {
      if (!active || ball.seq <= lastSequenceRef.current) {
        return;
      }

      lastSequenceRef.current = ball.seq;

      setScore(previousScore => ({
        ...previousScore,
        runs: ball.runs,
        wickets: ball.wickets,
        balls: ball.balls,
        battingTeam: ball.battingTeam,
        bowlingTeam: ball.bowlingTeam,
        innings: ball.innings,
        status: ball.status,
        sequence: ball.seq
      }));
    };

    // Apply a match snapshot without overwriting newer information.
    const applyMatchUpdate = (match) => {
      if (!active) return;

      if (match.sequence < lastSequenceRef.current) {
        return;
      }

      lastSequenceRef.current = Math.max(
        lastSequenceRef.current,
        match.sequence || 0
      );

      setScore(previousScore => ({
        ...previousScore,
        runs: match.runs,
        wickets: match.wickets,
        balls: match.balls,
        battingTeam: match.battingTeam,
        bowlingTeam: match.bowlingTeam,
        innings: match.innings,
        status: match.status,
        sequence: match.sequence || lastSequenceRef.current,
        result: match.result || null
      }));
    };

    // Fetch the latest match snapshot.
    const loadMatch = async () => {
      try {
        const response = await fetch(`${API_URL}/api/matches`);

        if (!response.ok) {
          throw new Error('Could not fetch match information');
        }

        const data = await response.json();

        if (active && data.length > 0) {
          applyMatchUpdate(data[0]);
        }
      } catch (error) {
        console.error('Score error:', error);
      }
    };

    // Recover missed balls after reconnecting.
    const recoverMissedBalls = async () => {
      try {
        const response = await fetch(
          `${API_URL}/api/matches/demo/balls?since=${lastSequenceRef.current}`
        );

        if (!response.ok) {
          throw new Error('Could not recover missed balls');
        }

        const missedBalls = await response.json();

        missedBalls
          .sort((a, b) => a.seq - b.seq)
          .forEach(applyBall);

      } catch (error) {
        console.error('Missed-ball recovery error:', error);
      }
    };

    socket.on('ball_update', applyBall);
    socket.on('chat_message', (message) => {
  setChatMessages((previousMessages) => [
    ...previousMessages,
    message
  ]);
});

    socket.on('match_update', applyMatchUpdate);

    socket.on('connect', () => {
      recoverMissedBalls();
    });

    // Initial snapshot is loaded after listeners are registered.
    loadMatch();

    return () => {
      active = false;
      socket.disconnect();
    };
  }, []);

  const askMatchAssistant = async () => {
  if (!question.trim() || asking) return;

  setAsking(true);
  setAnswer('');
  setAskError('');

  try {
    const token = localStorage.getItem('token');

    if (!token) {
      throw new Error('Please sign in before asking a question.');
    }

    const response = await fetch(
      `${API_URL}/api/matches/demo/ask`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ question })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Could not get an answer.');
    }

    setAnswer(data.answer);
    setQuestion('');
  } catch (error) {
    setAskError(error.message);
  } finally {
    setAsking(false);
  }
};
const sendChatMessage = async () => {
  if (!chatInput.trim() || sendingChat) return;

  setSendingChat(true);
  setChatError('');

  try {
    const token = localStorage.getItem('token');

    if (!token) {
      throw new Error('Please sign in before sending messages.');
    }

    const response = await fetch(
      `${API_URL}/api/matches/demo/chat`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ message: chatInput.trim() })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Message could not be sent.');
    }

    setChatInput('');
  } catch (error) {
    setChatError(error.message);
  } finally {
    setSendingChat(false);
  }
};
const loadLeaderboard = async () => {
  try {
    const response = await fetch(
      `${API_URL}/api/matches/demo/leaderboard`
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error('Could not load leaderboard.');
    }

    setLeaderboard(
      Array.isArray(data) ? data : data.leaderboard || []
    );
  } catch (error) {
    setPredictionError(error.message);
  }
};
useEffect(() => {
  if (score.status !== 'completed') return;

  loadLeaderboard();

  const refreshTimer = setInterval(() => {
    loadLeaderboard();
  }, 2000);

  return () => clearInterval(refreshTimer);
}, [score.status, score.result]);
useEffect(() => {
  if (!token) return;

  const loadChatHistory = async () => {
    try {
      const response = await fetch(
        `${API_URL}/api/matches/demo/chat`,
        {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Could not load chat history.');
      }

      setChatMessages(previousMessages => {
        const combined = [...previousMessages, ...data.messages];
        const uniqueMessages = Array.from(
          new Map(combined.map(message => [message.id, message])).values()
        );

        return uniqueMessages.slice(-100);
      });
    } catch (error) {
      setChatError(error.message);
    }
  };

  loadChatHistory();
}, [token]);
useEffect(() => {
  loadLeaderboard();
}, []);

const submitPrediction = async () => {
  if (!predictedWinner) return;

  setPredictionMessage('');
  setPredictionError('');

  try {
    const token = localStorage.getItem('token');

    if (!token) {
      throw new Error('Please sign in before submitting a prediction.');
    }

    const response = await fetch(
      `${API_URL}/api/matches/demo/predictions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ predictedWinner })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Could not submit prediction.');
    }

    setPredictionMessage('Your prediction has been submitted!');
    await loadLeaderboard();
  } catch (error) {
    setPredictionError(error.message);
  }
};
const handleLogin = async (event) => {
  event.preventDefault();
  setLoginMessage('');

  try {
    const response = await fetch(`${API_URL}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email, password })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Login failed.');
    }

    localStorage.setItem('token', data.token);
    setToken(data.token);
    setShowLogin(false);
    setPassword('');
    setLoginMessage('Login successful!');
  } catch (error) {
    setLoginMessage(error.message);
  }
};
const handleLogout = () => {
  localStorage.removeItem('token');
  setToken('');
  setShowLogin(false);
  setPassword('');
  setLoginMessage('You have signed out.');
};
  const inningsLabel =
    score.innings === 1 ? '1st' :
    score.innings === 2 ? '2nd' :
    `${score.innings}th`;

  return (
    <div className="app">
      <header className="navbar">
        <div className="logo">
          🏏 Krik<span>buzz</span>
        </div>

        <nav>
          <a href="#home">Home</a>
          <a href="#live">Live Matches</a>
          <a href="#news">News</a>
        </nav>

{token ? (
  <button className="login-btn" onClick={handleLogout}>
    Sign Out
  </button>
) : (
  <button
    className="login-btn"
    onClick={() => setShowLogin(true)}
  >
    Sign In
  </button>
)}
      </header>

{showLogin && (
  <div className="login-overlay">
    <div className="login-form">
      <h2>Welcome to Krikbuzz Live</h2>
      <p>Sign in to continue</p>

      <form onSubmit={handleLogin}>
        <input
          type="email"
          placeholder="Email address"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />

        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />

        <button type="submit">Sign In</button>
      </form>

      {loginMessage && <p>{loginMessage}</p>}

      <button
        type="button"
        onClick={() => setShowLogin(false)}
      >
        Close
      </button>
    </div>
  </div>
)}
      <main className="container" id="home">
        <div className="welcome">
          <p className="eyebrow">
            YOUR AI-POWERED CRICKET CENTRE
          </p>

          <h1>Every ball. Every moment.</h1>

          <p>
            Follow the game, understand the action,
            and experience cricket live.
          </p>
        </div>

        <section className="match-section" id="live">
          <div className="section-heading">
            <h2>Live Match Centre</h2>

            <span className="live-tag">
              {score.status === 'live'
                ? '● LIVE'
                : score.status === 'completed'
                ? '● COMPLETED'
                : '● UPCOMING'}
            </span>
          </div>

          <div className="score-card">
            <div className="match-info">
              <span>INTERNATIONAL CRICKET</span>
              <span>DEMO MATCH</span>
            </div>

            <div className="teams">
              <div className="team">
                <div className="team-icon">🇮🇳</div>
                <h2>IND</h2>
                <p>India</p>
              </div>

              <div className="score">
                <h1>
                  {score.runs}/{score.wickets}
                </h1>

                <p>
                  {Math.floor(score.balls / 6)}.
                  {score.balls % 6} Overs
                </p>

                <span>VS</span>

                <div className="match-status">
                  <p>
                    🏏 {score.battingTeam} — BATTING
                  </p>

                  <p>
                    🎯 {score.bowlingTeam} — BOWLING
                  </p>

                  <p>
                    {score.status === 'live'
                      ? `LIVE · ${inningsLabel} Innings`
                      : score.status === 'completed'
                      ? 'MATCH COMPLETED'
                      : 'MATCH UPCOMING'}
                  </p>

                  {score.result && (
                    <p>{score.result}</p>
                  )}
                </div>
              </div>

              <div className="team">
                <div className="team-icon">🇦🇺</div>
                <h2>AUS</h2>
                <p>Australia</p>
              </div>
            </div>

            <div className="score-footer">
              <span>
                🏏 Live ball-by-ball updates are active
              </span>
            </div>
          </div>
        </section>

        <section className="ai-assistant" id="assistant">
  <div className="section-heading">
    <h2>🤖 AI Match Assistant</h2>
    <span className="live-tag">MATCH Q&A</span>
  </div>

  <p>
    Have a question about the live match? Ask Krikbuzz!
  </p>

  <form
    onSubmit={(event) => {
      event.preventDefault();
      askMatchAssistant();
    }}
  >
    <input
      type="text"
      value={question}
      onChange={(event) => setQuestion(event.target.value)}
      placeholder="Ask about the score, wickets, overs..."
      maxLength={300}
    />

    <button type="submit" disabled={asking || !question.trim()}>
      {asking ? 'Thinking...' : 'Ask'}
    </button>
  </form>

  {answer && (
    <div className="ai-answer">
      <strong>Krikbuzz Assistant</strong>
      <p>{answer}</p>
    </div>
  )}

  {askError && (
    <p className="ai-error">{askError}</p>
  )}
</section>

        <section className="features" id="news">
          <h2>Explore Krikbuzz Live</h2>

          <div className="feature-grid">
<div
  className="feature-card"
  onClick={() => document.getElementById('live')?.scrollIntoView({
    behavior: 'smooth'
  })}
  style={{ cursor: 'pointer' }}
>              <span>📊</span>
              <h3>Live Scorecard</h3>
              <p>Follow every run, wicket and over.</p>
            </div>

<div
  className="feature-card"
  onClick={() => document.getElementById('assistant')?.scrollIntoView({
    behavior: 'smooth'
  })}
  style={{ cursor: 'pointer' }}
>              <span>🤖</span>
              <h3>AI Match Assistant</h3>
              <p>Ask questions about the match.</p>
            </div>

<div
  className="feature-card prediction-card" id="predictions"
  onClick={() => document.getElementById('predictions')?.scrollIntoView({
    behavior: 'smooth'
  })}
>  <span>🎯</span>
  <h3>Match Predictions</h3>
  <p>Who do you think will win?</p>

  <div className="prediction-options">
    <button
      type="button"
      className={predictedWinner === 'India' ? 'selected' : ''}
      onClick={() => setPredictedWinner('India')}
    >
      India
    </button>

    <button
      type="button"
      className={predictedWinner === 'Australia' ? 'selected' : ''}
      onClick={() => setPredictedWinner('Australia')}
    >
      Australia
    </button>
  </div>

  <button
  type="button"
  onClick={submitPrediction}
  disabled={
    !predictedWinner ||
    score.balls > 0 ||
    score.status === 'completed'
  }
>
  Submit Prediction
</button>

  {predictionMessage && <p>{predictionMessage}</p>}
  {predictionError && <p className="chat-error">{predictionError}</p>}

  <h4>Leaderboard</h4>

  <button type="button" onClick={loadLeaderboard}>
    Refresh Leaderboard
  </button>

  <div className="leaderboard-list">
    {leaderboard.length === 0 ? (
      <p>No predictions yet.</p>
    ) : (
      leaderboard.map((item, index) => (
        <p key={item.id || index}>
          {index + 1}. {item.name} — {item.predictedWinner} — {item.points} points
        </p>
      ))
    )}
  </div>
</div>

  <div className="feature-card fan-chat">
  <span>💬</span>
  <h3>Fan Community</h3>
  <p>Chat live with other cricket fans!</p>

  <div className="chat-messages">
    {chatMessages.map((message, index) => (
      <div className="chat-message" key={message.id || index}>
        <strong>{message.name || 'Fan'}:</strong>
        {' '}
        {message.message}
      </div>
    ))}
  </div>

  <form
    onSubmit={(event) => {
      event.preventDefault();
      sendChatMessage();
    }}
  >
    <input
      type="text"
      value={chatInput}
      onChange={(event) => setChatInput(event.target.value)}
      placeholder="Write a message..."
      maxLength={300}
    />

    <button type="submit" disabled={sendingChat || !chatInput.trim()}>
      {sendingChat ? 'Sending...' : 'Send'}
    </button>
  </form>

  {chatError && <p className="chat-error">{chatError}</p>}
</div>
          </div>
        </section>
      </main>

      <footer>
        <p>© 2026 Krikbuzz Live | Built for cricket fans 🏏</p>
      </footer>
    </div>
  );
}

export default App;