import { SOUNDBOARD_ITEMS, playPttStart, playRogerBeep, playSoundById, unlockAudioContext } from './sounds.js';

const STORAGE_KEYS = {
  darkMode: 'wc_dark_mode',
  displayName: 'wc_display_name',
  color: 'wc_color',
  favorites: 'wc_favorites',
  hotkey: 'wc_hotkey',
  rogerBeep: 'wc_roger_beep',
  pttClick: 'wc_ptt_click',
  volume: 'wc_volume',
  micId: 'wc_mic_id',
};

const BADGE_COLORS = [
  '#43A047',
  '#1E88E5',
  '#E53935',
  '#FB8C00',
  '#8E24AA',
  '#00897B',
  '#3949AB',
  '#6D4C41',
];

const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

// DOM references
const el = {
  wrapper: document.getElementById('wrapper'),
  appContent: document.getElementById('appContent'),
  metaThemeColor: document.getElementById('metaThemeColor'),
  btnMenu: document.getElementById('btnMenu'),
  btnCloseMenu: document.getElementById('btnCloseMenu'),
  drawerBackdrop: document.getElementById('drawerBackdrop'),
  menuDrawer: document.getElementById('menuDrawer'),
  btnSoundboardTop: document.getElementById('btnSoundboardTop'),
  btnOpenSoundboard: document.getElementById('btnOpenSoundboard'),
  btnCloseSoundboard: document.getElementById('btnCloseSoundboard'),
  soundboardPopup: document.getElementById('soundboardPopup'),
  soundboardPopupItems: document.getElementById('soundboardPopupItems'),
  btnProfile: document.getElementById('btnProfile'),
  profileAvatar: document.getElementById('profileAvatar'),
  profileModal: document.getElementById('profileModal'),
  btnCloseProfile: document.getElementById('btnCloseProfile'),
  profileForm: document.getElementById('profileForm'),
  iptDisplayName: document.getElementById('iptDisplayName'),
  colorPickerRow: document.getElementById('colorPickerRow'),
  channelInputHolder: document.getElementById('channelInputHolder'),
  iptChannelInput: document.getElementById('iptChannelInput'),
  curChannelReadout: document.getElementById('curChannelReadout'),
  connStatusBadge: document.getElementById('connStatusBadge'),
  btnFavoriteToggle: document.getElementById('btnFavoriteToggle'),
  btnDisconnect: document.getElementById('btnDisconnect'),
  chLinkArea: document.getElementById('chLinkArea'),
  chLinkText: document.getElementById('chLinkText'),
  pTT: document.getElementById('pTT'),
  pttLabel: document.getElementById('pttLabel'),
  pttHint: document.getElementById('pttHint'),
  talkLock: document.getElementById('talkLock'),
  readoutConsole: document.getElementById('readoutConsole'),
  chatInputHolder: document.getElementById('chatInputHolder'),
  iptChatInput: document.getElementById('iptChatInput'),
  bottomInfoCurrentlyTalking: document.getElementById('bottomInfoCurrentlyTalking'),
  bottomInfoPeopleInCh: document.getElementById('bottomInfoPeopleInCh'),
  quickFavoritesSection: document.getElementById('quickFavoritesSection'),
  quickFavoritesList: document.getElementById('quickFavoritesList'),
  drawerFavoritesList: document.getElementById('drawerFavoritesList'),
  drawerPeersList: document.getElementById('drawerPeersList'),
  chkDarkMode: document.getElementById('chkDarkMode'),
  chkRogerBeep: document.getElementById('chkRogerBeep'),
  chkPttClick: document.getElementById('chkPttClick'),
  rngVolume: document.getElementById('rngVolume'),
  volReadout: document.getElementById('volReadout'),
  selMicDevice: document.getElementById('selMicDevice'),
  hotkeyDisplay: document.getElementById('hotkeyDisplay'),
  btnChangeHotkey: document.getElementById('btnChangeHotkey'),
  hotkeyModal: document.getElementById('hotkeyModal'),
  btnCloseHotkey: document.getElementById('btnCloseHotkey'),
  hotkeyCaptureValue: document.getElementById('hotkeyCaptureValue'),
  remoteAudioContainer: document.getElementById('remoteAudioContainer'),
  toast: document.getElementById('toast'),
};

// App State
const state = {
  ws: null,
  wsConnected: false,
  selfId: null,
  displayName: localStorage.getItem(STORAGE_KEYS.displayName) || '',
  color: localStorage.getItem(STORAGE_KEYS.color) || BADGE_COLORS[0],
  channel: null,
  peers: new Map(), // peerId -> { id, name, color, talking }
  pcs: new Map(), // peerId -> RTCPeerConnection
  remoteAudios: new Map(), // peerId -> HTMLAudioElement
  localStream: null,
  isTalking: false,
  talkLocked: false,
  darkMode: localStorage.getItem(STORAGE_KEYS.darkMode) === 'true',
  rogerBeep: localStorage.getItem(STORAGE_KEYS.rogerBeep) !== 'false',
  pttClick: localStorage.getItem(STORAGE_KEYS.pttClick) !== 'false',
  volume: Number(localStorage.getItem(STORAGE_KEYS.volume) ?? 100),
  micId: localStorage.getItem(STORAGE_KEYS.micId) || '',
  hotkey: localStorage.getItem(STORAGE_KEYS.hotkey) || 'Space',
  favorites: loadFavorites(),
  capturingHotkey: false,
  toastTimer: null,
};

function loadFavorites() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.favorites);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveFavorites() {
  localStorage.setItem(STORAGE_KEYS.favorites, JSON.stringify(state.favorites));
  renderFavorites();
}

function showToast(message) {
  el.toast.textContent = message;
  el.toast.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    el.toast.hidden = true;
  }, 2400);
}

function formatKeyLabel(code) {
  if (code === 'Space') return 'Space';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code;
}

function updateTheme() {
  document.documentElement.classList.toggle('adlDark', state.darkMode);
  el.chkDarkMode.checked = state.darkMode;
  el.metaThemeColor.setAttribute('content', state.darkMode ? '#131415' : '#f2f3f5');
  localStorage.setItem(STORAGE_KEYS.darkMode, String(state.darkMode));
}

function updateProfileAvatar() {
  const letter = (state.displayName || 'U').trim().charAt(0).toUpperCase() || 'U';
  el.profileAvatar.textContent = letter;
  el.profileAvatar.style.backgroundColor = state.color;
}

function updateHotkeyUI() {
  const label = formatKeyLabel(state.hotkey);
  el.hotkeyDisplay.textContent = label;
  el.pttHint.textContent = `Hold ${label}`;
}

function volumeScale() {
  return Math.max(0, Math.min(1, state.volume / 100));
}

// Logging in monospace console
function appendLog({ text, sender = null, color = null, system = false }) {
  const line = document.createElement('div');
  line.className = system ? 'logLine logSystem' : 'logLine';

  const time = document.createElement('span');
  time.className = 'logTime';
  time.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  line.appendChild(time);

  if (sender) {
    const nameSpan = document.createElement('span');
    nameSpan.className = 'logSender';
    nameSpan.textContent = `${sender}:`;
    if (color) nameSpan.style.color = color;
    line.appendChild(nameSpan);
  }

  const msgSpan = document.createElement('span');
  msgSpan.textContent = text;
  line.appendChild(msgSpan);

  el.readoutConsole.appendChild(line);
  el.readoutConsole.scrollTop = el.readoutConsole.scrollHeight;
}

// Render Favorites
function renderFavorites() {
  el.quickFavoritesList.innerHTML = '';
  el.drawerFavoritesList.innerHTML = '';

  el.quickFavoritesSection.hidden = state.favorites.length === 0;

  if (state.favorites.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'mutedText';
    empty.textContent = 'No favorite channels yet.';
    el.drawerFavoritesList.appendChild(empty);
  }

  for (const ch of state.favorites) {
    // Quick chip on home screen
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'favChip';
    chip.textContent = `# ${ch}`;
    chip.addEventListener('click', () => joinChannel(ch));
    el.quickFavoritesList.appendChild(chip);

    // Drawer list item
    const item = document.createElement('div');
    item.className = 'favListItem';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'favNameBtn';
    btn.textContent = `# ${ch}`;
    btn.addEventListener('click', () => {
      closeOverlays();
      joinChannel(ch);
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'favRemoveBtn';
    remove.textContent = '×';
    remove.title = 'Remove favorite';
    remove.addEventListener('click', () => {
      state.favorites = state.favorites.filter((x) => x.toLowerCase() !== ch.toLowerCase());
      saveFavorites();
      updateFavoriteButton();
    });
    item.append(btn, remove);
    el.drawerFavoritesList.appendChild(item);
  }

  updateFavoriteButton();
}

function updateFavoriteButton() {
  if (!state.channel) return;
  const isFav = state.favorites.some((x) => x.toLowerCase() === state.channel.toLowerCase());
  el.btnFavoriteToggle.textContent = isFav ? '★' : '☆';
  el.btnFavoriteToggle.title = isFav ? 'Remove from favorites' : 'Save to favorites';
}

// Render Peers & Talking status
function renderChannelStatus() {
  if (!state.channel) {
    el.bottomInfoCurrentlyTalking.innerHTML = '';
    el.bottomInfoPeopleInCh.textContent = '';
    el.drawerPeersList.innerHTML = '<div class="mutedText">Not connected to a channel.</div>';
    return;
  }

  const allPeers = Array.from(state.peers.values());
  const totalCount = allPeers.length + 1;
  el.bottomInfoPeopleInCh.textContent =
    totalCount === 1 ? '1 person in channel (just you)' : `${totalCount} people in channel`;

  // Talking cards
  el.bottomInfoCurrentlyTalking.innerHTML = '';
  const talkingList = [];
  if (state.isTalking) {
    talkingList.push({ name: `${state.displayName || 'You'} (You)`, color: state.color });
  }
  for (const p of allPeers) {
    if (p.talking) talkingList.push(p);
  }

  for (const t of talkingList) {
    const card = document.createElement('span');
    card.className = 'talkingCard';
    const dot = document.createElement('span');
    dot.className = 'talkingDot';
    const name = document.createElement('span');
    name.textContent = t.name;
    card.append(dot, name);
    el.bottomInfoCurrentlyTalking.appendChild(card);
  }

  // Drawer peer list
  el.drawerPeersList.innerHTML = '';
  const selfRow = document.createElement('div');
  selfRow.className = 'peerListItem';
  selfRow.innerHTML = `<span><span class="peerDot" style="background:${state.color}"></span>${escapeHtml(state.displayName || 'You')} (You)</span><span>${state.isTalking ? 'TX' : ''}</span>`;
  el.drawerPeersList.appendChild(selfRow);

  for (const p of allPeers) {
    const row = document.createElement('div');
    row.className = 'peerListItem';
    row.innerHTML = `<span><span class="peerDot" style="background:${p.color || '#43A047'}"></span>${escapeHtml(p.name)}</span><span>${p.talking ? 'TX' : ''}</span>`;
    el.drawerPeersList.appendChild(row);
  }
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[c]);
}

// Microphone & WebRTC P2P
async function enumerateMicrophones() {
  if (!navigator.mediaDevices?.enumerateDevices) return;
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const mics = devices.filter((d) => d.kind === 'audioinput');
    const prev = state.micId;
    el.selMicDevice.innerHTML = '<option value="">Default microphone</option>';
    mics.forEach((mic, idx) => {
      const opt = document.createElement('option');
      opt.value = mic.deviceId;
      opt.textContent = mic.label || `Microphone ${idx + 1}`;
      el.selMicDevice.appendChild(opt);
    });
    el.selMicDevice.value = prev;
  } catch {
    // Ignore permission errors before mic prompt
  }
}

function resumeAllRemoteAudio() {
  for (const audio of state.remoteAudios.values()) {
    audio.volume = volumeScale();
    if (audio.paused && audio.srcObject) {
      audio.play().catch(() => {});
    }
  }
}

function unlockAudioForIOS() {
  unlockAudioContext();
  resumeAllRemoteAudio();
}

async function ensureLocalStream() {
  if (state.localStream) return state.localStream;
  if (!navigator.mediaDevices?.getUserMedia) {
    appendLog({ text: 'Microphone API unavailable in this browser/context.', system: true });
    return null;
  }
  const preferredConstraints = {
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      ...(state.micId ? { deviceId: { ideal: state.micId } } : {}),
    },
  };
  try {
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia(preferredConstraints);
    } catch (firstErr) {
      // iOS Safari may throw OverconstrainedError if stored deviceId rotated
      if (firstErr?.name === 'OverconstrainedError' || firstErr?.name === 'NotFoundError') {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } else {
        throw firstErr;
      }
    }
    // Start muted until PTT is pressed
    for (const track of stream.getAudioTracks()) {
      track.enabled = state.isTalking;
    }
    state.localStream = stream;
    enumerateMicrophones();
    return stream;
  } catch (err) {
    appendLog({
      text: `Microphone access denied (${err?.name || 'error'}). On iPhone: Settings → Safari → Microphone → Allow. You can still listen and chat.`,
      system: true,
    });
    return null;
  }
}

function releaseLocalStream() {
  if (state.localStream) {
    for (const track of state.localStream.getTracks()) {
      track.stop();
    }
    state.localStream = null;
  }
}

function closePeerConnection(peerId) {
  const pc = state.pcs.get(peerId);
  if (pc) {
    pc.close();
    state.pcs.delete(peerId);
  }
  const audio = state.remoteAudios.get(peerId);
  if (audio) {
    audio.srcObject = null;
    audio.remove();
    state.remoteAudios.delete(peerId);
  }
}

function closeAllPeerConnections() {
  for (const peerId of Array.from(state.pcs.keys())) {
    closePeerConnection(peerId);
  }
}

function getOrCreatePeerConnection(peerId) {
  if (state.pcs.has(peerId)) return state.pcs.get(peerId);

  const pc = new RTCPeerConnection(ICE_CONFIG);
  state.pcs.set(peerId, pc);

  if (state.localStream) {
    for (const track of state.localStream.getAudioTracks()) {
      pc.addTrack(track, state.localStream);
    }
  } else {
    // Ensure receive-only audio transceiver exists on iOS Safari when mic wasn't granted
    try {
      pc.addTransceiver('audio', { direction: 'recvonly' });
    } catch {
      // Fallback for older engines
    }
  }

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      wsSend({
        type: 'signal',
        targetId: peerId,
        data: { kind: 'ice', candidate: event.candidate },
      });
    }
  };

  pc.ontrack = (event) => {
    let audio = state.remoteAudios.get(peerId);
    if (!audio) {
      audio = document.createElement('audio');
      audio.autoplay = true;
      audio.playsInline = true;
      audio.setAttribute('playsinline', '');
      audio.setAttribute('webkit-playsinline', '');
      audio.muted = false;
      audio.volume = volumeScale();
      el.remoteAudioContainer.appendChild(audio);
      state.remoteAudios.set(peerId, audio);
    }
    if (event.streams && event.streams[0]) {
      audio.srcObject = event.streams[0];
    } else {
      const ms = new MediaStream([event.track]);
      audio.srcObject = ms;
    }
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        showToast('Tap anywhere on screen to enable audio');
      });
    }
  };

  pc.oniceconnectionstatechange = () => {
    if (pc.iceConnectionState === 'failed') {
      const peer = state.peers.get(peerId);
      appendLog({
        text: `Voice connection to ${peer?.name || 'peer'} failed (network/NAT restriction).`,
        system: true,
      });
    }
  };

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
      closePeerConnection(peerId);
    }
  };

  return pc;
}

async function createAndSendOffer(peerId) {
  const pc = getOrCreatePeerConnection(peerId);
  try {
    const offer = await pc.createOffer({ offerToReceiveAudio: true });
    await pc.setLocalDescription(offer);
    wsSend({
      type: 'signal',
      targetId: peerId,
      data: { kind: 'offer', sdp: pc.localDescription },
    });
  } catch (err) {
    console.warn('Offer error:', err);
  }
}

async function handleSignal(fromId, data) {
  if (!data || !fromId) return;
  const pc = getOrCreatePeerConnection(fromId);
  try {
    if (data.kind === 'offer') {
      await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      wsSend({
        type: 'signal',
        targetId: fromId,
        data: { kind: 'answer', sdp: pc.localDescription },
      });
    } else if (data.kind === 'answer') {
      await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
    } else if (data.kind === 'ice' && data.candidate) {
      await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
    }
  } catch (err) {
    console.warn('Signal error:', err);
  }
}

// WebSocket signaling
function wsSend(payload) {
  if (state.ws && state.ws.readyState === WebSocket.OPEN) {
    state.ws.send(JSON.stringify(payload));
  }
}

function getSignalingWsUrl() {
  const params = new URLSearchParams(location.search);
  const raw = (params.get('server') || window.WALKIE_CONFIG?.signalingUrl || '').trim();
  if (!raw) {
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${location.host}`;
  }
  const normalized = raw.replace(/\/+$/, '');
  if (normalized.startsWith('ws://') || normalized.startsWith('wss://')) {
    return normalized;
  }
  if (normalized.startsWith('https://')) {
    return 'wss://' + normalized.slice('https://'.length);
  }
  if (normalized.startsWith('http://')) {
    return 'ws://' + normalized.slice('http://'.length);
  }
  return `wss://${normalized}`;
}

function connectWebSocket() {
  return new Promise((resolve, reject) => {
    if (state.ws && state.ws.readyState === WebSocket.OPEN) {
      resolve(state.ws);
      return;
    }
    const wsUrl = getSignalingWsUrl();
    const ws = new WebSocket(wsUrl);
    state.ws = ws;

    ws.onopen = () => {
      state.wsConnected = true;
      el.connStatusBadge.textContent = 'Connected (P2P Ready)';
      el.connStatusBadge.classList.add('online');
      resolve(ws);
    };

    ws.onerror = (err) => {
      el.connStatusBadge.textContent = 'Connection error';
      el.connStatusBadge.classList.remove('online');
      reject(err);
    };

    ws.onclose = () => {
      state.wsConnected = false;
      el.connStatusBadge.textContent = 'Disconnected';
      el.connStatusBadge.classList.remove('online');
    };

    ws.onmessage = (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      handleServerMessage(msg);
    };
  });
}

function handleServerMessage(msg) {
  switch (msg.type) {
    case 'welcome': {
      state.selfId = msg.id;
      if (!state.displayName) {
        state.displayName = msg.name;
        updateProfileAvatar();
      }
      break;
    }

    case 'joined': {
      state.channel = msg.channel;
      state.peers.clear();
      for (const p of msg.peers || []) {
        state.peers.set(p.id, p);
      }
      el.appContent.classList.add('connected');
      el.btnSoundboardTop.hidden = false;
      el.curChannelReadout.textContent = `# ${state.channel}`;
      el.chLinkText.textContent = `Share link: ${location.origin}/?channel=${encodeURIComponent(state.channel)}`;
      el.connStatusBadge.textContent = 'Connected (P2P Ready)';
      el.connStatusBadge.classList.add('online');
      updateFavoriteButton();
      renderChannelStatus();
      appendLog({ text: `Joined channel #${state.channel}.`, system: true });

      // Update URL without reload
      const url = new URL(location.href);
      url.searchParams.set('channel', state.channel);
      history.replaceState({}, '', url.toString());

      // Initiate WebRTC offers to existing peers
      for (const peerId of state.peers.keys()) {
        createAndSendOffer(peerId);
      }
      break;
    }

    case 'left': {
      cleanupChannelUI();
      break;
    }

    case 'peer-joined': {
      if (msg.peer) {
        state.peers.set(msg.peer.id, msg.peer);
        appendLog({ text: `${msg.peer.name} joined the channel.`, system: true });
        renderChannelStatus();
      }
      break;
    }

    case 'peer-left': {
      if (msg.peerId) {
        closePeerConnection(msg.peerId);
        state.peers.delete(msg.peerId);
        appendLog({ text: `${msg.name || 'A peer'} left the channel.`, system: true });
        renderChannelStatus();
      }
      break;
    }

    case 'peer-updated': {
      if (msg.peer && state.peers.has(msg.peer.id)) {
        state.peers.set(msg.peer.id, msg.peer);
        renderChannelStatus();
      }
      break;
    }

    case 'talking': {
      if (msg.peerId && msg.peerId !== state.selfId) {
        const peer = state.peers.get(msg.peerId);
        if (peer) {
          const wasTalking = peer.talking;
          peer.talking = Boolean(msg.talking);
          if (wasTalking && !peer.talking && state.rogerBeep) {
            playRogerBeep(volumeScale() * 0.75);
          }
          renderChannelStatus();
        }
      }
      break;
    }

    case 'chat': {
      appendLog({
        sender: msg.name,
        color: msg.color || '#43A047',
        text: msg.text,
      });
      break;
    }

    case 'soundboard': {
      playSoundById(msg.soundId, volumeScale());
      const item = SOUNDBOARD_ITEMS.find((s) => s.id === msg.soundId);
      appendLog({
        text: `${msg.name} played ${item ? `${item.emoji} ${item.label}` : msg.soundId}`,
        system: true,
      });
      break;
    }

    case 'signal': {
      handleSignal(msg.fromId, msg.data);
      break;
    }

    case 'error': {
      showToast(msg.message || 'Server error');
      break;
    }
  }
}

async function joinChannel(rawName) {
  const name = rawName.trim();
  if (!name) {
    showToast('Enter a channel name first.');
    el.iptChannelInput.focus();
    return;
  }
  // Unlock iOS Safari audio synchronously during the Join tap gesture
  unlockAudioForIOS();

  el.iptChannelInput.value = name;
  el.readoutConsole.innerHTML = '';

  await ensureLocalStream();
  try {
    await connectWebSocket();
    wsSend({
      type: 'join',
      channel: name,
      name: state.displayName || undefined,
      color: state.color,
    });
  } catch {
    showToast('Could not connect to server.');
  }
}

function disconnectChannel() {
  stopTalking(false);
  state.talkLocked = false;
  el.talkLock.classList.remove('down');
  el.talkLock.setAttribute('aria-pressed', 'false');
  wsSend({ type: 'leave' });
  cleanupChannelUI();
}

function cleanupChannelUI() {
  closeAllPeerConnections();
  releaseLocalStream();
  state.peers.clear();
  state.channel = null;
  state.isTalking = false;
  el.appContent.classList.remove('connected');
  el.btnSoundboardTop.hidden = true;
  el.soundboardPopup.hidden = true;
  renderChannelStatus();

  const url = new URL(location.href);
  url.searchParams.delete('channel');
  history.replaceState({}, '', url.toString());
}

// Push-to-Talk controls
function startTalking() {
  if (!state.channel || state.isTalking) return;
  state.isTalking = true;
  el.pTT.classList.add('down');
  el.pttLabel.textContent = state.talkLocked ? 'Locked — Talking' : 'Talking… Release to Stop';

  if (state.pttClick) playPttStart(volumeScale());
  if (state.localStream) {
    for (const track of state.localStream.getAudioTracks()) {
      track.enabled = true;
    }
  }
  wsSend({ type: 'talking', talking: true });
  renderChannelStatus();
}

function stopTalking(playBeep = true) {
  if (!state.isTalking) return;
  state.isTalking = false;
  el.pTT.classList.remove('down');
  el.pttLabel.textContent = 'Press/Hold to Talk';

  if (state.localStream) {
    for (const track of state.localStream.getAudioTracks()) {
      track.enabled = false;
    }
  }
  if (playBeep && state.rogerBeep) playRogerBeep(volumeScale());
  wsSend({ type: 'talking', talking: false });
  renderChannelStatus();
}

// Overlays & Modals
function closeOverlays() {
  el.menuDrawer.hidden = true;
  el.profileModal.hidden = true;
  el.hotkeyModal.hidden = true;
  el.soundboardPopup.hidden = true;
  el.drawerBackdrop.hidden = true;
  state.capturingHotkey = false;
}

function openDrawer() {
  closeOverlays();
  el.drawerBackdrop.hidden = false;
  el.menuDrawer.hidden = false;
  enumerateMicrophones();
}

function openSoundboard() {
  closeOverlays();
  el.drawerBackdrop.hidden = false;
  el.soundboardPopup.hidden = false;
}

function openProfileModal() {
  closeOverlays();
  el.iptDisplayName.value = state.displayName;
  renderColorSwatches();
  el.drawerBackdrop.hidden = false;
  el.profileModal.hidden = false;
  el.iptDisplayName.focus();
}

function renderColorSwatches() {
  el.colorPickerRow.innerHTML = '';
  for (const hex of BADGE_COLORS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'colorSwatch' + (hex === state.color ? ' selected' : '');
    btn.style.backgroundColor = hex;
    btn.ariaLabel = `Select color ${hex}`;
    btn.addEventListener('click', () => {
      state.color = hex;
      renderColorSwatches();
    });
    el.colorPickerRow.appendChild(btn);
  }
}

function renderSoundboard() {
  el.soundboardPopupItems.innerHTML = '';
  for (const item of SOUNDBOARD_ITEMS) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'soundboardCard';
    const emoji = document.createElement('span');
    emoji.className = 'soundboardEmoji';
    emoji.textContent = item.emoji;
    const label = document.createElement('span');
    label.textContent = item.label;
    card.append(emoji, label);
    card.addEventListener('click', () => {
      if (state.channel) {
        wsSend({ type: 'soundboard', soundId: item.id });
      } else {
        playSoundById(item.id, volumeScale());
      }
    });
    el.soundboardPopupItems.appendChild(card);
  }
}

// Event Listeners
el.channelInputHolder.addEventListener('submit', (e) => {
  e.preventDefault();
  joinChannel(el.iptChannelInput.value);
});

el.btnDisconnect.addEventListener('click', disconnectChannel);

el.btnFavoriteToggle.addEventListener('click', () => {
  if (!state.channel) return;
  const idx = state.favorites.findIndex((x) => x.toLowerCase() === state.channel.toLowerCase());
  if (idx >= 0) {
    state.favorites.splice(idx, 1);
    showToast(`Removed #${state.channel} from favorites`);
  } else {
    state.favorites.push(state.channel);
    showToast(`Saved #${state.channel} to favorites`);
  }
  saveFavorites();
});

el.chLinkArea.addEventListener('click', async () => {
  if (!state.channel) return;
  const link = `${location.origin}/?channel=${encodeURIComponent(state.channel)}`;
  try {
    await navigator.clipboard.writeText(link);
    showToast('Channel link copied!');
  } catch {
    showToast(link);
  }
});

// Unlock audio on any user tap so iOS Safari resumes suspended AudioContext / <audio>
document.addEventListener('pointerdown', unlockAudioForIOS, { passive: true });
document.addEventListener('touchend', unlockAudioForIOS, { passive: true });

// PTT pointer & touch events (works seamlessly on iOS Safari, Android Chrome & desktop)
el.pTT.addEventListener('contextmenu', (e) => e.preventDefault());
el.pTT.addEventListener('touchstart', (e) => {
  e.preventDefault();
  unlockAudioForIOS();
  if (state.talkLocked) {
    state.talkLocked = false;
    el.talkLock.classList.remove('down');
    el.talkLock.setAttribute('aria-pressed', 'false');
    stopTalking(true);
    return;
  }
  startTalking();
}, { passive: false });
el.pTT.addEventListener('touchend', (e) => {
  e.preventDefault();
  if (!state.talkLocked && state.isTalking) {
    stopTalking(true);
  }
}, { passive: false });
el.pTT.addEventListener('touchcancel', () => {
  if (!state.talkLocked && state.isTalking) {
    stopTalking(true);
  }
});

el.pTT.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') return; // Handled by touchstart above on iOS/mobile
  e.preventDefault();
  unlockAudioForIOS();
  if (state.talkLocked) {
    state.talkLocked = false;
    el.talkLock.classList.remove('down');
    el.talkLock.setAttribute('aria-pressed', 'false');
    stopTalking(true);
    return;
  }
  startTalking();
});
window.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'touch') return;
  if (!state.talkLocked && state.isTalking) {
    stopTalking(true);
  }
});
window.addEventListener('pointercancel', (e) => {
  if (e.pointerType === 'touch') return;
  if (!state.talkLocked && state.isTalking) {
    stopTalking(true);
  }
});

el.talkLock.addEventListener('click', () => {
  state.talkLocked = !state.talkLocked;
  el.talkLock.classList.toggle('down', state.talkLocked);
  el.talkLock.setAttribute('aria-pressed', String(state.talkLocked));
  if (state.talkLocked) {
    startTalking();
  } else {
    stopTalking(true);
  }
});

// Chat send
el.chatInputHolder.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = el.iptChatInput.value.trim();
  if (!text || !state.channel) return;
  wsSend({ type: 'chat', text });
  el.iptChatInput.value = '';
});

// Keyboard PTT + Hotkey capture
window.addEventListener('keydown', (e) => {
  if (state.capturingHotkey) {
    e.preventDefault();
    if (e.code === 'Escape') {
      closeOverlays();
      return;
    }
    if (e.code === 'Backspace') {
      state.hotkey = 'Space';
    } else {
      state.hotkey = e.code;
    }
    localStorage.setItem(STORAGE_KEYS.hotkey, state.hotkey);
    updateHotkeyUI();
    showToast(`PTT key set to ${formatKeyLabel(state.hotkey)}`);
    closeOverlays();
    return;
  }

  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.code === state.hotkey && !e.repeat && state.channel && !state.talkLocked) {
    e.preventDefault();
    startTalking();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === state.hotkey && !state.talkLocked && state.isTalking) {
    stopTalking(true);
  }
});

// Menu, Soundboard, Profile, Settings bindings
el.btnMenu.addEventListener('click', openDrawer);
el.btnCloseMenu.addEventListener('click', closeOverlays);
el.drawerBackdrop.addEventListener('click', closeOverlays);
el.btnSoundboardTop.addEventListener('click', openSoundboard);
el.btnOpenSoundboard.addEventListener('click', openSoundboard);
el.btnCloseSoundboard.addEventListener('click', closeOverlays);
el.btnProfile.addEventListener('click', openProfileModal);
el.btnCloseProfile.addEventListener('click', closeOverlays);
el.btnCloseHotkey.addEventListener('click', closeOverlays);

el.btnChangeHotkey.addEventListener('click', () => {
  closeOverlays();
  state.capturingHotkey = true;
  el.hotkeyCaptureValue.textContent = 'Press any key…';
  el.drawerBackdrop.hidden = false;
  el.hotkeyModal.hidden = false;
});

el.profileForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const next = el.iptDisplayName.value.trim().slice(0, 32);
  if (next) {
    state.displayName = next;
    localStorage.setItem(STORAGE_KEYS.displayName, state.displayName);
  }
  localStorage.setItem(STORAGE_KEYS.color, state.color);
  updateProfileAvatar();
  if (state.channel) {
    wsSend({ type: 'rename', name: state.displayName, color: state.color });
    renderChannelStatus();
  }
  closeOverlays();
  showToast('Callsign updated');
});

el.chkDarkMode.addEventListener('change', () => {
  state.darkMode = el.chkDarkMode.checked;
  updateTheme();
});

el.chkRogerBeep.checked = state.rogerBeep;
el.chkRogerBeep.addEventListener('change', () => {
  state.rogerBeep = el.chkRogerBeep.checked;
  localStorage.setItem(STORAGE_KEYS.rogerBeep, String(state.rogerBeep));
});

el.chkPttClick.checked = state.pttClick;
el.chkPttClick.addEventListener('change', () => {
  state.pttClick = el.chkPttClick.checked;
  localStorage.setItem(STORAGE_KEYS.pttClick, String(state.pttClick));
});

el.rngVolume.value = String(state.volume);
el.volReadout.textContent = `${state.volume}%`;
el.rngVolume.addEventListener('input', () => {
  state.volume = Number(el.rngVolume.value);
  el.volReadout.textContent = `${state.volume}%`;
  localStorage.setItem(STORAGE_KEYS.volume, String(state.volume));
  const v = volumeScale();
  for (const audio of state.remoteAudios.values()) {
    audio.volume = v;
  }
});

el.selMicDevice.addEventListener('change', async () => {
  state.micId = el.selMicDevice.value;
  localStorage.setItem(STORAGE_KEYS.micId, state.micId);
  if (state.channel && state.localStream) {
    releaseLocalStream();
    const nextStream = await ensureLocalStream();
    if (nextStream) {
      const [audioTrack] = nextStream.getAudioTracks();
      for (const pc of state.pcs.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'audio');
        if (sender && audioTrack) {
          sender.replaceTrack(audioTrack).catch(() => {});
        }
      }
    }
  }
});

// Initialize UI
updateTheme();
updateProfileAvatar();
updateHotkeyUI();
renderFavorites();
renderSoundboard();
renderChannelStatus();

// Auto-join from URL query param (?channel=...) or /c/<name>
const params = new URLSearchParams(location.search);
const queryChannel = params.get('channel');
const pathMatch = location.pathname.match(/^\/c\/([^/]+)/);
const initialChannel = queryChannel || (pathMatch ? decodeURIComponent(pathMatch[1]) : '');
if (initialChannel) {
  el.iptChannelInput.value = initialChannel;
  joinChannel(initialChannel);
}
