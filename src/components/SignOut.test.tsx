// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ signOut: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ createBrowserSupabase: () => ({ auth: { signOut: h.signOut } }) }));
import { SignOut } from "./SignOut";

const go = vi.fn();
const click = () => act(async () => void fireEvent.click(screen.getByRole("button", { name: "Sign out" })));

beforeEach(() => {
  go.mockReset();
  h.signOut.mockReset().mockResolvedValue({ error: null });
  localStorage.clear();
  localStorage.setItem("gauge:sidebar-open", "[]");
  localStorage.setItem("gauge:tab:x", "1");
  localStorage.setItem("other", "keep");
  render(<SignOut go={go} />);
});
afterEach(cleanup);

describe("Sign out", () => {
  it("signs out this browser only, forgets its saved layout, and loads the login screen afresh", async () => {
    await click();
    expect(h.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(Object.keys(localStorage)).toEqual(["other"]);
    expect(go).toHaveBeenCalledWith("/login");
  });
  it.each([
    ["answers with an error", () => h.signOut.mockResolvedValue({ error: new Error("x") })],
    ["can't be reached", () => h.signOut.mockRejectedValue(new Error("x"))],
  ])("stays put and says so when Supabase %s", async (_, fail) => {
    fail();
    await click();
    expect(screen.getByRole("alert").textContent).toBe("Couldn’t sign out. Try again.");
    expect(go).not.toHaveBeenCalled();
    expect(localStorage.getItem("gauge:tab:x")).toBe("1");
  });
});
