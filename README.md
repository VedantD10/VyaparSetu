# VyaparSetu (व्यापारसेतू)

**Voice-first collective wholesale purchasing prototype for kirana (small grocery shop) owners in Nagpur.**

Built for neighborhood shopkeepers aged 25–60 operating in noisy markets on low-cost Android phones. A shopkeeper speaks an everyday restock need in **Hindi, Marathi, or Hinglish**—for example:

> *"Mujhe 20 kilo chawal aur 10 kilo cheeni chahiye, Friday tak."*

VyaparSetu extracts products, normalized quantities/units, and delivery deadlines, reads every item back for confirmation, pools matching demand from nearby kirana shops within **3 km** with overlapping delivery windows, applies wholesale slab discounts (`50 / 100 / 200 kg`) with proportional transport splitting across **3+ Nagpur mandi suppliers**, speaks the exact rupee savings, waits for an explicit spoken **"Haan"** before placing any order, and tracks delivery stage-by-stage with voice alerts.

---

## One-Command Quick Start (Docker)

No `.env` file, API keys, or external database setup is required.

```bash
docker compose up --build
```

Then open **http://localhost:3000** in Google Chrome (recommended for Web Speech API support).

- **Healthcheck endpoint**: `GET http://localhost:3000/api/health` returns `{"status":"ok"}`.
- **Offline-first operation**: When `GEMINI_API_KEY` is omitted, the UI displays `key not set - using offline mode` and runs the deterministic rule-based + Levenshtein parser locally.
- **Optional Gemini mode**: Copy `.env.example` to `.env` and set `GEMINI_API_KEY` to enable Gemini 2.0 Flash parsing (returns the identical JSON schema and automatically falls back to the offline parser on network or quota errors).

### Local Development & Unit Tests (Without Docker)

```bash
npm install
npm test          # Runs 29 unit & API safety tests
npm run build     # Builds React (Vite) frontend into dist/
npm start         # Starts Express server on http://localhost:3000
```

---

## How to Test Voice, Demo Mode & Robustness Fallbacks

### 1. Zero-Mic "Demo Mode" (Fastest End-to-End Walkthrough)
Click **`▶ Demo Mode (चावल उदाहरण)`** in the top header. With **no microphone required**, VyaparSetu runs the complete collective rice purchase end to end with live captions and spoken Hindi/Hinglish synthesis:
1. Greets the shopkeeper (`IDLE -> LISTENING`).
2. Captures *"Mujhe 20 kilo chawal chahiye, Friday tak"* (`PARSED -> CONFIRM_ORDER`) and reads back the quantity and deadline.
3. Matches two nearby shops within 3 km in Sitabuldi & Dharampeth (`20 + 30 + 50 = 100 kg` rice across 3 shopkeepers) (`AGGREGATING -> PROPOSAL -> CONFIRM_JOIN`).
4. Compares 3 wholesale quotes (highlighting **Shree Traders** at **₹38/kg** landed vs ₹42/kg solo rate = **₹4/kg saved, ₹80 user savings, ₹400 group savings**) and asks *"Join karein?"*.
5. Confirms with explicit *"Haan"* (`ORDER_PLACED -> TRACKING`) and plays simulated delivery voice notifications (`Group forming -> Confirmed -> Dispatched -> Delivered`).

### 2. Live Microphone Voice Input (`hi-IN` / `mr-IN` / `en-IN`)
1. Open `http://localhost:3000` in Chrome and allow microphone permission.
2. Select **हिंदी**, **मराठी**, or **EN** in the top bar (VyaparSetu also auto-detects the spoken language and replies in kind).
3. Tap the large saffron microphone button (`>= 56px` touch target) and speak:
   - **Hinglish/Hindi**: *"Mujhe bees kilo chawal aur das kilo cheeni chahiye Shukrawar tak"*
   - **Marathi**: *"Mala vees kilo tandul ani pannas kilo sakhar pahije udya"*
   - **Commands**: *"Haan"*, *"Nahi, badlo"*, *"Dobara bolo"*, *"Madad"*, *"Mera order kahan hai?"*, *"Cancel"*.
4. Tapping the microphone at any moment immediately interrupts ongoing speech synthesis (barge-in).

### 3. Typed Input & Voice Debug Drawer (Noisy-Market Robustness)
- **Typed pipeline**: Use the text input bar above the footer to run the exact same `/api/parse` -> `/api/aggregate` -> `/api/orders` state machine when testing without a mic or outside Chrome.
- **Ambiguous / low-confidence item (`< 0.8`)**: Type *"Mujhe 20 ya 30 kilo chawal chahiye"* or *"Mujhe chawal chahiye"* -> triggers `FOLLOWUP` with a single clarifying question (*"20 ya 30 kilo chawal?"*) and quick quantity buttons.
- **Noisy market & 2x unclear escalation**: Open **`🛠️ Voice Debug`** at the bottom to inspect raw transcripts, ASR confidence, unclear-streak count, and full parsed JSON, or click **`📢 Test Noisy/Unclear Input`**:
  - **1st unclear input**: Speaks *"Awaaz saaf nahi aayi, dobara boliye"*, shows the noisy-market tip, and offers 8 tap-to-select product icons.
  - **2nd consecutive unclear input**: Automatically switches to the full **Big-Button Tap Screen** so the shopkeeper can complete their order with zero speech or typing.

---

## Architecture Diagram

```mermaid
flowchart LR
  subgraph Client["Mobile Browser (React + Vite SPA)"]
    Mic["Web Speech API\n(ASR hi-IN / mr-IN / en-IN\n+ TTS Readback)"]
    Typed["Typed Input &\nBig-Button Tap Fallback"]
    FSM["10-State Dialogue Machine\nIDLE -> LISTENING -> PARSED ->\nCONFIRM_ORDER -> FOLLOWUP ->\nAGGREGATING -> PROPOSAL ->\nCONFIRM_JOIN -> ORDER_PLACED -> TRACKING"]
    Debug["Live Captions &\nVoice Debug Drawer"]
  end

  subgraph Server["Node 20 + Express (:3000)"]
    ParseAPI["POST /api/parse"]
    Parser["Offline Rule + Levenshtein Parser\n(Synonyms, Spoken Numerals,\nUnits, Dates, Confidence)"]
    Gemini["Optional Gemini 2.0 Flash\n(Same JSON Schema + Fallback)"]
    AggAPI["POST /api/aggregate"]
    Agg["3 km Haversine Clustering +\nSlab & Transport Split Engine"]
    Seed[("seed.json\n15 Nagpur Shops\n6 Mandi Suppliers")]
    OrderAPI["POST /api/orders\n(Requires explicitHaan=true)"]
  end

  Mic --> FSM
  Typed --> FSM
  FSM --> Debug
  FSM -->|Utterance + ASR Conf| ParseAPI
  ParseAPI --> Parser
  ParseAPI -.->|If GEMINI_API_KEY set| Gemini
  FSM -->|Confirmed Items| AggAPI
  AggAPI --> Agg
  Seed --> Agg
  FSM -->|Spoken 'Haan'| OrderAPI
```

---

## What Is Real vs. Mocked

| Component | Status | Implementation Details |
| :--- | :--- | :--- |
| **Voice Recognition & Speech Synthesis** | **Real** | Browser Web Speech API (`SpeechRecognition` for `hi-IN`, `mr-IN`, `en-IN` + `speechSynthesis` readbacks, 5s silence timer, mic barge-in). |
| **Multilingual Offline Order Parser** | **Real** | Custom tokenizer in `server/parser.js` with Levenshtein fuzzy matching, Hindi/Marathi spoken numbers, unit normalization (`quintal -> 100 kg`, `dozen -> 12 pack`), relative/weekday ISO dates, and item confidence scoring. |
| **Optional LLM Enhancement** | **Real** | Optional Gemini REST integration in `server/parser.js` returning the identical JSON structure, with automatic fallback to offline mode. |
| **3 km Geo-Clustering & Slab Math** | **Real** | Haversine distance filtering, delivery-window overlap checks, `0/50/100/200` tier selection, proportional transport cost splitting, and savings math in `server/aggregator.js`. |
| **Explicit "Haan" Order Guard** | **Real** | Backend `POST /api/orders` rejects any request where `explicitHaan !== true` with HTTP `400`. |
| **Nagpur Demand & Supplier Catalog** | **Mocked (Seeded)** | `server/data/seed.json` models 15 kirana shops across Sitabuldi, Dharampeth, Itwari, Sadar, and Manish Nagar plus 6 wholesale suppliers with realistic Nagpur mandi pricing. |
| **Order Persistence & Tempo Tracking** | **Mocked (Session)** | Confirmed orders are stored in server memory during container runtime; dispatch/delivery stages use simulated voice notifications rather than live GPS/SMS telemetry. |
| **Payments & Supplier Settlement** | **Out of Scope** | No UPI/escrow gateway is wired in this hackathon prototype; payable totals are calculated and read aloud for cash-on-delivery mandi settlement. |

---

## Known Limitations

1. **Browser ASR support**: `SpeechRecognition` works best in desktop and Android Chrome/Edge over `localhost` or HTTPS; Firefox/Safari users automatically receive a notice and full access to the typed and tap-to-order pipelines.
2. **In-memory order state**: Placed orders reset when the container restarts (production deployment would persist orders and open group pools in PostgreSQL/Redis).
3. **Eight core SKU categories**: The offline lexicon focuses on 8 high-velocity kirana staples (`chawal`, `cheeni`, `atta`, `tel`, `dal`, `namak`, `saboon`, `chai_patti`); brand-level variants (e.g., HMT vs. Sona Masoori rice) are grouped at the staple level for the prototype.
4. **Static tempo fee per supplier**: Transport cost is modeled as a flat per-trip mandi tempo charge split proportionally by weight rather than dynamic multi-stop route optimization.
