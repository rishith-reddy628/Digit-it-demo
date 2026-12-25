const SENSITIVE_KEY_PATTERN =
  /password|secret|token|apikey|api_key|authorization|cookie|credential/i;

function sanitizeMetadata(metadata) {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return {};
  }

  const safe = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      continue;
    }
    if (
      value === null ||
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      safe[key] = value;
    } else if (Array.isArray(value)) {
      safe[key] = value.slice(0, 20);
    }
  }
  return safe;
}

/**
 * Append-only administrative activity logger.
 * Strips sensitive keys defensively before persisting metadata.
 */
export async function logAdminAction(
  supabase,
  { actorId, action, entityType, entityId = null, metadata = {} }
) {
  try {
    const { error } = await supabase.from("audit_logs").insert({
      actor_id: actorId,
      action,
      entity_type: entityType,
      entity_id: entityId,
      metadata: sanitizeMetadata(metadata),
    });

    if (error) {
      console.error("[AUDIT_LOG_ERROR]", action, error.code || "UNKNOWN");
    }
  } catch (err) {
    console.error("[AUDIT_LOG_ERROR]", action, err?.name || "UNKNOWN");
  }
}
