import mammoth from "mammoth";
import { extractText as extractPdfText } from "unpdf";
import { AppError } from "@/lib/errors";
import {
  LEARNING_MATERIALS_BUCKET,
  MAX_MATERIAL_SIZE_BYTES,
} from "@/validations/instructor";

const MIN_EXTRACTED_CHARS = 40;
const DEFAULT_CHUNK_CHARS = 5500;
const MAX_CHUNKS_TO_SEND = 3;

const SUPPORTED_DOC_MIMES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

/**
 * Splits large extracted text into bounded sections so LLM context stays reliable.
 */
export function chunkText(text, maxChars = DEFAULT_CHUNK_CHARS) {
  const cleaned = (text || "").replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];

  const paragraphs = cleaned.split(/\n\n+/);
  const chunks = [];
  let current = "";

  for (const para of paragraphs) {
    if (para.length > maxChars) {
      if (current.trim()) {
        chunks.push(current.trim());
        current = "";
      }
      for (let i = 0; i < para.length; i += maxChars) {
        chunks.push(para.slice(i, i + maxChars).trim());
      }
      continue;
    }

    if ((current + "\n\n" + para).length > maxChars) {
      if (current.trim()) chunks.push(current.trim());
      current = para;
    } else {
      current = current ? `${current}\n\n${para}` : para;
    }
  }

  if (current.trim()) chunks.push(current.trim());
  return chunks.slice(0, MAX_CHUNKS_TO_SEND);
}

/**
 * Pure text extraction from a Buffer (PDF or DOCX) — testable without Storage.
 */
export async function extractDocumentTextFromBuffer(buffer, mimeType) {
  if (!SUPPORTED_DOC_MIMES.has(mimeType)) {
    return {
      ok: false,
      status: "unsupported_type",
      text: "",
      error: "Only PDF and DOCX learning materials are supported for AI question generation.",
    };
  }

  if (!buffer || buffer.length === 0) {
    return {
      ok: false,
      status: "failed",
      text: "",
      error: "Document file is empty.",
    };
  }

  if (buffer.length > MAX_MATERIAL_SIZE_BYTES) {
    return {
      ok: false,
      status: "failed",
      text: "",
      error: "Document exceeds the 20 MB size limit.",
    };
  }

  try {
    let rawText = "";
    if (mimeType === "application/pdf") {
      const result = await extractPdfText(new Uint8Array(buffer), {
        mergePages: true,
      });
      rawText =
        typeof result?.text === "string"
          ? result.text
          : Array.isArray(result?.text)
            ? result.text.join("\n\n")
            : "";
    } else {
      const result = await mammoth.extractRawText({ buffer });
      rawText = result?.value || "";
    }

    const cleaned = rawText.replace(/\u0000/g, "").replace(/\s{3,}/g, " ").trim();

    if (cleaned.length < MIN_EXTRACTED_CHARS) {
      const scannedMsg =
        mimeType === "application/pdf"
          ? "No readable text found in this PDF. Scanned/image-only PDFs are not supported without OCR."
          : "Document contains too little readable text to generate questions.";
      return {
        ok: false,
        status: mimeType === "application/pdf" ? "unsupported_scanned" : "failed",
        text: cleaned,
        error: scannedMsg,
      };
    }

    return {
      ok: true,
      status: "extracted",
      text: cleaned,
      error: null,
    };
  } catch {
    return {
      ok: false,
      status: "failed",
      text: "",
      error: "Failed to parse text from this document. Verify the file is not corrupted or password-protected.",
    };
  }
}

/**
 * Downloads an authorized material from private Supabase Storage, extracts & validates text,
 * and persists processing status on public.materials.
 */
export async function extractTextForMaterial(supabase, material) {
  if (!SUPPORTED_DOC_MIMES.has(material.mime_type)) {
    const msg =
      "Only PDF and DOCX documents are supported for AI question generation. PPTX extraction is not enabled.";
    await supabase
      .from("materials")
      .update({
        processing_status: "unsupported_type",
        processing_error: msg,
        processed_at: new Date().toISOString(),
      })
      .eq("id", material.id);
    throw new AppError(msg, 400, "UNSUPPORTED_MATERIAL_TYPE");
  }

  const { data: blob, error: downloadError } = await supabase.storage
    .from(LEARNING_MATERIALS_BUCKET)
    .download(material.storage_path);

  if (downloadError || !blob) {
    const msg = "Unable to retrieve the learning material from storage.";
    await supabase
      .from("materials")
      .update({
        processing_status: "failed",
        processing_error: msg,
        processed_at: new Date().toISOString(),
      })
      .eq("id", material.id);
    throw new AppError(msg, 502, "STORAGE_DOWNLOAD_FAILED");
  }

  const buffer = Buffer.from(await blob.arrayBuffer());
  const extraction = await extractDocumentTextFromBuffer(buffer, material.mime_type);

  await supabase
    .from("materials")
    .update({
      processing_status: extraction.status,
      extracted_text_length: extraction.text.length,
      processing_error: extraction.error,
      processed_at: new Date().toISOString(),
    })
    .eq("id", material.id);

  if (!extraction.ok) {
    throw new AppError(extraction.error, 400, "DOCUMENT_EXTRACTION_FAILED");
  }

  return {
    text: extraction.text,
    chunks: chunkText(extraction.text),
    length: extraction.text.length,
  };
}
