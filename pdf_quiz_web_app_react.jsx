// PdfQuizApp.jsx
// Single-file React component (default export)
// Requires: React, pdfjs-dist, Tailwind CSS (optional for styling)

import React, { useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist/build/pdf';
// IMPORTANT: set workerSrc to a stable CDN or local copy
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.296/build/pdf.worker.min.js';

export default function PdfQuizApp() {
  const [quizText, setQuizText] = useState('');
  const [keyText, setKeyText] = useState('');
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [userAnswers, setUserAnswers] = useState({});
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  async function readPdfFile(file) {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let fullText = '';
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const pageText = content.items.map((it) => it.str).join(' ');
      fullText += '\n' + pageText;
    }
    return fullText;
  }

  function parseQuestionsFromText(text) {
    // Split into question blocks by detecting lines that start with a number and a dot or paren
    // We'll capture blocks like "1. ... a) ... b) ..."
    const blocks = [];
    const questionBlockRegex = /(^|\n)\s*(\d+)\s*[\.|\)]\s*([\s\S]*?)(?=(\n\s*\d+\s*[\.|\)]\s*)|$)/gm;
    let m;
    while ((m = questionBlockRegex.exec(text)) !== null) {
      const qnum = m[2];
      let body = m[3].trim();

      // Extract options (a b c d) — look for patterns like a) text or a. text or (a) text
      const optionRegex = /(?:\n|^)?\s*([a-dA-D])\s*[\)\.|\-:]\s*([^\n]+)(?=(?:\n\s*[a-dA-D]\s*[\)\.|\-:]\s*)|$)/g;
      const opts = [];
      let om;
      while ((om = optionRegex.exec(body)) !== null) {
        opts.push({ key: om[1].toLowerCase(), text: om[2].trim() });
      }

      // If no options found by the options regex, do an alternative: look for lines starting with a), b), etc.
      if (opts.length === 0) {
        const altOptRegex = /([a-dA-D])\)\s*([^A-Da-d]*)/g;
        let alt;
        while ((alt = altOptRegex.exec(body)) !== null) {
          opts.push({ key: alt[1].toLowerCase(), text: alt[2].trim() });
        }
      }

      // Find the question text by removing options from body
      let qtext = body;
      if (opts.length > 0) {
        // remove everything from the first option marker onward
        const firstOptIndex = Math.min(...opts.map(o => {
          const idx = body.toLowerCase().indexOf(o.key + ')');
          return idx >= 0 ? idx : body.length;
        }));
        if (firstOptIndex > 0 && firstOptIndex < body.length) {
          qtext = body.slice(0, firstOptIndex).trim();
        }
      }

      blocks.push({ number: qnum, text: qtext.replace(/\s+/g, ' '), options: opts });
    }
    return blocks;
  }

  function parseKeyFromText(text) {
    // Find patterns like "1. b" or "1) b" or "1 b" (case-insensitive)
    const lines = text.split(/\n+/);
    const map = {};
    const keyRegex = /\b(\d+)\s*[\.|\)]?\s*[:\-]?\s*([a-dA-D])\b/;
    for (const line of lines) {
      const m = keyRegex.exec(line);
      if (m) {
        map[m[1]] = m[2].toLowerCase();
      }
    }
    // if nothing matched, try to find single-letter answers per line
    if (Object.keys(map).length === 0) {
      for (const line of lines) {
        const m2 = line.trim().split(/\s+/);
        if (m2.length >= 2) {
          const num = m2[0].replace(/[^0-9]/g, '');
          const letter = m2[1].replace(/[^a-dA-D]/g, '');
          if (num && letter) map[num] = letter.toLowerCase();
        }
      }
    }
    return map;
  }

  async function handleUploadQuiz(e) {
    setError(null);
    setLoading(true);
    try {
      const file = e.target.files[0];
      if (!file) return;
      const text = await readPdfFile(file);
      setQuizText(text);
      const qs = parseQuestionsFromText(text);
      setQuestions(qs);
    } catch (err) {
      console.error(err);
      setError('Failed to read quiz PDF: ' + err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleUploadKey(e) {
    setError(null);
    setLoading(true);
    try {
      const file = e.target.files[0];
      if (!file) return;
      const text = await readPdfFile(file);
      setKeyText(text);
      const k = parseKeyFromText(text);
      setAnswers(k);
    } catch (err) {
      console.error(err);
      setError('Failed to read key PDF: ' + err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleSelect(qnum, choice) {
    setUserAnswers(prev => ({ ...prev, [qnum]: choice }));
  }

  function handleSubmit() {
    const summary = { total: questions.length, correct: 0, perQuestion: [] };
    for (const q of questions) {
      const correct = answers[q.number];
      const user = userAnswers[q.number];
      const isCorrect = correct && user && correct.toLowerCase() === user.toLowerCase();
      if (isCorrect) summary.correct++;
      summary.perQuestion.push({ number: q.number, correct, user, isCorrect });
    }
    setResults(summary);
  }

  function renderOptions(q) {
    if (!q.options || q.options.length === 0) return <div className="text-sm italic">No options detected</div>;
    return (
      <div className="flex flex-col gap-1">
        {q.options.map(opt => (
          <label key={opt.key} className="inline-flex items-center gap-2">
            <input
              type="radio"
              name={`q-${q.number}`}
              value={opt.key}
              checked={userAnswers[q.number] === opt.key}
              onChange={() => handleSelect(q.number, opt.key)}
              className="form-radio"
            />
            <span className="font-medium">{opt.key})</span>
            <span className="ml-2">{opt.text}</span>
          </label>
        ))}
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto p-6">
      <h1 className="text-2xl font-bold mb-4">PDF Quiz Builder & Grader</h1>

      <div className="mb-4">
        <label className="block mb-2">Upload quiz PDF (questions)</label>
        <input type="file" accept="application/pdf" onChange={handleUploadQuiz} />
      </div>

      <div className="mb-4">
        <label className="block mb-2">Upload correction PDF (answer key)</label>
        <input type="file" accept="application/pdf" onChange={handleUploadKey} />
      </div>

      {loading && <div className="mb-4">Reading PDF... please wait.</div>}
      {error && <div className="mb-4 text-red-600">{error}</div>}

      <div className="mb-6">
        <h2 className="text-xl font-semibold">Detected Questions ({questions.length})</h2>
        {questions.length === 0 && <div className="text-sm italic">No questions loaded yet — upload the quiz PDF.</div>}
        <div className="mt-3 space-y-4">
          {questions.map(q => (
            <div key={q.number} className="p-3 border rounded">
              <div className="mb-2"><strong>{q.number}.</strong> {q.text}</div>
              {renderOptions(q)}
              <div className="mt-2 text-sm text-gray-600">Detected options: {q.options.length}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex gap-3 mb-6">
        <button onClick={handleSubmit} className="px-4 py-2 bg-blue-600 text-white rounded">Submit answers</button>
        <button onClick={() => { setUserAnswers({}); setResults(null); }} className="px-4 py-2 border rounded">Reset</button>
      </div>

      {results && (
        <div className="p-4 border rounded">
          <h3 className="text-lg font-semibold">Results</h3>
          <p className="mb-2">Score: {results.correct} / {results.total}</p>
          <div className="space-y-2">
            {results.perQuestion.map(r => (
              <div key={r.number} className={`p-2 rounded ${r.isCorrect ? 'bg-green-100' : 'bg-red-100'}`}>
                <div><strong>Question {r.number}</strong></div>
                <div>User answer: {r.user || <em>no answer</em>}</div>
                <div>Correct answer: {r.correct || <em>not found in key</em>}</div>
                {!r.isCorrect && <div className="text-sm">Difference highlighted above.</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-6 text-xs text-gray-500">
        <p>Notes:</p>
        <ul className="list-disc list-inside">
          <li>If question parsing fails, try making your PDF text-based (not scanned images) or ensure numbering follows "1.", "2.", etc.</li>
          <li>If worker fails to load, download <code>pdf.worker.min.js</code> and host locally, then change <code>pdfjsLib.GlobalWorkerOptions.workerSrc</code>.</li>
        </ul>
      </div>
    </div>
  );
}

/*
Instructions to run this app locally (recommended):

1. Create a new React app (Vite or Create React App):
   npx create-react-app pdf-quiz
   cd pdf-quiz

2. Install pdfjs-dist:
   npm install pdfjs-dist

3. (Optional) Install Tailwind CSS, or remove Tailwind classes from the component.

4. Save this file as src/PdfQuizApp.jsx and then in src/App.js replace content with:
   import PdfQuizApp from './PdfQuizApp';
   export default function App(){ return <PdfQuizApp />; }

5. Run:
   npm start

This component reads PDFs in the browser, extracts text using pdf.js, parses questions and options using regex heuristics, and compares with an uploaded answer key.

Troubleshooting:
- If you see "Setting up fake worker failed" error, set the workerSrc to a local path (serve pdf.worker.min.js from /public) or ensure your app can fetch the CDN worker.
- For scanned PDFs (images), text extraction will fail; use OCR beforehand (e.g., Tesseract) or convert to text-based PDFs.
*/
