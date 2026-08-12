// Example Integration: src/SCREEN/8-CHATBOT/chatbotWithFirebase.js
// Use this as a reference to integrate Firebase into your chatbot

import React, { useState } from 'react';
import { useMessages } from '../../hooks/useFirebase';
import './chatbot.css';

function ChatbotWithFirebase() {
  const chatId = 'main-chat'; // or get from props/context
  const userId = JSON.parse(sessionStorage.getItem('currentUser') || '{}')?.id || 'anonymous';
  
  const { messages, loading, error, addMessage } = useMessages(chatId);
  const [messageInput, setMessageInput] = useState('');
  const [isSending, setIsSending] = useState(false);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!messageInput.trim()) return;

    setIsSending(true);
    const result = await addMessage(userId, messageInput);
    
    if (result.success) {
      setMessageInput('');
    } else {
      alert('Error sending message: ' + result.error?.message);
    }
    setIsSending(false);
  };

  if (loading) return <div>Loading messages...</div>;
  if (error) return <div>Error: {error.message}</div>;

  return (
    <div className="chatbot-container">
      <h1>Chatbot with Firebase</h1>
      
      {/* Messages Display */}
      <div className="messages-container">
        {messages.length === 0 ? (
          <p>No messages yet. Start a conversation!</p>
        ) : (
          messages.map((msg) => (
            <div 
              key={msg.id} 
              className={`message ${msg.userId === userId ? 'sent' : 'received'}`}
            >
              <p className="message-text">{msg.message}</p>
              <p className="message-time">
                {new Date(msg.timestamp).toLocaleTimeString()}
              </p>
            </div>
          ))
        )}
      </div>

      {/* Message Input */}
      <form onSubmit={handleSendMessage} className="message-form">
        <input
          type="text"
          placeholder="Type your message..."
          value={messageInput}
          onChange={(e) => setMessageInput(e.target.value)}
          disabled={isSending}
          required
        />
        <button type="submit" disabled={isSending}>
          {isSending ? 'Sending...' : 'Send'}
        </button>
      </form>
    </div>
  );
}

export default ChatbotWithFirebase;
