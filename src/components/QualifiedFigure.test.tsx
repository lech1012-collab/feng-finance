import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { money } from "../domain/money";
import { QualifiedFigure } from "./QualifiedFigure";

afterEach(cleanup);

it.each([
  [852500, false, true, true],
  [532561, true, true, true],
  [-1499, true, true, false],
  [4445775, false, false, true],
  [1200, false, false, false],
])(
  "renders the same text as money() for %i (signed %s, approximate %s, partial %s)",
  (minor, signed, approximate, partial) => {
    const { container } = render(
      <strong>
        <QualifiedFigure
          amount={money(minor, "GBP", signed)}
          approximate={approximate}
          partial={partial}
        />
      </strong>,
    );
    expect(container.textContent).toBe(
      `${money(minor, "GBP", signed, approximate)}${partial ? "*" : ""}`,
    );
    expect(!!container.querySelector(".figure-approximate")).toBe(approximate);
    expect(!!container.querySelector(".figure-partial")).toBe(partial);
  },
);
