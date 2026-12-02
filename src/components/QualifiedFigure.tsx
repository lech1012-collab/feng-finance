/**
 * Presents a formatted financial figure with its qualifiers de-emphasised.
 *
 * Feng marks converted amounts with "≈" and incomplete coverage with "*".
 * Both remain in the text (and therefore in copied text and accessible
 * names), but are rendered lighter so the amount itself reads first.
 */
export function QualifiedFigure({ text }: { text: string }) {
  const match = /^([+−]?)(≈\s?)?([\s\S]*?)(\*)?$/.exec(text);
  if (!match || (!match[2] && !match[4])) return <>{text}</>;
  const [, sign, approximate, figure, partial] = match;
  return (
    <>
      {sign}
      {approximate && (
        <span className="figure-mark figure-approximate">{approximate}</span>
      )}
      {figure}
      {partial && <span className="figure-mark figure-partial">*</span>}
    </>
  );
}
