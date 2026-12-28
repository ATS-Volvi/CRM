import { siteInspectionApi } from "../api/siteInspection";

export function resolveUploadMimeType(fileName: string, fallbackType?: string): string {
  const lower = (fileName || "").toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".pdf")) return "application/pdf";
  return fallbackType && fallbackType.trim() ? fallbackType : "image/jpeg";
}

export interface UploadInspectionPhotoParams {
  inspectionId: string;
  file: Blob;
  fileName: string;
  storageDriver?: string;
  tag?: string;
  caption?: string;
}

/**
 * Shared attachment uploader supporting both direct S3/R2 presigned PUTs and local multipart uploads.
 */
export async function uploadInspectionPhoto({
  inspectionId,
  file,
  fileName,
  storageDriver,
  tag,
  caption,
}: UploadInspectionPhotoParams): Promise<any> {
  if (storageDriver === "s3") {
    const mimeType = resolveUploadMimeType(fileName, file.type);
    const { uploadUrl, storageKey } = await siteInspectionApi.presignAttachment(inspectionId, {
      fileName,
      mimeType,
      sizeBytes: file.size,
    });

    const putRes = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": mimeType },
      body: file,
      credentials: "omit",
      mode: "cors",
    });

    if (!putRes.ok) {
      throw new Error(`Direct S3 upload failed (${putRes.status})`);
    }

    return siteInspectionApi.completeAttachment(inspectionId, {
      storageKey,
      fileName,
      tag,
      caption,
    });
  }

  const formData = new FormData();
  formData.append("files", file, fileName);
  const uploadedArr = await siteInspectionApi.uploadAttachments(inspectionId, formData);
  const first = Array.isArray(uploadedArr) ? uploadedArr[0] : uploadedArr;

  if (first?.id && (tag || caption)) {
    try {
      await siteInspectionApi.updateAttachment(inspectionId, first.id, { tag, caption });
    } catch {
      // Metadata tagging is best-effort after binary upload succeeds
    }
  }

  return first;
}
