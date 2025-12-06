import OpenAI from 'openai';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';

interface RetryOptions {
  maxRetries?: number;
  retryDelay?: number;
}

export class LLMClient {
  private client: OpenAI | null = null;

  constructor() {
    if (config.openaiApiKey) {
      this.client = new OpenAI({
        apiKey: config.openaiApiKey,
      });
    } else {
      logger.warn('OpenAI API key not configured');
    }
  }

  async chatCompletion(
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
    options?: {
      model?: string;
      temperature?: number;
      maxTokens?: number;
    },
    retryOptions?: RetryOptions
  ): Promise<string> {
    if (!this.client) {
      throw new Error('OpenAI API key not configured');
    }

    const maxRetries = retryOptions?.maxRetries || 3;
    const retryDelay = retryOptions?.retryDelay || 1000;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        const response = await this.client.chat.completions.create({
          model: options?.model || 'gpt-4-turbo-preview',
          messages,
          temperature: options?.temperature || 0.7,
          max_tokens: options?.maxTokens || 2000,
        });

        const content = response.choices[0]?.message?.content;
        if (!content) {
          throw new Error('Empty response from OpenAI');
        }

        return content;
      } catch (error) {
        logger.error(`OpenAI API error (attempt ${attempt + 1}/${maxRetries}):`, error);

        if (attempt < maxRetries - 1) {
          await this.sleep(retryDelay * (attempt + 1)); // Exponential backoff
        } else {
          throw error;
        }
      }
    }

    throw new Error('Failed to get response from OpenAI after retries');
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

export const llmClient = new LLMClient();

