import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_LENGTH = 5 * 1024 * 1024; // ~3.75MB decoded image max

interface ScanResult {
  classification: 'HEALTHY' | 'JUNK_LIMIT' | 'UNCERTAIN';
  foodName: string;
  reason: string;
  speechText: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  isFoodDetected: boolean;
}

const SYSTEM_INSTRUCTION = `You are FOOD AI, a strict, accurate live camera food vision judge for a public event game.

Examine the camera frame honestly before classifying:
1. First check image quality: Is the frame sharp, well-lit, and clearly showing an actual food or drink item?
2. NEVER GUESS. If the image is blurry, dark, shaky, backlit, too far away, obstructed, empty, shows only a face/hand/room/object, shows a toy or drawing, or if you are unsure what the food is, you MUST return:
   - classification: "UNCERTAIN"
   - isFoodDetected: false (or true only if clearly food-like but unidentifiable)
   - confidence: "LOW"
   - foodName: ""
   - reason: a brief helpful tip (max 10 words, e.g., "Image is blurry or no clear food is visible.")
   - speechText: "Uncertain. Please hold the food clearly in good light and scan again."
3. If a real food or drink IS clearly visible and recognizable with HIGH or MEDIUM confidence:
   - "HEALTHY": whole fruits, fresh vegetables, salads, nuts, seeds, legumes, eggs, plain/Greek yogurt, plain water, coconut water, lean grilled/steamed/baked proteins, oats, whole grains, fresh smoothies with no junk toppings.
   - "JUNK_LIMIT": fried foods (fries, chips, crisps, fried chicken), candy, chocolate bars, donuts, cakes, cookies, pastries, ice cream, sugary sodas, energy drinks, sweet packaged juices, fast-food burgers/pizza/nuggets, instant noodles, heavily processed sugary snacks.
   - "UNCERTAIN": ambiguous mixed dishes where healthiness cannot be safely judged visually, closed opaque wrappers without readable labels, or anything unclear.
4. Keep foodName short and natural (1 to 3 words, Title Case, e.g., "Fresh Apple", "Glazed Donut", "French Fries", "Broccoli").
5. Keep reason short, warm, and factual (max 12 words, plain everyday English).
6. Make speechText exciting and crystal clear for an event loudspeaker:
   - If HEALTHY: "Healthy! [foodName]! You win!"
   - If JUNK_LIMIT: "Junk or limit! [foodName]."
   - If UNCERTAIN: "Uncertain. Please hold the food clearly in good light and scan again."`;

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    classification: {
      type: 'string',
      enum: ['HEALTHY', 'JUNK_LIMIT', 'UNCERTAIN'],
      description: 'Final classification verdict.',
    },
    foodName: {
      type: 'string',
      description: 'Short name of the recognized food (1-3 words), or empty string if UNCERTAIN.',
    },
    reason: {
      type: 'string',
      description: 'Brief 1-sentence plain-English reason (max 12 words).',
    },
    speechText: {
      type: 'string',
      description: 'Natural English phrase to speak aloud at the event.',
    },
    confidence: {
      type: 'string',
      enum: ['HIGH', 'MEDIUM', 'LOW'],
      description: 'Visual certainty level. Must be LOW if unclear.',
    },
    isFoodDetected: {
      type: 'boolean',
      description: 'True only if real food or beverage is clearly visible in the frame.',
    },
  },
  required: [
    'classification',
    'foodName',
    'reason',
    'speechText',
    'confidence',
    'isFoodDetected',
  ],
};

function sanitizeScanResult(raw: Partial<ScanResult>): ScanResult {
  const validClass =
    raw.classification === 'HEALTHY' ||
    raw.classification === 'JUNK_LIMIT' ||
    raw.classification === 'UNCERTAIN'
      ? raw.classification
      : 'UNCERTAIN';

  const validConf =
    raw.confidence === 'HIGH' || raw.confidence === 'MEDIUM' || raw.confidence === 'LOW'
      ? raw.confidence
      : 'LOW';

  const isFood = Boolean(raw.isFoodDetected);

  // Enforce strict anti-guessing safety rail server-side
  if (validClass === 'UNCERTAIN' || validConf === 'LOW' || !isFood) {
    return {
      classification: 'UNCERTAIN',
      foodName: '',
      reason:
        typeof raw.reason === 'string' && raw.reason.trim().length > 0
          ? raw.reason.trim().slice(0, 120)
          : 'Hold one clear food item in good light and try again.',
      speechText: 'Uncertain. Please hold the food clearly in good light and scan again.',
      confidence: 'LOW',
      isFoodDetected: isFood,
    };
  }

  const cleanFood =
    typeof raw.foodName === 'string' ? raw.foodName.trim().slice(0, 48) : 'Food Item';
  const defaultReason =
    validClass === 'HEALTHY'
      ? 'A nutritious whole food choice.'
      : 'High in sugar, salt, or unhealthy fats.';
  const defaultSpeech =
    validClass === 'HEALTHY'
      ? `Healthy! ${cleanFood || 'Great choice'}! You win!`
      : `Junk or limit! ${cleanFood || 'Limit this snack'}.`;

  return {
    classification: validClass,
    foodName: cleanFood || 'Food Item',
    reason:
      typeof raw.reason === 'string' && raw.reason.trim().length > 0
        ? raw.reason.trim().slice(0, 120)
        : defaultReason,
    speechText:
      typeof raw.speechText === 'string' && raw.speechText.trim().length > 0
        ? raw.speechText.trim().slice(0, 160)
        : defaultSpeech,
    confidence: validConf,
    isFoodDetected: true,
  };
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  let aiClient: GoogleGenAI | null = null;
  function getAiClient(): GoogleGenAI {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('MISSING_API_KEY');
    }
    if (!aiClient) {
      aiClient = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
    }
    return aiClient;
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/scan', async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body ?? {};

      if (typeof imageBase64 !== 'string' || imageBase64.trim().length === 0) {
        res.status(400).json({ error: 'Missing camera image data.' });
        return;
      }

      const normalizedMime =
        typeof mimeType === 'string' && ALLOWED_MIME_TYPES.has(mimeType)
          ? mimeType
          : 'image/jpeg';

      // Strip data URL prefix if supplied
      const commaIndex = imageBase64.indexOf(',');
      const pureBase64 =
        imageBase64.startsWith('data:') && commaIndex !== -1
          ? imageBase64.slice(commaIndex + 1)
          : imageBase64;

      if (pureBase64.length > MAX_BASE64_LENGTH) {
        res.status(413).json({ error: 'Image is too large. Please try again.' });
        return;
      }

      const ai = getAiClient();

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: SYSTEM_INSTRUCTION,
        input: [
          {
            type: 'image',
            mime_type: normalizedMime,
            data: pureBase64,
          },
          {
            type: 'text',
            text: 'Look carefully at this live camera frame. Identify any clear food or drink item and classify it strictly as HEALTHY, JUNK_LIMIT, or UNCERTAIN. Never guess if unclear.',
          },
        ],
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RESPONSE_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'Could not read a verdict from the vision service. Please retry.',
        });
        return;
      }

      let parsed: Partial<ScanResult>;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        const match = rawText.match(/\{[\s\S]*\}/);
        if (!match) {
          res.status(502).json({
            error: 'Unexpected response format from the vision service. Please retry.',
          });
          return;
        }
        parsed = JSON.parse(match[0]);
      }

      const result = sanitizeScanResult(parsed);
      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      if (message === 'MISSING_API_KEY') {
        res.status(500).json({
          error: 'Gemini API key is not configured. Check Settings > Secrets.',
        });
        return;
      }
      if (/429|RESOURCE_EXHAUSTED|quota/i.test(message)) {
        res.status(429).json({
          error: 'Scan limit reached briefly. Please wait a moment and try again.',
        });
        return;
      }
      if (/403|PERMISSION_DENIED|API_KEY_INVALID/i.test(message)) {
        res.status(403).json({
          error: 'Gemini API key error. Please check your key in Settings > Secrets.',
        });
        return;
      }
      console.error('Error in /api/scan:', message);
      res.status(500).json({
        error: 'Unable to analyze this image right now. Please try scanning again.',
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');

  if (!isProd || !fs.existsSync(distPath)) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`FOOD AI server listening on http://0.0.0.0:${port}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start FOOD AI server:', err);
  process.exit(1);
});
