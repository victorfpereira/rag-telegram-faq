#!/usr/bin/env node
/**
 * Verificação manual do Passo 7 (prompt RAG + retrieve relativo).
 * Requer Ollama em http://127.0.0.1:11434 com:
 *   - nomic-embed-text
 *   - llama3.2:1b (ou OLLAMA_CHAT_MODEL)
 *
 * Uso: node scripts/verify-rag-prompt.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OLLAMA = process.env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434';
const CHAT_MODEL = process.env.OLLAMA_CHAT_MODEL ?? 'llama3.2:1b';
const EMBED_MODEL = process.env.OLLAMA_EMBED_MODEL ?? 'nomic-embed-text';
const MIN_SCORE = Number(process.env.RAG_MIN_SCORE ?? '0.35');
const TOP_K = Number(process.env.RAG_TOP_K ?? '3');
const SCORE_RATIO = Number(process.env.RAG_SCORE_RATIO ?? '0.95');
const TEMPERATURE = Number(process.env.OLLAMA_CHAT_TEMPERATURE ?? '0.1');
const QUESTION =
  process.env.VERIFY_QUESTION ?? 'Qual o preço do plano básico?';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const knowledgeDir = path.join(__dirname, '..', 'knowledge');

function chunkMarkdown(sourceFile, markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').trim().split('\n');
  const sections = [];
  let currentHeading = '';
  let bodyLines = [];

  const flush = () => {
    if (bodyLines.length === 0 && currentHeading.length === 0) {
      return;
    }
    sections.push({ heading: currentHeading, body: bodyLines.join('\n') });
    bodyLines = [];
  };

  for (const line of lines) {
    const h2 = /^##\s+(.+)$/.exec(line);
    if (h2) {
      flush();
      currentHeading = h2[1].trim();
      continue;
    }
    const h1 = /^#\s+(.+)$/.exec(line);
    if (h1 && currentHeading.length === 0 && bodyLines.length === 0) {
      currentHeading = h1[1].trim();
      continue;
    }
    bodyLines.push(line);
  }
  flush();

  return sections
    .filter((section) => section.body.trim().length > 0)
    .map((section) => {
      const heading =
        section.heading.trim() || sourceFile.replace(/\.md$/i, '');
      return {
        sourceFile,
        heading,
        content: `${heading}\n\n${section.body.trim()}`,
      };
    });
}

function flattenMarkdownTables(text) {
  const lines = text.split('\n');
  const output = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    const next = lines[index + 1] ?? '';
    const isHeader = /^\|.+\|$/.test(line.trim());
    const isSeparator = /^\|[\s:\-|]+\|$/.test(next.trim());

    if (isHeader && isSeparator) {
      const headers = line
        .split('|')
        .map((cell) => cell.trim())
        .filter(Boolean);
      index += 2;
      while (index < lines.length && /^\|.+\|$/.test(lines[index].trim())) {
        const cells = lines[index]
          .split('|')
          .map((cell) => cell.trim())
          .filter(Boolean);
        const nomeIdx = headers.findIndex((header) => /nome/i.test(header));
        const precoIdx = headers.findIndex((header) =>
          /preço|preco|price/i.test(header),
        );
        const skuIdx = headers.findIndex((header) => /sku/i.test(header));
        const resumoIdx = headers.findIndex((header) =>
          /resumo|descri/i.test(header),
        );
        if (nomeIdx >= 0 && precoIdx >= 0) {
          const sku =
            skuIdx >= 0 && cells[skuIdx] ? ` (${cells[skuIdx]})` : '';
          const resumo =
            resumoIdx >= 0 && cells[resumoIdx]
              ? ` — ${cells[resumoIdx]}`
              : '';
          output.push(
            `- ${cells[nomeIdx]}${sku}: ${cells[precoIdx]}${resumo}`,
          );
        } else {
          output.push(
            `- ${headers
              .map((header, idx) => `${header}: ${cells[idx] ?? ''}`)
              .join(' | ')}`,
          );
        }
        index += 1;
      }
      continue;
    }

    output.push(line);
    index += 1;
  }

  return output.join('\n');
}

function cosine(left, right) {
  let dot = 0;
  let normLeft = 0;
  let normRight = 0;
  for (let i = 0; i < left.length; i += 1) {
    dot += left[i] * right[i];
    normLeft += left[i] * left[i];
    normRight += right[i] * right[i];
  }
  return dot / (Math.sqrt(normLeft) * Math.sqrt(normRight));
}

async function embed(text) {
  const response = await fetch(`${OLLAMA.replace(/\/$/, '')}/api/embeddings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: EMBED_MODEL, prompt: text }),
  });
  if (!response.ok) {
    throw new Error(`embeddings HTTP ${response.status}`);
  }
  const body = await response.json();
  return body.embedding;
}

async function chat(prompt) {
  const response = await fetch(`${OLLAMA.replace(/\/$/, '')}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: CHAT_MODEL,
      prompt,
      stream: false,
      options: { temperature: TEMPERATURE },
    }),
  });
  if (!response.ok) {
    throw new Error(`generate HTTP ${response.status}`);
  }
  const body = await response.json();
  return String(body.response ?? '').trim();
}

function buildPrompt(question, sources) {
  const blocks = sources.map((item, index) => {
    const flat = flattenMarkdownTables(item.content.trim());
    return `### Trecho ${index + 1} (${item.sourceFile} › ${item.heading})\n${flat}`;
  });

  return [
    'Você é o assistente de FAQ da Acme Demo.',
    'Responda em português, curto e objetivo.',
    'Abaixo há trechos da base de conhecimento já filtrados como relevantes.',
    'Extraia a resposta diretamente desses trechos.',
    'Não invente fatos. Não diga que não sabe se o dado estiver nos trechos.',
    '',
    'Exemplo:',
    'Trecho: - Plano Plus (ACME-PLAN-PLUS): R$ 199/mês',
    'Pergunta: Qual o preço do plano plus?',
    'Resposta: O Plano Plus custa R$ 199/mês.',
    '',
    ...blocks,
    '',
    `Pergunta do usuário: ${question}`,
    'Resposta:',
  ].join('\n');
}

const files = fs
  .readdirSync(knowledgeDir)
  .filter((name) => name.endsWith('.md'));
const chunks = [];
for (const file of files) {
  const markdown = fs.readFileSync(path.join(knowledgeDir, file), 'utf8');
  chunks.push(...chunkMarkdown(file, markdown));
}

console.log(`Ollama=${OLLAMA} embed=${EMBED_MODEL} chat=${CHAT_MODEL}`);
console.log(`Pergunta: ${QUESTION}`);
console.log(`Chunks na base: ${chunks.length}`);
console.log('Gerando embeddings…');

for (const chunk of chunks) {
  chunk.embedding = await embed(chunk.content);
}

const queryEmbedding = await embed(QUESTION);
const ranked = chunks
  .map((chunk) => ({
    ...chunk,
    score: cosine(queryEmbedding, chunk.embedding),
  }))
  .sort((left, right) => right.score - left.score);

console.log('\nTop scores (antes do corte relativo):');
for (const item of ranked.slice(0, 5)) {
  console.log(
    `  ${item.score.toFixed(4)}  ${item.sourceFile} › ${item.heading}`,
  );
}

let sources = ranked
  .filter((item) => item.score >= MIN_SCORE)
  .slice(0, TOP_K);

if (sources.length > 0 && SCORE_RATIO > 0 && SCORE_RATIO < 1) {
  const floor = sources[0].score * SCORE_RATIO;
  sources = sources.filter((item) => item.score >= floor);
}

console.log(
  `\nApós topK=${TOP_K} minScore=${MIN_SCORE} scoreRatio=${SCORE_RATIO}:`,
);
for (const item of sources) {
  console.log(
    `  ${item.score.toFixed(4)}  ${item.sourceFile} › ${item.heading}`,
  );
}

if (sources.length === 0) {
  console.error('Nenhum chunk recuperado — abortando chat.');
  process.exit(1);
}

const prompt = buildPrompt(QUESTION, sources);
const answer = await chat(prompt);
console.log('\nResposta do modelo:');
console.log(answer);

const ok =
  /99/.test(answer) && !/\bn[aã]o sei\b/i.test(answer);
console.log(ok ? '\nOK: preço do plano básico presente.' : '\nFALHA: resposta inesperada.');
process.exit(ok ? 0 : 2);
