import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.post('/api/ai-enhance', async (req, res) => {
    try {
      const { imageBase64, mimeType, zoom, mode } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        zoom?: number;
        mode?: string;
      };

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'Missing imageBase64 payload.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini AI engine is not configured (missing GEMINI_API_KEY). Adjust the DSP enhancement sliders manually.',
        });
        return;
      }

      const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
      const captureContext =
        typeof zoom === 'number' || typeof mode === 'string'
          ? ` Capture metadata: mode=${mode || 'photo'}, zoom=${typeof zoom === 'number' ? zoom.toFixed(1) : '1.0'}X. If high digital zoom or night mode caused softness or grain, prioritize balanced edge sharpening and noise reduction without over-smoothing.`
          : '';

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'You are an expert computational photography colorist. Analyze the provided photo and recommend balanced, natural image processing parameters for sharpening (0-100), noiseReduction (0-100), brightness (-50 to 50), contrast (-50 to 50), and colorEnhancement (-50 to 50), plus a concise 1-sentence rationale.',
        input: [
          {
            type: 'image',
            mime_type: mimeType || 'image/jpeg',
            data: cleanBase64,
          },
          {
            type: 'text',
            text: `Analyze lighting, sharpness, noise, dynamic range, and color balance.${captureContext} Return calibrated DSP parameters.`,
          },
        ],
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              sharpening: { type: 'number', description: '0 to 100' },
              noiseReduction: { type: 'number', description: '0 to 100' },
              brightness: { type: 'number', description: '-50 to 50' },
              contrast: { type: 'number', description: '-50 to 50' },
              colorEnhancement: { type: 'number', description: '-50 to 50' },
              summary: { type: 'string', description: 'Short 1-sentence optical assessment' },
            },
            required: [
              'sharpening',
              'noiseReduction',
              'brightness',
              'contrast',
              'colorEnhancement',
              'summary',
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini AI returned an empty enhancement response.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        sharpening: number;
        noiseReduction: number;
        brightness: number;
        contrast: number;
        colorEnhancement: number;
        summary: string;
      };

      const clamp = (v: number, min: number, max: number) =>
        Math.min(max, Math.max(min, Math.round(v)));

      res.json({
        params: {
          sharpening: clamp(parsed.sharpening, 0, 100),
          noiseReduction: clamp(parsed.noiseReduction, 0, 100),
          brightness: clamp(parsed.brightness, -50, 50),
          contrast: clamp(parsed.contrast, -50, 50),
          colorEnhancement: clamp(parsed.colorEnhancement, -50, 50),
        },
        summary: String(parsed.summary || 'Balanced exposure, edge crispness, and tonal contrast.'),
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to analyze image with Gemini AI.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`100X ZOOM PRO CAMERA listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
