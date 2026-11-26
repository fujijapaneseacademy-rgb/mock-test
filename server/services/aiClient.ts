import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import { intelligenceStore } from '../db/intelligenceStore.js';

const MODEL_PRICING_PER_1M_USD: Record<string, { input: number; output: number }> = {
  'gemini-3.8-flash': { input: 0.10, output: 0.40 },
  'gemini-4-hydrogen': { input: 0.35, output: 1.40 },
  'gemini-2.5-flash': { input: 0.15, output: 0.60 },
};

function getAiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface StructuredAiCallOptions {
  agentName: string;
  model?: 'gemini-3.8-flash' | 'gemini-4-hydrogen' | 'gemini-2.5-flash';
  prompt: string;
  systemInstruction?: string;
  temperature?: number;
  jobId?: string;
}

export async function callGeminiStructured<T>(
  options: StructuredAiCallOptions
): Promise<{ data: T | null; modelUsed: string; costUsd: number; usedFallback: boolean }> {
  const model = options.model || 'gemini-3.8-flash';
  const start = Date.now();

  // Check monthly budget cap before calling paid LLM
  const budget = intelligenceStore.getMonthlySpendSummary();
  const maxBudget = intelligenceStore.getSchedulerConfig().monthlyBudgetUsd;
  if (budget.totalCostUsd >= maxBudget) {
    await intelligenceStore.logAudit({
      actor: options.agentName,
      role: 'admin',
      action: 'AI Budget Cap Reached',
      details: `Monthly spend $${budget.totalCostUsd.toFixed(4)} reached limit $${maxBudget.toFixed(2)}. Using deterministic fallback.`,
      status: 'warning',
    });
    return { data: null, modelUsed: 'deterministic-fallback', costUsd: 0, usedFallback: true };
  }

  const client = getAiClient();
  if (!client) {
    return { data: null, modelUsed: 'deterministic-fallback', costUsd: 0, usedFallback: true };
  }

  const delays = [0, 600, 1500];
  for (let attempt = 0; attempt < delays.length; attempt++) {
    if (delays[attempt] > 0) {
      await new Promise((r) => setTimeout(r, delays[attempt]));
    }
    try {
      const response = await client.models.generateContent({
        model,
        contents: options.prompt,
        config: {
          systemInstruction: options.systemInstruction,
          responseMimeType: 'application/json',
          temperature: options.temperature ?? 0.25,
        },
      });

      const latencyMs = Date.now() - start;
      const inputTokens = Math.ceil((options.prompt.length + (options.systemInstruction?.length || 0)) / 3.2);
      const outputTokens = Math.ceil((response.text?.length || 0) / 3.2);
      const rates = MODEL_PRICING_PER_1M_USD[model] || { input: 0.15, output: 0.60 };
      const costUsd = Number(
        (((inputTokens / 1_000_000) * rates.input) + ((outputTokens / 1_000_000) * rates.output)).toFixed(6)
      );

      await intelligenceStore.logAiUsage({
        id: crypto.randomUUID(),
        jobId: options.jobId,
        agentName: options.agentName,
        modelName: model,
        inputTokens,
        outputTokens,
        estimatedCostUsd: costUsd,
        latencyMs,
        success: true,
        createdAt: new Date().toISOString(),
      });

      if (response.text) {
        return {
          data: JSON.parse(response.text) as T,
          modelUsed: model,
          costUsd,
          usedFallback: false,
        };
      }
    } catch (err: any) {
      if (attempt === delays.length - 1) {
        await intelligenceStore.logAiUsage({
          id: crypto.randomUUID(),
          jobId: options.jobId,
          agentName: options.agentName,
          modelName: model,
          inputTokens: Math.ceil(options.prompt.length / 4),
          outputTokens: 0,
          estimatedCostUsd: 0,
          latencyMs: Date.now() - start,
          success: false,
          createdAt: new Date().toISOString(),
        });
        console.warn(`[${options.agentName}] Gemini call fallback after retries:`, err?.message);
      }
    }
  }

  return { data: null, modelUsed: 'deterministic-fallback', costUsd: 0, usedFallback: true };
}
