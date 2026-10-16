// CLI 内部共享类型。

/** argv 解析结果。 */
export interface ParsedArgs {
  positionals: string[];
  flags: Map<string, string | true>;
}

/** 基准测试的一行结果。 */
export interface BenchRow {
  /** 场景名称（中文）。 */
  name: string;
  /** 规模描述，例如「500 条消息」。 */
  scale: string;
  /** 耗时毫秒。 */
  ms: number;
  /** 吞吐量描述，例如「120 万 token/s」或「8000 条/s」。 */
  rate: string;
  /** 附加说明，例如 O(n²) 提示。 */
  note: string;
}

/** 退出码。0 成功，非 0 为可操作失败。 */
export const EXIT_OK = 0;
export const EXIT_USAGE = 2;
export const EXIT_NOT_CONFIGURED = 3;
export const EXIT_FAILED = 1;