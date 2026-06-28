import { Message } from './dataModel/Message';
import './App.css';
import { useContext, useState, useEffect, useRef } from 'react';
import MessageContext, { MessageProvider } from './MessageProvider';
import { useNotification } from './notification';

function ChatUI({ userName, theme, onToggleTheme }) {
  const [text, setTxt] = useState("");
  const [roomInput, setRoomInput] = useState("");
  const [privateInput, setPrivateInput] = useState("");
  const [activeChat, setActiveChat] = useState({ type: null, id: null }); // type: 'room' | 'private', id: roomId | recipientName
  const [myRooms, setMyRooms] = useState(() => {
    const saved = localStorage.getItem(`chat_rooms_${userName}`);
    return saved ? JSON.parse(saved) : [];
  });
  const [myPrivateChats, setMyPrivateChats] = useState(() => {
    const saved = localStorage.getItem(`chat_privates_${userName}`);
    return saved ? JSON.parse(saved) : [];
  });

  const { send, createRoom, joinRoom, leaveRoom, sendRoom, messages } = useContext(MessageContext);
  const chatEndRef = useRef(null);
  const [lastReadTimestamps, setLastReadTimestamps] = useState({});

  // Automatically add users to DM list when a private message is received
  useEffect(() => {
    if (!messages || messages.length === 0) return;
    
    const lastMsg = messages[messages.length - 1];
    if (!lastMsg) return;

    const isPrivateDM = !lastMsg.roomId && 
                        lastMsg.to === userName && 
                        lastMsg.from && 
                        lastMsg.from !== userName && 
                        lastMsg.from !== 'server';

    if (isPrivateDM) {
      const sender = lastMsg.from;
      setMyPrivateChats(prev => {
        if (!prev.includes(sender)) {
          return [...prev, sender];
        }
        return prev;
      });
    }
  }, [messages, userName]);

  // Track the timestamp when a private chat is read
  useEffect(() => {
    if (activeChat.type === 'private' && activeChat.id) {
      setLastReadTimestamps(prev => ({
        ...prev,
        [activeChat.id]: Date.now()
      }));
    }
  }, [activeChat, messages]);

  // Calculate unread message count for a given user
  const getUnreadCount = (senderName) => {
    if (activeChat.type === 'private' && activeChat.id === senderName) {
      return 0;
    }
    const lastRead = lastReadTimestamps[senderName] || 0;
    return messages.filter(m => 
      !m.roomId && 
      m.from === senderName && 
      m.to === userName && 
      (m.timestamp || 0) > lastRead
    ).length;
  };

  // Keep track of my rooms in local storage
  useEffect(() => {
    localStorage.setItem(`chat_rooms_${userName}`, JSON.stringify(myRooms));
  }, [myRooms, userName]);

  // Keep track of private chats in local storage
  useEffect(() => {
    localStorage.setItem(`chat_privates_${userName}`, JSON.stringify(myPrivateChats));
  }, [myPrivateChats, userName]);

  // Scroll to bottom on new messages
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Handle room creation
  const handleCreateRoom = (e) => {
    e.preventDefault();
    if (!roomInput.trim()) return;
    const roomId = roomInput.trim();
    createRoom(roomId);
    if (!myRooms.includes(roomId)) {
      setMyRooms(prev => [...prev, roomId]);
    }
    setActiveChat({ type: 'room', id: roomId });
    setRoomInput("");
  };

  // Handle room joining
  const handleJoinRoom = (e) => {
    e.preventDefault();
    if (!roomInput.trim()) return;
    const roomId = roomInput.trim();
    joinRoom(roomId);
    if (!myRooms.includes(roomId)) {
      setMyRooms(prev => [...prev, roomId]);
    }
    setActiveChat({ type: 'room', id: roomId });
    setRoomInput("");
  };

  // Switch room
  const handleSwitchRoom = (roomId) => {
    joinRoom(roomId);
    setActiveChat({ type: 'room', id: roomId });
  };

  // Handle private chat initialization
  const handleStartPrivate = (e) => {
    e.preventDefault();
    if (!privateInput.trim()) return;
    const recipient = privateInput.trim();
    if (!myPrivateChats.includes(recipient)) {
      setMyPrivateChats(prev => [...prev, recipient]);
    }
    leaveRoom(); // Leave stomp room if we enter private chat
    setActiveChat({ type: 'private', id: recipient });
    setPrivateInput("");
  };

  // Switch private chat
  const handleSwitchPrivate = (recipient) => {
    leaveRoom();
    setActiveChat({ type: 'private', id: recipient });
  };

  // Handle sending a message in active chat
  const handleMessageSubmit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;

    if (activeChat.type === 'room') {
      const roomMsg = {
        from: userName,
        msg: text.trim(),
        roomID: activeChat.id
      };
      sendRoom(roomMsg);
    } else if (activeChat.type === 'private') {
      send(new Message(userName, activeChat.id, text.trim()));
    }
    setTxt("");
  };

  // Leave active room completely
  const handleLeaveCurrentRoom = () => {
    leaveRoom();
    setActiveChat({ type: null, id: null });
  };

  // Filter messages based on active view
  console.log("[ChatUI] activeChat", activeChat);
  console.log("[ChatUI] all messages", messages);
  const filteredMessages = messages.filter(m => {
    const isRoomMessage = activeChat.type === 'room' && (
      m.roomId === activeChat.id ||
      m.room === activeChat.id ||
      m.to === activeChat.id ||
      m.destination === activeChat.id
    );
    const isPrivateMessage = activeChat.type === 'private' && (
      (m.from === userName && m.to === activeChat.id) ||
      (m.from === activeChat.id && m.to === userName) ||
      (m.sender === userName && m.recipient === activeChat.id) ||
      (m.sender === activeChat.id && m.recipient === userName)
    );
    const match = isRoomMessage || isPrivateMessage;
    console.log("[ChatUI] message filter check", { m, activeChat, match });
    // debugger; // uncomment to pause in browser devtools when filtering messages
    return match;
  });

  console.log("[ChatUI] filteredMessages", filteredMessages);

  return (
    <div className={`chat-container ${activeChat.type ? 'chat-active' : 'sidebar-active'}`}>
      {/* Sidebar */}
      <div className="sidebar">
        <div className="sidebar-header">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2>ChatHub</h2>
            <button className="theme-toggle-btn" onClick={onToggleTheme} title="Toggle Theme">
              {theme === 'dark' ? (
                <svg stroke="currentColor" fill="none" strokeWidth="2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round" height="1.2em" width="1.2em" xmlns="http://www.w3.org/2000/svg">
                  <circle cx="12" cy="12" r="5"></circle>
                  <line x1="12" y1="1" x2="12" y2="3"></line>
                  <line x1="12" y1="21" x2="12" y2="23"></line>
                  <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
                  <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
                  <line x1="1" y1="12" x2="3" y2="12"></line>
                  <line x1="21" y1="12" x2="23" y2="12"></line>
                  <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
                  <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
                </svg>
              ) : (
                <svg stroke="currentColor" fill="none" strokeWidth="2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round" height="1.2em" width="1.2em" xmlns="http://www.w3.org/2000/svg">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
                </svg>
              )}
            </button>
          </div>
          <div className="user-badge" style={{ marginTop: '0.5rem' }}>{userName}</div>
        </div>

        <div className="sidebar-sections">
          {/* Rooms section */}
          <div className="sidebar-section">
            <h3>Rooms</h3>
            <form onSubmit={handleJoinRoom} className="input-group">
              <input
                className="input-field"
                type="text"
                placeholder="Room Name"
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value)}
              />
              <button className="btn" type="submit">Join</button>
            </form>
            <button className="btn btn-secondary" onClick={handleCreateRoom} type="button" style={{ marginTop: '0.25rem' }}>
              + Create Room
            </button>

            {myRooms.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginTop: '0.5rem' }}>
                {myRooms.map(r => (
                  <button
                    key={r}
                    onClick={() => handleSwitchRoom(r)}
                    className={`btn btn-secondary ${activeChat.type === 'room' && activeChat.id === r ? 'btn-active' : ''}`}
                    style={{
                      justifyContent: 'flex-start',
                      background: activeChat.type === 'room' && activeChat.id === r ? 'rgba(99, 102, 241, 0.25)' : '',
                      borderColor: activeChat.type === 'room' && activeChat.id === r ? 'var(--color-primary)' : ''
                    }}
                  >
                    # {r}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Private Chats section */}
          <div className="sidebar-section">
            <h3>Direct Messages</h3>
            <form onSubmit={handleStartPrivate} className="input-group">
              <input
                className="input-field"
                type="text"
                placeholder="Username"
                value={privateInput}
                onChange={(e) => setPrivateInput(e.target.value)}
              />
              <button className="btn btn-secondary" type="submit">Chat</button>
            </form>

            {myPrivateChats.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginTop: '0.5rem' }}>
                {myPrivateChats.map(u => {
                  const unread = getUnreadCount(u);
                  const isActive = activeChat.type === 'private' && activeChat.id === u;
                  return (
                    <button
                      key={u}
                      onClick={() => handleSwitchPrivate(u)}
                      className={`btn btn-secondary ${isActive ? 'btn-active' : ''}`}
                      style={{
                        justifyContent: 'flex-start',
                        background: isActive ? 'rgba(236, 72, 153, 0.2)' : '',
                        borderColor: isActive ? 'var(--color-secondary)' : '',
                        width: '100%'
                      }}
                    >
                      <span>@ {u}</span>
                      {unread > 0 && (
                        <span className="unread-badge">
                          {unread}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Active status card */}
          {activeChat.type && (
            <div className="active-session-card">
              <div>
                <div className="session-type">{activeChat.type === 'room' ? 'Connected to Room' : 'Messaging User'}</div>
                <div className="session-value">{activeChat.type === 'room' ? `# ${activeChat.id}` : `@ ${activeChat.id}`}</div>
              </div>
              {activeChat.type === 'room' && (
                <button className="btn btn-danger" onClick={handleLeaveCurrentRoom}>Leave Room</button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="chat-main">
        {activeChat.type ? (
          <>
            <div className="chat-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button className="mobile-back-btn" onClick={() => setActiveChat({ type: null, id: null })} title="Back to menu">
                  <svg stroke="currentColor" fill="none" strokeWidth="2.5" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round" height="1.25em" width="1.25em" xmlns="http://www.w3.org/2000/svg">
                    <line x1="19" y1="12" x2="5" y2="12"></line>
                    <polyline points="12 19 5 12 12 5"></polyline>
                  </svg>
                </button>
                <h3>{activeChat.type === 'room' ? `# ${activeChat.id}` : `@ ${activeChat.id}`}</h3>
              </div>
              <div className="active-status">Online</div>
            </div>

            <div className="chat-messages">
              {filteredMessages.length ? (
                filteredMessages.map((m, idx) => {
                  console.log("filtered messages ---",m)
                  const isOutgoing = m.from === userName;
                  const isSystem = m.from === 'server';
                  let bubbleClass = "message-bubble ";
                  if (isSystem) bubbleClass += "system";
                  else if (isOutgoing) bubbleClass += "outgoing";
                  else bubbleClass += "incoming";

                  return (
                    <div key={idx} className={bubbleClass}>
                      {!isSystem && (
                        <div className="message-meta">
                          <strong>{isOutgoing ? 'You' : m.from}</strong>
                          <span>{new Date(m.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      )}
                      <div className="message-text">{m.text || m.message || m.body || JSON.stringify(m)}</div>
                    </div>
                  );
                })
              ) : (
                <div className="chat-empty">
                  <svg stroke="currentColor" fill="none" strokeWidth="2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round" height="1em" width="1em" xmlns="http://www.w3.org/2000/svg"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
                  <p>Send a message to start the conversation!</p>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <div className="chat-footer">
              <form onSubmit={handleMessageSubmit} className="input-group">
                <input
                  className="input-field"
                  type="text"
                  placeholder={activeChat.type === 'room' ? `Message #${activeChat.id}` : `Message @${activeChat.id}`}
                  value={text}
                  onChange={(e) => setTxt(e.target.value)}
                />
                <button className="btn" type="submit">Send</button>
              </form>
            </div>
          </>
        ) : (
          <div className="chat-empty" style={{ padding: '3rem' }}>
            <svg stroke="currentColor" fill="none" strokeWidth="1.5" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round" height="1em" width="1em" xmlns="http://www.w3.org/2000/svg"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path><path d="M8 10h.01"></path><path d="M12 10h.01"></path><path d="M16 10h.01"></path></svg>
            <h2>Welcome to ChatHub, {userName}!</h2>
            <p>Join a room or start a direct message from the sidebar to start chatting.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function App() {
  const [name, setName] = useState("");
  const [submittedName, setSubmittedName] = useState("");
  const [isJoined, setIsJoined] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { addNotification } = useNotification();

  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('chat_theme') || 'dark';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('chat_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  const handleNameSubmit = (event) => {
    event.preventDefault();
    if (name.trim()) {
      setError("");
      setIsLoading(true);
      setSubmittedName(name.trim());
    }
  };

  const handleLoginSuccess = () => {
    setIsJoined(true);
    setIsLoading(false);
    addNotification("Successfully connected to ChatHub!", "success");
  };

  const handleLoginError = (err) => {
    setError(err);
    setIsLoading(false);
    setSubmittedName("");
    addNotification(err, "error");
  };

  return (
    <div className="App">
      <button className="theme-toggle-floating" onClick={toggleTheme} title="Toggle Theme">
        {theme === 'dark' ? (
          <svg stroke="currentColor" fill="none" strokeWidth="2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round" height="1.2em" width="1.2em" xmlns="http://www.w3.org/2000/svg">
            <circle cx="12" cy="12" r="5"></circle>
            <line x1="12" y1="1" x2="12" y2="3"></line>
            <line x1="12" y1="21" x2="12" y2="23"></line>
            <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
            <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
            <line x1="1" y1="12" x2="3" y2="12"></line>
            <line x1="21" y1="12" x2="23" y2="12"></line>
            <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
            <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
          </svg>
        ) : (
          <svg stroke="currentColor" fill="none" strokeWidth="2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round" height="1.2em" width="1.2em" xmlns="http://www.w3.org/2000/svg">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
          </svg>
        )}
      </button>
      
      {!isJoined ? (
        <div className="glass-card">
          <h1 style={{ marginBottom: '1.5rem', textAlign: 'center', background: 'linear-gradient(135deg, #a5b4fc, #ec4899)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', fontWeight: 800 }}>
            ChatHub
          </h1>
          <form onSubmit={handleNameSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <label style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>Enter your username</label>
              <input
                className="input-field"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Satoshi"
                disabled={isLoading}
                autoFocus
              />
            </div>
            <button className="btn btn-full" type="submit" disabled={isLoading}>
              {isLoading ? (
                <>
                  <span className="spinner" style={{ marginRight: '0.5rem' }}></span>
                  Connecting...
                </>
              ) : (
                "Get Started"
              )}
            </button>
          </form>
          {error && <div className="error-message">{error}</div>}
        </div>
      ) : null}

      {submittedName && (
        <MessageProvider
          userId={submittedName}
          onLoginSuccess={handleLoginSuccess}
          onLoginError={handleLoginError}
        >
          {isJoined && <ChatUI userName={submittedName} theme={theme} onToggleTheme={toggleTheme} />}
        </MessageProvider>
      )}
    </div>
  );
}

export default App;
