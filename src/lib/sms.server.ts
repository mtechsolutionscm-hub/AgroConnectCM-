// Optional SMS via Twilio connector. No-op when the connector isn't linked.
// Called from server functions after status changes.

const GATEWAY_URL = "https://connector-gateway.lovable.dev/twilio";

export async function sendOrderSms(to: string | null | undefined, message: string): Promise<{ sent: boolean; reason?: string }> {
  if (!to) return { sent: false, reason: "no_phone" };
  const lovable = process.env.LOVABLE_API_KEY;
  const twilio = process.env.TWILIO_API_KEY;
  const from = process.env.TWILIO_FROM_NUMBER;
  if (!lovable || !twilio || !from) return { sent: false, reason: "not_configured" };

  try {
    const res = await fetch(`${GATEWAY_URL}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${lovable}`,
        "X-Connection-Api-Key": twilio,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ To: to, From: from, Body: message }),
    });
    if (!res.ok) {
      console.error("Twilio SMS failed", res.status, await res.text().catch(() => ""));
      return { sent: false, reason: `http_${res.status}` };
    }
    return { sent: true };
  } catch (e: any) {
    console.error("Twilio SMS error", e?.message);
    return { sent: false, reason: "exception" };
  }
}
