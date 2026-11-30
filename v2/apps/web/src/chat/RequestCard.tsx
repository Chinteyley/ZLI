import {
  describeApproval,
  describeQuestions,
  type InputQuestion,
  type RequestChoice,
  type RequestField,
} from "@zli-v2/client-runtime";
import type { ThreadRequestProjection } from "@zli-v2/contracts";
import { type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";

import { Button, cx, IconButton } from "../ui/Button.js";
import { Icon } from "../ui/Icon.js";
import { MenuButton } from "../ui/Menu.js";
import { ProviderMark } from "../ui/ProviderMark.js";

import "./requestCard.css";

/** One open request and how to answer it, for whichever agent in the chat asked. */
export type PendingRequest = {
  request: ThreadRequestProjection;
  provider: string;
  displayName: string;
  onRespond(decision: unknown): Promise<void>;
  onAnswer(answers: Record<string, string>): Promise<void>;
};

type RequestPosition = { index: number; total: number; onPrevious(): void; onNext(): void };

/**
 * Every open request in the chat, the host's and its guests', in one card. With more than one it pages
 * through them, so two cards never stack above the message box.
 */
export function RequestPager({ requests }: { requests: readonly PendingRequest[] }) {
  const [chosen, setChosen] = useState<string>();
  // Follows the request by id, so answering one never jumps the card to another agent's mid-read.
  const found = requests.findIndex((entry) => entry.request.requestId === chosen);
  const index = found >= 0 ? found : 0;
  if (requests.length === 0) return null;
  const go = (step: number) => {
    const next = requests[(index + step + requests.length) % requests.length];
    if (next) setChosen(next.request.requestId);
  };
  // Every card stays mounted and only the current one shows, so answers typed into one survive paging away.
  return (
    <>
      {requests.map((entry, at) => (
        <div key={entry.request.requestId} hidden={at !== index}>
          <RequestCard
            {...entry}
            position={
              requests.length > 1
                ? { index: at, total: requests.length, onPrevious: () => go(-1), onNext: () => go(1) }
                : undefined
            }
          />
        </div>
      ))}
    </>
  );
}

type CardProps = PendingRequest & {
  /** Where this request sits among the open ones, when there is more than one. */
  position?: RequestPosition | undefined;
};

export function RequestCard(props: CardProps) {
  return props.request.kind === "approval" ? (
    <ApprovalCard {...props} />
  ) : (
    <QuestionCard key={props.request.requestId} {...props} />
  );
}

/** Keys typed into a field are text, never a shortcut; a menu handles its own keys. */
function ignoresShortcuts(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.nativeEvent.isComposing)
    return true;
  const target = event.target;
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest('[role="menu"]')) return true;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement)
    return true;
  return target instanceof HTMLInputElement && !["radio", "checkbox", "button", "submit"].includes(target.type);
}

function RequestHead({
  provider,
  title,
  position,
  children,
}: {
  provider: string;
  title: ReactNode;
  position: RequestPosition | undefined;
  children?: ReactNode;
}) {
  return (
    <header className="chat-request-head">
      <span className="chat-request-mark" aria-hidden="true">
        <ProviderMark provider={provider} size={11} />
      </span>
      <span className="chat-request-title">{title}</span>
      {children}
      {position ? (
        <span className="chat-request-pager">
          <IconButton
            label="Previous request"
            icon="chevronRight"
            size="xs"
            iconSize={12}
            className="chat-request-prev"
            onClick={position.onPrevious}
          />
          <span className="chat-request-count">
            {position.index + 1} of {position.total}
          </span>
          <IconButton label="Next request" icon="chevronRight" size="xs" iconSize={12} onClick={position.onNext} />
        </span>
      ) : null}
    </header>
  );
}

/**
 * The header reads as a sentence when the title is something the agent does ("Run a command"); any other title,
 * such as a tool's own name, stays as a heading in the card under a plain "asks to continue".
 */
function approvalLine(name: string, title: string): { line: string; heading?: string } {
  const allow = /^Allow (.+)$/u.exec(title);
  if (allow) return { line: `${name} wants ${allow[1]}` };
  if (/^(Run|Change|Use|Answer|Act) /u.test(title))
    return { line: `${name} wants to ${title.charAt(0).toLowerCase()}${title.slice(1)}` };
  return { line: `${name} asks to continue`, heading: title };
}

/** Codex's plain "decline" before any other refusal, so "Decline and stop" stays in the menu. */
function declineChoice(choices: readonly RequestChoice[], primary: RequestChoice | undefined) {
  const rest = choices.filter((choice) => choice !== primary);
  const decision = (choice: RequestChoice) => choice.decision as { decision?: unknown; approved?: unknown } | undefined;
  return (
    rest.find((choice) => decision(choice)?.decision === "decline") ??
    rest.find((choice) => decision(choice)?.approved === false)
  );
}

/** Short, one-line details read as chips; anything longer keeps a row of its own. */
function isChip(field: RequestField): boolean {
  return field.value.length <= 48 && !field.value.includes("\n");
}

function ApprovalCard({ request, provider, displayName, position, onRespond }: CardProps) {
  const view = useMemo(() => describeApproval(provider, request.payload), [provider, request.payload]);
  const [busy, setBusy] = useState<string>();
  const choose = async (choice: RequestChoice) => {
    if (busy) return;
    setBusy(choice.key);
    try {
      await onRespond(choice.decision);
    } finally {
      setBusy(undefined);
    }
  };

  const primary = view.choices.find((choice) => choice.tone === "primary") ?? view.choices[0];
  const decline = declineChoice(view.choices, primary);
  const others = view.choices.filter((choice) => choice !== primary && choice !== decline);

  const command = view.fields.find((field) => field.label === "Command");
  // Codex names the folder a command runs in; the same label means something else on other requests.
  const folder = command ? view.fields.find((field) => field.label === "In" && field.mono) : undefined;
  const details = view.fields.filter((field) => field !== command && field !== folder);
  const chips = details.filter(isChip);
  const rows = details.filter((field) => !isChip(field));
  const { line, heading } = approvalLine(displayName, view.title);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (ignoresShortcuts(event)) return;
    const key = event.key.toLowerCase();
    const choice = key === "y" ? primary : key === "n" ? decline : undefined;
    if (!choice) return;
    event.preventDefault();
    void choose(choice);
  };

  return (
    <section
      className="chat-request is-approval"
      aria-label="Approval request"
      aria-keyshortcuts={decline ? "Y N" : "Y"}
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      <RequestHead provider={provider} title={line} position={position}>
        <span className="chat-request-wait">
          <span className="chat-request-pulse" aria-hidden="true" />
          Waiting for you
        </span>
      </RequestHead>
      <div className="chat-request-body">
        {heading ? <p className="chat-request-heading">{heading}</p> : null}
        {command ? (
          <div className="chat-request-term">
            <span className="chat-request-term-prompt" aria-hidden="true">
              ${" "}
            </span>
            {command.value}
            {folder ? <span className="chat-request-term-folder">in {folder.value}</span> : null}
          </div>
        ) : null}
        {chips.length > 0 ? (
          <ul className="chat-request-chips">
            {chips.map((field) => (
              <li key={field.label}>
                <span className="chat-request-chip-label">{field.label}</span>
                <span className={field.mono ? "is-mono" : undefined}>{field.value}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {rows.length > 0 ? (
          <dl className="chat-request-fields">
            {rows.map((field) => (
              <div key={field.label} className="chat-request-field">
                <dt>{field.label}</dt>
                <dd className={field.mono ? "is-mono" : undefined}>{field.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <div className="chat-request-foot">
          {decline ? (
            <Button
              variant="secondary"
              className="chat-request-decline"
              aria-label={decline.label}
              aria-keyshortcuts="N"
              loading={busy === decline.key}
              disabled={busy !== undefined && busy !== decline.key}
              onClick={() => void choose(decline)}
            >
              {decline.label}
              <span className="chat-request-key" aria-hidden="true">
                N
              </span>
            </Button>
          ) : null}
          {primary ? (
            <span className={cx("chat-request-split", others.length > 0 && "has-menu")}>
              <Button
                variant="primary"
                aria-label={primary.label}
                aria-keyshortcuts="Y"
                loading={busy === primary.key}
                disabled={busy !== undefined && busy !== primary.key}
                onClick={() => void choose(primary)}
              >
                {primary.label}
                <span className="chat-request-key" aria-hidden="true">
                  Y
                </span>
              </Button>
              {others.length > 0 ? (
                <MenuButton
                  label={`More ways to ${primary.label.toLowerCase()}`}
                  icon="chevronDown"
                  variant="primary"
                  className="chat-request-more"
                  disabled={busy !== undefined}
                  items={() => [
                    {
                      id: primary.key,
                      label: primary.label === "Approve" ? "Approve once" : primary.label,
                      run: () => void choose(primary),
                    },
                    ...others.map((choice) => ({
                      id: choice.key,
                      label: choice.label,
                      tone: choice.tone === "danger" ? ("danger" as const) : undefined,
                      run: () => void choose(choice),
                    })),
                  ]}
                />
              ) : null}
            </span>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/**
 * Several questions are asked one at a time, the way a person would ask them, with a tab for each so any can be
 * revisited. Picking a choice moves on by itself; a typed answer moves on with Next or Enter. Digits pick.
 */
function QuestionCard({ request, provider, displayName, position, onAnswer }: CardProps) {
  const questions = useMemo(() => describeQuestions(request.payload), [request.payload]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  const focusedInside = useRef(false);
  const last = questions.length - 1;
  const at = Math.min(step, last);
  const current = questions[at];
  const answered = (id: string | undefined) => (id ? (answers[id] ?? "").trim().length > 0 : false);
  const complete = questions.every((question) => answered(question.id));
  const set = (id: string, value: string) => setAnswers((existing) => ({ ...existing, [id]: value }));
  const submit = async () => {
    setBusy(true);
    try {
      await onAnswer(answers);
    } finally {
      setBusy(false);
    }
  };
  const next = () => {
    if (!answered(current?.id)) return;
    if (at < last) setStep(at + 1);
    else if (complete && !busy) void submit();
  };
  const pick = (id: string, value: string) => {
    set(id, value);
    // A pick is a whole answer, so the next question follows after a beat to show the choice.
    if (at < last) window.setTimeout(() => setStep((shown) => (shown === at ? shown + 1 : shown)), 160);
  };

  // The picked row unmounts with its question; focus goes back to the card so digits keep working.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the question changes.
  useEffect(() => {
    if (focusedInside.current && document.activeElement === document.body)
      cardRef.current?.focus({ preventScroll: true });
  }, [at]);

  if (!current) return null;

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Enter") {
      if (event.defaultPrevented || event.nativeEvent.isComposing || event.shiftKey) return;
      const target = event.target;
      if (target instanceof HTMLButtonElement || target instanceof HTMLTextAreaElement) return;
      event.preventDefault();
      next();
      return;
    }
    if (ignoresShortcuts(event) || !/^[1-9]$/u.test(event.key)) return;
    const option = current.options[Number(event.key) - 1];
    if (!option) return;
    event.preventDefault();
    pick(current.id, option.label);
  };

  const sendLabel = questions.length > 1 ? "Send answers" : "Send answer";
  const nextLabel = at < last ? "Next" : sendLabel;
  const count = `${at + 1} of ${questions.length}`;
  const eyebrow =
    questions.length > 1 ? (current.header ? `${current.header} · ${count}` : `Question ${count}`) : current.header;

  return (
    <section
      ref={cardRef}
      className="chat-request is-question"
      aria-label="Input request"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onFocus={() => {
        focusedInside.current = true;
      }}
      onBlur={(event) => {
        if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget))
          focusedInside.current = false;
      }}
    >
      <RequestHead provider={provider} title={`${displayName} has a question`} position={position}>
        {questions.length > 1 ? (
          <span className="chat-request-tabs" role="tablist" aria-label="Questions">
            {questions.map((question, index) => (
              <button
                key={question.id}
                type="button"
                role="tab"
                aria-selected={index === at}
                className={cx("chat-request-tab", answered(question.id) && "is-done")}
                onClick={() => setStep(index)}
              >
                <span className="chat-request-tab-mark" aria-hidden="true">
                  <Icon name="check" size={9} />
                </span>
                {question.header ?? `Question ${index + 1}`}
              </button>
            ))}
          </span>
        ) : null}
      </RequestHead>
      <form
        className="chat-request-body chat-request-form"
        onSubmit={(event) => {
          event.preventDefault();
          next();
        }}
      >
        {/* Keyed by question, so each step slides in. */}
        <Question
          key={current.id}
          question={current}
          eyebrow={eyebrow}
          value={answers[current.id] ?? ""}
          onChange={set}
          onPick={pick}
        />
        <div className="chat-request-foot">
          {current.options.length > 0 ? (
            <span className="chat-request-hint" aria-hidden="true">
              {current.options.length > 3 ? (
                <>
                  <span className="chat-request-key">1</span>–
                  <span className="chat-request-key">{Math.min(current.options.length, 9)}</span>
                </>
              ) : (
                current.options.map((option, index) => (
                  <span key={option.label} className="chat-request-key">
                    {index + 1}
                  </span>
                ))
              )}{" "}
              to pick
            </span>
          ) : (
            <span className="chat-request-hint" />
          )}
          {at > 0 ? (
            <Button type="button" variant="ghost" onClick={() => setStep(at - 1)}>
              Back
            </Button>
          ) : null}
          <Button
            type="submit"
            variant="primary"
            aria-label={nextLabel}
            loading={busy && at === last}
            disabled={at < last ? !answered(current.id) : !complete}
          >
            {nextLabel}
            <span className="chat-request-key" aria-hidden="true">
              ↵
            </span>
          </Button>
        </div>
      </form>
    </section>
  );
}

function Question({
  question,
  eyebrow,
  value,
  onChange,
  onPick,
}: {
  question: InputQuestion;
  eyebrow: string | undefined;
  value: string;
  onChange(id: string, value: string): void;
  /** A choice was picked, as opposed to typed. */
  onPick(id: string, value: string): void;
}) {
  const picked = question.options.some((option) => option.label === value);
  const inputId = `request-answer-${question.id}`;
  return (
    <fieldset className="chat-request-question">
      <legend>
        {eyebrow && eyebrow !== question.question ? (
          <span className="chat-request-question-header">{eyebrow}</span>
        ) : null}
        <span className="chat-request-question-title">{question.question}</span>
      </legend>
      {question.options.length > 0 ? (
        <div className="chat-request-options">
          {question.options.map((option, index) => (
            <label key={option.label} className={cx("chat-request-option", value === option.label && "is-picked")}>
              <input
                className="sr-only"
                type="radio"
                name={inputId}
                checked={value === option.label}
                onChange={() => onPick(question.id, option.label)}
              />
              {index < 9 ? (
                <span className="chat-request-key" aria-hidden="true">
                  {index + 1}
                </span>
              ) : null}
              <span className="chat-request-option-text">
                <span className="chat-request-option-label">{option.label}</span>
                {option.description ? <span className="chat-request-option-detail">{option.description}</span> : null}
              </span>
              <span className="chat-request-option-check" aria-hidden="true">
                <Icon name="check" size={11} />
              </span>
            </label>
          ))}
        </div>
      ) : null}
      {question.allowOther ? (
        <label className="chat-request-other">
          <Icon name="pencil" size={14} />
          <input
            id={inputId}
            type={question.secret ? "password" : "text"}
            autoComplete="off"
            aria-label={question.options.length > 0 ? `${question.question}, other answer` : question.question}
            placeholder={question.options.length > 0 ? "Or type your own answer" : "Your answer"}
            value={picked ? "" : value}
            onChange={(event) => onChange(question.id, event.target.value)}
          />
        </label>
      ) : null}
    </fieldset>
  );
}
