import { Client } from "@stomp/stompjs";

export const stompClient = new Client({
    brokerURL: 'ws://localhost:8081/websocket'
    // brokerURL: 'ws://localhost:30000/websocket'
    // brokerURL:  'wss://kafkaapp.duckdns.org/websocket'
});
