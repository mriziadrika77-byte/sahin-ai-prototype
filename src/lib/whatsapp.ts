import { WhatsAppProvider } from "./liveStore";

const GRAPH_API_VERSION = "v21.0";

export async function sendMetaWhatsAppText(
  to: string,
  body: string
): Promise<{ ok: boolean; simulated?: boolean; error?: string }> {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (!token || !phoneNumberId) {
    console.info(`[Sahin AI Meta Simulation] To: ${to} | Message: ${body}`);
    return { ok: true, simulated: true };
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/${GRAPH_API_VERSION}/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to,
          type: "text",
          text: { body },
        }),
      }
    );

    if (!res.ok) {
      return { ok: false, error: await res.text() };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unknown error",
    };
  }
}

export async function sendFonnteWhatsAppText(
  to: string,
  body: string
): Promise<{ ok: boolean; simulated?: boolean; error?: string }> {
  const token = process.env.FONNTE_TOKEN;
  if (!token) {
    console.info(`[Sahin AI Fonnte Simulation] To: ${to} | Message: ${body}`);
    return { ok: true, simulated: true };
  }

  try {
    const formData = new URLSearchParams();
    formData.append("target", to);
    formData.append("message", body);

    const res = await fetch("https://api.fonnte.com/send", {
      method: "POST",
      headers: {
        Authorization: token,
      },
      body: formData,
    });

    if (!res.ok) {
      return { ok: false, error: await res.text() };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unknown error",
    };
  }
}

export async function sendWhatsAppReply(
  provider: WhatsAppProvider,
  to: string,
  body: string
) {
  if (provider === "fonnte") {
    return sendFonnteWhatsAppText(to, body);
  }
  return sendMetaWhatsAppText(to, body);
}

export async function downloadWhatsAppMedia(mediaId: string): Promise<{
  buffer: Buffer;
  mimeType: string;
} | null> {
  const token = process.env.WHATSAPP_TOKEN;
  if (!token) return null;

  const metaRes = await fetch(
    `https://graph.facebook.com/${GRAPH_API_VERSION}/${mediaId}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!metaRes.ok) return null;

  const meta = (await metaRes.json()) as { url?: string; mime_type?: string };
  if (!meta.url) return null;

  const fileRes = await fetch(meta.url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!fileRes.ok) return null;

  const arrayBuffer = await fileRes.arrayBuffer();
  return {
    buffer: Buffer.from(arrayBuffer),
    mimeType: meta.mime_type || "image/jpeg",
  };
}

export async function downloadImageFromUrl(url: string): Promise<{
  buffer: Buffer;
  mimeType: string;
} | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const arrayBuffer = await res.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuffer),
      mimeType: res.headers.get("content-type") || "image/jpeg",
    };
  } catch {
    return null;
  }
}
