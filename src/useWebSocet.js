import { stompClient } from "./connection/StompClient";
import { useEffect, useRef, useState, useCallback } from "react";

const useWebsocet = (userId, onMessage, onLoginSuccess, onLoginError) => {
    const [currentRoomId, setCurrentRoomId] = useState(null);
    const [isJoined, setIsJoined] = useState(false);
    const roomSubscriptionRef = useRef(null);

    const subscribeToRoomFeed = useCallback((roomId) => {
        if (roomSubscriptionRef.current) {
            roomSubscriptionRef.current.unsubscribe();
            roomSubscriptionRef.current = null;
        }
        console.log("Subscribing to room feed:", roomId);
        roomSubscriptionRef.current = stompClient.subscribe(`/topic/room/${roomId}`, (msg) => {
            try {
                const parsed = JSON.parse(msg.body);
                onMessage && onMessage(parsed, roomId);
            } catch {
                onMessage && onMessage(msg.body, roomId);
            }
        });
    }, [onMessage]);

    stompClient.onConnect = (frame) => {
         // ✅ get sessionId from CONNECTED frame
        const sessionId = frame.headers['session-id'];
        console.log("sessionId from server:", sessionId);

        // subscribe using sessionId for error messages
        stompClient.publish({
            destination: `/chat/join/${userId}`,
        });
        stompClient.subscribe(`/user/${sessionId}/queue/private`, (massage) => {
             try {
                const response = JSON.parse(massage.body);
                onMessage && onMessage(response);
                if (response.status === "SUCCESS") {
                    setIsJoined(true);
                    onLoginSuccess && onLoginSuccess();
                    // 2. join successful → subscribe other channels
                    stompClient.subscribe(`/user/${userId}/queue/private`, (msg) => {
                        try { onMessage?.(JSON.parse(msg.body)); }
                        catch { onMessage?.(msg.body); }
                    });

                    stompClient.subscribe(`/topic/hello/${userId}`, (msg) => {
                        try { onMessage?.(JSON.parse(msg.body)); }
                        catch { onMessage?.(msg.body); }
                    });

                } else if (response.status === "ERROR") {
                    // 3. join failed → disconnect
                    console.error("Join failed:", response.message);
                    let cleanError = response.message || response.text || "Login failed";
                    if (cleanError.startsWith(": ")) {
                        cleanError = cleanError.substring(2);
                    } else if (cleanError.startsWith(":")) {
                        cleanError = cleanError.substring(1);
                    }
                    onLoginError && onLoginError(cleanError);
                    stompClient.deactivate();
                }
            
            } 
            catch {
                onMessage && onMessage(massage.body);
            }
           
        });

    }
    stompClient.onWebSocketError = (error) => {
        console.error('Error with websocket', error);
        onLoginError && onLoginError("WebSocket connection failed. Please ensure the backend server is running.");
    };

    stompClient.onStompError = (frame) => {
        console.error('Broker reported error: ' + frame.headers['message']);
        console.error('Additional details: ' + frame.body);
        onLoginError && onLoginError(frame.headers['message'] || "STOMP connection error.");
    };


    const send = (message) => {
        console.log("sending......");
        stompClient.publish({
            destination: `/chat/hello/${userId}`,
            body: JSON.stringify(message)
        });
    }

    const createRoom = (roomId) => {
        console.log("creating room", roomId);
        stompClient.publish({
            destination: `/chat/room/create/${roomId}`,
        });
        setCurrentRoomId(roomId);
    };

    const joinRoom = (roomId) => {
        console.log("joining room", roomId);
        stompClient.publish({
            destination: `/chat/room/join/${roomId}`,
        });
        setCurrentRoomId(roomId);
    };

    const leaveRoom = () => {
        if (roomSubscriptionRef.current) {
            roomSubscriptionRef.current.unsubscribe();
            roomSubscriptionRef.current = null;
        }
        setCurrentRoomId(null);
    };

    const sendRoom = (message) => {
        console.log("sending to room......", message);
        stompClient.publish({
            destination: `/chat/room`,
            body: JSON.stringify(message)
        });
    };

    useEffect(() => {
        if (isJoined && currentRoomId) {
            subscribeToRoomFeed(currentRoomId);
        }
        return () => {
            if (roomSubscriptionRef.current) {
                roomSubscriptionRef.current.unsubscribe();
                roomSubscriptionRef.current = null;
            }
        };
    }, [currentRoomId, isJoined, subscribeToRoomFeed]);

    useEffect(() => {
        console.log("activate stomp")
        stompClient.activate();
        return () => {
            console.log("De-activate stomp")
            setIsJoined(false);
            stompClient.deactivate();
        };
    }, [userId]);

    return {
        send,
        createRoom,
        joinRoom,
        leaveRoom,
        sendRoom,
        currentRoomId,
        isJoined
    };


}
export default useWebsocet;