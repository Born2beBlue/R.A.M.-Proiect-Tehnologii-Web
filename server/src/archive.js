import { Op } from "sequelize";
import { Answer, ArchiveDelivery, Inspection } from "./models.js";

export const MAX_ATTEMPTS = 5;
export const backoffMs = (attempts) => Math.min(1000 * 2 ** (attempts - 1), 30_000);

async function deliver(delivery, { url, timeoutMs, now }) {
  const [claimed] = await ArchiveDelivery.update(
    { status: "SENDING", attempts: delivery.attempts + 1 },
    { where: { id: delivery.id, status: "PENDING" } },
  );
  if (!claimed) return;
  const attempts = delivery.attempts + 1;
  const save = (values) => ArchiveDelivery.update(values, { where: { id: delivery.id } });
  const inspection = await Inspection.findByPk(delivery.inspectionId, { include: Answer });
  let retryable = true;
  let waitMs = backoffMs(attempts);
  let lastError;
  try {
    const response = await fetch(`${url}/records`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": inspection.id },
      body: JSON.stringify({
        inspectionId: inspection.id,
        site: inspection.site,
        answers: inspection.Answers.map(({ itemId, value }) => ({ itemId, value })),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.ok) {
      const { externalId } = await response.json();
      if (externalId) {
        return save({ status: "DELIVERED", externalId, lastError: null });
      }
      lastError = "INVALID_RESPONSE";
    } else {
      lastError = `HTTP_${response.status}`;
      retryable = response.status >= 500 || response.status === 429 || response.status === 408;
      const retryAfter = Number(response.headers.get("retry-after"));
      if (retryAfter > 0) waitMs = retryAfter * 1000;
    }
  } catch (error) {
    lastError = error.name === "TimeoutError" ? "TIMEOUT" : "NETWORK_ERROR";
  }
  const failed = !retryable || attempts >= MAX_ATTEMPTS;
  await save({
    status: failed ? "FAILED" : "PENDING",
    lastError,
    nextAttemptAt: new Date(now.getTime() + waitMs),
  });
}

export async function processDue({
  url = process.env.ARCHIVE_URL ?? "http://localhost:4000",
  timeoutMs = 3000,
  now = new Date(),
} = {}) {
  const due = await ArchiveDelivery.findAll({
    where: { status: "PENDING", nextAttemptAt: { [Op.lte]: now } },
    limit: 10,
  });
  for (const delivery of due) await deliver(delivery, { url, timeoutMs, now });
}

// După o oprire bruscă, trimiterile neterminate se reiau; cheia de idempotență previne dublarea.
export const recoverInterrupted = () =>
  ArchiveDelivery.update({ status: "PENDING" }, { where: { status: "SENDING" } });

export function startArchiveWorker(intervalMs = 1000) {
  const tick = async () => {
    try {
      await processDue();
    } catch (error) {
      console.error("Worker arhivare:", error.message);
    }
    setTimeout(tick, intervalMs);
  };
  tick();
}
