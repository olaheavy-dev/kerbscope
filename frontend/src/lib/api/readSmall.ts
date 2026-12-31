/** The body, or nothing as soon as it is too large. It need not say its length. */
export async function readSmall(request: Request, most: number): Promise<string | undefined> {
  if (Number(request.headers.get("content-length")) > most) return;
  const reader = request.body?.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for (let part = await reader?.read(); part?.value; part = await reader?.read()) {
    size += part.value.byteLength;
    if (size > most) {
      // Not awaited: a caller could keep it waiting.
      void reader?.cancel().catch(() => {});
      return;
    }
    text += decoder.decode(part.value, { stream: true });
  }
  return text;
}
