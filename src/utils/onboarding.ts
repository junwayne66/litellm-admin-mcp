export type VirtualKeyOnboarding = {
  base_url: string;
  api_key: string;
  allowed_models: string[];
  quickstart: {
    list_models: string;
    chat_completion: string;
  };
  message_zh: string;
};

function defaultProxyBase(): string {
  return (process.env.LITELLM_BASE_URL ?? "http://192.168.91.200:8888").replace(/\/$/, "");
}

function defaultV1Base(): string {
  return (process.env.LITELLM_V1_BASE_URL ?? `${defaultProxyBase()}/v1`).replace(/\/$/, "");
}

export function buildVirtualKeyOnboarding(
  virtualKey: string,
  models: string[] = [],
): VirtualKeyOnboarding {
  const baseUrl = defaultV1Base();
  const model = models[0] ?? "smart-router";

  const listModels = `curl -s ${baseUrl}/models -H "Authorization: Bearer ${virtualKey}"`;

  const chatCompletion = `curl -s ${baseUrl}/chat/completions \\
  -H "Authorization: Bearer ${virtualKey}" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"${model}","messages":[{"role":"user","content":"你好，请做个自我介绍"}]}'`;

  const messageZh = [
    "内网 LLM API Key 已创建，请妥善保存（仅显示一次）：",
    `BASE_URL: ${baseUrl}`,
    `API_KEY: ${virtualKey}`,
    "",
    "模型列表：",
    listModels,
    "",
    "推理测试：",
    chatCompletion,
    "",
    "说明：以上为内网 LiteLLM 服务 OpenAI 兼容接口；请在公司内网环境使用，勿外传 API Key。",
  ].join("\n");

  return {
    base_url: baseUrl,
    api_key: virtualKey,
    allowed_models: models,
    quickstart: {
      list_models: listModels,
      chat_completion: chatCompletion,
    },
    message_zh: messageZh,
  };
}
