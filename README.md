# My Home Care Log & Smart Maintenance Tracker (AI-Native MVP)

A standalone, Urban Company-inspired mobile-first web companion built with **Next.js (App Router)**, **Tailwind CSS**, and the **Google GenAI SDK (`@google/genai`)** ready for 1-click deployment on **Vercel**.

## Core Focus (BO 1: Post-Visit Recall & Consideration)
- **Zero-Form 1-Line AI Logging (`/api/parse-log`):** Parses casual English or Hinglish service notes (both Urban Company and Local/Offline jobs) into structured timeline cards mapped to publicly known UC core categories.
- **Contextual 90-Day Cross-Category Reminders (`/api/generate-plan`):** Connects logged history, Indian city seasonality, and household profile to surface **at most 2** relevant, non-spammy reminders—never repeating recently completed jobs.
- **Part 5 Compliance:** Zero scraping, zero booking or messaging actions, zero PII collected, and zero discount/coupon levers.

## Deploy to Vercel in 3 Minutes
1. Push this folder to a GitHub repository.
2. Open [vercel.com/new](https://vercel.com/new) and import your repository.
3. Under **Environment Variables**, add:
   - `GEMINI_API_KEY` = your API key from [Google AI Studio](https://aistudio.google.com/apikey)
   - *(Optional)* `GEMINI_MODEL` = `gemini-3.5-flash-lite`
4. Click **Deploy**. Your production URL will be live in ~60 seconds.

## Run Locally
```bash
npm install
cp .env.example .env.local
# Paste your GEMINI_API_KEY inside .env.local
npm run dev
```
