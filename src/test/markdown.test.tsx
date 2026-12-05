import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MarkdownContent } from "@/components/ui/MarkdownContent";
import { formatEventDateRange } from "@/lib/eventDate";

describe("MarkdownContent", () => {
  it("renders bold, italic, nested formatting, links, headings, and lists without hanging", () => {
    const md = [
      "# Titolo Evento",
      "",
      "Testo con **grassetto**, *corsivo*, ***misto***, ~~barrato~~ e `codice`.",
      "",
      "**Grassetto con *corsivo* dentro** e [link esterno](https://example.com) e [sicurezza](javascript:alert(1)).",
      "",
      "- Primo punto",
      "- Secondo **punto**",
      "",
      "1. Uno",
      "2. Due",
      "",
      "> Citazione",
      "",
      "---",
      "",
      "```ts",
      "const x = 1;",
      "```",
    ].join("\n");

    render(<MarkdownContent content={md} />);
    expect(screen.getByText("Titolo Evento")).toBeInTheDocument();
    expect(screen.getByText("grassetto").tagName).toBe("STRONG");
    expect(screen.getByText("corsivo").tagName).toBe("EM");
    expect(screen.getByRole("link", { name: "link esterno" })).toHaveAttribute("href", "https://example.com");
    expect(screen.queryByRole("link", { name: "sicurezza" })).not.toBeInTheDocument();
    expect(screen.getByText("Primo punto")).toBeInTheDocument();
    expect(screen.getByText("const x = 1;")).toBeInTheDocument();
  });

  it("handles malformed or edge-case lines without infinite loops", () => {
    const md = "### \n- \n> \n***\n**unclosed\n[broken](not a url)\n";
    render(<MarkdownContent content={md} />);
    expect(screen.getByText(/\*\*unclosed/)).toBeInTheDocument();
  });
});

describe("formatEventDateRange", () => {
  it("formats single date, same-day range, and multi-day range", () => {
    const single = formatEventDateRange("2026-12-05T15:00");
    expect(single).toContain("15:00");

    const sameDay = formatEventDateRange("2026-12-05T15:00", "2026-12-05T18:30");
    expect(sameDay).toContain("15:00 – 18:30");

    const multiDay = formatEventDateRange("2026-12-05T15:00", "2026-12-07T18:30");
    expect(multiDay).toContain("–");
    expect(multiDay).toContain("18:30");
  });
});
