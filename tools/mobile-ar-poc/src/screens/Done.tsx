import { Button } from "@astryxdesign/core/Button";
import { transport, type SyncSnapshot } from "../session";
import { Dock, Heading, Section } from "../ui/kit";
import { Guide } from "../Guide";
import { Outcome } from "./Review";
import type { StepProps } from "./types";
import {
  RETRYABLE,
  STOPPED,
  completionBody,
  deliveryNote,
  deliverySteps,
} from "../delivery-copy.mjs";

type Tone = "done" | "active" | "waiting" | "error";

const TONE_LABEL: Record<Tone, string> = {
  done: "완료",
  active: "진행 중",
  waiting: "대기",
  error: "확인 필요",
};

function Delivery({ sync }: { sync: SyncSnapshot }) {
  const problem =
    RETRYABLE.includes(sync.display) || STOPPED.includes(sync.display);
  return (
    <Section id="delivery-title" title="차량에 보내기" className="cb-delivery">
      <ol className="cb-timeline">
        {deliverySteps(sync).map((s) => (
          <li key={s.title} data-tone={s.tone}>
            <span className="cb-timeline-dot" aria-hidden="true" />
            <span className="cb-row-text">
              <strong>
                {s.title}
                <span className="cb-sr"> · {TONE_LABEL[s.tone]}</span>
              </strong>
              <span>{s.text}</span>
            </span>
          </li>
        ))}
      </ol>
      <p
        role="status"
        className={problem ? "cb-note cb-note-caution" : "cb-note"}
        data-sync-state={sync.display}
      >
        {deliveryNote(sync)}
      </p>
      <p className="cb-caption">
        차량 앱의 자동 접수는 소유자의 승인이나 차량 안전 판정이 아니에요. AVD의
        이력은 실제 제조사 검증 차량 이력이 아니에요.
      </p>
    </Section>
  );
}

/** Step 4b: the immutable record, then a separate, explicit send. */
export function Done(
  p: StepProps & {
    sync: SyncSnapshot | null;
    recordValid: boolean;
    resultStatus: string;
    restart: () => void;
  },
) {
  const { sync, recordValid, state, profile, taskId } = p;
  const retry = !!sync && RETRYABLE.includes(sync.display);
  return (
    <>
      <Heading
        headingRef={p.headingRef}
        eyebrow="4단계 · 기록 완료"
        title="점검을 기록했어요"
        body={completionBody(sync, recordValid)}
      />
      <Outcome status={p.resultStatus} label="사용자 보고" />
      {state.record?.completedAt && (
        <p className="cb-caption">
          기록한 시각 ·{" "}
          {new Date(state.record.completedAt).toLocaleString("ko-KR")}
        </p>
      )}
      {!recordValid ? (
        <p role="alert" className="cb-note cb-note-danger">
          결과 데이터 검증에 실패해 보내지 않았어요. 새 점검을 시작해 주세요.
        </p>
      ) : sync ? (
        <Delivery sync={sync} />
      ) : (
        <Section id="local-title" title="차량에 보내려면" tone="quiet">
          <p className="cb-body-sm">
            이 점검은 차량에 연결되지 않았어요. 차에서 새 QR을 만들어 열면
            점검과 차량 전송이 연결돼요.
          </p>
        </Section>
      )}
      <p className="cb-note">
        {profile?.followup ??
          "확인하지 못한 부분이나 이상이 의심되는 부분은 제조사 서비스에 문의해 주세요."}
      </p>
      <details className="cb-disclosure">
        <summary>부품 안내 다시 보기</summary>
        <Guide taskId={taskId} />
      </details>
      <Dock>
        {sync && recordValid && !sync.received ? (
          <>
            <Button
              label={retry ? "같은 결과 다시 보내기" : "차량으로 결과 보내기"}
              variant="primary"
              size="lg"
              width="100%"
              isDisabled={!sync.canSend}
              isLoading={sync.display === "SENDING"}
              onClick={() => void transport?.send()}
            />
            <Button
              label="수신 상태 다시 확인"
              variant="ghost"
              size="lg"
              width="100%"
              isDisabled={!sync.canRefresh}
              onClick={() => void transport?.refresh()}
            />
          </>
        ) : sync && sync.received && sync.display !== "ACCEPTED" && sync.canRefresh ? (
          <>
            <Button
              label="수신 상태 다시 확인"
              variant="primary"
              size="lg"
              width="100%"
              onClick={() => void transport?.refresh()}
            />
            <Button
              label="연결 종료하고 홈으로"
              variant="ghost"
              size="lg"
              width="100%"
              onClick={p.restart}
            />
          </>
        ) : (
          <>
            <Button
              label={transport ? "연결 종료하고 홈으로" : "새 점검 시작"}
              variant="primary"
              size="lg"
              width="100%"
              onClick={p.restart}
            />
            <Button
              label="다른 부품 살펴보기"
              href="/"
              variant="ghost"
              size="lg"
              width="100%"
            />
          </>
        )}
      </Dock>
    </>
  );
}
