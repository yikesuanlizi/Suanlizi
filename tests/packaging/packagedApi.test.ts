import { describe, expect, it, vi } from 'vitest';
import { forwardApiRequest } from '../../apps/desktop/electron/main/forwardApiRequest.js';

describe('安装版 API 转发', () => {
  it('保留路径、查询参数、请求体和认证，不将 /api 当作静态文件', async () => {
    const request = new Request('app://bundle/api/threads?workspace=a%20b', {
      method: 'POST', body: JSON.stringify({ title: '新任务' }),
      headers: { 'content-type': 'application/json', authorization: 'Bearer fixture' },
    });
    const fetchApi = vi.fn(async () => Response.json({ id: 'created' }, { status: 201 }));
    const response = await forwardApiRequest(request, 'http://127.0.0.1:4127', fetchApi);
    expect(response.status).toBe(201);
    const [url, init] = fetchApi.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://127.0.0.1:4127/api/threads?workspace=a%20b');
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer fixture');
    expect(new TextDecoder().decode(init.body as ArrayBuffer)).toContain('新任务');
    expect(init.signal).toBe(request.signal);
    expect(init.redirect).toBe('error');
  });

  it('不缓冲 SSE，也不把 API 错误响应改成成功', async () => {
    const stream = new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode('data: ready\n\n')); } });
    const upstream = new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
    const response = await forwardApiRequest(new Request('app://bundle/api/events'), 'http://127.0.0.1:4127', async () => upstream);
    expect(response).toBe(upstream);
    expect(response.body).toBe(stream);
    await response.body?.cancel();
    const failure = new Response('denied', { status: 403 });
    expect(await forwardApiRequest(new Request('app://bundle/api/keys'), 'http://127.0.0.1:4127', async () => failure)).toBe(failure);
  });

  it('断连和非法协议返回可操作错误，不回退为静态页面', async () => {
    const request = new Request('app://bundle/api/threads');
    const response = await forwardApiRequest(request, 'http://127.0.0.1:4127', async () => { throw new Error('offline'); });
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: 'API_UNAVAILABLE' });
    const fetchApi = vi.fn();
    const invalid = await forwardApiRequest(request, 'file:///private', fetchApi);
    expect(invalid.status).toBe(503);
    expect(fetchApi).not.toHaveBeenCalled();
    const malformed = await forwardApiRequest(request, 'not-an-api-url', fetchApi);
    expect(malformed.status).toBe(503);
    expect(fetchApi).not.toHaveBeenCalled();
  });
});
