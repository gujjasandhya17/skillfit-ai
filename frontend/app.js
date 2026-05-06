const API_BASE = '';
const MODEL_URL = 'https://justadudewhohacks.github.io/face-api.js/models';

const state = {
  language: 'kn',
  candidate: {},
  questions: [],
  currentQuestionIndex: 0,
  stream: null,
  mediaRecorder: null,
  recordedChunks: [],
  recording: false,
  cameraReady: false,
  transcript: '',
  liveTranscript: '',
  faceStatus: 'Face check pending',
  confidenceHint: 0,
  videoDataUrl: '',
  faceCheckTimer: null,
  timerInterval: null,
  analysisInterval: null,
  secondsLeft: 30,
  questionStartedAt: null,
  speechRecognition: null,
  modelReady: false,
  voiceReady: false,
  isSubmitting: false,
};

const $ = (id) => document.getElementById(id);

const languageQuestions = {
  kn: [
    'ನಿಮ್ಮ ಬಗ್ಗೆ ಸ್ವಲ್ಪ ಪರಿಚಯ ನೀಡಿ. ನೀವು ಯಾವ ಕೆಲಸದಲ್ಲಿ ಅನುಭವ ಹೊಂದಿದ್ದೀರಿ?',
    'ಒಂದು ಕೆಲಸದ ದಿನದಲ್ಲಿ ನೀವು ಗುಣಮಟ್ಟ ಮತ್ತು ಸಮಯ ಪಾಲನೆ ಹೇಗೆ ಕಾಪಾಡುತ್ತೀರಿ?',
    'ನಿಮಗೆ ಹೊಸ ಕೆಲಸ ಕಲಿಯಲು ಅವಕಾಶ ಬಂದರೆ, ನೀವು ಹೇಗೆ ಹೊಂದಿಕೊಳ್ಳುತ್ತೀರಿ?'
  ],
  hi: [
    'अपने बारे में थोड़ा बताइए। आपको किस काम का अनुभव है?',
    'काम के दौरान आप गुणवत्ता और समय पालन कैसे बनाए रखते हैं?',
    'अगर आपको नया काम सीखना पड़े, तो आप कैसे सीखेंगे?'
  ],
  en: [
    'Tell us a little about yourself and the work experience you bring.',
    'How do you maintain quality and time discipline on a busy workday?',
    'If you are asked to learn a new job, how do you adapt quickly?'
  ]
};

const questionCounts = {
  kn: 3,
  hi: 3,
  en: 3,
};

const messageStages = [
  'Evaluating communication clarity...',
  'Checking confidence and consistency...',
  'Looking for fraud patterns...',
  'Building candidate readiness score...',
  'Finalizing your result...'
];

const resultMessages = {
  'Job Ready': 'You are Job Ready. Strong communication and response quality were observed.',
  'Needs Training': 'You show potential. A short upskilling program can improve your profile.',
  'Needs Manual Verification': 'Your interview needs human review before a decision is made.',
  'Low Quality Submission': 'The response quality is low. A retake may help.',
  'Suspected Fraud': 'Suspicious signals were detected. Manual verification is required.',
};

function showScreen(id) {
  document.querySelectorAll('.screen').forEach((screen) => screen.classList.remove('active'));
  $(id).classList.add('active');
}

function formatTime(seconds) {
  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function setStatus(element, text, variant) {
  element.textContent = text;
  element.className = `status-badge ${variant}`;
}

function updateRecordButton() {
  const button = $('recordBtn');
  if (!button) return;

  if (state.recording) {
    button.textContent = '⏹ Stop Recording';
    button.classList.add('active');
  } else {
    button.textContent = '🔴 Record Answer';
    button.classList.remove('active');
  }
}

function updateQuestion() {
  const question = state.questions[state.currentQuestionIndex] || '';
  $('questionIndex').textContent = String(state.currentQuestionIndex + 1);
  $('questionTotal').textContent = String(state.questions.length);
  $('questionText').textContent = question;
  $('nextQuestionBtn').textContent = state.currentQuestionIndex >= state.questions.length - 1 ? 'All questions done' : 'Next Question';
  $('nextQuestionBtn').disabled = state.currentQuestionIndex >= state.questions.length - 1;
  $('timerValue').textContent = formatTime(state.secondsLeft);
  $('questionProgress').style.width = '0%';
}

function speakQuestion(text) {
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = state.language === 'kn' ? 'kn-IN' : state.language === 'hi' ? 'hi-IN' : 'en-IN';
    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find((voice) => voice.lang?.toLowerCase().startsWith(utterance.lang.toLowerCase())) ||
      voices.find((voice) => /female|google/i.test(voice.name)) ||
      voices[0];
    if (preferred) utterance.voice = preferred;
    utterance.rate = 0.96;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
  } catch (error) {
    console.warn('Speech playback unavailable', error);
  }
}

function setupSpeechRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    $('speechSupport').textContent = 'Speech recognition unavailable';
    return null;
  }

  const recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = state.language === 'kn' ? 'kn-IN' : state.language === 'hi' ? 'hi-IN' : 'en-IN';

  recognition.onresult = (event) => {
    let finalText = '';
    let interimText = '';

    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const transcript = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalText += `${transcript} `;
      } else {
        interimText += `${transcript}`;
      }
    }

    if (finalText.trim()) {
      state.transcript = `${state.transcript} ${finalText}`.replace(/\s+/g, ' ').trim();
    }

    state.liveTranscript = `${state.transcript} ${interimText}`.replace(/\s+/g, ' ').trim();
    $('transcriptText').textContent = state.liveTranscript || state.transcript || 'Listening...';
  };

  recognition.onerror = () => {
    $('speechSupport').textContent = 'Speech recognition error';
  };

  recognition.onend = () => {
    if (state.recording) {
      try {
        recognition.start();
      } catch (error) {
        console.warn('Recognition restart failed', error);
      }
    }
  };

  $('speechSupport').textContent = 'Speech recognition on';
  return recognition;
}

async function loadFaceModels() {
  if (state.modelReady || !window.faceapi) return;
  try {
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
    ]);
    state.modelReady = true;
  } catch (error) {
    console.warn('Face models could not be loaded', error);
    state.modelReady = false;
  }
}

async function detectFace() {
  const video = $('cameraPreview');

  if (!window.faceapi || !state.modelReady || !video.srcObject) {
    return 'Face check pending';
  }

  try {
    const detections = await faceapi.detectAllFaces(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.45 }));

    if (detections.length === 0) {
      return 'No Face Detected';
    }

    if (detections.length > 1) {
      return 'Multiple Faces Detected';
    }

    return 'Face OK';
  } catch (error) {
    console.warn('Face detection failed', error);
    return 'Suspicious';
  }
}

function startFaceMonitoring() {
  clearInterval(state.faceCheckTimer);
  state.faceCheckTimer = setInterval(async () => {
    const status = await detectFace();
    state.faceStatus = status;

    if (status === 'Face OK') {
      setStatus($('faceStatus'), '✅ Face Verified', 'success');
    } else if (status === 'Face check pending') {
      setStatus($('faceStatus'), 'Face check pending', 'warning');
    } else {
      setStatus($('faceStatus'), `⚠ ${status}`, 'warning');
    }
  }, 2600);
}

function startQuestionTimer() {
  clearInterval(state.timerInterval);
  state.secondsLeft = 30;
  $('timerValue').textContent = formatTime(state.secondsLeft);
  $('questionProgress').style.width = '0%';

  state.questionStartedAt = Date.now();
  state.timerInterval = setInterval(() => {
    state.secondsLeft -= 1;
    const elapsed = 30 - state.secondsLeft;
    const progress = Math.min(100, (elapsed / 30) * 100);
    $('timerValue').textContent = formatTime(Math.max(0, state.secondsLeft));
    $('questionProgress').style.width = `${progress}%`;

    if (state.secondsLeft <= 0) {
      clearInterval(state.timerInterval);
      if (state.currentQuestionIndex < state.questions.length - 1) {
        goToNextQuestion();
      }
    }
  }, 1000);
}

function startAnalysisAnimation() {
  $('analysisProgress').style.width = '0%';
  $('analysisPercent').textContent = '0%';
  let progress = 0;
  let stageIndex = 0;
  $('aiMessage').textContent = messageStages[stageIndex];

  clearInterval(state.analysisInterval);
  state.analysisInterval = setInterval(() => {
    progress += Math.random() * 18 + 8;
    if (progress > 98) progress = 98;
    $('analysisProgress').style.width = `${progress}%`;
    $('analysisPercent').textContent = `${Math.round(progress)}%`;

    if (progress > ((stageIndex + 1) * 20) && stageIndex < messageStages.length - 1) {
      stageIndex += 1;
      $('aiMessage').textContent = messageStages[stageIndex];
    }
  }, 450);

  return () => {
    clearInterval(state.analysisInterval);
    $('analysisProgress').style.width = '100%';
    $('analysisPercent').textContent = '100%';
  };
}

async function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function prepareRecording() {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: true,
    audio: true,
  });

  state.stream = stream;
  const video = $('cameraPreview');
  video.srcObject = stream;
  await video.play();

  state.mediaRecorder = new MediaRecorder(stream);
  state.recordedChunks = [];

  state.mediaRecorder.ondataavailable = (event) => {
    if (event.data.size > 0) {
      state.recordedChunks.push(event.data);
    }
  };

  state.stopRecordingPromise = new Promise((resolve) => {
    state.mediaRecorder.onstop = async () => {
      const blob = new Blob(state.recordedChunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      video.srcObject = null;
      video.src = url;
      state.videoDataUrl = await blobToDataUrl(blob);
      resolve({ blob, url, dataUrl: state.videoDataUrl });
    };
  });

  state.cameraReady = true;
  return state.stopRecordingPromise;
}

function startRecording() {
  if (!state.mediaRecorder || state.recording) {
    return state.stopRecordingPromise || Promise.resolve(null);
  }

  state.mediaRecorder.start();
  state.recording = true;
  setStatus($('recordingStatus'), '● Recording', 'danger');
  updateRecordButton();
  return state.stopRecordingPromise;
}

function stopRecording() {
  if (!state.mediaRecorder || state.mediaRecorder.state === 'inactive') {
    return state.stopRecordingPromise || Promise.resolve(null);
  }

  state.mediaRecorder.addEventListener(
    'stop',
    () => {
      if (state.stream) {
        state.stream.getTracks().forEach((track) => track.stop());
        state.stream = null;
      }
      state.recording = false;
      setStatus($('recordingStatus'), 'Recording stopped', 'warning');
      updateRecordButton();
    },
    { once: true }
  );

  state.mediaRecorder.stop();
  return state.stopRecordingPromise || Promise.resolve(null);
}

function stopSpeechRecognition() {
  if (state.speechRecognition) {
    try {
      state.speechRecognition.onend = null;
      state.speechRecognition.stop();
    } catch (error) {
      console.warn('Speech recognition stop failed', error);
    }
  }
}

function goToNextQuestion() {
  if (state.currentQuestionIndex < state.questions.length - 1) {
    state.currentQuestionIndex += 1;
    updateQuestion();
    speakQuestion(state.questions[state.currentQuestionIndex]);
    startQuestionTimer();
  }
}

function getResultCopy(category, score) {
  const title = resultMessages[category] || 'Assessment complete.';
  if (category === 'Job Ready') {
    return score >= 85 ? 'Top-tier fit for immediate hiring.' : title;
  }
  return title;
}

function resetFlow() {
  window.location.reload();
}

function buildCandidatePayload() {
  return {
    name: $('candidateName').value.trim(),
    email: $('candidateEmail').value.trim(),
    district: $('candidateDistrict').value.trim(),
    skillType: $('skillType').value,
    language: state.language,
    answers: state.questions.map((question, index) => ({
      question,
      text: state.transcript,
      order: index + 1,
    })),
    transcript: state.transcript || state.liveTranscript,
    faceStatus: state.faceStatus,
    confidenceHint: state.transcript ? Math.min(100, 28 + state.transcript.split(/\s+/).filter(Boolean).length * 2) : 22,
    videoDataUrl: state.videoDataUrl,
    interviewMeta: {
      questionCount: state.questions.length,
      startedAt: new Date().toISOString(),
      durationSeconds: Math.round((Date.now() - state.questionStartedAt) / 1000),
      device: navigator.userAgent,
    },
  };
}

async function submitInterview() {
  if (state.isSubmitting) return;
  state.isSubmitting = true;
  showScreen('processingScreen');
  const stopAnim = startAnalysisAnimation();

  try {
    const payload = buildCandidatePayload();
    const response = await fetch(`${API_BASE}/api/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    stopAnim();

    if (!response.ok || !data.success) {
      throw new Error(data.message || 'Submission failed');
    }

    renderResult(data.candidate);
    showScreen('resultScreen');
  } catch (error) {
    stopAnim();
    $('aiMessage').textContent = 'Submission failed. Please try again.';
    alert(error.message || 'Submission failed');
    showScreen('interviewScreen');
  } finally {
    state.isSubmitting = false;
  }
}

function renderResult(candidate) {
  $('scoreValue').textContent = String(candidate.score ?? 0);
  $('aiConfidenceScore').textContent = String(candidate.confidence || 0);
  $('resultCategory').textContent = candidate.category || 'Result';
  
  // AI Summary
  const summaryText = `Candidate shows ${
    candidate.score > 75 ? 'strong' :
    candidate.score > 55 ? 'moderate' :
    'developing'
  } communication ability with ${
    candidate.confidence > 70 ? 'solid' :
    candidate.confidence > 50 ? 'moderate' :
    'low'
  } confidence levels.`;
  $('aiSummaryText').textContent = summaryText;

  // Face Detail
  if (candidate.faceStatus === 'Face OK') {
    $('faceDetail').innerHTML = '<strong>✅ Face Verified</strong><p class="detail-info">Single face detected, proper framing</p>';
  } else if (candidate.faceStatus?.includes('Multiple')) {
    $('faceDetail').innerHTML = '<strong>⚠ Multiple Faces Detected</strong><p class="detail-info">Warning: More than one face in frame</p>';
  } else if (candidate.faceStatus?.includes('No Face')) {
    $('faceDetail').innerHTML = '<strong>❌ No Face Detected</strong><p class="detail-info">Camera issue or face out of frame</p>';
  } else {
    $('faceDetail').innerHTML = '<strong>❓ Pending</strong><p class="detail-info">Face check in progress</p>';
  }

  // Confidence Detail
  const confText = candidate.confidence > 70 ? 'High' : candidate.confidence > 50 ? 'Moderate' : 'Low';
  const confReason = candidate.confidence > 70 ? 'Clear speech, consistent answers' :
    candidate.confidence > 50 ? 'Moderate speaking clarity, some hesitation' :
    'Low speech clarity, frequent pauses';
  $('confidenceDetail').textContent = `Confidence: ${candidate.confidence}%`;
  $('confidenceReason').textContent = confReason;

  // Fraud Detection
  const fraudFlags = candidate.fraudFlags || [];
  let fraudRisk = 'LOW';
  if (fraudFlags.length > 1) {
    fraudRisk = 'HIGH';
  } else if (fraudFlags.length === 1) {
    fraudRisk = 'MEDIUM';
  }

  $('fraudRiskLevel').innerHTML = `<strong>Fraud Risk: ${fraudRisk}</strong>`;
  
  const flagsContainer = $('fraudReasons');
  flagsContainer.innerHTML = '';
  if (fraudFlags.length === 0) {
    flagsContainer.innerHTML = '<p class="detail-info">✅ No fraud signals detected</p>';
  } else {
    fraudFlags.forEach(flag => {
      const icons = {
        'Multiple Faces Detected': '👥',
        'No Face Detected': '❌',
        'Scripted / Repeated Text': '🔁',
        'Low Effort Response': '⚡',
        'Low Confidence': '📉',
        'Suspicious Face Activity': '⚠',
        'Duplicate Candidate': '📋'
      };
      const icon = icons[flag] || '🚨';
      const flagEl = document.createElement('p');
      flagEl.className = 'detail-info';
      flagEl.textContent = `${icon} ${flag}`;
      flagsContainer.appendChild(flagEl);
    });
  }

  // Final Classification
  $('finalClassification').textContent = candidate.category || 'Result';
  $('finalClassification').className = 'final-badge';
  
  if (candidate.category === 'Job Ready') {
    $('finalClassification').style.background = 'linear-gradient(135deg, #22c55e, #16a34a)';
    $('finalClassification').style.color = 'white';
  } else if (candidate.category === 'Needs Training') {
    $('finalClassification').style.background = 'linear-gradient(135deg, #f59e0b, #d97706)';
    $('finalClassification').style.color = 'white';
  } else if (candidate.category === 'Suspected Fraud') {
    $('finalClassification').style.background = 'linear-gradient(135deg, #ef4444, #dc2626)';
    $('finalClassification').style.color = 'white';
  } else {
    $('finalClassification').style.background = 'linear-gradient(135deg, #3b82f6, #2563eb)';
    $('finalClassification').style.color = 'white';
  }

  // Final Message
  const messageMap = {
    'Job Ready': 'Strong performance. Candidate is ready for immediate consideration.',
    'Needs Training': 'Candidate shows potential. Recommend short upskilling program before hiring.',
    'Needs Manual Verification': 'Interview requires human review before a hiring decision is made.',
    'Low Quality Submission': 'Response quality is low. Candidate may retake for better assessment.',
    'Suspected Fraud': 'Suspicious signals detected. Manual verification required before proceeding.'
  };
  $('finalMessage').textContent = messageMap[candidate.category] || candidate.category;

  const circle = document.querySelector('.score-circle');
  if (candidate.category === 'Job Ready') {
    circle.style.boxShadow = 'inset 0 0 0 12px rgba(34, 197, 94, 0.2)';
  } else if (candidate.category === 'Suspected Fraud') {
    circle.style.boxShadow = 'inset 0 0 0 12px rgba(239, 68, 68, 0.2)';
  } else if (candidate.category === 'Needs Training') {
    circle.style.boxShadow = 'inset 0 0 0 12px rgba(245, 158, 11, 0.2)';
  } else {
    circle.style.boxShadow = 'inset 0 0 0 12px rgba(79, 70, 229, 0.16)';
  }
}

async function startInterview() {
  const name = $('candidateName').value.trim();
  const email = $('candidateEmail').value.trim();
  const district = $('candidateDistrict').value.trim();

  if (!name || !email || !district) {
    alert('Please enter your name, email, and district.');
    return;
  }

  state.candidate = { name, email, district, skillType: $('skillType').value };
  state.questions = languageQuestions[state.language] || languageQuestions.en;
  state.currentQuestionIndex = 0;
  state.transcript = '';
  state.liveTranscript = '';
  state.videoDataUrl = '';
  $('transcriptText').textContent = 'Listening...';
  setStatus($('faceStatus'), 'Face check pending', 'warning');
  setStatus($('recordingStatus'), 'Not recording', 'danger');
  updateRecordButton();

  showScreen('interviewScreen');
  updateQuestion();
  $('sessionStatus').textContent = 'Initializing camera...';

  await loadFaceModels();
  await prepareRecording();
  state.speechRecognition = setupSpeechRecognition();
  if (state.speechRecognition) {
    try {
      state.speechRecognition.start();
    } catch (error) {
      console.warn('Speech recognition start failed', error);
    }
  }

  startFaceMonitoring();
  startQuestionTimer();
  speakQuestion(state.questions[0]);
  $('sessionStatus').textContent = 'Interview live';
}

async function finishInterview() {
  if (!state.recording && !state.mediaRecorder) {
    await submitInterview();
    return;
  }

  clearInterval(state.timerInterval);
  clearInterval(state.faceCheckTimer);
  stopSpeechRecognition();
  await stopRecording();
  $('sessionStatus').textContent = 'Processing submission';
  await submitInterview();
}

function bindEvents() {
  document.querySelectorAll('#languageChips .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('#languageChips .chip').forEach((btn) => btn.classList.remove('active'));
      chip.classList.add('active');
      state.language = chip.dataset.lang;
    });
  });

  $('startInterviewBtn').addEventListener('click', startInterview);
  $('recordBtn').addEventListener('click', async () => {
    if (!state.cameraReady) {
      await startInterview();
      return;
    }

    if (state.recording) {
      await stopRecording();
      await submitInterview();
      return;
    }

    startRecording();
  });
  $('playQuestionBtn').addEventListener('click', () => speakQuestion(state.questions[state.currentQuestionIndex] || ''));
  $('nextQuestionBtn').addEventListener('click', goToNextQuestion);
  $('finishInterviewBtn').addEventListener('click', finishInterview);
  $('restartBtn').addEventListener('click', resetFlow);
}

async function init() {
  bindEvents();
  updateQuestion();
  showScreen('landingScreen');

  if (window.speechSynthesis) {
    window.speechSynthesis.onvoiceschanged = () => {
      state.voiceReady = true;
    };
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    alert('Camera access is not supported in this browser.');
  }
}

init();
