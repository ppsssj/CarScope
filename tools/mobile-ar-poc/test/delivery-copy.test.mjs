// The completion screen must not contradict itself in any delivery state (title line, four steps, status line).
import test from "node:test";
import assert from "node:assert/strict";
import { RETRYABLE, STOPPED, completionBody, deliveryNote, deliverySteps } from "../src/delivery-copy.mjs";
import { MobileSync, SYNC_TEXT } from "../../inspection-sync-poc/public/mobile-sync.mjs";

const snapshot = (display, received) => ({ display, received, message: SYNC_TEXT[display] });
// SENT and ACCEPTED imply a receipt, NOT_SENT and SENDING imply none. Failures and stops happen on both sides of it.
const STATES = [
  ["NOT_SENT", false], ["SENDING", false], ["SENT", true], ["ACCEPTED", true],
  ...[...RETRYABLE, ...STOPPED].flatMap((d) => [[d, false], [d, true]]),
].map(([d, r]) => snapshot(d, r));
const said = (s, valid = true) => [completionBody(s, valid), deliveryNote(s), ...deliverySteps(s).map((x) => x.text)].join("\n");

test("every state the transport can show is covered", () => {
  const covered = new Set(STATES.map((s) => s.display));
  const connection = ["INVITED", "CLAIMING", "CLAIMED"]; // connection texts, never a delivery display
  assert.deepEqual(Object.keys(SYNC_TEXT).filter((k) => !covered.has(k)).sort(), connection.sort());
});

test("after a server receipt nothing says the result is only on the phone or was not sent", () => {
  for (const s of STATES.filter((x) => x.received)) {
    assert.doesNotMatch(said(s), /휴대폰에만|보내지 못했어요|보냈는지 확인하지 못했어요|아직 보내지 않았어요|전송을 끝내지 못했어요/, s.display);
    assert.deepEqual(deliverySteps(s).slice(1, 3).map((x) => x.tone), ["done", "done"], s.display);
  }
});

test("without a receipt nothing says the server or the vehicle took it", () => {
  for (const s of STATES.filter((x) => !x.received))
    assert.doesNotMatch(said(s), /서버가 결과를 접수했어요|접수돼 있으니|^결과를 보냈|저장했어요/m, s.display);
  // REJECTED_CONFLICT says that another result was already sent; that is not a claim about this one.
});

test("only ACCEPTED says the vehicle app stored it", () => {
  for (const s of STATES)
    assert.equal(/차량 앱이 (결과를 )?받아 점검 이력에 저장했어요/.test(said(s)), s.display === "ACCEPTED", `${s.display} ${s.received}`);
});

test("a stopped connection never says it is still waiting for the vehicle app", () => {
  for (const s of STATES.filter((x) => STOPPED.includes(x.display))) {
    assert.doesNotMatch(said(s), /기다리고 있어요|받으면 아래에/, `${s.display} ${s.received}`);
    assert.equal(deliverySteps(s)[3].tone, s.received ? "error" : "waiting", `${s.display} ${s.received}`);
  }
});

test("an invalid record or a local inspection does not point at a send button that is not there", () => {
  for (const s of STATES) assert.equal(completionBody(s, false), "이 기록은 차량으로 보낼 수 없어요.");
  assert.equal(completionBody(null, true), "이 기록은 이 화면에서만 볼 수 있어요.");
});

test("a lost response is reported as uncertain, not as not sent", () => {
  const s = snapshot("FAILED_NETWORK", false);
  assert.doesNotMatch(said(s), /보내지 못했어요/);
  assert.match(completionBody(s, true), /확인하지 못했어요/);
});

test("a status check that fails before the first send does not claim that a send was tried", async () => {
  const client = {
    paired: false,
    async claim() { this.paired = true; return { ok: true }; },
    async status() { return { ok: false, outcome: "FAILED_NETWORK" }; },
    dispose() { this.paired = false; },
  };
  const sync = new MobileSync({ invite: "x", client, schedule: () => 0, unschedule: () => {} });
  await sync.claim();
  await sync.refresh();
  assert.deepEqual([sync.snapshot.display, sync.snapshot.received], ["FAILED_NETWORK", false]);
  assert.doesNotMatch(completionBody(sync.snapshot, true), /보냈|다시 보낼/);
});
