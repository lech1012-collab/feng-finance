import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, ExternalLink, PiggyBank } from "lucide-react";
import { db } from "../storage/database";
import { auditedMutation } from "../storage/audit";
import { money } from "../domain/money";
import {
  DISMISSED_PREFIX,
  HOME_SIZE_KEY,
  type SavingSuggestion,
} from "../analytics/savings";
import { COMPARE_LINKS, type HomeSize } from "../analytics/savings-benchmarks";
import { Sheet } from "./Sheet";
import { SegmentedControl } from "./UIPrimitives";
import "./ways-to-save.css";

const SHOWN = 3;

/** Whole pounds: estimates should never look precise to the penny. */
export function yearlyLabel(item: SavingSuggestion) {
  if (item.yearly === undefined) return undefined;
  if (item.exact) return `${money(item.yearly, "GBP")} paid in the last year`;
  const rounded = Math.max(100, Math.round(item.yearly / 100) * 100);
  return `Could save ≈ ${money(rounded, "GBP").replace(/\.00$/, "")} a year`;
}

/** "Ways to save" inside Home's To do card: the top few, with every detail
 * in a sheet. Comparison links open a regulator or MoneyHelper page in the
 * browser and carry none of the person's figures. */
export function WaysToSave({
  items,
  homeSize,
}: {
  items: SavingSuggestion[];
  homeSize: HomeSize;
}) {
  const [openId, setOpenId] = useState<string>();
  const [showAll, setShowAll] = useState(false);
  const [error, setError] = useState("");
  if (!items.length) return null;
  const open = items.find((item) => item.id === openId);
  const shown = showAll ? items : items.slice(0, SHOWN);
  const dismiss = async (item: SavingSuggestion) => {
    setError("");
    try {
      await auditedMutation("Hide a way to save", ["settings"], () =>
        db.settings.put({
          key: `${DISMISSED_PREFIX}${item.id}`,
          value: new Date().toISOString().slice(0, 10),
        }),
      );
      setOpenId(undefined);
    } catch {
      setError("That couldn’t be hidden. Please try again.");
    }
  };
  const chooseSize = async (size: HomeSize) => {
    setError("");
    try {
      await auditedMutation("Set home size for energy", ["settings"], () =>
        db.settings.put({ key: HOME_SIZE_KEY, value: size }),
      );
    } catch {
      setError("Home size couldn’t be saved. Please try again.");
    }
  };
  return (
    <div className="ways-to-save" aria-labelledby="ways-to-save-heading">
      <div className="ways-to-save-heading">
        <h3 id="ways-to-save-heading">
          <PiggyBank aria-hidden="true" size={17} />
          Ways to save
        </h3>
      </div>
      {shown.map((item) => (
        <button
          type="button"
          className="home-todo ways-to-save-row"
          key={item.id}
          onClick={() => setOpenId(item.id)}
        >
          <span>
            {item.title}
            <small>{yearlyLabel(item) ?? "Check before it renews"}</small>
          </span>
          <ChevronRight aria-hidden="true" size={18} />
        </button>
      ))}
      {items.length > SHOWN && (
        <button
          type="button"
          className="link-button ways-to-save-more"
          aria-expanded={showAll}
          onClick={() => setShowAll(!showAll)}
        >
          {showAll ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
      {error && !open && <p role="alert">{error}</p>}
      {open && (
        <Sheet
          title={open.title}
          onClose={() => setOpenId(undefined)}
          dismissOnBackdrop
        >
          <div className="ways-to-save-detail">
            {yearlyLabel(open) && (
              <p className="ways-to-save-figure">
                <strong>
                  {open.exact
                    ? money(open.yearly!, "GBP")
                    : `≈ ${money(Math.max(100, Math.round(open.yearly! / 100) * 100), "GBP").replace(/\.00$/, "")} a year`}
                </strong>
                <small>
                  {open.exact
                    ? "Paid in the last 12 months. You could avoid this."
                    : "Estimate. Your own saving may differ."}
                </small>
              </p>
            )}
            <p>{open.detail}</p>
            {open.kind === "energy-high" && (
              <div className="ways-to-save-size">
                <small>Size of your home</small>
                <SegmentedControl
                  label="Your home"
                  value={homeSize}
                  options={[
                    { value: "small", label: "Small" },
                    { value: "medium", label: "Medium" },
                    { value: "large", label: "Large" },
                  ]}
                  onChange={(size) => void chooseSize(size)}
                />
              </div>
            )}
            <details className="ways-to-save-basis">
              <summary>How this is worked out</summary>
              <p>{open.basis}</p>
              {open.source && (
                <p>
                  Source:{" "}
                  <a
                    href={open.source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {open.source.label}
                  </a>{" "}
                  ({open.source.asOf})
                </p>
              )}
            </details>
            {open.link && (
              <div className="ways-to-save-compare">
                <a
                  className="button primary"
                  href={COMPARE_LINKS[open.link].url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {COMPARE_LINKS[open.link].label}
                  <ExternalLink aria-hidden="true" size={16} />
                </a>
                <small>
                  Opens {COMPARE_LINKS[open.link].host} in your browser. Feng
                  doesn’t send any of your figures.
                </small>
              </div>
            )}
            {error && <p role="alert">{error}</p>}
            <div className="ways-to-save-actions">
              {open.search && (
                <Link
                  className="button"
                  to={`/transactions?search=${encodeURIComponent(open.search)}&allDates=1`}
                >
                  See payments
                </Link>
              )}
              <button type="button" onClick={() => void dismiss(open)}>
                Not for me
              </button>
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}
