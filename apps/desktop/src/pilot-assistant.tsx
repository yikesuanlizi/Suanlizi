// assistant-ui 试点页：用真实线程数据跑成熟组件库的「消息列表 / 视口滚动 /
// 会话列表 / 输入区 / 思维链折叠」。
// 只读，不写库、不发消息；目的是对比它和我们自研转录区的稳定性（滚动、
// 锚定、流式刷新时是否抖），而不是替换现有界面。
import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  AssistantRuntimeProvider,
  ChainOfThoughtPrimitive,
  ComposerPrimitive,
  MessagePrimitive,
  ThreadListItemPrimitive,
  ThreadListPrimitive,
  ThreadPrimitive,
  fromThreadMessageLike,
  useExternalStoreRuntime,

  type ThreadMessageLike,
} from '@assistant-ui/react';

type RawItem = {
  id: string;
  type: string;
  turnId: string;
  text?: string;
  toolName?: string;
  arguments?: Record<string, unknown>;
  result?: unknown;
  status?: string;
  timestamp?: string;
};

type ThreadRow = { threadId: string; title?: string; updatedAt?: string };

/** 把后端的 turn 条目折成 assistant-ui 的 message：一个回合一条 assistant。 */
function toMessages(items: RawItem[]): ThreadMessageLike[] {
  const out: ThreadMessageLike[] = [];
  let current: ThreadMessageLike | null = null;

  for (const item of items) {
    if (item.type === 'user_message') {
      current = null;
      out.push({
        id: item.id,
        role: 'user',
        createdAt: item.timestamp ? new Date(item.timestamp) : undefined,
        content: [{ type: 'text', text: item.text ?? '' }],
      });
      continue;
    }

    if (!current) {
      current = {
        id: `assistant-${item.turnId}`,
        role: 'assistant',
        createdAt: item.timestamp ? new Date(item.timestamp) : undefined,
        content: [],
      };
      out.push(current);
    }
    // content 在 ThreadMessageLike 里是 readonly，先写进本地数组再整体赋值。
    const content = current.content as unknown as Array<Record<string, unknown>>;

    switch (item.type) {
      case 'agent_message':
        if (item.text?.trim()) content.push({ type: 'text', text: item.text });
        break;
      case 'reasoning':
        content.push({ type: 'reasoning', text: item.text ?? '' });
        break;
      case 'tool_call':
      case 'mcp_tool_call':
        content.push({
          type: 'tool-call',
          toolCallId: item.id,
          toolName: item.toolName ?? item.type,
          argsText: JSON.stringify(item.arguments ?? {}),
          result: item.result ?? undefined,
        });
        break;
      default:
        break;
    }
  }
  return out;
}

/** 思维链：库自带的 ChainOfThought 原语，把 reasoning + tool-call 折成一行。 */
function ProcessGroup() {
  return (
    <ChainOfThoughtPrimitive.Root className="cot">
      <ChainOfThoughtPrimitive.AccordionTrigger className="cotTrigger">
        过程
      </ChainOfThoughtPrimitive.AccordionTrigger>
      <ChainOfThoughtPrimitive.Parts />
    </ChainOfThoughtPrimitive.Root>
  );
}

function TextPart({ text }: { text: string }) {
  return <div className="msgText">{text}</div>;
}

function App() {
  const [threads, setThreads] = useState<ThreadRow[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [items, setItems] = useState<RawItem[]>([]);

  useEffect(() => {
    void fetch('/api/threads')
      .then((res) => res.json())
      .then((json: { threads?: ThreadRow[] }) => {
        const rows = json.threads ?? [];
        setThreads(rows);
        if (rows[0]) setActiveId(rows[0].threadId);
      });
  }, []);

  useEffect(() => {
    if (!activeId) return;
    void fetch(`/api/threads/${activeId}`)
      .then((res) => res.json())
      .then((json: { items?: RawItem[] }) => setItems(json.items ?? []));
  }, [activeId]);

  const messages = useMemo(() => toMessages(items), [items]);

  const runtime = useExternalStoreRuntime({
    messages,
    isRunning: false,
    // 必须显式归一化：直接传 ThreadMessageLike 会被当成已完成的 ThreadMessage，
    // runtime 读 metadata.unstable_state 时就会炸。
    convertMessage: (message, index) => fromThreadMessageLike(message, message.id ?? String(index), { type: 'complete', reason: 'stop' }),
    onNew: async () => undefined,
    adapters: {
      threadList: {
        threadId: activeId,
        threads: threads.map((row) => ({ status: 'regular' as const, id: row.threadId, title: row.title ?? '未命名' })),
        onSwitchToThread: (id: string) => setActiveId(id),
      },
    },
  });

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <div className="shell">
        <aside className="side">
          <div className="sideHead">Suanlizi</div>
          <div className="status">{threads.length} 个会话</div>
          <ThreadListPrimitive.Root className="threadRows">
            <ThreadListPrimitive.Items>
              {() => (
                <ThreadListItemPrimitive.Root className="threadRow">
                  <ThreadListItemPrimitive.Trigger className="threadRow">
                    <ThreadListItemPrimitive.Title fallback="未命名对话" />
                  </ThreadListItemPrimitive.Trigger>
                </ThreadListItemPrimitive.Root>
              )}
            </ThreadListPrimitive.Items>
          </ThreadListPrimitive.Root>
        </aside>

        <main className="main">
          <ThreadPrimitive.Root className="main">
            <ThreadPrimitive.Viewport className="viewport">
              <div className="viewportInner">
                <ThreadPrimitive.Empty>
                  <div className="empty">这个会话还没有消息</div>
                </ThreadPrimitive.Empty>
                <ThreadPrimitive.Messages>
                  {({ message }) => (
                    <MessagePrimitive.Root className="msg" data-role={message.role}>
                      <MessagePrimitive.Parts
                        components={{
                          Text: ({ text }) => <TextPart text={text} />,
                          ChainOfThought: ProcessGroup,
                        }}
                      />
                    </MessagePrimitive.Root>
                  )}
                </ThreadPrimitive.Messages>
              </div>
            </ThreadPrimitive.Viewport>

            <div className="composerWrap">
              <ComposerPrimitive.Root className="composer">
                <ComposerPrimitive.Input placeholder="向本地 Agent 发送消息..." rows={1} />
                <ComposerPrimitive.Send className="send" title="发送">↑</ComposerPrimitive.Send>
              </ComposerPrimitive.Root>
            </div>
          </ThreadPrimitive.Root>
        </main>
      </div>
    </AssistantRuntimeProvider>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
