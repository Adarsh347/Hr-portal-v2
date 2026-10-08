function getFilename(contentDisposition, fallback) {
  const encodedMatch = contentDisposition?.match(/filename\*=UTF-8''([^;]+)/i);
  const quotedMatch = contentDisposition?.match(/filename="([^"]+)"/i);
  const plainMatch = contentDisposition?.match(/filename=([^;]+)/i);
  const rawFilename = encodedMatch
    ? decodeURIComponent(encodedMatch[1])
    : quotedMatch?.[1] || plainMatch?.[1]?.trim();

  if (!rawFilename) return fallback;

  return rawFilename
    .replace(/[\\/]/g, "_")
    .replace(/[\u0000-\u001f\u007f]/g, "");
}

export function downloadBlobResponse(response, fallbackFilename) {
  const filename = getFilename(
    response.headers?.["content-disposition"],
    fallbackFilename
  );
  const blob = response.data instanceof Blob
    ? response.data
    : new Blob([response.data], { type: "application/pdf" });
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 0);
}

export function getPdfDownloadError(statusCode) {
  if (statusCode === 403) {
    return "You do not have permission to download this Estimate PDF.";
  }
  if (statusCode === 404) {
    return "This Estimate PDF could not be found.";
  }
  return "Unable to download the Estimate PDF. Please try again.";
}
