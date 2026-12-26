const DEFAULT_HEALTH_TIMEOUT_MS = 5000;
const DEFAULT_GENERATE_TIMEOUT_MS = 120000;

export class OllamaError extends Error {
  constructor(message, status = 502, code = "OLLAMA_ERROR") {
    super(message);
    this.name = "OllamaError";
    this.status = status;
    this.code = code;
  }
}

function assertServerSide() {
  if (typeof window !== "undefined") {
    throw new Error("Ollama service must only be used on the server.");
  }
}

export function getOllamaConfig(overrides = {}) {
  assertServerSide();

  const rawBaseUrl = overrides.baseUrl ?? process.env.OLLAMA_BASE_URL ?? "";
  const model = (overrides.model ?? process.env.OLLAMA_MODEL ?? "").trim();

  if (!rawBaseUrl.trim()) {
    throw new OllamaError(
      "AI service base URL is not configured.",
      503,
      "OLLAMA_CONFIG_MISSING"
    );
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(rawBaseUrl.trim());
  } catch {
    throw new OllamaError(
      "AI service base URL configuration is invalid.",
      503,
      "OLLAMA_CONFIG_INVALID"
    );
  }

  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new OllamaError(
      "AI service base URL must use HTTP or HTTPS.",
      503,
      "OLLAMA_CONFIG_INVALID"
    );
  }

  if (!model) {
    throw new OllamaError(
      "AI model is not configured.",
      503,
      "OLLAMA_MODEL_MISSING"
    );
  }

  return {
    baseUrl: parsedUrl.origin + parsedUrl.pathname.replace(/\/+$/, ""),
    model,
  };
}

function matchesModelName(installedName, targetModel) {
  if (typeof installedName !== "string") return false;
  const installed = installedName.trim();
  const target = targetModel.trim();
  if (installed === target) return true;
  // Normalize implicit ":latest" tag if omitted
  const normInstalled = installed.includes(":") ? installed : `${installed}:latest`;
  const normTarget = target.includes(":") ? target : `${target}:latest`;
  return normInstalled === normTarget;
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...options,
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new OllamaError(
        "AI service request timed out.",
        504,
        "OLLAMA_TIMEOUT"
      );
    }
    throw new OllamaError(
      "Unable to connect to the local AI service.",
      503,
      "OLLAMA_UNREACHABLE"
    );
  } finally {
    clearTimeout(timer);
  }
}

async function parseJsonResponse(response) {
  const text = await response.text();
  if (!text) {
    throw new OllamaError(
      "AI service returned an empty response.",
      502,
      "OLLAMA_INVALID_RESPONSE"
    );
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new OllamaError(
      "AI service returned an invalid JSON response.",
      502,
      "OLLAMA_INVALID_RESPONSE"
    );
  }
}

/**
 * Verifies local Ollama server connectivity and configured model availability.
 * Returns a safe status object with no internal URLs, secrets, or stack traces.
 */
export async function checkOllamaHealth(options = {}) {
  assertServerSide();

  const timeoutMs = options.timeoutMs ?? DEFAULT_HEALTH_TIMEOUT_MS;
  let config;
  try {
    config = getOllamaConfig(options);
  } catch (error) {
    return {
      status: error.status || 503,
      payload: {
        success: false,
        ollamaConnected: false,
        modelAvailable: false,
        model: null,
        message: error.message,
      },
    };
  }

  try {
    const response = await fetchWithTimeout(
      `${config.baseUrl}/api/tags`,
      { method: "GET" },
      timeoutMs
    );

    if (!response.ok) {
      return {
        status: 502,
        payload: {
          success: false,
          ollamaConnected: false,
          modelAvailable: false,
          model: config.model,
          message: "AI service responded with an unexpected status.",
        },
      };
    }

    const data = await parseJsonResponse(response);
    if (!data || !Array.isArray(data.models)) {
      return {
        status: 502,
        payload: {
          success: false,
          ollamaConnected: true,
          modelAvailable: false,
          model: config.model,
          message: "AI service returned an invalid model list response.",
        },
      };
    }

    const modelAvailable = data.models.some((entry) =>
      matchesModelName(entry?.name || entry?.model, config.model)
    );

    if (!modelAvailable) {
      return {
        status: 503,
        payload: {
          success: false,
          ollamaConnected: true,
          modelAvailable: false,
          model: config.model,
          message: "Configured AI model is not available on the local server.",
        },
      };
    }

    return {
      status: 200,
      payload: {
        success: true,
        ollamaConnected: true,
        modelAvailable: true,
        model: config.model,
        message: "AI service is operational",
      },
    };
  } catch (error) {
    if (error instanceof OllamaError) {
      return {
        status: error.status,
        payload: {
          success: false,
          ollamaConnected: error.code === "OLLAMA_INVALID_RESPONSE",
          modelAvailable: false,
          model: config.model,
          message: error.message,
        },
      };
    }

    return {
      status: 502,
      payload: {
        success: false,
        ollamaConnected: false,
        modelAvailable: false,
        model: config.model,
        message: "Unable to verify AI service health.",
      },
    };
  }
}

/**
 * Generates text using Ollama's non-streaming /api/generate endpoint.
 */
export async function generateText({
  prompt,
  system,
  model,
  baseUrl,
  options,
  think,
  timeoutMs = DEFAULT_GENERATE_TIMEOUT_MS,
} = {}) {
  assertServerSide();

  if (typeof prompt !== "string" || !prompt.trim()) {
    throw new OllamaError("Prompt must be a non-empty string.", 400, "INVALID_PROMPT");
  }

  const config = getOllamaConfig({ baseUrl, model });
  const body = {
    model: config.model,
    prompt: prompt.trim(),
    stream: false,
  };

  if (typeof system === "string" && system.trim()) {
    body.system = system.trim();
  }
  if (options && typeof options === "object") {
    body.options = options;
  }
  if (typeof think === "boolean") {
    body.think = think;
  }

  const response = await fetchWithTimeout(
    `${config.baseUrl}/api/generate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    timeoutMs
  );

  if (response.status === 404) {
    throw new OllamaError(
      "Configured AI model is not available on the local server.",
      404,
      "OLLAMA_MODEL_NOT_FOUND"
    );
  }

  if (!response.ok) {
    let errorMessage = "";
    try {
      const errData = await response.json();
      if (typeof errData?.error === "string") {
        errorMessage = errData.error;
      }
    } catch {
      // Ignore non-JSON error body
    }

    if (/not found/i.test(errorMessage)) {
      throw new OllamaError(
        "Configured AI model is not available on the local server.",
        404,
        "OLLAMA_MODEL_NOT_FOUND"
      );
    }

    throw new OllamaError(
      "AI service failed to generate a response.",
      502,
      "OLLAMA_HTTP_ERROR"
    );
  }

  const data = await parseJsonResponse(response);

  if (typeof data?.error === "string" && data.error) {
    if (/not found/i.test(data.error)) {
      throw new OllamaError(
        "Configured AI model is not available on the local server.",
        404,
        "OLLAMA_MODEL_NOT_FOUND"
      );
    }
    throw new OllamaError(
      "AI service reported an error while generating text.",
      502,
      "OLLAMA_API_ERROR"
    );
  }

  if (!data || typeof data.response !== "string") {
    throw new OllamaError(
      "AI service returned an invalid generation response.",
      502,
      "OLLAMA_INVALID_RESPONSE"
    );
  }

  const output = data.response.trim();
  if (!output) {
    throw new OllamaError(
      "AI service returned an empty generation.",
      502,
      "OLLAMA_EMPTY_RESPONSE"
    );
  }

  return {
    model: typeof data.model === "string" ? data.model : config.model,
    response: output,
    done: Boolean(data.done),
    totalDurationMs:
      typeof data.total_duration === "number"
        ? Math.round(data.total_duration / 1e6)
        : null,
  };
}
