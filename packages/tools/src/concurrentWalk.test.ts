import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { ToolRegistry } from './registry.js';
import { listFilesTool, searchContentTool } from './builtin.js';
import type { ToolDefinition } from './registry.js';

const ctx = { workspaceRoot: process.cwd(), threadId: 'thread', turnId: 'turn', approved: false };

function stubTool(name: string): ToolDefinition {
  return {
    name,
    description: `tool ${name}`,
    parameters: { type: 'object', properties: { a: { type: 'string' } } },
    requiredPolicy: 'readonly',
    async execute() {
      return { status: 'completed', output: name };
    },
  };
}

describe('ToolRegistry toOpenAITools cache', () => {
  it('returns identical results before and after caching, and a fresh array each call', () => {
    const registry = new ToolRegistry();
    for (const name of ['zebra', 'alpha', 'mango']) registry.register(stubTool(name));

    const first = registry.toOpenAITools();
    const second = registry.toOpenAITools();
    expect(second).toEqual(first);
    expect(second.map((t) => t.function.name)).toEqual(['alpha', 'mango', 'zebra']);
    // Callers must never share a mutable array.
    expect(second).not.toBe(first);
    expect(second[0]).not.toBe(first[0]);
  });

  it('reflects a tool registered after an earlier call', () => {
    const registry = new ToolRegistry();
    registry.register(stubTool('alpha'));
    expect(registry.toOpenAITools().map((t) => t.function.name)).toEqual(['alpha']);

    registry.register(stubTool('beta'));
    expect(registry.toOpenAITools().map((t) => t.function.name)).toEqual(['alpha', 'beta']);
  });

  it('reflects a tool registered via an alias registered after an earlier call', () => {
    const registry = new ToolRegistry();
    registry.register(stubTool('read_file'));
    // Alias existed before the first call.
    expect(registry.toOpenAITools({ include: ['cat'] }).map((t) => t.function.name)).toEqual(['read_file']);

    // New alias -> new tool must be picked up.
    registry.register(stubTool('search_content'));
    registry.registerAlias('grep', 'search_content');
    expect(registry.toOpenAITools({ include: ['grep'] }).map((t) => t.function.name)).toEqual([
      'search_content',
    ]);
  });

  it('drops a tool after unregister', () => {
    const registry = new ToolRegistry();
    registry.register(stubTool('alpha'));
    registry.register(stubTool('beta'));
    expect(registry.toOpenAITools().map((t) => t.function.name)).toEqual(['alpha', 'beta']);

    expect(registry.unregister('alpha')).toBe(true);
    expect(registry.unregister('alpha')).toBe(false);
    expect(registry.toOpenAITools().map((t) => t.function.name)).toEqual(['beta']);
    expect(registry.get('alpha')).toBeUndefined();
  });
});

describe('pruneToolOutput semantic JSON trimming', () => {
  async function runTruncating(registry: ToolRegistry, output: string, maxOutputLength = 400) {
    registry.register({
      ...stubTool('emit'),
      maxOutputLength,
      async execute() {
        return { status: 'completed', output };
      },
    });
    return registry.execute('emit', {}, ctx);
  }

  it('produces valid parseable JSON reporting the truncation', async () => {
    const registry = new ToolRegistry();
    const items = Array.from({ length: 500 }, (_, i) => ({ index: i, note: `entry-${i}` }));
    const result = await runTruncating(registry, JSON.stringify(items));

    expect([...result.output].length).toBeLessThanOrEqual(400);
    const parsed = JSON.parse(result.output) as unknown[];
    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed[0]).toEqual({ index: 0, note: 'entry-0' });
    // The tail marker reports truncation without adding a top-level key.
    expect(result.output).toContain('tool result truncated');
    expect(parsed).toHaveLength(parsed.length);
    expect(typeof parsed[parsed.length - 1]).toBe('string');
  });

  it('trims the largest array field of an object and keeps other top-level keys', async () => {
    const registry = new ToolRegistry();
    const payload = {
      query: 'needle',
      tookMs: 42,
      matches: Array.from({ length: 400 }, (_, i) => ({ file: `f${i}.ts`, line: i })),
    };
    const result = await runTruncating(registry, JSON.stringify(payload));

    const parsed = JSON.parse(result.output) as Record<string, unknown>;
    expect(parsed.query).toBe('needle');
    expect(parsed.tookMs).toBe(42);
    expect(Array.isArray(parsed.matches)).toBe(true);
    expect([...(parsed.matches as unknown[])].length).toBeLessThan(400);
  });

  it('does not clobber pre-existing truncated/total keys', async () => {
    const registry = new ToolRegistry();
    const payload = {
      truncated: true,
      total: 100000,
      results: Array.from({ length: 400 }, (_, i) => ({ id: i })),
    };
    const result = await runTruncating(registry, JSON.stringify(payload));

    const parsed = JSON.parse(result.output) as Record<string, unknown>;
    expect(parsed.truncated).toBe(true);
    expect(parsed.total).toBe(100000);
  });

  it('falls back to head/tail slicing for non-JSON output', async () => {
    const registry = new ToolRegistry();
    const result = await runTruncating(registry, 'plain text output '.repeat(200));
    expect(result.output).toContain('[... tool result middle pruned ...]');
    expect(() => JSON.parse(result.output)).toThrow();
  });
});

describe('walkAndSearch concurrency parity', () => {
  async function makeTree(root: string): Promise<void> {
    await fs.mkdir(path.join(root, 'nested', 'deep'), { recursive: true });
    await fs.mkdir(path.join(root, 'node_modules'), { recursive: true });
    // A batch of files in one directory exercises the pooled read path.
    for (let i = 0; i < 40; i++) {
      await fs.writeFile(
        path.join(root, `file-${String(i).padStart(2, '0')}.ts`),
        `line one\nneedle at line two for ${i}\nline three\n`,
        'utf-8',
      );
      // Extension filter must skip these for a `.ts` search.
      await fs.writeFile(
        path.join(root, `file-${String(i).padStart(2, '0')}.md`),
        `needle in a markdown file ${i}\n`,
        'utf-8',
      );
    }
    await fs.writeFile(path.join(root, 'nested', 'deep', 'buried.ts'), 'needle buried deep\n', 'utf-8');
    await fs.writeFile(path.join(root, 'node_modules', 'ignored.ts'), 'needle ignored\n', 'utf-8');
    // Larger than 1MB: must be skipped by the size guard.
    await fs.writeFile(path.join(root, 'huge.ts'), `needle${'x'.repeat(1024 * 1024 + 16)}\n`, 'utf-8');
  }

  async function runSearch(root: string): Promise<string[]> {
    const result = await searchContentTool.execute({ pattern: 'needle', fileTypes: '.ts' }, { ...ctx, workspaceRoot: root });
    const data = result.data as { matches: { path: string; line: number }[] };
    return data.matches.map((m) => `${m.path.split(path.sep).join('/')}:${m.line}`);
  }

  it('matches a serial reference walk including size and extension filters', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'suanlizi-walk-'));
    await makeTree(root);

    const pooled = await runSearch(root);

    // Serial reference implementation: same rules, one file at a time, in
    // readdir order, recursing depth-first.
    const reference: string[] = [];
    const walk = async (dir: string): Promise<void> => {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
          await walk(full);
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name);
          if (ext !== '.ts') continue;
          const stat = await fs.stat(full);
          if (stat.size > 1024 * 1024) continue;
          const content = await fs.readFile(full, 'utf-8');
          if (content.includes('\0')) continue;
          content.split('\n').forEach((line, index) => {
            if (line.includes('needle')) {
              // The tool reports paths relative to the directory being walked.
              reference.push(`${path.relative(dir, full).split(path.sep).join('/')}:${index + 1}`);
            }
          });
        }
      }
    };
    await walk(root);

    expect(pooled).toEqual(reference);
    expect(pooled.length).toBe(41);
    // Size skip and extension filter both actually fired.
    expect(pooled.some((entry) => entry.includes('huge.ts'))).toBe(false);
    expect(pooled.some((entry) => entry.includes('.md'))).toBe(false);
  });

  it('honours the fileTypes filter and deterministic ordering', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'suanlizi-walk-'));
    await makeTree(root);

    const result = await searchContentTool.execute(
      { pattern: 'needle', fileTypes: '.md' },
      { ...ctx, workspaceRoot: root },
    );
    const matches = (result.data as { matches: { path: string }[] }).matches;
    const paths = matches.map((m) => m.path.split(path.sep).join('/'));
    // Deterministic output ordering: sorted paths, and a repeat run agrees.
    expect(paths).toEqual([...paths].sort());
    const repeat = (await searchContentTool.execute(
      { pattern: 'needle', fileTypes: '.md' },
      { ...ctx, workspaceRoot: root },
    )).data as { matches: { path: string }[] };
    expect(repeat.matches.map((m) => m.path.split(path.sep).join('/'))).toEqual(paths);
    expect(paths.every((p) => p.endsWith('.md'))).toBe(true);
    expect(matches.length).toBe(40);
  });
});

describe('collectFileEntries concurrency parity', () => {
  it('lists files with sizes in deterministic sorted order', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'suanlizi-list-'));
    await fs.mkdir(path.join(root, 'sub'), { recursive: true });
    await fs.writeFile(path.join(root, 'b.txt'), 'bb', 'utf-8');
    await fs.writeFile(path.join(root, 'a.txt'), 'a', 'utf-8');
    await fs.writeFile(path.join(root, 'sub', 'c.txt'), 'ccc', 'utf-8');

    const result = await listFilesTool.execute({ path: '.', recursive: true }, { ...ctx, workspaceRoot: root });
    const entries = (result.data as { entries: { path: string; size?: number }[] }).entries;
    const paths = entries.map((e) => e.path.split(path.sep).join('/'));
    expect(paths).toEqual(['sub', 'sub/c.txt', 'a.txt', 'b.txt']);
    const byPath = new Map(entries.map((e) => [e.path.split(path.sep).join('/'), e.size]));
    expect(byPath.get('a.txt')).toBe(1);
    expect(byPath.get('b.txt')).toBe(2);
    expect(byPath.get('sub/c.txt')).toBe(3);
  });
});