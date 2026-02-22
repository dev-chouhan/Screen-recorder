import './index.css';
import { v4 as uuidv4 } from 'uuid';

interface Source {
  id: string;
  name: string;
  thumbnail: string;
}

interface ElectronAPI {
  getSources: () => Promise<Source[]>;
  startRecording: (sessionId: string) => Promise<{ success: boolean; path?: string; error?: string }>;
  stopRecording: () => Promise<{ success: boolean }>;
  saveRecording: (sessionId: string, type: 'screen' | 'webcam', buffer: ArrayBuffer) => Promise<{ success: boolean; path?: string; error?: string }>;
  openFolder: (sessionId: string) => Promise<{ success: boolean; error?: string }>;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}

// State
let selectedSource: Source | null = null;
let screenMediaRecorder: MediaRecorder | null = null;
let webcamMediaRecorder: MediaRecorder | null = null;
let screenChunks: Blob[] = [];
let webcamChunks: Blob[] = [];
let isRecording = false;
let currentSessionId = '';
let recordingStartTime = 0;
let timerInterval: number | null = null;
let isWebcamEnabled = false;

// Initialize the app
async function init() {
  setupEventListeners();
  await loadSources();
}

function setupEventListeners() {
  const refreshBtn = document.getElementById('refresh-btn');
  const webcamToggle = document.getElementById('webcam-toggle') as HTMLInputElement;
  const startBtn = document.getElementById('start-btn');
  const stopBtn = document.getElementById('stop-btn');
  const openFolderBtn = document.getElementById('open-folder-btn');

  refreshBtn?.addEventListener('click', loadSources);
  webcamToggle?.addEventListener('change', (e) => {
    isWebcamEnabled = (e.target as HTMLInputElement).checked;
  });
  startBtn?.addEventListener('click', startRecording);
  stopBtn?.addEventListener('click', stopRecording);
  openFolderBtn?.addEventListener('click', openRecordingFolder);
}

async function loadSources() {
  const sourcesGrid = document.getElementById('sources-grid');
  if (!sourcesGrid) return;

  sourcesGrid.innerHTML = '<div class="loading">Loading sources...</div>';

  try {
    const sources = await window.electronAPI.getSources();
    
    sourcesGrid.innerHTML = '';
    
    sources.forEach(source => {
      const sourceCard = document.createElement('div');
      sourceCard.className = 'source-card';
      sourceCard.innerHTML = `
        <img src="${source.thumbnail}" alt="${source.name}">
        <div class="source-name">${source.name}</div>
      `;
      
      sourceCard.addEventListener('click', () => selectSource(source, sourceCard));
      sourcesGrid.appendChild(sourceCard);
    });
  } catch (error) {
    console.error('Error loading sources:', error);
    sourcesGrid.innerHTML = '<div class="error">Failed to load sources. Please try again.</div>';
  }
}

function selectSource(source: Source, element: HTMLElement) {
  // Remove previous selection
  document.querySelectorAll('.source-card').forEach(card => {
    card.classList.remove('selected');
  });
  
  // Add selection to clicked card
  element.classList.add('selected');
  selectedSource = source;
  
  // Enable start button
  const startBtn = document.getElementById('start-btn') as HTMLButtonElement;
  if (startBtn) {
    startBtn.disabled = false;
  }
}

async function startRecording() {
  if (!selectedSource) {
    alert('Please select a source to record');
    return;
  }

  currentSessionId = uuidv4();
  
  try {
    // Create session directory
    const result = await window.electronAPI.startRecording(currentSessionId);
    if (!result.success) {
      throw new Error(result.error || 'Failed to create session directory');
    }

    // Get screen stream
    const screenStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        // @ts-ignore - Electron specific constraints
        mandatory: {
          chromeMediaSource: 'desktop',
          chromeMediaSourceId: selectedSource.id,
        }
      }
    });

    // Setup screen recorder
    screenMediaRecorder = new MediaRecorder(screenStream, {
      mimeType: 'video/webm;codecs=vp9'
    });

    screenChunks = [];
    screenMediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) {
        screenChunks.push(e.data);
      }
    };

    screenMediaRecorder.start(100);

    // Get webcam stream if enabled
    if (isWebcamEnabled) {
      try {
        const webcamStream = await navigator.mediaDevices.getUserMedia({
          video: { width: 1280, height: 720 },
          audio: true
        });

        webcamMediaRecorder = new MediaRecorder(webcamStream, {
          mimeType: 'video/webm;codecs=vp9'
        });

        webcamChunks = [];
        webcamMediaRecorder.ondataavailable = (e) => {
          if (e.data.size > 0) {
            webcamChunks.push(e.data);
          }
        };

        webcamMediaRecorder.start(100);

        // Show webcam preview
        const webcamPreview = document.getElementById('webcam-preview') as HTMLVideoElement;
        if (webcamPreview) {
          webcamPreview.srcObject = webcamStream;
          webcamPreview.style.display = 'block';
        }
      } catch (error) {
        console.error('Error accessing webcam:', error);
        alert('Could not access webcam. Recording screen only.');
      }
    }

    // Update UI
    isRecording = true;
    updateUIForRecording();
    startTimer();

  } catch (error) {
    console.error('Error starting recording:', error);
    alert('Failed to start recording. Please try again.');
  }
}

async function stopRecording() {
  if (!isRecording) return;

  isRecording = false;
  stopTimer();

  // Stop screen recording
  if (screenMediaRecorder && screenMediaRecorder.state !== 'inactive') {
    screenMediaRecorder.stop();
    
    await new Promise<void>((resolve) => {
      if (screenMediaRecorder) {
        screenMediaRecorder.onstop = async () => {
          const blob = new Blob(screenChunks, { type: 'video/webm' });
          const buffer = await blob.arrayBuffer();
          await window.electronAPI.saveRecording(currentSessionId, 'screen', buffer);
          
          // Stop all tracks
          screenMediaRecorder?.stream.getTracks().forEach(track => track.stop());
          resolve();
        };
      }
    });
  }

  // Stop webcam recording
  if (webcamMediaRecorder && webcamMediaRecorder.state !== 'inactive') {
    webcamMediaRecorder.stop();
    
    await new Promise<void>((resolve) => {
      if (webcamMediaRecorder) {
        webcamMediaRecorder.onstop = async () => {
          const blob = new Blob(webcamChunks, { type: 'video/webm' });
          const buffer = await blob.arrayBuffer();
          await window.electronAPI.saveRecording(currentSessionId, 'webcam', buffer);
          
          // Stop all tracks
          webcamMediaRecorder?.stream.getTracks().forEach(track => track.stop());
          
          // Hide webcam preview
          const webcamPreview = document.getElementById('webcam-preview') as HTMLVideoElement;
          if (webcamPreview) {
            webcamPreview.srcObject = null;
            webcamPreview.style.display = 'none';
          }
          
          resolve();
        };
      } else {
        resolve();
      }
    });
  }

  // Update UI
  updateUIAfterRecording();
  showCompletionMessage();
}

function updateUIForRecording() {
  const startBtn = document.getElementById('start-btn') as HTMLButtonElement;
  const stopBtn = document.getElementById('stop-btn') as HTMLButtonElement;
  const refreshBtn = document.getElementById('refresh-btn') as HTMLButtonElement;
  const webcamToggle = document.getElementById('webcam-toggle') as HTMLInputElement;
  const recordingIndicator = document.getElementById('recording-indicator');
  const sourcesSection = document.getElementById('sources-section');

  if (startBtn) startBtn.disabled = true;
  if (stopBtn) stopBtn.disabled = false;
  if (refreshBtn) refreshBtn.disabled = true;
  if (webcamToggle) webcamToggle.disabled = true;
  if (recordingIndicator) recordingIndicator.style.display = 'flex';
  if (sourcesSection) sourcesSection.style.opacity = '0.5';
}

function updateUIAfterRecording() {
  const startBtn = document.getElementById('start-btn') as HTMLButtonElement;
  const stopBtn = document.getElementById('stop-btn') as HTMLButtonElement;
  const refreshBtn = document.getElementById('refresh-btn') as HTMLButtonElement;
  const webcamToggle = document.getElementById('webcam-toggle') as HTMLInputElement;
  const recordingIndicator = document.getElementById('recording-indicator');
  const sourcesSection = document.getElementById('sources-section');

  if (startBtn) startBtn.disabled = false;
  if (stopBtn) stopBtn.disabled = true;
  if (refreshBtn) refreshBtn.disabled = false;
  if (webcamToggle) webcamToggle.disabled = false;
  if (recordingIndicator) recordingIndicator.style.display = 'none';
  if (sourcesSection) sourcesSection.style.opacity = '1';
}

function startTimer() {
  recordingStartTime = Date.now();
  const timerElement = document.getElementById('timer');
  
  timerInterval = window.setInterval(() => {
    const elapsed = Math.floor((Date.now() - recordingStartTime) / 1000);
    const minutes = Math.floor(elapsed / 60);
    const seconds = elapsed % 60;
    
    if (timerElement) {
      timerElement.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }
  }, 1000);
}

function stopTimer() {
  if (timerInterval !== null) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function showCompletionMessage() {
  const completionSection = document.getElementById('completion-section');
  const sessionIdSpan = document.getElementById('session-id');
  
  if (completionSection && sessionIdSpan) {
    sessionIdSpan.textContent = currentSessionId;
    completionSection.style.display = 'block';
    
    setTimeout(() => {
      completionSection.style.display = 'none';
    }, 10000);
  }
}

async function openRecordingFolder() {
  if (currentSessionId) {
    await window.electronAPI.openFolder(currentSessionId);
  }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', init);