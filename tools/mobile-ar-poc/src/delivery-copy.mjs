// What the completion screen says about sending a result to the vehicle.
// Pure functions of the MobileSync snapshot, so every state can be checked in Node without a browser.
//
// `display` alone is not enough. A status check can fail after the server took the result: `received` stays true
// while `display` becomes FAILED_NETWORK. Text chosen only from `display` then says "not sent" about a sent result.

export const RETRYABLE = Object.freeze(["FAILED_NETWORK", "FAILED_TIMEOUT", "RATE_LIMITED"]);
export const STOPPED = Object.freeze([
  "CANCELLED",
  "REJECTED_EXPIRED",
  "REJECTED_CLOSED",
  "REJECTED_CONFLICT",
  "REJECTED_INVALID",
  "REJECTED_UNAUTHORIZED",
]);

/** @typedef {"done" | "active" | "waiting" | "error"} Tone */
/** @typedef {{ display: string, received: boolean, message: string }} DeliverySnapshot */

/**
 * The four facts stay separate: the person completed it, the phone sent it, the server took it, the vehicle app
 * took it. A server receipt never reads as a vehicle receipt; failures say what is uncertain.
 * @param {DeliverySnapshot} sync
 * @returns {{ title: string, tone: Tone, text: string }[]}
 */
export function deliverySteps(sync) {
  const failed = RETRYABLE.includes(sync.display),
    stopped = STOPPED.includes(sync.display);
  /** @type {[Tone, string]} */
  const send = sync.received
    ? ["done", "결과를 보냈어요."]
    : sync.display === "SENDING"
      ? ["active", "보내고 있어요."]
      : failed
        ? ["error", "전송을 확인하지 못했어요. 같은 결과로 다시 보낼 수 있어요."]
        : stopped
          ? ["error", "이 연결로는 더 보낼 수 없어요."]
          : ["waiting", "아직 보내지 않았어요."];
  /** @type {[Tone, string]} */
  const server = sync.received
    ? ["done", "서버가 결과를 접수했어요."]
    : ["waiting", "서버 접수를 확인하기 전이에요."];
  /** @type {[Tone, string]} */
  const vehicle =
    sync.display === "ACCEPTED"
      ? ["done", "차량 앱이 받아 점검 이력에 저장했어요."]
      : !sync.received
        ? ["waiting", "차량 앱 수신 전이에요."]
        : sync.display === "CANCELLED"
          ? ["error", "차량에서 점검을 취소했어요."]
          : stopped
            ? ["error", "차량 앱이 받았는지 확인하지 못했어요."]
            : ["active", "차량 앱이 받기를 기다리고 있어요."];
  return [
    { title: "점검 확정", tone: "done", text: "직접 고른 내용으로 기록했어요." },
    { title: "서버로 보내기", tone: send[0], text: send[1] },
    { title: "서버 접수", tone: server[0], text: server[1] },
    { title: "차량 앱 수신", tone: vehicle[0], text: vehicle[1] },
  ];
}

/**
 * The line under the title.
 * @param {DeliverySnapshot | null} sync null: this inspection was not opened from a vehicle QR
 * @param {boolean} recordValid false: the record failed validation, so there is no send button
 */
export function completionBody(sync, recordValid) {
  if (!sync) return "이 기록은 이 화면에서만 볼 수 있어요.";
  if (!recordValid) return "이 기록은 차량으로 보낼 수 없어요.";
  if (sync.display === "ACCEPTED") return "차량 앱이 결과를 받아 점검 이력에 저장했어요.";
  const stopped = STOPPED.includes(sync.display);
  if (sync.received)
    return sync.display === "CANCELLED"
      ? "결과를 보냈지만 차량에서 점검을 취소했어요."
      : stopped
        ? "결과를 보냈지만 차량 앱이 받았는지는 확인하지 못했어요."
        : "서버가 결과를 접수했어요. 차량 앱이 받으면 아래에 표시돼요.";
  if (sync.display === "SENDING") return "차량으로 결과를 보내고 있어요.";
  if (RETRYABLE.includes(sync.display))
    // Also reached when a status check fails before the first send, so it does not claim that a send was tried.
    return "서버가 접수했는지 확인하지 못했어요. 연결을 확인하고 아래 버튼을 눌러 주세요.";
  if (stopped) return "이 연결로는 결과를 보낼 수 없어요. 차량에서 QR을 다시 만들어 주세요.";
  return "기록은 아직 이 휴대폰에만 있어요. 차량에 보내려면 아래 버튼을 눌러 주세요.";
}

/**
 * The status line under the four steps: the transport's own message, except where that message would claim more
 * than the phone knows.
 * @param {DeliverySnapshot} sync
 */
export function deliveryNote(sync) {
  if (sync.received && RETRYABLE.includes(sync.display))
    return "차량 앱의 수신 상태를 확인하지 못했어요. 결과는 서버에 접수돼 있으니 잠시 후 다시 확인해 주세요.";
  if (sync.received && sync.display === "REJECTED_INVALID")
    return "서버의 접수 기록이 보낸 결과와 맞는지 확인하지 못했어요. 차량에서 QR을 다시 만들어 주세요.";
  // The request can reach the server and only the response get lost, so this must not say it was not sent.
  if (sync.display === "FAILED_NETWORK")
    return "서버의 응답을 받지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.";
  return sync.message;
}
