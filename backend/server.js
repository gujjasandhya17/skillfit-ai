const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT_DIR = path.join(__dirname, '..');
const FRONTEND_DIR = path.join(ROOT_DIR, 'frontend');
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'candidates.json');

const ADMIN_USER = {
  username: 'admin',
  password: 'admin123',
};

app.use(cors());
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));
app.use(morgan('dev'));
app.use(express.static(FRONTEND_DIR));

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify([], null, 2));
  }
}

function loadCandidates() {
  ensureDataFile();
  const raw = fs.readFileSync(DATA_FILE, 'utf8');
  try {
    return JSON.parse(raw || '[]');
  } catch (error) {
    return [];
  }
}

function saveCandidates(candidates) {
  ensureDataFile();
  fs.writeFileSync(DATA_FILE, JSON.stringify(candidates, null, 2));
}

function sanitizeText(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeWords(text) {
  return sanitizeText(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function evaluateAnswer(rawText) {
  const text = sanitizeText(rawText);
  const words = normalizeWords(text);
  const uniqueWords = new Set(words);
  const wordCount = words.length;

  let score = 18;
  score += Math.min(32, wordCount * 2.1);
  score += Math.min(18, uniqueWords.size * 0.9);

  const keywordBoosts = [
    'experience',
    'team',
    'quality',
    'safety',
    'customer',
    'communication',
    'problem',
    'skill',
    'training',
    'discipline',
    'reliable',
    'adapt',
    'learn',
    'work',
    'support',
    'leader',
  ];

  for (const keyword of keywordBoosts) {
    if (text.toLowerCase().includes(keyword)) {
      score += 3;
    }
  }

  if (wordCount >= 25) score += 8;
  if (wordCount >= 45) score += 8;
  if (/[\u0C80-\u0CFF]/.test(text)) score += 8; // Kannada script bonus
  if (/[\u0900-\u097F]/.test(text)) score += 4; // Hindi script bonus
  if (/[.!?]/.test(text)) score += 4;
  if (/[\n\r]/.test(text)) score -= 3;

  score = Math.max(0, Math.min(100, Math.round(score)));
  return score;
}

function detectScriptedText(transcript) {
  const text = sanitizeText(transcript).toLowerCase();
  if (!text) return false;

  const words = normalizeWords(text);
  const uniqueWords = new Set(words);
  const repetitiveRatio = uniqueWords.size / Math.max(words.length, 1);
  const repeatedPhrases = /(\b\w+\b)(?:\s+\1){2,}/i.test(text);

  return repeatedPhrases || repetitiveRatio < 0.45 || words.length < 6;
}

function classifyCandidate(score, fraudFlags) {
  if ((fraudFlags || []).length > 1) return 'Suspected Fraud';
  if (score > 75) return 'Job Ready';
  if (score > 55) return 'Needs Training';
  if (score > 40) return 'Needs Manual Verification';
  return 'Low Quality Submission';
}

function buildTranscript(answers = []) {
  return answers
    .map((item) => (typeof item === 'string' ? item : item?.text || ''))
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getQuestionCount(answers = []) {
  return answers.filter(Boolean).length;
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'SkillFit AI backend' });
});

app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body || {};

  if (username === ADMIN_USER.username && password === ADMIN_USER.password) {
    return res.json({ success: true, token: 'skillfit-admin-token' });
  }

  return res.status(401).json({ success: false, message: 'Invalid admin credentials' });
});

app.get('/api/candidates', (req, res) => {
  const { district, skillType, status, q } = req.query;
  let candidates = loadCandidates();

  if (district) {
    candidates = candidates.filter((candidate) =>
      String(candidate.district || '').toLowerCase().includes(String(district).toLowerCase())
    );
  }

  if (skillType) {
    candidates = candidates.filter((candidate) =>
      String(candidate.skillType || '').toLowerCase().includes(String(skillType).toLowerCase())
    );
  }

  if (status) {
    candidates = candidates.filter((candidate) =>
      String(candidate.category || '').toLowerCase().includes(String(status).toLowerCase())
    );
  }

  if (q) {
    const query = String(q).toLowerCase();
    candidates = candidates.filter((candidate) => {
      return [candidate.name, candidate.email, candidate.district, candidate.skillType, candidate.category]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });
  }

  res.json({ candidates: candidates.sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt)) });
});

app.get('/api/candidates/:id', (req, res) => {
  const candidates = loadCandidates();
  const candidate = candidates.find((item) => item.id === req.params.id);

  if (!candidate) {
    return res.status(404).json({ message: 'Candidate not found' });
  }

  res.json({ candidate });
});

app.post('/api/submit', (req, res) => {
  const {
    name,
    email,
    district,
    skillType,
    language,
    answers = [],
    faceStatus,
    transcript,
    videoDataUrl,
    confidenceHint,
    interviewMeta = {},
  } = req.body || {};

  const normalizedName = sanitizeText(name);
  const normalizedEmail = sanitizeText(email).toLowerCase();
  const normalizedTranscript = sanitizeText(transcript || buildTranscript(answers));
  const answerText = answers
    .map((answer) => (typeof answer === 'string' ? answer : answer?.text || ''))
    .join(' ');

  const candidates = loadCandidates();
  const duplicate = candidates.find(
    (candidate) =>
      candidate.email?.toLowerCase() === normalizedEmail ||
      candidate.name?.toLowerCase() === normalizedName.toLowerCase()
  );

  let fraudFlags = [];
  if (duplicate) {
    fraudFlags.push('Duplicate Candidate');
  }

  if (String(faceStatus || '').toLowerCase().includes('multiple')) {
    fraudFlags.push('Multiple Faces Detected');
  } else if (String(faceStatus || '').toLowerCase().includes('no face')) {
    fraudFlags.push('No Face Detected');
  } else if (String(faceStatus || '').toLowerCase().includes('suspicious')) {
    fraudFlags.push('Suspicious Face Activity');
  }

  const combinedText = `${answerText} ${normalizedTranscript}`.trim();
  const score = evaluateAnswer(combinedText);
  if (combinedText.length < 10) {
    fraudFlags.push('Low Effort Response');
  }
  if (detectScriptedText(combinedText)) {
    fraudFlags.push('Scripted / Repeated Text');
  }
  if (Number(confidenceHint) < 40) {
    fraudFlags.push('Low Confidence');
  }

  const category = classifyCandidate(score, fraudFlags);
  const transcriptText = normalizedTranscript || buildTranscript(answers);
  const id = `SF-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const status = category;
  const questionCount = getQuestionCount(answers);
  const confidence = Math.max(
    10,
    Math.min(
      100,
      Math.round(
        Number(confidenceHint || 0) ||
          (score > 75 ? 84 : score > 55 ? 68 : score > 40 ? 52 : 34)
      )
    )
  );

  const candidateRecord = {
    id,
    name: normalizedName,
    email: normalizedEmail,
    district: sanitizeText(district),
    skillType: sanitizeText(skillType),
    language: sanitizeText(language),
    transcript: transcriptText,
    answers,
    score,
    confidence,
    fraudFlags,
    category,
    status,
    faceStatus: sanitizeText(faceStatus),
    videoDataUrl: videoDataUrl || '',
    interviewMeta,
    questionCount,
    submittedAt: new Date().toISOString(),
  };

  candidates.push(candidateRecord);
  saveCandidates(candidates);

  res.json({
    success: true,
    candidate: candidateRecord,
    summary: {
      score,
      category,
      fraudFlags,
      confidence,
      questionCount,
    },
  });
});

app.get('/', (req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, 'admin.html'));
});

app.listen(PORT, () => {
  ensureDataFile();
  console.log(`SkillFit AI backend running on port ${PORT}`);
});
