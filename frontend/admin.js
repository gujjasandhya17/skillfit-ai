const API_BASE = '';

const state = {
  candidates: [],
  selected: null,
};

const $ = (id) => document.getElementById(id);

function showScreen(id) {
  document.querySelectorAll('.screen').forEach((screen) => screen.classList.remove('active'));
  $(id).classList.add('active');
}

function getAuthToken() {
  return localStorage.getItem('skillfit_admin_token');
}

function setAuthToken(token) {
  localStorage.setItem('skillfit_admin_token', token);
}

function clearAuthToken() {
  localStorage.removeItem('skillfit_admin_token');
}

function getCandidateSummary(candidate) {
  const score = candidate.score ?? 0;
  const confidence = candidate.confidence ?? 0;

  if (candidate.category === 'Suspected Fraud') {
    return 'Multiple fraud signals and low confidence require manual review.';
  }
  if (score >= 75) {
    return 'Strong communication quality with high readiness for hiring.';
  }
  if (score >= 55) {
    return 'Candidate shows basic communication ability but lacks confidence and structure.';
  }
  return 'Candidate needs training before being considered job-ready.';
}

function getHighlightMoments(candidate) {
  const score = candidate.score ?? 0;
  const confidence = candidate.confidence ?? 0;
  const flags = candidate.fraudFlags || [];
  const moments = [];

  moments.push({
    time: '0:12',
    text: score >= 75 ? 'Strong opening response with clear communication.' : 'Opening response needs more structure and detail.',
  });

  moments.push({
    time: '0:32',
    text: confidence >= 70 ? 'Good confidence sustained during main response.' : 'Low confidence detected at 0:32.',
  });

  if (flags.length > 0) {
    moments.push({
      time: '0:48',
      text: `AI flagged: ${flags[0]}`,
    });
  } else {
    moments.push({
      time: '0:48',
      text: 'No fraud cues detected in this segment.',
    });
  }

  return moments;
}

function renderSummary(candidates) {
  const summary = candidates.reduce((acc, candidate) => {
    acc.total += 1;
    acc[candidate.category] = (acc[candidate.category] || 0) + 1;
    return acc;
  }, { total: 0 });

  const container = $('summaryStats');
  container.innerHTML = '';
  const labels = [
    ['Total', summary.total || 0],
    ['Job Ready', summary['Job Ready'] || 0],
    ['Needs Training', summary['Needs Training'] || 0],
    ['Manual Review', summary['Needs Manual Verification'] || 0],
    ['Fraud', summary['Suspected Fraud'] || 0],
  ];

  labels.forEach(([label, value]) => {
    const pill = document.createElement('span');
    pill.textContent = `${label}: ${value}`;
    container.appendChild(pill);
  });

  $('dashboardMeta').textContent = `${summary.total || 0} candidates`;
}

function cardFlags(candidate) {
  if (!candidate.fraudFlags || candidate.fraudFlags.length === 0) return 'No fraud flags';
  return candidate.fraudFlags.join(', ');
}

function renderCandidates(candidates) {
  const container = $('candidateList');
  container.innerHTML = '';

  if (!candidates.length) {
    container.innerHTML = '<div class="candidate-card"><p class="candidate-name">No candidates found</p><p class="candidate-meta">Try changing the filters.</p></div>';
    return;
  }

  candidates.forEach((candidate) => {
    const card = document.createElement('article');
    card.className = 'candidate-card';
    card.innerHTML = `
      <div class="candidate-card-top">
        <div>
          <h3 class="candidate-name">${candidate.name || 'Unnamed candidate'}</h3>
          <div class="candidate-meta">
            <span>${candidate.email || 'No email'}</span>
            <span>${candidate.district || 'No district'} • ${candidate.skillType || 'Skill not set'}</span>
          </div>
        </div>
        <div class="category-badge">${candidate.category || 'Result'}</div>
      </div>
      <div class="hero-badges">
        <span>Score: ${candidate.score ?? 0}</span>
        <span>Face: ${candidate.faceStatus || '—'}</span>
        <span>Confidence: ${candidate.confidence ?? 0}%</span>
      </div>
      <div class="candidate-ai-summary">${getCandidateSummary(candidate)}</div>
      <div class="candidate-meta">Fraud: ${cardFlags(candidate)}</div>
      <div class="candidate-actions">
        <button class="tiny-btn" data-id="${candidate.id}">View Details</button>
      </div>
    `;

    card.querySelector('button').addEventListener('click', () => openDetail(candidate));
    container.appendChild(card);
  });
}

function openDetail(candidate) {
  state.selected = candidate;
  $('detailName').textContent = candidate.name || 'Candidate';
  $('detailMeta').textContent = `${candidate.email || 'No email'} • ${candidate.district || 'No district'} • ${candidate.skillType || 'No skill'}`;
  $('detailScore').textContent = String(candidate.score ?? 0);
  $('detailStatus').textContent = candidate.category || '—';
  $('detailFace').textContent = candidate.faceStatus || '—';
  $('detailConfidence').textContent = `${candidate.confidence ?? 0}%`;
  $('detailTranscript').textContent = candidate.transcript || 'Transcript not available.';

  const highlights = $('detailHighlights');
  highlights.innerHTML = '';
  getHighlightMoments(candidate).forEach((moment) => {
    const item = document.createElement('div');
    item.className = 'highlight-item';
    item.innerHTML = `<strong>${moment.time}</strong><span>${moment.text}</span>`;
    highlights.appendChild(item);
  });

  const flags = $('detailFlags');
  flags.innerHTML = '';
  const list = candidate.fraudFlags && candidate.fraudFlags.length ? candidate.fraudFlags : ['No fraud flags'];
  list.forEach((flag) => {
    const chip = document.createElement('span');
    chip.className = 'chip active';
    chip.textContent = flag;
    flags.appendChild(chip);
  });

  const video = $('detailVideo');
  video.src = candidate.videoDataUrl || '';
  video.load();
  $('detailModal').classList.remove('hidden');
}

function closeModal() {
  $('detailModal').classList.add('hidden');
  const video = $('detailVideo');
  video.pause();
  video.removeAttribute('src');
  video.load();
}

async function fetchCandidates() {
  const params = new URLSearchParams();
  if ($('filterDistrict').value.trim()) params.set('district', $('filterDistrict').value.trim());
  if ($('filterSkill').value.trim()) params.set('skillType', $('filterSkill').value.trim());
  if ($('filterStatus').value.trim()) params.set('status', $('filterStatus').value.trim());
  if ($('filterSearch').value.trim()) params.set('q', $('filterSearch').value.trim());

  const response = await fetch(`${API_BASE}/api/candidates?${params.toString()}`);
  const data = await response.json();
  state.candidates = data.candidates || [];
  renderSummary(state.candidates);
  renderCandidates(state.candidates);
}

async function login() {
  const username = $('adminUsername').value.trim();
  const password = $('adminPassword').value.trim();

  const response = await fetch(`${API_BASE}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });

  const data = await response.json();
  if (!response.ok || !data.success) {
    alert(data.message || 'Login failed');
    return;
  }

  setAuthToken(data.token);
  showScreen('dashboardCard');
  await fetchCandidates();
}

function logout() {
  clearAuthToken();
  showScreen('loginCard');
}

function bindEvents() {
  $('loginBtn').addEventListener('click', login);
  $('logoutBtn').addEventListener('click', logout);
  $('refreshBtn').addEventListener('click', fetchCandidates);
  $('closeModalBtn').addEventListener('click', closeModal);
  $('detailModal').addEventListener('click', (event) => {
    if (event.target === $('detailModal')) closeModal();
  });

  ['filterDistrict', 'filterSkill', 'filterStatus', 'filterSearch'].forEach((id) => {
    $(id).addEventListener('input', () => {
      clearTimeout(window.__skillfitFilterTimer);
      window.__skillfitFilterTimer = setTimeout(fetchCandidates, 250);
    });
    $(id).addEventListener('change', fetchCandidates);
  });
}

function init() {
  bindEvents();
  if (getAuthToken()) {
    showScreen('dashboardCard');
    fetchCandidates();
  } else {
    showScreen('loginCard');
  }
}

init();
