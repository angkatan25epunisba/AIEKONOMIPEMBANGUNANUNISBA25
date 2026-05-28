/* ═══════════════════════════════════════════════
   NEXUSAI — script.js
   Chat logic, sidebar navigation, particles,
   typing effects, audio, state management
   ═══════════════════════════════════════════════ */

'use strict';

/* ─── WEB AUDIO: Click Sound ──────────────────── */
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;

function playClick(type = 'soft') {
  try {
    if (!audioCtx) audioCtx = new AudioCtx();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === 'send') {
      osc.frequency.setValueAtTime(880, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(440, audioCtx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.09, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.1);
    } else {
      osc.frequency.setValueAtTime(660, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(330, audioCtx.currentTime + 0.05);
      gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.07);
    }
    osc.type = 'sine';
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + 0.15);
  } catch (e) { /* audio blocked, ignore */ }
}

/* ─── STATE ────────────────────────────────────── */
const state = {
  sidebarOpen: false,
  conversations: [],        // [{ id, title, messages: [] }]
  activeConvId: null,
  isTyping: false,
};

/* ─── DOM REFS ─────────────────────────────────── */
const hamburgerBtn     = document.getElementById('hamburgerBtn');
const sidebar          = document.getElementById('sidebar');
const sidebarOverlay   = document.getElementById('sidebarOverlay');
const btnNewChatSidebar = document.getElementById('btnNewChatSidebar');
const chatHistory      = document.getElementById('chatHistory');
const chatInput        = document.getElementById('chatInput');
const sendBtn          = document.getElementById('sendBtn');
const chatMain         = document.getElementById('chatMain');
const messagesContainer = document.getElementById('messagesContainer');
const welcomeScreen    = document.getElementById('welcomeScreen');

/* ─── SIDEBAR TOGGLE ───────────────────────────── */
function openSidebar() {
  state.sidebarOpen = true;
  sidebar.classList.add('open');
  sidebarOverlay.classList.add('active');
  hamburgerBtn.classList.add('active');
  document.body.style.overflow = 'hidden';
}

function closeSidebar() {
  state.sidebarOpen = false;
  sidebar.classList.remove('open');
  sidebarOverlay.classList.remove('active');
  hamburgerBtn.classList.remove('active');
  document.body.style.overflow = '';
}

function toggleSidebar() {
  playClick('soft');
  state.sidebarOpen ? closeSidebar() : openSidebar();
}

hamburgerBtn.addEventListener('click', toggleSidebar);
sidebarOverlay.addEventListener('click', () => { playClick('soft'); closeSidebar(); });

/* ─── SHOW CHAT VIEW ───────────────────────────── */
function showChatView() {
  welcomeScreen.classList.add('hidden');
  messagesContainer.classList.add('visible');
}

function showWelcomeView() {
  welcomeScreen.classList.remove('hidden');
  messagesContainer.classList.remove('visible');
  messagesContainer.innerHTML = '';
}

/* ─── NEW CONVERSATION ─────────────────────────── */
function createNewConversation() {
  const id = 'conv_' + Date.now();
  const conv = { id, title: 'New Conversation', messages: [] };
  state.conversations.unshift(conv);
  state.activeConvId = id;
  renderChatHistory();
  showWelcomeView();
  chatInput.value = '';
  autoResizeInput();
  chatInput.focus();
  return conv;
}

function startNewChat() {
  playClick('soft');
  closeSidebar();
  createNewConversation();
}

btnNewChatSidebar.addEventListener('click', startNewChat);

/* ─── LOAD EXISTING CONVERSATION ──────────────────*/
function loadConversation(id) {
  playClick('soft');
  closeSidebar();

  const conv = state.conversations.find(c => c.id === id);
  if (!conv) return;

  state.activeConvId = id;
  renderChatHistory();

  // Clear and re-render messages
  messagesContainer.innerHTML = '';
  if (conv.messages.length === 0) {
    showWelcomeView();
    return;
  }

  showChatView();
  conv.messages.forEach(msg => {
    appendMessageDOM(msg.role, msg.text, false);
  });
  scrollToBottom(false);
}

/* ─── RENDER SIDEBAR HISTORY ───────────────────── */
function renderChatHistory() {
  chatHistory.innerHTML = '';
  if (state.conversations.length === 0) {
    chatHistory.innerHTML = `
      <div style="padding: 16px 12px; font-size: 0.72rem; color: var(--text-dim); text-align: center; line-height: 1.6;">
        No conversations yet.<br>Start a new chat!
      </div>`;
    return;
  }

  state.conversations.forEach(conv => {
    const item = document.createElement('div');
    item.className = 'chat-history-item' + (conv.id === state.activeConvId ? ' active' : '');
    item.dataset.id = conv.id;

    const truncated = conv.title.length > 30
      ? conv.title.slice(0, 30) + '…'
      : conv.title;

    item.innerHTML = `
      <div class="chat-icon">⬡</div>
      <span class="chat-item-text">${escapeHTML(truncated)}</span>
    `;
    item.addEventListener('click', () => loadConversation(conv.id));
    chatHistory.appendChild(item);
  });
}

/* ─── SEND MESSAGE ─────────────────────────────── */
async function sendMessage() {
  const text = chatInput.value.trim();
  if (!text || state.isTyping) return;

  playClick('send');

  // Ensure we have an active conversation
  if (!state.activeConvId) {
    createNewConversation();
  }

  const conv = state.conversations.find(c => c.id === state.activeConvId);
  if (!conv) return;

  // Show chat view
  showChatView();

  // Add user message to state & DOM
  const userMsg = { role: 'user', text };
  conv.messages.push(userMsg);

  // Update conversation title from first message
  if (conv.messages.length === 1) {
    conv.title = text.slice(0, 38) + (text.length > 38 ? '…' : '');
    renderChatHistory();
  }

  appendMessageDOM('user', text, true);
  chatInput.value = '';
  autoResizeInput();
  scrollToBottom(true);

  // Disable input while AI responds
  state.isTyping = true;
  sendBtn.disabled = true;

  // Show typing indicator
  const typingEl = showTypingIndicator();
  scrollToBottom(true);

  // Simulate AI response
  const aiText = await getAIResponse(text, conv.messages);

  // Remove typing indicator
  typingEl.remove();

  // Add AI message to state
  const aiMsg = { role: 'ai', text: aiText };
  conv.messages.push(aiMsg);

  // Type out AI response
  await typeAIResponse(aiText);

  state.isTyping = false;
  sendBtn.disabled = false;
  chatInput.focus();
}

/* ─── SIMULATED AI RESPONSE ────────────────────── */
async function getAIResponse(userText, history) {
  // Simulate network delay
  await sleep(800 + Math.random() * 700);

  const lower = userText.toLowerCase();

  // Simple contextual responses
  if (lower.includes('quantum')) {
    return `Quantum computing leverages quantum mechanical phenomena — superposition and entanglement — to process information in fundamentally different ways than classical computers.\n\nKey concepts:\n• **Qubit** — unlike a classical bit (0 or 1), a qubit can exist in a superposition of both states simultaneously.\n• **Entanglement** — two qubits can be correlated such that measuring one instantly informs the state of the other, regardless of distance.\n• **Quantum interference** — used to amplify correct paths to solutions and cancel incorrect ones.\n\nThis allows quantum computers to solve certain problems — like factoring large numbers or simulating molecular chemistry — exponentially faster than classical machines.`;
  }

  if (lower.includes('python') || lower.includes('code') || lower.includes('kode')) {
    return `Here's an efficient sorting implementation in Python:\n\`\`\`python\ndef quicksort(arr: list) -> list:\n    if len(arr) <= 1:\n        return arr\n    pivot = arr[len(arr) // 2]\n    left   = [x for x in arr if x < pivot]\n    middle = [x for x in arr if x == pivot]\n    right  = [x for x in arr if x > pivot]\n    return quicksort(left) + middle + quicksort(right)\n\n# Example\ndata = [3, 6, 8, 10, 1, 2, 1]\nprint(quicksort(data))  # [1, 1, 2, 3, 6, 8, 10]\n\`\`\`\n**Time complexity:** O(n log n) average, O(n²) worst case.\n**Space complexity:** O(log n) due to recursion stack.`;
  }

  if (lower.includes('startup') || lower.includes('idea') || lower.includes('ide')) {
    return `Here are some high-potential startup concepts for 2025:\n\n⚡ **AI-Augmented Healthcare Diagnostics** — Real-time second-opinion AI for rural clinics with limited specialist access.\n\n◈ **Hyperlocal Supply Chain OS** — A SaaS platform optimizing last-mile logistics for SMEs in emerging markets.\n\n⬡ **Personalized Learning Engine** — Adaptive curriculum generation using behavioral data + LLM tutoring.\n\n◉ **Carbon Intelligence Platform** — Real-time Scope 3 emissions tracking for supply chain transparency.\n\nWhich direction resonates most with your interests?`;
  }

  if (lower.includes('ai trend') || lower.includes('trend')) {
    return `Major AI trends dominating 2025:\n\n**1. Agentic AI Systems**\nLLMs operating autonomously as multi-step agents — browsing, coding, and executing tasks with minimal human intervention.\n\n**2. Multimodal Foundation Models**\nModels natively processing text, image, audio, and video in unified architectures.\n\n**3. On-Device AI**\nSmall language models running locally on phones and edge devices — no cloud dependency, enhanced privacy.\n\n**4. AI-Native Dev Tools**\nEntire software development workflows augmented by AI: from spec writing to deployment.\n\n**5. Synthetic Data at Scale**\nTraining data generated by AI to overcome real-world data scarcity and privacy constraints.`;
  }

  if (lower.includes('halo') || lower.includes('hai') || lower.includes('hello') || lower.includes('hi')) {
    return `Hello! I'm NexusAI — your futuristic AI assistant. I'm ready to help with:\n\n• **Code & technical problems** — debugging, architecture, algorithms\n• **Research & analysis** — deep dives on any topic\n• **Creative work** — writing, ideation, brainstorming\n• **Strategy** — product thinking, business models\n\nWhat shall we tackle today?`;
  }

  // Generic thoughtful response
  const responses = [
    `That's an interesting question. Let me break it down systematically.\n\nBased on my analysis, there are several key dimensions to consider here. The fundamental principle at work is the interplay between context, constraints, and desired outcomes.\n\nWould you like me to dive deeper into any specific aspect of this?`,
    `Great question. Here's my perspective:\n\nThe core insight is that complexity often emerges from simple rules applied recursively. When we examine this from first principles, the answer becomes clearer.\n\nI'd recommend approaching this in phases — starting with the highest-leverage point and iterating from there. Shall I elaborate?`,
    `Excellent. Let me think through this carefully.\n\nThe key factors to consider are: the immediate context, the underlying goals, and the constraints you're operating within. Each of these shapes the optimal approach significantly.\n\nGiven what you've shared, I'd suggest starting with a focused MVP and expanding based on feedback loops. What's your timeline?`,
  ];

  return responses[Math.floor(Math.random() * responses.length)];
}

/* ─── APPEND MESSAGE TO DOM ────────────────────── */
function appendMessageDOM(role, text, animate = true) {
  const msg = document.createElement('div');
  msg.className = `message ${role}`;
  if (!animate) msg.style.animation = 'none';

  const avatarContent = role === 'user' ? '◈' : '⬡';
  const senderLabel   = role === 'user' ? 'You' : 'NexusAI';

  msg.innerHTML = `
    <div class="message-avatar">${avatarContent}</div>
    <div class="message-content">
      <div class="message-sender">${senderLabel}</div>
      <div class="message-text"></div>
    </div>
  `;

  messagesContainer.appendChild(msg);

  // Set text (will be animated for AI in typeAIResponse)
  const textEl = msg.querySelector('.message-text');
  textEl.innerHTML = formatMessageText(text);

  return msg;
}

/* ─── TYPE AI RESPONSE ─────────────────────────── */
async function typeAIResponse(text) {
  const msg = document.createElement('div');
  msg.className = 'message ai';

  msg.innerHTML = `
    <div class="message-avatar">⬡</div>
    <div class="message-content">
      <div class="message-sender">NexusAI</div>
      <div class="message-text"></div>
    </div>
  `;
  messagesContainer.appendChild(msg);

  const textEl = msg.querySelector('.message-text');
  const formatted = formatMessageText(text);

  // For code blocks, don't type char by char — reveal at once
  if (text.includes('```') || text.includes('`')) {
    await sleep(30);
    textEl.innerHTML = formatted;
    scrollToBottom(true);
    return;
  }

  // Typing effect: char by char
  let displayed = '';
  const chars = text.split('');
  for (let i = 0; i < chars.length; i++) {
    displayed += chars[i];
    textEl.innerHTML = formatMessageText(displayed) + '<span class="cursor-blink">▌</span>';

    // Scroll every ~10 chars
    if (i % 10 === 0) scrollToBottom(false);

    // Speed: fast with occasional pause at punctuation
    const ch = chars[i];
    let delay = 12;
    if (ch === '.' || ch === '!' || ch === '?') delay = 90;
    else if (ch === ',') delay = 40;
    else if (ch === '\n') delay = 60;
    await sleep(delay);
  }

  // Remove cursor
  textEl.innerHTML = formatted;
  scrollToBottom(true);
}

/* ─── SHOW TYPING INDICATOR ────────────────────── */
function showTypingIndicator() {
  const el = document.createElement('div');
  el.className = 'message ai';
  el.id = 'typingIndicator';
  el.innerHTML = `
    <div class="message-avatar">⬡</div>
    <div class="message-content">
      <div class="message-sender">NexusAI</div>
      <div class="typing-indicator">
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
      </div>
    </div>
  `;
  messagesContainer.appendChild(el);
  return el;
}

/* ─── FORMAT MESSAGE TEXT ──────────────────────── */
function formatMessageText(text) {
  // Escape HTML first
  let safe = escapeHTML(text);

  // Code blocks ```...```
  safe = safe.replace(/```(\w*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    return `<pre><code>${code.trim()}</code></pre>`;
  });

  // Inline code `...`
  safe = safe.replace(/`([^`]+)`/g, '<code>$1</code>');

  // Bold **...**
  safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  // Newlines → <br>
  safe = safe.replace(/\n/g, '<br>');

  return safe;
}

function escapeHTML(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ─── SCROLL TO BOTTOM ─────────────────────────── */
function scrollToBottom(smooth = true) {
  chatMain.scrollTo({
    top: chatMain.scrollHeight,
    behavior: smooth ? 'smooth' : 'instant',
  });
}

/* ─── AUTO-RESIZE TEXTAREA ─────────────────────── */
function autoResizeInput() {
  chatInput.style.height = 'auto';
  const max = 160;
  const newH = Math.min(chatInput.scrollHeight, max);
  chatInput.style.height = newH + 'px';
}

chatInput.addEventListener('input', autoResizeInput);
chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

sendBtn.addEventListener('click', () => sendMessage());

/* ─── SUGGESTION CHIPS ─────────────────────────── */
document.querySelectorAll('.suggestion-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    playClick('soft');
    const text = chip.dataset.text;
    chatInput.value = text;
    autoResizeInput();
    chatInput.focus();
    sendMessage();
  });
});

/* ─── UTILITY ──────────────────────────────────── */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/* ─── PARTICLE SYSTEM ──────────────────────────── */
(function initParticles() {
  const canvas = document.getElementById('particleCanvas');
  const ctx = canvas.getContext('2d');

  let W, H, particles;
  const COUNT = 80;

  const COLORS = [
    'rgba(79, 172, 254, ',
    'rgba(168, 85, 247, ',
    'rgba(0, 242, 254, ',
    'rgba(244, 114, 182, ',
  ];

  class Particle {
    constructor() { this.reset(true); }

    reset(initial = false) {
      this.x = Math.random() * W;
      this.y = initial ? Math.random() * H : H + 10;
      this.radius = 0.5 + Math.random() * 1.5;
      this.speed = 0.15 + Math.random() * 0.35;
      this.vx = (Math.random() - 0.5) * 0.3;
      this.vy = -(this.speed);
      this.color = COLORS[Math.floor(Math.random() * COLORS.length)];
      this.alpha = 0.2 + Math.random() * 0.6;
      this.alphaDir = (Math.random() > 0.5 ? 1 : -1) * 0.003;
      this.life = 0;
      this.maxLife = 200 + Math.random() * 400;
    }

    update() {
      this.x += this.vx;
      this.y += this.vy;
      this.alpha += this.alphaDir;
      this.life++;

      if (this.alpha <= 0.05) this.alphaDir = Math.abs(this.alphaDir);
      if (this.alpha >= 0.7)  this.alphaDir = -Math.abs(this.alphaDir);

      if (this.y < -10 || this.life > this.maxLife) this.reset();
    }

    draw() {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fillStyle = this.color + this.alpha + ')';
      ctx.shadowBlur = 6;
      ctx.shadowColor = this.color + '0.8)';
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  // Connection lines between nearby particles
  function drawConnections() {
    const maxDist = 100;
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const dx = particles[i].x - particles[j].x;
        const dy = particles[i].y - particles[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < maxDist) {
          const alpha = (1 - dist / maxDist) * 0.08;
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.strokeStyle = `rgba(79, 172, 254, ${alpha})`;
          ctx.lineWidth = 0.5;
          ctx.stroke();
        }
      }
    }
  }

  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  function init() {
    resize();
    particles = Array.from({ length: COUNT }, () => new Particle());
  }

  function loop() {
    ctx.clearRect(0, 0, W, H);
    drawConnections();
    particles.forEach(p => { p.update(); p.draw(); });
    requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resize);
  init();
  loop();
})();

/* ─── CURSOR BLINK STYLE ───────────────────────── */
(function addCursorStyle() {
  const style = document.createElement('style');
  style.textContent = `
    .cursor-blink {
      display: inline-block;
      color: var(--neon-cyan);
      animation: cursorBlink 0.7s step-end infinite;
      font-size: 0.85em;
      vertical-align: text-bottom;
    }
    @keyframes cursorBlink {
      0%, 100% { opacity: 1; }
      50% { opacity: 0; }
    }
    strong {
      color: var(--neon-blue);
      font-weight: 600;
    }
  `;
  document.head.appendChild(style);
})();

/* ─── INIT ─────────────────────────────────────── */
(function init() {
  // Create initial conversation
  createNewConversation();

  // Keyboard shortcut: Cmd/Ctrl+K to focus input
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      chatInput.focus();
    }
    if (e.key === 'Escape' && state.sidebarOpen) {
      closeSidebar();
    }
  });

  // Button click sounds for interactive elements
  document.querySelectorAll('.btn-new-chat, .hamburger-btn, .suggestion-chip').forEach(btn => {
    // Already handled individually above; this is a fallback
  });

  chatInput.focus();
})();
