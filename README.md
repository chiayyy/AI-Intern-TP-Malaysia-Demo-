# ReceiptAI – AI-Powered Receipt Extractor & Expense Tracker

A smart expense management web app that uses AI (Groq Vision) to instantly extract data from receipt photos and track your monthly spending — no manual data entry required.

Live demo: [teleperfomance.vercel.app](https://teleperfomance.vercel.app)

---

## Features

- **AI Receipt Scanning** — Upload a photo of any receipt; the AI reads merchant name, date, every line item, quantities, and totals automatically
- **Smart Auto-Categorisation** — Every receipt is automatically classified into Grocery, Food & Dining, Entertainment, Transportation, Health & Beauty, Household, Electronics, Clothing, or Others
- **Monthly Budget & Alert** — Set a monthly spending limit; a live water-fill gauge turns yellow at 75% and red when you exceed the budget
- **Expense Analytics Dashboard** — See a category breakdown with progress bars showing where your money goes each month
- **Month-over-Month Comparison** — Last month is always indexed at 100; the current month bar shows whether you are spending more or less
- **Auto Date Detection** — The AI reads the date printed on the receipt and slots each expense into the correct month automatically — no manual date entry needed
- **Edit & Review History** — Every submitted receipt is stored locally; click any entry to expand line items or open the edit modal to correct any field
- **Totals Reconciliation** — The app verifies that all line item prices add up to the grand total and highlights any discrepancy

---

## Tech Stack

- **Next.js 14** (App Router, TypeScript)
- **Tailwind CSS**
- **Groq SDK** – `meta-llama/llama-4-scout-17b-16e-instruct` vision model
- **localStorage** for client-side persistence (no database required)

---

## Getting Started

### Prerequisites

- Node.js 18 or later
- A free [Groq API key](https://console.groq.com)

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/chiayyy/AI-Intern-TP-Malaysia-Demo-.git
cd AI-Intern-TP-Malaysia-Demo-

# 2. Install dependencies
npm install

# 3. Add your Groq API key
# Create a file named .env.local in the project root:
echo GROQ_API_KEY=your_key_here > .env.local

# 4. Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Production Build

```bash
npm run build
npm start
```

---

## Deployment (Vercel)

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel --prod
```

Set `GROQ_API_KEY` as an environment variable in your Vercel project dashboard or via:

```bash
vercel env add GROQ_API_KEY production
```

---

## How to Use

1. **Extract tab** — Drag and drop a receipt image (or click to browse), then click **Analyze with AI**
2. Review the pre-filled form — edit any field if needed, then click **Submit Receipt**
3. **Analytics tab** — Set your monthly budget, view the spending gauge, category breakdown, and month comparison
4. Click **Details** on any history entry to see all line items, or the pencil icon to edit

---

## Project Structure

```
app/
  page.tsx          # Main UI — Extract and Analytics tabs
  layout.tsx        # Root layout with font loading
  globals.css       # Tailwind + fade-in animation
  api/
    extract/
      route.ts      # POST handler — calls Groq vision model, reconciles totals
```
