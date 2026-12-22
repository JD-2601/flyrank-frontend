// @vitest-environment jsdom
import "./setup-dom";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import RichText from "@/components/RichText";
import ToolCard from "@/components/ToolCard";

// Builds a getPageMeta tool part in any state. Cast because tests only need the fields the UI reads.
const part = (fields: object) => ({ type: "tool-getPageMeta", toolCallId: "t1", ...fields }) as never;
const input = { url: "https://github.com/about" };

describe("RichText (message renderer)", () => {
  it("renders **bold** as strong text", () => {
    render(<RichText text="This is **important** news" streaming={false} />);
    expect(screen.getByText("important").tagName).toBe("STRONG");
  });

  it("renders `inline code` as code", () => {
    render(<RichText text="Run `npm test` now" streaming={false} />);
    expect(screen.getByText("npm test").tagName).toBe("CODE");
  });

  it("renders a fenced block as a preformatted code block", () => {
    render(<RichText text={"Here you go:\n```ts\nconst a = 1;\n```"} streaming={false} />);
    expect(screen.getByText("const a = 1;").closest("pre")).not.toBeNull();
  });

  it("while streaming, hides an unfinished ** marker instead of showing stray asterisks", () => {
    const { container } = render(<RichText text="Hello **wor" streaming />);
    expect(container).toHaveTextContent("Hello wor");
    expect(container).not.toHaveTextContent("**");
  });
});

describe("ToolCard (tool-result component)", () => {
  it("input-streaming: says it is preparing a check", () => {
    render(<ToolCard part={part({ state: "input-streaming", input: {} })} live />);
    expect(screen.getByRole("status", { name: "Preparing a page check" })).toBeInTheDocument();
  });

  it("input-available: shows which site is being read", () => {
    render(<ToolCard part={part({ state: "input-available", input })} live />);
    expect(screen.getByRole("status", { name: "Reading the page" })).toBeInTheDocument();
    expect(screen.getByText("Reading github.com")).toBeInTheDocument();
  });

  it("output-available: shows a report with score, progress label and each check", () => {
    const output = {
      finalUrl: "https://github.com/about",
      title: "About GitHub",
      passed: 2,
      total: 3,
      checks: [
        { id: "title", label: "Title tag", ok: true, detail: "Present" },
        { id: "desc", label: "Meta description", ok: true, detail: "Present" },
        { id: "og", label: "Open Graph image", ok: false, detail: "Missing" },
      ],
    };
    render(<ToolCard part={part({ state: "output-available", input, output })} live={false} />);
    expect(screen.getByRole("region", { name: "Page meta check" })).toBeInTheDocument();
    expect(screen.getByText("About GitHub")).toBeInTheDocument();
    expect(screen.getByText("2/3 passed")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "2 of 3 checks passed" })).toBeInTheDocument();
    expect(screen.getByText("Open Graph image")).toBeInTheDocument();
  });

  it("output-error: shows a designed error with the reason and a next step", () => {
    render(
      <ToolCard
        part={part({ state: "output-error", input: { url: "http://localhost:3000" }, errorText: "Blocked on purpose." })}
        live={false}
      />,
    );
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Could not read that page");
    expect(alert).toHaveTextContent("Blocked on purpose.");
    expect(alert).toHaveTextContent(/try a public address/i);
  });

  it("a call that never finished (Stop pressed) shows 'stopped', not a spinner forever", () => {
    render(<ToolCard part={part({ state: "input-available", input })} live={false} />);
    expect(screen.getByText("Stopped before the page was read")).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "Reading the page" })).not.toBeInTheDocument();
  });
});