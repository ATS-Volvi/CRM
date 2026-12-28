import React, { useEffect, useState } from "react";
import { Camera } from "lucide-react";
import { apiClient } from "../../lib/apiClient";

export interface MobilePreviewPhoto {
  inspectionId?: string;
  attachmentId?: string;
  blob?: Blob;
  fileName: string;
  tag?: string;
  latitude?: number | null;
  longitude?: number | null;
  takenAt?: string | null;
  isOffline?: boolean;
}

export function MobileAttachmentThumbnail({
  inspectionId,
  attachmentId,
  blob,
  fileName,
  className = "w-full h-full object-cover",
}: {
  inspectionId?: string;
  attachmentId?: string;
  blob?: Blob;
  fileName: string;
  className?: string;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [hasError, setHasError] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    if (blob) {
      createdUrl = URL.createObjectURL(blob);
      setBlobUrl(createdUrl);
      setLoading(false);
      return () => {
        if (createdUrl) URL.revokeObjectURL(createdUrl);
      };
    }

    if (!inspectionId || !attachmentId) {
      setLoading(false);
      return;
    }

    async function fetchAttachmentBlob() {
      try {
        setLoading(true);
        setHasError(false);
        const res = await apiClient(
          `/api/v1/site-inspections/${inspectionId}/attachments/${attachmentId}/file`,
          { headers: { Accept: "application/json, image/*, */*" } }
        );

        if (!res.ok) {
          if (active) setHasError(true);
          return;
        }

        const contentType = res.headers.get("content-type") || "";
        let finalBlob: Blob;

        if (contentType.includes("application/json")) {
          const data = await res.json();
          const s3Res = await fetch(data.url);
          if (!s3Res.ok) {
            if (active) setHasError(true);
            return;
          }
          finalBlob = await s3Res.blob();
        } else {
          finalBlob = await res.blob();
        }

        if (active) {
          createdUrl = URL.createObjectURL(finalBlob);
          setBlobUrl(createdUrl);
        }
      } catch {
        if (active) setHasError(true);
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchAttachmentBlob();

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [inspectionId, attachmentId, blob]);

  if (hasError) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#0B2B26] text-[#DAF1DE] p-1 text-center">
        <Camera className="w-5 h-5 opacity-60 mb-1" />
        <span className="text-[9px] font-mono truncate max-w-full">Preview</span>
      </div>
    );
  }

  if (loading || !blobUrl) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#163832] animate-pulse">
        <Camera className="w-5 h-5 text-[#DAF1DE]/70" />
      </div>
    );
  }

  return (
    <img src={blobUrl} alt={fileName} className={className} onError={() => setHasError(true)} />
  );
}
