import {
  OllamaError,
  checkOllamaHealth,
  generateText,
  getOllamaConfig,
} from "@/services/ollama-service";

/**
 * Provider-independent AI service interface.
 * Currently backed by local self-hosted Ollama (no paid APIs or evaluator keys required).
 * Additional self-hosted providers (e.g., remote Ollama/vLLM behind a private gateway)
 * can be plugged in here via AI_PROVIDER without changing calling modules.
 */
export function getAiProviderInfo() {
  const provider = (process.env.AI_PROVIDER || "ollama").toLowerCase();
  if (provider === "ollama") {
    try {
      const cfg = getOllamaConfig();
      return { provider: "ollama", model: cfg.model, configured: true };
    } catch {
      return {
        provider: "ollama",
        model: process.env.OLLAMA_MODEL || "unconfigured",
        configured: false,
      };
    }
  }
  return { provider, model: "unsupported", configured: false };
}

export async function checkAiHealth(options = {}) {
  const provider = (process.env.AI_PROVIDER || "ollama").toLowerCase();
  if (provider !== "ollama") {
    return {
      status: 503,
      payload: {
        success: false,
        ollamaConnected: false,
        modelAvailable: false,
        model: null,
        message: "Configured AI provider is not supported.",
      },
    };
  }
  return checkOllamaHealth(options);
}

export async function generateAiText(params) {
  const provider = (process.env.AI_PROVIDER || "ollama").toLowerCase();
  if (provider !== "ollama") {
    throw new OllamaError(
      "Configured AI provider is not supported.",
      503,
      "UNSUPPORTED_AI_PROVIDER"
    );
  }
  return generateText(params);
}

export { OllamaError as AiProviderError };
