'use strict';

/* =============================================
   STATE
   ============================================= */

let currentCharacter = null;
let conversationHistory = [];
let voiceEnabled = false;
let isWaiting = false;
let recognition = null;
let micActive = false;

/* =============================================
   SCREEN NAVIGATION
   ============================================= */

function selectCharacter(characterId) {
    const char = CHARACTERS[characterId];
    if (!char) return;

    currentCharacter = characterId;
    conversationHistory = [];

    // Set header
    document.getElementById('header-emoji').textContent = char.emoji;
    document.getElementById('header-name').textContent = char.display_name;

    // Set header border color
    document.getElementById('chat-header').style.borderBottomColor = char.color;

    // Set bubble CSS variable on messages area
    document.getElementById('messages-area').style.setProperty('--bubble-color', char.color);

    // Clear messages
    const area = document.getElementById('messages-area');
    area.innerHTML = '';

    // Switch screens
    document.getElementById('selection-screen').classList.remove('active');
    document.getElementById('chat-screen').classList.add('active');

    // Show greeting
    addMessage('char', char.greeting);
    conversationHistory.push({ role: 'assistant', content: char.greeting });

    // Focus input
    setTimeout(() => document.getElementById('msg-input').focus(), 100);

    // Speak greeting if voice is on
    if (voiceEnabled) speak(char.greeting);
}

function goBack() {
    window.speechSynthesis.cancel();
    stopMic();

    document.getElementById('chat-screen').classList.remove('active');
    document.getElementById('selection-screen').classList.add('active');

    currentCharacter = null;
    conversationHistory = [];
    isWaiting = false;

    document.getElementById('msg-input').value = '';
    document.getElementById('send-btn').disabled = false;
}

/* =============================================
   VOICE TOGGLE
   ============================================= */

function toggleVoice() {
    voiceEnabled = !voiceEnabled;
    const btn = document.getElementById('voice-btn');
    btn.textContent = voiceEnabled ? '🔊' : '🔇';
    btn.classList.toggle('on', voiceEnabled);
    btn.setAttribute('aria-label', voiceEnabled ? 'Voice reading on' : 'Voice reading off');
}

/* =============================================
   MICROPHONE / SPEECH RECOGNITION
   ============================================= */

function toggleMic() {
    if (micActive) {
        stopMic();
    } else {
        startMic();
    }
}

function startMic() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        alert("Sorry, your browser doesn't support voice input. Try Chrome!");
        return;
    }

    recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (e) => {
        const transcript = e.results[0][0].transcript;
        document.getElementById('msg-input').value = transcript;
        stopMic();
        sendMessage();
    };

    recognition.onerror = () => stopMic();
    recognition.onend = () => stopMic();

    recognition.start();
    micActive = true;
    document.getElementById('mic-btn').classList.add('active');
    document.getElementById('mic-btn').setAttribute('aria-label', 'Listening… tap to stop');
}

function stopMic() {
    if (recognition) {
        recognition.abort();
        recognition = null;
    }
    micActive = false;
    const btn = document.getElementById('mic-btn');
    btn.classList.remove('active');
    btn.setAttribute('aria-label', 'Tap to speak');
}

/* =============================================
   MESSAGING
   ============================================= */

function onKey(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
}

function sendQuick(message) {
    document.getElementById('msg-input').value = message;
    sendMessage();
}

async function sendMessage() {
    if (isWaiting || !currentCharacter) return;

    const input = document.getElementById('msg-input');
    const message = input.value.trim();
    if (!message) return;

    input.value = '';
    isWaiting = true;
    document.getElementById('send-btn').disabled = true;

    // Add user bubble
    addMessage('user', message);

    // History sent to server: everything before this turn
    const historyToSend = conversationHistory.slice();

    // Show typing indicator
    const typingEl = showTyping();

    try {
        const res = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                character_id: currentCharacter,
                message,
                history: historyToSend,
            }),
        });

        const data = await res.json();

        removeTyping(typingEl);

        if (data.error) {
            addMessage('char', "Oops, something went a little wiggly! Can you try again? 🌟");
        } else {
            const reply = data.reply;
            addMessage('char', reply);

            // Update history with both turns
            conversationHistory.push({ role: 'user', content: message });
            conversationHistory.push({ role: 'assistant', content: reply });

            // Keep history from growing too large
            if (conversationHistory.length > 16) {
                conversationHistory = conversationHistory.slice(-16);
            }

            if (voiceEnabled) speak(reply);
        }
    } catch (_err) {
        removeTyping(typingEl);
        addMessage('char', "Uh oh, my walkie-talkie went fuzzy! Try again in a second! 📻");
    }

    isWaiting = false;
    document.getElementById('send-btn').disabled = false;
    input.focus();
}

/* =============================================
   DOM HELPERS
   ============================================= */

function addMessage(type, text) {
    const area = document.getElementById('messages-area');
    const char = CHARACTERS[currentCharacter] || {};

    const msgEl = document.createElement('div');
    msgEl.className = `msg ${type}`;

    // Set per-character bubble accent
    if (type === 'char' && char.color) {
        msgEl.style.setProperty('--bubble-color', char.color);
    }

    const avatarEl = document.createElement('div');
    avatarEl.className = 'msg-avatar';
    avatarEl.setAttribute('aria-hidden', 'true');
    avatarEl.textContent = type === 'user' ? '🧒' : (char.emoji || '💬');

    const bubbleEl = document.createElement('div');
    bubbleEl.className = 'msg-bubble';
    bubbleEl.textContent = text;

    msgEl.appendChild(avatarEl);
    msgEl.appendChild(bubbleEl);
    area.appendChild(msgEl);

    scrollToBottom();
}

function showTyping() {
    const area = document.getElementById('messages-area');
    const char = CHARACTERS[currentCharacter] || {};

    const row = document.createElement('div');
    row.className = 'typing-row';

    const avatarEl = document.createElement('div');
    avatarEl.className = 'msg-avatar';
    avatarEl.setAttribute('aria-hidden', 'true');
    avatarEl.textContent = char.emoji || '💬';

    const bubble = document.createElement('div');
    bubble.className = 'typing-bubble';
    bubble.innerHTML = '<div class="dot"></div><div class="dot"></div><div class="dot"></div>';

    row.appendChild(avatarEl);
    row.appendChild(bubble);
    area.appendChild(row);

    scrollToBottom();
    return row;
}

function removeTyping(el) {
    if (el && el.parentNode) el.parentNode.removeChild(el);
}

function scrollToBottom() {
    const area = document.getElementById('messages-area');
    area.scrollTop = area.scrollHeight;
}

/* =============================================
   TEXT-TO-SPEECH
   ============================================= */

function speak(text) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();

    const clean = text.replace(/[🧽🐷🐕🗺️🚔❤️⭐🌟💫✨🎉💪🎮😰🤔🧸🌈]/gu, '');

    const utt = new SpeechSynthesisUtterance(clean);
    utt.rate = 0.92;
    utt.pitch = 1.2;

    // Pick a child-friendly voice if available
    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find(v =>
        /samantha|karen|moira|tessa|fiona|victoria/i.test(v.name)
    ) || voices.find(v => v.lang.startsWith('en'));
    if (preferred) utt.voice = preferred;

    window.speechSynthesis.speak(utt);
}

// Voices may load asynchronously
window.speechSynthesis && window.speechSynthesis.addEventListener('voiceschanged', () => {});
