/**
 * Presents a formatted financial figure with its qualifiers de-emphasised.
 *
 * Feng marks converted amounts with "≈" and incomplete coverage with "*".
 * The caller passes both as flags, never inside the amount, so the marks do
 * not depend on parsing formatted text. They remain in the rendered text (and
 * therefore in copied text and accessible names) but are drawn lighter, so the
 * amount itself reads first. Signed amounts keep money()'s "+≈£" order.
 */
export function QualifiedFigure({
  amount,
  approximate = false,
  partial = false,
}: {
  /** The output of money() without its approximate flag. */
  amount: string;
  approximate?: boolean;
  partial?: boolean;
}) {
  const signed = approximate && (amount[0] === "+" || amount[0] === "−");
  return (
    <>
      {signed && amount[0]}
      {approximate && (
        <span className="figure-mark figure-approximate">
          {signed ? "≈" : "≈ "}
        </span>
      )}
      {signed ? amount.slice(1) : amount}
      {partial && <span className="figure-mark figure-partial">*</span>}
    </>
  );
}
