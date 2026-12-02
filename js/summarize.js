// Local extractive summarizer + note Q&A (sentence ranking). No network.
const STOP = new Set('a an the and or but if then so of to in on at by for with from as is are was were be been being it its this that these those i you he she we they me him her us them my your his our their do does did have has had not no yes can could will would should may might must just like um uh okay ok so yeah really very also there here what which who whom when where why how all any some more most other such only own same than too s t don now about into over after before up down out off again further once well get got going gonna wanna kind sort thing things lot'.split(' '));

export function splitSentences(text) {
  return (text || '').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => s.length > 2);
}
const stem = (w) => w.replace(/(ing|ed|es|s|ly)$/, '');
export function words(s) {
  return (s.toLowerCase().match(/[a-z0-9']+/g) || []).filter((w) => !STOP.has(w) && w.length > 1).map(stem);
}

export function keyPoints(text, n = 5) {
  const sents = splitSentences(text);
  if (sents.length <= n) return sents;
  const freq = {};
  for (const s of sents) for (const w of words(s)) freq[w] = (freq[w] || 0) + 1;
  const scored = sents.map((s, i) => {
    const ws = words(s);
    let score = ws.reduce((a, w) => a + (freq[w] || 0), 0) / Math.sqrt(ws.length + 1);
    if (/\b(important|remember|due|test|quiz|exam|homework|key|main|because|means|definition|defined)\b/i.test(s)) score *= 1.5;
    return { s, i, score };
  });
  return scored.sort((a, b) => b.score - a.score).slice(0, n).sort((a, b) => a.i - b.i).map((x) => x.s);
}

export function actionItems(text) {
  return splitSentences(text).filter((s) => /\b(due|homework|hw|assignment|test|quiz|exam|remember to|don't forget|make sure|turn in|submit|read|study|bring)\b/i.test(s));
}

/** Answer a question from notes: returns {answer, sources:[{id,title,sentence}]}. */
export function answer(question, docs) {
  const q = words(question);
  if (!q.length) return { answer: 'Ask a more specific question about your notes.', sources: [] };
  const wantsWhen = /\bwhen|date|day|due\b/i.test(question);
  const cands = [];
  for (const d of docs) {
    for (const s of splitSentences(d.text)) {
      const ws = new Set(words(s));
      let score = q.reduce((a, w) => a + (ws.has(w) ? 1 : 0), 0);
      if (!score) continue;
      if (wantsWhen && /\b(mon|tue|wed|thu|fri|sat|sun|today|tomorrow|\d{1,2}\/\d{1,2}|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(s)) score += 1;
      cands.push({ id: d.id, title: d.title, sentence: s, score: score / Math.sqrt(ws.size + 1) });
    }
  }
  cands.sort((a, b) => b.score - a.score);
  const top = cands.slice(0, 3);
  if (!top.length) return { answer: "I couldn't find that in your notes.", sources: [] };
  return { answer: top.map((c) => c.sentence).join(' '), sources: top };
}
