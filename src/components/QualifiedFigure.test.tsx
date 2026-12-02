import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { QualifiedFigure } from "./QualifiedFigure";

afterEach(cleanup);

it.each([
  ["≈ £8,525.00*", "≈ ", "*"],
  ["+≈£5,325.61*", "≈", "*"],
  ["−≈£14.99", "≈", undefined],
  ["£44,457.75*", undefined, "*"],
])("keeps %s intact while marking qualifiers", (text, approx, partial) => {
  const { container } = render(
    <strong>
      <QualifiedFigure text={text} />
    </strong>,
  );
  expect(container.textContent).toBe(text);
  expect(container.querySelector(".figure-approximate")?.textContent).toBe(
    approx,
  );
  expect(container.querySelector(".figure-partial")?.textContent).toBe(partial);
});

it("leaves plain figures and words untouched", () => {
  const { container } = render(<QualifiedFigure text="£12.00" />);
  expect(container.innerHTML).toBe("£12.00");
  const words = render(<QualifiedFigure text="Unavailable" />).container;
  expect(words.innerHTML).toBe("Unavailable");
});
