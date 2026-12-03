import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import App from "@/App";
vi.mock("maplibre-gl", () => ({ default: {} }));

it("switches the login page to dark mode and remembers the selection", async () => {
  window.history.replaceState({}, "", "/login");
  render(<App />);
  await waitFor(() => expect(document.documentElement).toHaveClass("light"));
  fireEvent.keyDown(screen.getByRole("button", { name: "Toggle theme" }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Dark" }));
  await waitFor(() => expect(document.documentElement).toHaveClass("dark"));
  expect(localStorage.getItem("inventory-theme")).toBe("dark");
});
