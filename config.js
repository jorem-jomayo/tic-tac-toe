// Connection settings for online play (peer-to-peer via WebRTC).
//
// STUN servers are enough for most home networks. Strict office/corporate
// networks often block direct peer-to-peer; if the two players cannot connect,
// add a TURN server below (relays the traffic). Free option: create an account at
// https://www.metered.ca/ (or use your own coturn server) and paste its credentials.
window.TTT_CONFIG = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },

        // --- TURN (uncomment and fill in if players cannot connect) ---
        // { urls: 'turn:YOUR_TURN_HOST:80',  username: 'YOUR_USERNAME', credential: 'YOUR_PASSWORD' },
        // { urls: 'turns:YOUR_TURN_HOST:443?transport=tcp', username: 'YOUR_USERNAME', credential: 'YOUR_PASSWORD' },
    ],
};
