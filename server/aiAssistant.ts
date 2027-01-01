import { GoogleGenAI } from '@google/genai';
import { isGeminiConfigured } from './config.ts';
import type { TicketMessageRecord, TicketPriority, TicketSentiment } from './types.ts';

function getGeminiClient(): GoogleGenAI {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey: process.env['GEMINI_API_KEY'],
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export interface GeneratedTicketPanelSpec {
  name: string;
  title: string;
  description: string;
  welcomeMessage: string;
  footerText: string;
  embedColor: string;
  categoryName: string;
  autoCloseHours: number;
  inactivityWarningHours: number;
  aiSystemPrompt: string;
  buttons: Array<{
    label: string;
    category: string;
    style: 'primary' | 'secondary' | 'success' | 'danger';
    emoji: string;
  }>;
  formFields: Array<{
    step: number;
    label: string;
    type: 'text' | 'number' | 'dropdown' | 'multiple_choice' | 'file' | 'paragraph';
    placeholder: string;
    required: boolean;
    options?: string[];
  }>;
  recommendedAutomations: string[];
}

/**
 * Uses Gemini Helium via Interactions API (store: false) to architect a complete,
 * optimized Discord Ticket Panel & workflow from an admin's brief (English or Arabic).
 */
export async function generateTicketPanelWithAi(
  prompt: string,
  language: 'en' | 'ar' = 'en',
): Promise<GeneratedTicketPanelSpec> {
  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: `You are Tixora's Senior Discord Support Systems Architect.
Design a complete, high-converting, well-organized Discord ticket panel system based on the admin's request.
Respond strictly in valid JSON matching the requested schema.
Write all user-facing labels, titles, descriptions, welcome messages, and form questions in ${language === 'ar' ? 'Arabic (modern, clear, professional)' : 'English (concise, professional)'}.
Include smart multi-step form fields, clear category buttons (use simple emojis like 🎫, 🛠️, 💳, 🚨, 🛡️), realistic auto-close hours, and a sharp aiSystemPrompt instructing the in-ticket AI support bot how to assist users.`,
    input: prompt,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          title: { type: 'string' },
          description: { type: 'string' },
          welcomeMessage: { type: 'string' },
          footerText: { type: 'string' },
          embedColor: { type: 'string' },
          categoryName: { type: 'string' },
          autoCloseHours: { type: 'number' },
          inactivityWarningHours: { type: 'number' },
          aiSystemPrompt: { type: 'string' },
          buttons: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                category: { type: 'string' },
                style: { type: 'string', enum: ['primary', 'secondary', 'success', 'danger'] },
                emoji: { type: 'string' },
              },
              required: ['label', 'category', 'style', 'emoji'],
            },
          },
          formFields: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                step: { type: 'number' },
                label: { type: 'string' },
                type: { type: 'string', enum: ['text', 'number', 'dropdown', 'multiple_choice', 'file', 'paragraph'] },
                placeholder: { type: 'string' },
                required: { type: 'boolean' },
                options: { type: 'array', items: { type: 'string' } },
              },
              required: ['step', 'label', 'type', 'placeholder', 'required'],
            },
          },
          recommendedAutomations: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'name',
          'title',
          'description',
          'welcomeMessage',
          'footerText',
          'embedColor',
          'categoryName',
          'autoCloseHours',
          'inactivityWarningHours',
          'aiSystemPrompt',
          'buttons',
          'formFields',
          'recommendedAutomations',
        ],
      },
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) throw new Error('Empty AI response received.');
  return JSON.parse(text) as GeneratedTicketPanelSpec;
}

/**
 * Enhances an admin's rough prompt, welcome message, panel copy, or support instruction.
 */
export async function enhanceAdminPromptWithAi(
  rawPrompt: string,
  purpose: 'ticket_system_prompt' | 'welcome_message' | 'panel_description' | 'staff_reply' | 'general',
  language: 'en' | 'ar' = 'en',
): Promise<{ enhancedPrompt: string; improvements: string[] }> {
  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: `You are Tixora's Prompt & Support Copy Optimizer.
Take the admin's rough draft and rewrite it into a crystal-clear, structured, production-grade ${purpose.replace(/_/g, ' ')}.
Write in ${language === 'ar' ? 'Arabic (fluent, clear, professional)' : 'English (concise, natural, professional)'}.
Return valid JSON with "enhancedPrompt" and "improvements" (3-5 concise bullet strings describing what you improved).`,
    input: rawPrompt,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          enhancedPrompt: { type: 'string' },
          improvements: { type: 'array', items: { type: 'string' } },
        },
        required: ['enhancedPrompt', 'improvements'],
      },
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) throw new Error('Empty AI response received.');
  return JSON.parse(text) as { enhancedPrompt: string; improvements: string[] };
}

/**
 * Assists users or staff inside an open ticket: generates a context-aware reply,
 * concise summary, sentiment check, and suggested priority.
 */
export async function assistOpenTicketWithAi(params: {
  ticketTitle: string;
  category: string;
  currentPriority: TicketPriority;
  messages: TicketMessageRecord[];
  customSystemPrompt?: string;
  knowledgeBaseSnippets?: string[];
  mode: 'reply' | 'summary' | 'triage';
  language?: 'en' | 'ar';
}): Promise<{
  reply: string;
  summary: string;
  sentiment: TicketSentiment;
  suggestedPriority: TicketPriority;
  suggestedCategory: string;
}> {
  const ai = getGeminiClient();
  const transcript = params.messages
    .filter((m) => !m.deleted && !m.isPrivateNote)
    .slice(-20)
    .map((m) => `[${m.authorRole.toUpperCase()} - ${m.authorName}]: ${m.content}`)
    .join('\n');

  const kbBlock = params.knowledgeBaseSnippets?.length
    ? `\n\nRelevant Knowledge Base:\n${params.knowledgeBaseSnippets.join('\n---\n')}`
    : '';

  const langHint = params.language === 'ar'
    ? 'Respond in Arabic.'
    : 'Respond in the same language the customer used in the ticket (Arabic or English).';

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: `${params.customSystemPrompt || 'You are Tixora Support AI, an accurate, polite, concise Discord support assistant.'}
You are helping with an open support ticket titled "${params.ticketTitle}" in category "${params.category}" (current priority: ${params.currentPriority}).
Mode: ${params.mode}. ${langHint}
Never invent account balances, passwords, or refunds. Ask clear clarifying questions when info is missing.
Return strict JSON with reply, summary, sentiment, suggestedPriority, and suggestedCategory.${kbBlock}`,
    input: transcript || `Ticket opened: ${params.ticketTitle}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          reply: { type: 'string' },
          summary: { type: 'string' },
          sentiment: { type: 'string', enum: ['positive', 'neutral', 'frustrated', 'urgent', 'unknown'] },
          suggestedPriority: { type: 'string', enum: ['low', 'normal', 'high', 'urgent', 'emergency'] },
          suggestedCategory: { type: 'string' },
        },
        required: ['reply', 'summary', 'sentiment', 'suggestedPriority', 'suggestedCategory'],
      },
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) throw new Error('Empty AI response received.');
  return JSON.parse(text) as {
    reply: string;
    summary: string;
    sentiment: TicketSentiment;
    suggestedPriority: TicketPriority;
    suggestedCategory: string;
  };
}
