 # Darkroom
### Secure Document Intelligence for Journalists, Lawyers, and Whistleblowers
*Built on QVAC — zero cloud, zero exfiltration, zero broker*

---
How about i design it in a way that users get to choose a model during installation and the model path is preloaded for them in the application for offline.

## The Problem

Every day, people who hold powerful information face the same impossible tradeoff: use AI to make sense of it, or keep it safe.

A journalist receives 80,000 leaked documents from a government whistleblower. Somewhere inside is the story — a pattern of payments, a name that connects the dots, a date that contradicts the official account. Manually reading 80,000 pages is not possible. But uploading them to OpenAI, Anthropic, or Google is not acceptable either. The moment those files touch a cloud server, the source is exposed, the legal protections evaporate, and the journalist's device logs become subpoenable evidence of where the documents went.

A lawyer needs to summarise 200 pages of privileged client communications before tomorrow's deposition. Cloud AI could do it in seconds. But in many jurisdictions, sending privileged material to a third-party AI system constitutes a waiver of attorney-client privilege — making the documents discoverable by opposing counsel. The convenience of cloud AI is a legal catastrophe.

A human rights investigator in an authoritarian state is documenting atrocities using intercepted communications and survivor testimony. Every AI API call they make leaves a log on a foreign company's server. That log can be subpoenaed, hacked, or handed over under a national security order. The investigator needs intelligence tools that leave no trace anywhere outside their own hardware.

These are not edge cases. They are the daily reality of the people who hold power to account — and they have been completely underserved by the AI industry, which has built every tool on the assumption that sending your data to someone else's server is acceptable.

**Darkroom is built on the opposite assumption: your data never leaves your machine. Not as a privacy policy. As a physical fact.**

---

## What Darkroom Is

Darkroom is a desktop application — built on Electron with the QVAC SDK — that lets a user ingest large collections of sensitive documents, ask questions across all of them in natural language, and receive answers with source citations, all without a single byte leaving their machine.

It is not a document viewer. It is not a note-taking tool. It is an AI-powered intelligence workstation that happens to be sealed shut from the outside world.

The core workflow is:

**Drop documents in → ask questions → get answers with citations → share findings P2P to trusted colleagues, encrypted**

Every step of that chain runs locally. The LLM runs locally. The OCR runs locally. The vector embeddings that power semantic search run locally. The P2P sharing uses Holepunch — a serverless, broker-free networking protocol — meaning there is no company that can receive a legal demand for your data, because no company ever touched it.

---

## The Real Problem Darkroom Solves (and Why Cloud AI Cannot)

The standard response to "why not just use ChatGPT with a private mode?" deserves a direct answer.

**Privacy policies are not threat models.** A privacy policy is a company's promise about what it will do with your data under normal circumstances. It says nothing about what happens when a government serves a national security letter, when the company is acquired, when a rogue employee exfiltrates data, or when the company is hacked. For a journalist protecting a source, or a lawyer protecting a client, "we promise not to look at it" is not a sufficient guarantee. The data must be physically inaccessible — not just contractually protected.

**"Private" cloud is not private.** Even enterprise tiers of cloud AI that promise no training on your data still route your requests through the company's infrastructure. The packets travel across networks. The requests are logged at the API layer. The model runs on hardware the company controls. There is always a chain of custody that does not belong to you.

**Some data cannot legally touch a third party.** Attorney-client privilege, medical records, classified government documents, sealed court proceedings, journalist source protection under shield laws — these are not preferences. They are legal categories with real consequences. Cloud AI, by definition, involves a third party. Darkroom removes the third party entirely.

**Cloud AI doesn't know what's in your collection.** A cloud LLM has broad world knowledge but knows nothing about the specific documents in front of you. Darkroom builds a local vector index — a RAG corpus — from your exact documents, so when you ask "which invoices were signed by the CFO between 2019 and 2021?" it searches your actual files, not its training data.

**The P2P collaboration angle is structurally impossible for cloud.** When two journalists on the same investigation want to share a working corpus and query it together, cloud AI offers them one option: both upload to the same cloud account, trusting the same company. Darkroom offers a different option: encrypted, direct, broker-free sync between their two machines using Holepunch. No company is in the middle. There is no server to subpoena. The collaboration is as private as a face-to-face conversation.

---

## How Darkroom Works — Technical Architecture

### Document Ingestion Pipeline

When a user drops a folder of documents into Darkroom, the following happens entirely on their machine:

**Step 1 — Format normalisation.** Darkroom accepts PDFs, Word documents, images, plain text, and scanned pages. PDFs are parsed with pdf.js. Images and scanned PDFs are passed through `@qvac/ocr-onnx`, which runs an ONNX-based OCR model to extract text from photographs, printed pages, and low-quality scans. The result of this step is always clean, structured text.

**Step 2 — Chunking.** The extracted text is split into overlapping chunks of approximately 400 tokens each, with 50-token overlap between adjacent chunks. This overlap is critical — it prevents a relevant sentence from being cut in half and missed during retrieval.

**Step 3 — Embedding.** Each chunk is passed through `@qvac/embed-llamacpp`, which generates a dense vector embedding — a list of numbers that represents the semantic meaning of that chunk. These embeddings are stored in a local vector store (a flat file index, no database server required).

**Step 4 — Indexing.** Each chunk is stored alongside its source document name, page number, and character offset, so any retrieved result can be traced back to its exact origin in the original file.

This ingestion pipeline runs once per document collection. After that, querying is near-instant.

### Query and Retrieval

When a user types a question — "Who approved the transfer to the Cayman account in Q3 2020?" — Darkroom does the following:

**Step 1 — Query embedding.** The question is embedded using the same model used during ingestion, producing a vector that represents the semantic meaning of the question.

**Step 2 — Similarity search.** The query vector is compared against all stored chunk vectors using cosine similarity. The top-K most semantically similar chunks are retrieved — typically 8 to 15 chunks, configurable.

**Step 3 — Context assembly.** The retrieved chunks are assembled into a prompt, along with the user's question and a system instruction that tells the LLM to answer only from the provided context and to cite its sources by document name and page number.

**Step 4 — Local LLM inference.** The assembled prompt is passed to `@qvac/llm-llamacpp`, which runs a quantised LLM (e.g. Mistral 7B or Llama 3.1 8B in GGUF format) entirely on the user's CPU or GPU. The model generates an answer. No network request is made.

**Step 5 — Response with citations.** The answer is displayed alongside inline citations — each factual claim linked to the chunk it came from, which is linked to the source document and page. The user can click any citation to open the original document at the relevant page.

### OCR for Physical Documents

`@qvac/ocr-onnx` enables a workflow that is particularly valuable for leaked physical documents: photograph a printed page with a phone or webcam, and Darkroom extracts the text and adds it to the searchable index. The image is processed in RAM and never written to disk. For investigators working with physical evidence — printed contracts, handwritten notes, stamped government forms — this makes Darkroom the only viable AI tool.

### P2P Collaboration

Darkroom's collaboration model uses QVAC's built-in Holepunch P2P layer. The workflow is:

1. A user creates a "workspace" — a named, encrypted document collection with its index.
2. They generate a share key — a short cryptographic string — and send it to a trusted colleague through any channel (Signal, in person, encrypted email).
3. The colleague enters the share key into their own Darkroom instance.
4. A direct, encrypted, broker-free connection is established between the two machines.
5. The document index (not the raw documents, unless the user chooses to share them) is synced between the two instances.
6. Both users can now query the same corpus independently, from their own machines.

At no point does any third party hold the share key, the documents, the index, or any metadata about the connection. The two machines find each other using Holepunch's distributed hash table for peer discovery — the same technology used by BitTorrent — and communicate directly.

---

## The User Interface

Darkroom's UI is deliberately minimal and functional. Three panels:

**Left panel — Collection.** A tree view of ingested documents. Each document shows its ingestion status (pending, processing, ready) and can be toggled in or out of the active query scope. The user can create multiple named workspaces and switch between them.

**Centre panel — Query.** A chat-like interface for asking questions. Each response includes inline citations that the user can click to jump to the source. A confidence indicator shows how well the retrieved chunks matched the query — low confidence means the answer may not be in the corpus. A "show retrieved chunks" toggle exposes the raw context that was passed to the LLM, so the user can verify the model's reasoning.

**Right panel — Document viewer.** When a citation is clicked, the source document opens here with the relevant passage highlighted. For scanned documents, the original image is shown alongside the extracted text.

---

## Building Darkroom — Full Steps

### Phase 1: Environment and Scaffolding (Days 1–2)

The first thing to get right is the runtime environment. QVAC's addons run on the Bare runtime under the hood, even when the application is built on Node.js or Electron. The SDK abstracts this — when you call `loadModel()` in Node.js, the SDK spawns a Bare worker process internally.

**Step 1.1 — Initialise the Electron project.** Use `electron-forge` with a Vite + React template. This gives you a modern frontend build pipeline (Vite), a component framework (React), and the Electron shell that lets a Node.js process spawn native subprocesses and access the filesystem.

```bash
npm create electron-app@latest darkroom -- --template=vite
cd darkroom
npm install
```

**Step 1.2 — Install QVAC SDK and addons.**

```bash
npm install @qvac/sdk
npm install @qvac/llm-llamacpp
npm install @qvac/embed-llamacpp
npm install @qvac/ocr-onnx
npm install @qvac/transcription-parakeet   # optional — for audio document support
```

**Step 1.3 — Configure Electron's main process.** QVAC's heavy inference work should run in Electron's main process (Node.js), not the renderer process (browser context). Set up IPC channels between renderer and main so the UI can send queries and receive streamed responses.

**Step 1.4 — Download base models.** For the hackathon build, use:
- LLM: `mistral-7b-instruct-v0.3.Q4_K_M.gguf` (~4.1GB) — strong instruction following, fits in 8GB RAM
- Embeddings: `nomic-embed-text-v1.5.Q4_0.gguf` (~270MB) — fast, high-quality embeddings
- OCR: QVAC's pre-packaged ONNX OCR model from their Hugging Face repository

Build a first-run setup wizard that downloads these on launch if not present, with a progress bar.

---

### Phase 2: Ingestion Pipeline (Days 2–3)

**Step 2.1 — File intake.** Build a drag-and-drop zone in the React UI that accepts folders and individual files. In the main process, walk the dropped path recursively, collecting all files with extensions `.pdf`, `.txt`, `.md`, `.docx`, `.png`, `.jpg`, `.jpeg`, `.tiff`.

**Step 2.2 — Text extraction per format.**
- Plain text and markdown: read directly with `fs.readFile`
- PDF: use `pdf-parse` (npm package, no native deps) to extract text layer; if the text layer is empty or very short, fall back to OCR
- DOCX: use `mammoth` (npm package) to extract raw text
- Images and scanned PDFs: render each PDF page to a PNG using `pdfjs-dist`, then pass each image buffer to `@qvac/ocr-onnx`

```javascript
const { QVAC } = require('@qvac/sdk')
const qvac = new QVAC()

// Load OCR model once
await qvac.loadModel({ type: 'ocr', model: './models/ocr' })

// Process an image buffer
const result = await qvac.ocr({ image: imageBuffer })
const extractedText = result.text
```

**Step 2.3 — Chunking.** Implement a sliding window chunker. Split text on paragraph boundaries first (double newlines), then enforce a maximum chunk size of 400 tokens (approximate with character count: 400 tokens ≈ 1600 characters for English). Maintain 100-character overlap between adjacent chunks by appending the tail of the previous chunk to the start of the next.

**Step 2.4 — Embedding.** Load the embedding model once at startup. For each chunk, call `qvac.embed()` and store the resulting vector. Use a simple in-memory vector store during development — an array of objects with shape `{ id, vector, text, source, page, charOffset }`.

```javascript
await qvac.loadModel({ type: 'embed', model: './models/nomic-embed' })

for (const chunk of chunks) {
  const { embedding } = await qvac.embed({ text: chunk.text })
  vectorStore.push({ ...chunk, vector: embedding })
}
```

**Step 2.5 — Persistence.** Serialise the vector store to a JSON file in a workspace directory. On subsequent launches, load from disk instead of re-embedding. Track document hashes — if a file changes, re-embed only that document's chunks.

---

### Phase 3: Query Engine (Days 3–4)

**Step 3.1 — Similarity search.** Implement cosine similarity in JavaScript. This is a straightforward dot product divided by the product of magnitudes — no library needed for a flat vector store with tens of thousands of chunks.

```javascript
function cosineSimilarity(a, b) {
  const dot = a.reduce((sum, val, i) => sum + val * b[i], 0)
  const magA = Math.sqrt(a.reduce((sum, val) => sum + val * val, 0))
  const magB = Math.sqrt(b.reduce((sum, val) => sum + val * val, 0))
  return dot / (magA * magB)
}

function retrieve(queryVector, store, topK = 10) {
  return store
    .map(chunk => ({ ...chunk, score: cosineSimilarity(queryVector, chunk.vector) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
}
```

**Step 3.2 — Prompt assembly.** Build a prompt template that:
- Gives the LLM a clear system role ("You are a document analyst. Answer only from the provided context. Cite sources by document name and page number.")
- Injects the retrieved chunks, each labelled with its source
- Appends the user's question
- Instructs the LLM to say "Not found in corpus" if the answer is not present in the context

**Step 3.3 — Streaming inference.** Use QVAC's streaming API so responses appear token by token in the UI, rather than waiting for the full answer. Wire the stream through an IPC channel to the renderer.

```javascript
await qvac.loadModel({ type: 'llm', model: './models/mistral-7b.gguf' })

const stream = await qvac.complete({ prompt: assembledPrompt, stream: true })

for await (const token of stream) {
  mainWindow.webContents.send('token', token.text)
}
```

**Step 3.4 — Citation parsing.** Instruct the LLM to format citations in a parseable format, e.g. `[SOURCE: filename.pdf, page 14]`. After streaming completes, parse these tags in the renderer and render them as clickable links that open the document viewer at the cited page.

---

### Phase 4: Document Viewer (Day 4)

**Step 4.1 — PDF rendering.** Use `pdfjs-dist` in the renderer process to display PDFs page by page. When a citation is clicked, scroll to the cited page and highlight the relevant text passage using the character offset stored during ingestion.

**Step 4.2 — Image viewer.** For scanned documents, display the original image alongside the OCR-extracted text in a split view. Highlight the bounding box returned by the OCR model on the original image.

**Step 4.3 — Raw chunk inspector.** Add a "Show context" toggle that reveals the exact chunks passed to the LLM for a given query. This is critical for users who need to verify the model's reasoning — they can see precisely what information the LLM had access to when it generated each answer.

---

### Phase 5: P2P Workspace Sharing (Days 4–5)

**Step 5.1 — Holepunch integration.** QVAC's SDK exposes P2P connectivity through its built-in Holepunch layer. Create a workspace as a named, keyed data structure that can be announced on the Holepunch DHT and synced to a peer.

**Step 5.2 — Share key generation.** When a user wants to share a workspace, generate a Holepunch keypair for that workspace. The public key becomes the share key — a short hex string the user can copy and share through any out-of-band channel.

**Step 5.3 — Sync protocol.** Define what gets shared: the vector index (chunk embeddings + metadata + text) is shared by default. Raw source documents are opt-in. The sync is one-way from the sharer's perspective initially — the recipient gets a read-only copy of the index and can query it locally. Bi-directional sync (both parties can add documents) is a Phase 2 feature.

**Step 5.4 — Connection UI.** In the workspace panel, add a "Share workspace" button that displays the share key. Add a "Join workspace" field where a recipient can enter a share key. Show connection status (connecting, synced, offline) and last-sync timestamp.

---

### Phase 6: Security Hardening (Day 5)

**Step 6.1 — Encrypt the index at rest.** The vector store JSON should be encrypted on disk using a user-defined passphrase. Use Node's built-in `crypto` module with AES-256-GCM. The passphrase is never stored — the user enters it on launch and the key is derived using PBKDF2.

**Step 6.2 — Memory hygiene.** After a session ends, overwrite sensitive buffers before freeing them. Electron's renderer process should never hold raw document text — only rendered display components. Raw text should live only in the main process.

**Step 6.3 — No telemetry.** Darkroom should make no outbound network connections except explicit P2P workspace syncs. Audit all npm dependencies for telemetry — `postinstall` scripts and analytics packages are common vectors. Use `npm pack --dry-run` and inspect what each package does on install.

**Step 6.4 — Audit log.** Maintain a local, append-only log of every query made, every document ingested, and every P2P sync event. This is for the user's own accountability — they can show an editor or a legal team exactly what operations were performed and when. The log is encrypted alongside the index.

---

### Phase 7: Hackathon Demo Polish (Day 5)

**Step 7.1 — One-click demo corpus.** Include a sample corpus of 500 fictitious but realistic-looking financial documents — invoices, emails, board minutes — with a planted "story" inside: a pattern of payments that suggests wrongdoing, traceable only by cross-referencing multiple documents. The demo shows a judge asking plain English questions and watching Darkroom surface the story in seconds.

**Step 7.2 — Network monitor overlay.** Add a visible panel during the demo that shows all outbound network activity: zero. This is the most powerful single demonstration — a live proof that the intelligence is truly local.

**Step 7.3 — Speed optimisation.** For the demo, pre-load the LLM and embedding models at startup so the first query is fast. On modern Apple Silicon or a mid-range GPU, first-token latency for Mistral 7B Q4 should be under 3 seconds.

---

## Technology Stack Summary

| Layer | Technology |
|---|---|
| Application shell | Electron + React + Vite |
| LLM inference | `@qvac/llm-llamacpp` (Mistral 7B or Llama 3.1 8B, GGUF Q4) |
| Embeddings | `@qvac/embed-llamacpp` (Nomic Embed Text v1.5) |
| OCR | `@qvac/ocr-onnx` |
| PDF parsing | `pdf-parse`, `pdfjs-dist` |
| DOCX parsing | `mammoth` |
| Vector store | Custom in-memory + JSON persistence |
| P2P sync | QVAC built-in Holepunch layer |
| Encryption at rest | Node `crypto` — AES-256-GCM, PBKDF2 |
| Platforms | macOS (arm64, x64), Linux, Windows |

---

## What Darkroom Demonstrates About QVAC

Darkroom is not primarily a privacy tool. It is a demonstration that QVAC's architecture unlocks a category of application that simply cannot be built on cloud AI — not because the cloud is slow, but because the cloud's existence in the data path is the threat.

The people who most need powerful AI assistance — the journalists, lawyers, investigators, and analysts who deal with the most sensitive information — are currently the people least able to use it. Darkroom closes that gap, and QVAC is the only platform that makes closing it possible.

Every capability Darkroom uses — the local LLM, the on-device embeddings, the OCR, the broker-free P2P — is a genuine technical contribution from QVAC. Remove any one of them and the application either stops working or stops being safe. That is what "QVAC-native" means.
