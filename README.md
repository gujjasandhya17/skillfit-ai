# 🚀 SkillFit AI

Kannada-first video assessment platform for scalable workforce screening.

---

## 🔗 Live Demo (Recommended)

👉 https://skillfit-ai-umber.vercel.app/index.html

For quick evaluation, please use the live demo instead of local setup.

---

## 📌 Overview

SkillFit AI enables candidates to complete video-based interviews in regional languages, while an AI-driven pipeline evaluates communication, detects fraud signals, and classifies candidates for job readiness.

---

## ⚙️ Tech Stack

- Frontend: HTML, CSS, JavaScript
- Backend: Node.js, Express
- AI Logic: Rule-based simulation
- Face Detection: face-api.js

---

## 🧠 How It Works

Candidate Video Input
→ Speech & Response Analysis
→ Confidence Scoring
→ Fraud Detection (face + behavior)
→ Final Classification

---

## 🎯 Demo Flow (IMPORTANT)

### 👤 Candidate Side

1. Open the application and enter candidate details:
   - Name
   - Mobile number
   - Email (optional)
   - Job role / position applied for
     Then click **Continue**.
2. Select language
3. Click **Start Interview**
4. Allow camera access
5. Record responses
6. Submit interview

---

### 🧑‍💼 Admin Side

1. Open **Admin Dashboard**
2. Login using:

- Username: `admin`
- Password: `admin123`

3. View candidate list
4. Click a candidate to see:

- Score
- AI Summary
- Fraud Detection
- Video response

---

## 🛠️ Run Locally (Optional)

### Prerequisites

- Node.js installed
- Chrome browser recommended

### Steps

1. Navigate to backend folder
2. Run `npm install`
3. Run `node server.js`
4. Open `http://localhost:3000`

---

## 🚨 Fraud Detection Features

- Face presence validation
- Multiple face detection
- Repeated or scripted responses
- Duplicate candidate simulation

---

## 📊 Output Categories

- Job Ready
- Needs Training
- Needs Manual Verification
- Low Quality Submission
- Suspected Fraud

---

## ⚠️ Notes

- AI logic is simulated for prototype demonstration
- Designed to showcase scalable system architecture
- Works best in Chrome

---

## 💡 Deployment

- Frontend: Vercel
- Backend: Render / Replit

---

## 🎯 Hackathon Focus

This prototype demonstrates:

- End-to-end interview flow
- AI-based evaluation pipeline
- Fraud detection mechanisms
- Admin decision dashboard

---

For more details, see the project files in the `frontend/` and `backend/` folders.
