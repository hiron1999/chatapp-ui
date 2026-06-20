import { createContext, useState, useCallback } from "react";
import useWebsocet from "./useWebSocet";

const MessageContext = createContext();

export const MessageProvider = ({ children, userId }) => {
    const [messages, setMessages] = useState([]);

    const handleIncoming = useCallback((msg, roomId) => {
        const parseTextSender = (text) => {
            if (typeof text !== 'string') return { from: undefined, text };
            const parts = text.split(':');
            if (parts.length <= 1) return { from: undefined, text };
            const candidate = parts[0].trim();
            const rest = parts.slice(1).join(':').trim();
            if (!candidate || candidate.length > 30 || rest.length === 0) {
                return { from: undefined, text };
            }
            return { from: candidate, text: rest };
        };

        const normalizeObjectMessage = (message) => {
            const rawText = message.msg || message.text || message.message || message.body || JSON.stringify(message);
            const parsedText = parseTextSender(rawText);
            const from =  parsedText.from || message.from || message.sender || message.user || "server";
            const to = message.to || message.recipient || message.target || undefined;
            const normalizedRoomId = message.roomID || message.roomId || message.room || roomId || undefined;
            const text = parsedText.text;

            return {
                ...message,
                from,
                to,
                roomId: normalizedRoomId,
                text,
                timestamp: message.timestamp || Date.now(),
            };
        };

        const normalized = (typeof msg === "string")
            ? (() => {
                const parsed = parseTextSender(msg);
                return {
                    from: parsed.from || "server",
                    to: roomId ? undefined : userId,
                    roomId: roomId,
                    text: parsed.text,
                    timestamp: Date.now()
                };
            })()
            : normalizeObjectMessage(msg);

        console.log("Incoming message:", normalized);
        setMessages(prev => {
            if (normalized.from === userId) {
                const isDuplicate = prev.some(m => {
                    const roomMatch = normalized.roomId ? (m.roomId === normalized.roomId) : (m.to === normalized.to);
                    return m.from === normalized.from && 
                           roomMatch &&
                           m.text === normalized.text && 
                           Math.abs((m.timestamp || 0) - (normalized.timestamp || 0)) < 5000;
                });
                if (isDuplicate) {
                    console.log("Skipping duplicate message from self:", normalized);
                    return prev;
                }
            }
            return [...prev, normalized];
        });
    }, [userId]);

    const { send: sendToServer, createRoom, joinRoom, leaveRoom, sendRoom: sendRoomToServer, currentRoomId } = useWebsocet(userId, handleIncoming);

    const send = useCallback((message) => {
        const normalized = {
            ...message,
            from: message.from || message.sender || userId,
            to: message.to || message.recipient || message.target,
            text: message.text || message.message || message.body || JSON.stringify(message),
            timestamp: message.timestamp || Date.now(),
        };
        setMessages(prev => [...prev, normalized]);
        sendToServer(message);
    }, [sendToServer, userId]);

    const sendRoom = useCallback((message) => {
        const normalized = {
            ...message,
            from: message.from || message.sender || userId,
            to: message.to || message.recipient || message.target || message.roomID || message.roomId || message.room || currentRoomId,
            roomId: message.roomID || message.roomId || message.room || currentRoomId,
            text: message.msg || message.text || message.message || message.body || JSON.stringify(message),
            timestamp: message.timestamp || Date.now(),
        };
        setMessages(prev => [...prev, normalized]);
        sendRoomToServer(message);
    }, [sendRoomToServer, userId, currentRoomId]);

    return (
        <MessageContext.Provider value={{ send, createRoom, joinRoom, leaveRoom, sendRoom, currentRoomId, messages }}>
            {children}
        </MessageContext.Provider>
    );
};

export default MessageContext;