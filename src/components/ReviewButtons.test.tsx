// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

let finish: () => void = () => {};
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/actions", () => {
  const slow = () => new Promise((r) => (finish = () => r({ ok: true, data: undefined })));
  return { acceptLinkAction: vi.fn(slow), acceptPageAction: vi.fn(slow), rejectLinkAction: vi.fn(slow), rejectPageAction: vi.fn(slow) };
});
import { AcceptAll, ReviewBusyProvider, ReviewButtons } from "./ReviewButtons";

afterEach(cleanup);

describe("Review buttons", () => {
  it("lock every row while Accept all runs, so two saves of one page can't race", async () => {
    render(
      <ReviewBusyProvider>
        <AcceptAll links={["a"]} pages={[]} />
        <ReviewButtons kind="link" id="b" />
      </ReviewBusyProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Accept all" }));
    expect(screen.getByRole("button", { name: "✓ Accept" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "✕ Reject" })).toHaveProperty("disabled", true);
    await act(async () => finish());
    expect(screen.getByRole("button", { name: "✓ Accept" })).toHaveProperty("disabled", false);
  });

  it("lock the other rows while one row is being accepted", async () => {
    render(
      <ReviewBusyProvider>
        <ReviewButtons kind="link" id="a" />
        <ReviewButtons kind="link" id="b" />
      </ReviewBusyProvider>,
    );
    fireEvent.click(screen.getAllByRole("button", { name: "✓ Accept" })[0]);
    for (const b of screen.getAllByRole("button", { name: "✓ Accept" })) expect(b).toHaveProperty("disabled", true);
    await act(async () => finish());
  });
});
