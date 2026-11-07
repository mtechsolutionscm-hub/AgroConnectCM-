import { afterEach, describe, expect, it, vi } from 'vitest';
import { aiChatCompletion } from './ai.server';
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
describe('AgriBot free OpenRouter policy', () => {
  it('uses a free model to answer without a paid call', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'test');
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(url);
      if (url.endsWith('/models')) return Response.json({ data: [{ id: 'test/chat:free' }] });
      expect(JSON.parse(String(init?.body)).model).toBe('test/chat:free');
      return Response.json({ choices: [{ message: { content: 'Conseil agricole' } }] });
    }));
    expect((await aiChatCompletion({ messages: [{ role: 'user', content: 'Maïs' }], freeOnly: true })).provider).toBe('openrouter');
    expect(calls.every(url => url.startsWith('https://openrouter.ai/'))).toBe(true);
  });
  it('does not fall back to paid AI when the free provider fails', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'test');
    vi.stubEnv('LOVABLE_API_KEY', 'test-paid');
    const fetchMock = vi.fn(async (_url: string) => new Response('', { status: 429 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(aiChatCompletion({ messages: [{ role: 'user', content: 'Maïs' }], freeOnly: true })).rejects.toThrow('OpenRouter gratuit');
    expect(fetchMock.mock.calls.every(call => String(call[0]).startsWith('https://openrouter.ai/'))).toBe(true);
  });
});
